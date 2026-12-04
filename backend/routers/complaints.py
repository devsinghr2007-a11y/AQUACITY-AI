from datetime import datetime, timezone
from pathlib import Path
import uuid
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy.orm import Session

from backend.config import UPLOAD_DIR
from backend.schemas import ComplaintVerifyRequest
from backend.services.notification_helpers import ensure_complaint_work_notification
from backend.ws_hub import ws_hub
from database.models import Alert, CitizenComplaint, WasteBin, WaterTank
from database.session import get_db

router = APIRouter(prefix="/api/complaints", tags=["Citizen Portal"])


def _triage_complaint_with_ai(db: Session, category: str, zone: str, priority: str) -> str:
    """Connect citizen report to simulated telemetry for Water/Waste/Alert agent triage."""
    if category in ("WATER_LEAKAGE", "WATER_WASTAGE", "WATER_SHORTAGE", "EMPTY_WATER_TANK"):
        tanks = db.query(WaterTank).all()
        zone_tanks = [t for t in tanks if zone.lower() in t.zone.lower()] or tanks
        leaking = [t for t in zone_tanks if t.is_leaking]
        low = [t for t in zone_tanks if (t.current_volume_liters / max(t.capacity_liters, 1.0)) <= 0.30]
        if leaking:
            t = leaking[0]
            return (
                f"WaterMonitoringAgent + AlertAgent: Correlates with simulated leak ({t.leakage_rate_lpm:.1f} L/min) "
                f"on {t.id}. Queued inspection & valve check for admin approval (no auto-shutoff)."
            )
        if low:
            t = low[0]
            pct = (t.current_volume_liters / max(t.capacity_liters, 1.0)) * 100.0
            return (
                f"WaterMonitoringAgent: {t.id} simulated reserve is low ({pct:.1f}%). "
                f"SupervisorAgent recommends pressure balancing after admin verification."
            )
        return (
            f"DataVerificationAgent: No matching simulated anomaly in {zone} yet; "
            f"flagged as CITIZEN_REPORT_UNVERIFIED ({priority} priority) for campus inspector review."
        )

    bins = db.query(WasteBin).all()
    zone_bins = [b for b in bins if zone.lower() in b.zone.lower()] or bins
    full_bins = sorted(zone_bins, key=lambda b: b.fill_percentage, reverse=True)
    if full_bins and full_bins[0].fill_percentage >= 70.0:
        b = full_bins[0]
        return (
            f"WasteMonitoringAgent + RouteOptimizationAgent: {b.id} reads {b.fill_percentage:.1f}% "
            f"({b.suggested_priority}). Added to EV collection dispatch recommendation."
        )
    return (
        f"AlertAgent: Logged campus sanitation report in {zone} ({priority} priority) for facilities inspection."
    )


def _serialize(c: CitizenComplaint) -> dict:
    return {
        "id": c.id,
        "tracking_code": c.tracking_code,
        "citizen_name": c.citizen_name,
        "contact_info": c.contact_info,
        "category": c.category,
        "location_text": c.location_text,
        "zone": c.zone,
        "description": c.description,
        "priority": c.priority or "MEDIUM",
        "ai_recommendation": c.ai_recommendation,
        "qr_location_code": c.qr_location_code,
        "assigned_team": c.assigned_team,
        "photo_url": c.photo_url,
        "status": c.status,
        "data_source": c.data_source,
        "admin_notes": c.admin_notes,
        "verified_by": c.verified_by,
        "created_at": c.created_at.isoformat(),
        "updated_at": c.updated_at.isoformat(),
    }


@router.get("", response_model=list[dict])
def list_complaints(tracking_code: str | None = None, db: Session = Depends(get_db)):
    q = db.query(CitizenComplaint)
    if tracking_code:
        q = q.filter(CitizenComplaint.tracking_code == tracking_code.strip().upper())
    rows = q.order_by(CitizenComplaint.created_at.desc()).limit(50).all()
    return [_serialize(c) for c in rows]


