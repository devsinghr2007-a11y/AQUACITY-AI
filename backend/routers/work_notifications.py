import uuid
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from backend.services.notification_helpers import resolve_zone_3d
from backend.ws_hub import ws_hub
from database.models import Alert, AppUser, CitizenComplaint, WasteBin, WaterTank, WorkNotification
from database.session import get_db
from simulation.waste_sim import collect_waste_bin

router = APIRouter(prefix="/api/work-notifications", tags=["Admin Approval & Worker Dispatch"])


class WorkApproveRequest(BaseModel):
    admin_name: str = "SVCE Facilities Admin"
    assigned_worker_email: str | None = None
    assigned_worker_name: str | None = None
    note: str = ""


class WorkCompleteRequest(BaseModel):
    worker_name: str
    worker_email: str = ""
    resolution_note: str = "Completed on site and verified."


class BinDispatchRequest(BaseModel):
    bin_id: str
    admin_name: str = "SVCE Facilities Admin"
    assigned_worker_email: str | None = None
    assigned_worker_name: str | None = None
    note: str = ""


def _serialize_notification(n: WorkNotification) -> dict:
    return {
        "id": n.id,
        "notification_code": n.notification_code,
        "event_type": n.event_type,
        "title": n.title,
        "description": n.description,
        "entity_id": n.entity_id,
        "entity_type": n.entity_type,
        "zone": n.zone,
        "block_id_3d": n.block_id_3d,
        "focus_coords": {"x": n.focus_x, "y": n.focus_y, "z": n.focus_z},
        "severity": n.severity,
        "target_role": n.target_role,
        "target_work_type": n.target_work_type,
        "approval_status": n.approval_status,
        "task_status": n.task_status,
        "approved_by": n.approved_by,
        "approved_at": n.approved_at.isoformat() if n.approved_at else None,
        "assigned_worker_email": n.assigned_worker_email,
        "assigned_worker_name": n.assigned_worker_name,
        "completed_by": n.completed_by,
        "completed_at": n.completed_at.isoformat() if n.completed_at else None,
        "resolution_note": n.resolution_note,
        "data_source": n.data_source,
        "created_at": n.created_at.isoformat(),
    }


@router.get("", response_model=list[dict])
def list_work_notifications(
    work_type: str | None = None,
    approval_status: str | None = None,
    target_role: str | None = None,
    task_status: str | None = None,
    db: Session = Depends(get_db),
):
    q = db.query(WorkNotification)
    if target_role:
        q = q.filter(WorkNotification.target_role == target_role.upper())
    if approval_status:
        q = q.filter(WorkNotification.approval_status == approval_status.upper())
    if task_status:
        q = q.filter(WorkNotification.task_status == task_status.upper())
    if work_type and work_type.upper() != "ALL":
        wt = work_type.upper()
        # Allow GARBAGE_TAKER & CLEANING_SANITATION overlap for sanitation/garbage complaints if needed
        if wt == "CLEANING_SANITATION":
            q = q.filter(WorkNotification.target_work_type.in_(["CLEANING_SANITATION", "GARBAGE_TAKER", "ALL"]))
        elif wt == "CAMPUS_MAINTENANCE":
            q = q.filter(WorkNotification.target_work_type.in_(["CAMPUS_MAINTENANCE", "PLUMBER_REPAIR", "ALL"]))
        else:
            q = q.filter(WorkNotification.target_work_type.in_([wt, "ALL"]))

    rows = q.order_by(WorkNotification.created_at.desc()).limit(60).all()
    return [_serialize_notification(r) for r in rows]


@router.post("/dispatch-bin", response_model=dict)
async def dispatch_bin_to_worker(payload: BinDispatchRequest, db: Session = Depends(get_db)):
    """Admin sends a direct pickup request for a specific bin to a Garbage Taker."""
    bin_obj = db.query(WasteBin).filter(WasteBin.id == payload.bin_id).first()
    if not bin_obj:
        raise HTTPException(status_code=404, detail="Waste bin not found")

    now = datetime.now(timezone.utc)
    z3d = resolve_zone_3d(bin_obj.zone)
    existing = (
        db.query(WorkNotification)
        .filter(
            WorkNotification.entity_id == bin_obj.id,
            WorkNotification.entity_type == "waste_bin",
            WorkNotification.task_status != "COMPLETED",
            WorkNotification.approval_status != "REJECTED",
        )
        .first()
    )
    if existing:
        item = existing
        item.approval_status = "DISPATCHED"
        item.approved_by = payload.admin_name
        item.approved_at = now
        if payload.assigned_worker_email:
            item.assigned_worker_email = payload.assigned_worker_email
        item.assigned_worker_name = payload.assigned_worker_name or item.assigned_worker_name or "Garbage Taker Crew"
        if payload.note:
            item.description = f"{item.description} | {payload.note}"
    else:
        item = WorkNotification(
            notification_code=f"WN-{uuid.uuid4().hex[:6].upper()}",
            event_type="BIN_FULL",
            title=f"Pickup {bin_obj.id} ({bin_obj.fill_percentage:.0f}%)",
            description=payload.note or f"Clear {bin_obj.name} at {bin_obj.location_label}.",
            entity_id=bin_obj.id,
            entity_type="waste_bin",
            zone=bin_obj.zone,
            block_id_3d=z3d["block_id_3d"],
            focus_x=bin_obj.x,
            focus_y=1.2,
            focus_z=bin_obj.z,
            severity="CRITICAL" if bin_obj.fill_percentage >= 90 else "WARNING",
            target_role="WORKER",
            target_work_type="GARBAGE_TAKER",
            approval_status="DISPATCHED",
            task_status="OPEN",
            approved_by=payload.admin_name,
            approved_at=now,
            assigned_worker_email=payload.assigned_worker_email,
            assigned_worker_name=payload.assigned_worker_name or "Garbage Taker Crew",
            data_source="ADMIN_DISPATCH",
        )
        db.add(item)

    db.commit()
    db.refresh(item)
    await ws_hub.broadcast(
        {
            "type": "work_notification_dispatched",
            "notification_code": item.notification_code,
            "target_work_type": item.target_work_type,
            "entity_id": item.entity_id,
        }
    )
    return _serialize_notification(item)


