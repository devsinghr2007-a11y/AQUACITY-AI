from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from backend.schemas import WasteAccumulateRequest, WasteBinOut, WasteCollectRequest
from backend.services.notification_helpers import ensure_bin_full_work_notification
from backend.ws_hub import ws_hub
from database.models import Alert, TelemetryRecord, WasteBin, WasteCollectionLog
from database.session import get_db
from simulation.waste_sim import collect_waste_bin, simulate_bin_accumulation

router = APIRouter(prefix="/api/waste", tags=["Smart Waste Management"])


@router.get("/bins", response_model=list[WasteBinOut])
def list_bins(db: Session = Depends(get_db)):
    return db.query(WasteBin).order_by(WasteBin.id).all()


@router.post("/bins/{bin_id}/accumulate", response_model=dict)
async def accumulate_bin(bin_id: str, payload: WasteAccumulateRequest, db: Session = Depends(get_db)):
    bin_obj = db.query(WasteBin).filter(WasteBin.id == bin_id).first()
    if not bin_obj:
        raise HTTPException(status_code=404, detail=f"Waste bin {bin_id} not found")

    message = simulate_bin_accumulation(bin_obj, payload.delta_pct)
    now = datetime.now(timezone.utc)
    db.add(
        TelemetryRecord(
            entity_type="waste_bin",
            entity_id=bin_obj.id,
            metric_name="fill_percentage",
            metric_value=bin_obj.fill_percentage,
            unit="%",
            data_source="VIRTUAL_IOT_SIMULATOR",
            is_verified=False,
            freshness_seconds=0.0,
            anomaly_flag=bin_obj.is_overflowing,
            recorded_at=now,
        )
    )
    if bin_obj.is_overflowing or bin_obj.fill_percentage >= 85.0:
        ensure_bin_full_work_notification(db, bin_obj)
    if bin_obj.is_overflowing:
        db.add(
            Alert(
                title=f"Waste Bin Overflow: {bin_obj.name} ({bin_obj.id})",
                description=message,
                severity="CRITICAL",
                category="WASTE",
                entity_id=bin_obj.id,
                data_source="VIRTUAL_IOT_SIMULATOR",
                status="ACTIVE",
            )
        )
    db.commit()
    db.refresh(bin_obj)
    await ws_hub.broadcast({"type": "waste_updated", "bin_id": bin_obj.id, "message": message})
    return {"message": message, "bin": WasteBinOut.model_validate(bin_obj, from_attributes=True).model_dump(mode="json")}


@router.post("/bins/{bin_id}/collect", response_model=dict)
async def collect_bin(bin_id: str, payload: WasteCollectRequest, db: Session = Depends(get_db)):
    bin_obj = db.query(WasteBin).filter(WasteBin.id == bin_id).first()
    if not bin_obj:
        raise HTTPException(status_code=404, detail=f"Waste bin {bin_id} not found")

    log = collect_waste_bin(db, bin_obj, truck_id=payload.truck_id)
    # Resolve active waste alerts for this bin
    active_alerts = (
        db.query(Alert)
        .filter(Alert.entity_id == bin_id, Alert.category == "WASTE", Alert.status == "ACTIVE")
        .all()
    )
    for a in active_alerts:
        a.status = "RESOLVED"

    from database.models import WorkNotification
    open_wns = (
        db.query(WorkNotification)
        .filter(WorkNotification.entity_id == bin_id, WorkNotification.entity_type == "waste_bin", WorkNotification.task_status != "COMPLETED")
        .all()
    )
    for wn in open_wns:
        wn.task_status = "COMPLETED"
        wn.completed_by = payload.truck_id
        wn.completed_at = datetime.now(timezone.utc)

    db.commit()
    db.refresh(bin_obj)
    db.refresh(log)
    msg = f"Collected {log.collected_kg:.1f} kg from {bin_obj.id} via {log.truck_id}."
    await ws_hub.broadcast({"type": "waste_collected", "bin_id": bin_obj.id, "message": msg})
    return {
        "message": msg,
        "bin": WasteBinOut.model_validate(bin_obj, from_attributes=True).model_dump(mode="json"),
        "collection_log": {
            "id": log.id,
            "bin_id": log.bin_id,
            "collected_kg": log.collected_kg,
            "truck_id": log.truck_id,
            "route_efficiency_score": log.route_efficiency_score,
            "collected_at": log.collected_at.isoformat(),
        },
    }


@router.get("/history", response_model=list[dict])
def get_collection_history(limit: int = 25, db: Session = Depends(get_db)):
    logs = db.query(WasteCollectionLog).order_by(WasteCollectionLog.collected_at.desc()).limit(limit).all()
    return [
        {
            "id": l.id,
            "bin_id": l.bin_id,
            "collected_kg": l.collected_kg,
            "truck_id": l.truck_id,
            "route_efficiency_score": l.route_efficiency_score,
            "data_source": l.data_source,
            "collected_at": l.collected_at.isoformat(),
        }
        for l in logs
    ]