@router.post("", response_model=dict)
async def submit_complaint(
    citizen_name: str = Form(...),
    contact_info: str = Form(...),
    category: str = Form(...),
    location_text: str = Form(...),
    zone: str = Form(...),
    description: str = Form(...),
    priority: str = Form(default="MEDIUM"),
    qr_location_code: str | None = Form(default=None),
    photo: UploadFile | None = File(default=None),
    db: Session = Depends(get_db),
):
    clean_priority = priority.strip().upper()
    if clean_priority not in {"LOW", "MEDIUM", "HIGH", "CRITICAL"}:
        clean_priority = "MEDIUM"

    photo_url = None
    if photo and photo.filename:
        ext = Path(photo.filename).suffix.lower() or ".png"
        if ext not in {".png", ".jpg", ".jpeg", ".webp", ".gif"}:
            raise HTTPException(status_code=400, detail="Unsupported image format. Use PNG, JPG, WEBP, or GIF.")
        filename = f"complaint_{uuid.uuid4().hex[:10]}{ext}"
        target_path = UPLOAD_DIR / filename
        content = await photo.read()
        target_path.write_bytes(content)
        photo_url = f"/uploads/{filename}"

    tracking_code = f"AC-2026-{uuid.uuid4().hex[:4].upper()}"
    ai_rec = _triage_complaint_with_ai(db, category, zone, clean_priority)
    default_team = (
        "SVCE Plumbing Rapid Response"
        if category in ("WATER_LEAKAGE", "WATER_WASTAGE", "WATER_SHORTAGE", "EMPTY_WATER_TANK")
        else "SVCE EV Sanitation Crew"
    )

    complaint = CitizenComplaint(
        tracking_code=tracking_code,
        citizen_name=citizen_name,
        contact_info=contact_info,
        category=category,
        location_text=location_text,
        zone=zone,
        description=description,
        priority=clean_priority,
        ai_recommendation=ai_rec,
        qr_location_code=qr_location_code,
        assigned_team=default_team,
        photo_url=photo_url,
        status="SUBMITTED",
        data_source="CITIZEN_REPORT_UNVERIFIED",
    )
    db.add(complaint)
    ensure_complaint_work_notification(db, complaint)
    db.add(
        Alert(
            title=f"New Campus Report [{tracking_code} · {clean_priority}]: {category.replace('_', ' ')}",
            description=f"{location_text} ({zone}) — {description[:140]}",
            severity="CRITICAL" if clean_priority == "CRITICAL" else "WARNING",
            category="CITIZEN_REPORT",
            entity_id=tracking_code,
            data_source="CITIZEN_REPORT_UNVERIFIED",
            status="ACTIVE",
        )
    )
    db.commit()
    db.refresh(complaint)
    await ws_hub.broadcast({"type": "complaint_submitted", "tracking_code": tracking_code})
    return _serialize(complaint)


@router.post("/{complaint_id}/verify", response_model=dict)
async def verify_complaint(complaint_id: int, payload: ComplaintVerifyRequest, db: Session = Depends(get_db)):
    complaint = db.query(CitizenComplaint).filter(CitizenComplaint.id == complaint_id).first()
    if not complaint:
        raise HTTPException(status_code=404, detail="Complaint not found")

    complaint.status = payload.status
    complaint.verified_by = payload.verified_by
    complaint.admin_notes = payload.admin_notes
    if payload.assigned_team:
        complaint.assigned_team = payload.assigned_team
    complaint.updated_at = datetime.now(timezone.utc)
    if payload.status in ("VERIFIED", "ASSIGNED", "IN_PROGRESS", "DISPATCHED", "RESOLVED"):
        complaint.data_source = "VERIFIED_HUMAN_REPORT"

    db.commit()
    db.refresh(complaint)
    await ws_hub.broadcast({"type": "complaint_verified", "tracking_code": complaint.tracking_code, "status": complaint.status})
    return _serialize(complaint)