@router.post("/{notif_id}/approve", response_model=dict)
async def approve_and_dispatch_notification(notif_id: int, payload: WorkApproveRequest, db: Session = Depends(get_db)):
    item = db.query(WorkNotification).filter(WorkNotification.id == notif_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Work notification not found")

    now = datetime.now(timezone.utc)
    item.approval_status = "DISPATCHED"
    item.approved_by = payload.admin_name
    item.approved_at = now
    item.assigned_worker_email = payload.assigned_worker_email
    item.assigned_worker_name = payload.assigned_worker_name or f"{item.target_work_type.replace('_', ' ').title()} Crew"
    if payload.note:
        item.description = f"{item.description} | Admin Note: {payload.note}"

    db.commit()
    db.refresh(item)
    await ws_hub.broadcast(
        {
            "type": "work_notification_dispatched",
            "notification_code": item.notification_code,
            "target_work_type": item.target_work_type,
            "entity_id": item.entity_id,
        }
    )
    return _serialize_notification(item)


@router.post("/{notif_id}/reject", response_model=dict)
async def reject_work_notification(notif_id: int, db: Session = Depends(get_db)):
    item = db.query(WorkNotification).filter(WorkNotification.id == notif_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Work notification not found")
    item.approval_status = "REJECTED"
    item.task_status = "COMPLETED"
    db.commit()
    db.refresh(item)
    return _serialize_notification(item)


@router.post("/{notif_id}/complete", response_model=dict)
async def complete_work_notification(notif_id: int, payload: WorkCompleteRequest, db: Session = Depends(get_db)):
    item = db.query(WorkNotification).filter(WorkNotification.id == notif_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Work notification not found")

    now = datetime.now(timezone.utc)
    action_summary = "Marked completed"

    # Perform real digital twin state remediation according to task type
    if item.entity_type == "waste_bin":
        bin_obj = db.query(WasteBin).filter(WasteBin.id == item.entity_id).first()
        if bin_obj:
            log = collect_waste_bin(db, bin_obj, truck_id=f"WORKER-{payload.worker_name[:12].upper()}")
            for a in db.query(Alert).filter(Alert.entity_id == bin_obj.id, Alert.category == "WASTE", Alert.status == "ACTIVE").all():
                a.status = "RESOLVED"
            action_summary = f"Emptied {bin_obj.id} ({log.collected_kg:.1f} kg cleared, level 0%)"
    elif item.entity_type == "water_tank":
        tank = db.query(WaterTank).filter(WaterTank.id == item.entity_id).first()
        if tank:
            tank.is_leaking = False
            tank.leakage_rate_lpm = 0.0
            tank.is_overflowing = False
            if tank.simulation_mode == "leakage":
                tank.simulation_mode = "normal"
            for a in db.query(Alert).filter(Alert.entity_id == tank.id, Alert.category == "WATER", Alert.status == "ACTIVE").all():
                a.status = "RESOLVED"
            action_summary = f"Repaired & sealed pipeline leak on {tank.id} ({tank.name})"
    elif item.entity_type == "citizen_complaint":
        comp = db.query(CitizenComplaint).filter(CitizenComplaint.tracking_code == item.entity_id).first()
        if comp:
            comp.status = "RESOLVED"
            comp.data_source = "VERIFIED_HUMAN_REPORT"
            comp.verified_by = payload.worker_name
            comp.admin_notes = payload.resolution_note
            action_summary = f"Resolved campus complaint {comp.tracking_code}"

    item.task_status = "COMPLETED"
    item.completed_by = payload.worker_name
    item.completed_at = now
    item.resolution_note = f"{payload.resolution_note} ({action_summary})"

    # Notify Admin that worker completed/cleared the task (same data flow for all workers)
    admin_alert = Alert(
        title=f"Cleared: {item.entity_id} by {payload.worker_name}",
        description=f"{payload.worker_name} ({item.target_work_type.replace('_', ' ').title()}): {action_summary}",
        category="WASTE" if item.entity_type == "waste_bin" else "WATER",
        severity="NORMAL",
        entity_id=item.entity_id,
        status="ACTIVE",
        data_source="VERIFIED_HUMAN_REPORT",
        requires_approval=False,
        approval_status="APPROVED",
    )
    db.add(admin_alert)

    db.commit()
    db.refresh(item)
    await ws_hub.broadcast(
        {
            "type": "work_notification_completed",
            "notification_code": item.notification_code,
            "worker_name": payload.worker_name,
            "entity_id": item.entity_id,
            "message": f"{payload.worker_name}: {action_summary}",
        }
    )
    return {"notification": _serialize_notification(item), "action_summary": action_summary}


@router.get("/workers/directory", response_model=list[dict])
def list_verified_workers(db: Session = Depends(get_db)):
    workers = db.query(AppUser).filter(AppUser.role == "WORKER").order_by(AppUser.created_at.desc()).all()
    return [
        {
            "id": w.id,
            "full_name": w.full_name,
            "email": w.email,
            "mobile_number": w.mobile_number,
            "work_type": w.work_type,
            "department": w.department,
            "email_verified": w.email_verified,
            "mobile_verified": w.mobile_verified,
        }
        for w in workers
    ]
