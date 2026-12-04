from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from backend.schemas import TankFlowUpdateRequest, TankOut, TankSimActionRequest
from backend.services.notification_helpers import (
    ensure_leak_work_notification,
    ensure_tank_full_admin_notification,
)
from backend.ws_hub import ws_hub
from database.models import Alert, TelemetryRecord, WaterTank
from database.session import get_db
from simulation.water_sim import apply_tank_action, compute_depletion_minutes

router = APIRouter(prefix="/api/tanks", tags=["Water Tanks & Simulation"])


def serialize_tank(tank: WaterTank) -> TankOut:
    pct = round((tank.current_volume_liters / max(tank.capacity_liters, 1.0)) * 100.0, 1)
    return TankOut(
        id=tank.id,
        name=tank.name,
        zone=tank.zone,
        x=tank.x,
        y=tank.y,
        z=tank.z,
        capacity_liters=tank.capacity_liters,
        current_volume_liters=tank.current_volume_liters,
        fill_percentage=pct,
        inlet_rate_lpm=tank.inlet_rate_lpm,
        consumption_rate_lpm=tank.consumption_rate_lpm,
        leakage_rate_lpm=tank.leakage_rate_lpm,
        supply_active=tank.supply_active,
        is_leaking=tank.is_leaking,
        is_overflowing=tank.is_overflowing,
        auto_shutoff_triggered=bool(getattr(tank, "auto_shutoff_triggered", False)),
        simulation_mode=tank.simulation_mode,
        data_source=tank.data_source,
        quality_ph=tank.quality_ph,
        pressure_bar=tank.pressure_bar,
        depletion_minutes=compute_depletion_minutes(tank),
        last_telemetry_at=tank.last_telemetry_at,
    )


@router.get("", response_model=list[TankOut])
def list_tanks(db: Session = Depends(get_db)):
    tanks = db.query(WaterTank).order_by(WaterTank.id).all()
    return [serialize_tank(t) for t in tanks]


@router.get("/{tank_id}", response_model=TankOut)
def get_tank(tank_id: str, db: Session = Depends(get_db)):
    tank = db.query(WaterTank).filter(WaterTank.id == tank_id).first()
    if not tank:
        raise HTTPException(status_code=404, detail=f"Tank {tank_id} not found")
    return serialize_tank(tank)


@router.post("/{tank_id}/simulate", response_model=dict)
async def simulate_tank_control(tank_id: str, payload: TankSimActionRequest, db: Session = Depends(get_db)):
    tank = db.query(WaterTank).filter(WaterTank.id == tank_id).first()
    if not tank:
        raise HTTPException(status_code=404, detail=f"Tank {tank_id} not found")

    message = apply_tank_action(tank, payload.action)
    now = datetime.now(timezone.utc)

    # Record simulated telemetry immediately on user simulation control
    db.add(
        TelemetryRecord(
            entity_type="water_tank",
            entity_id=tank.id,
            metric_name="volume_liters",
            metric_value=tank.current_volume_liters,
            unit="L",
            data_source="VIRTUAL_IOT_SIMULATOR",
            is_verified=False,
            freshness_seconds=0.0,
            anomaly_flag=payload.action in ("leak", "overflow", "stop_supply"),
            recorded_at=now,
        )
    )

    if tank.auto_shutoff_triggered:
        ensure_tank_full_admin_notification(db, tank)

    if payload.action == "leak":
        ensure_leak_work_notification(db, tank)
        db.add(
            Alert(
                title=f"Simulated Leakage Injected: {tank.name} ({tank.id})",
                description=message,
                severity="WARNING",
                category="WATER",
                entity_id=tank.id,
                data_source="VIRTUAL_IOT_SIMULATOR",
                status="ACTIVE",
                requires_approval=True,
                approval_status="PENDING",
            )
        )
    elif payload.action == "overflow":
        db.add(
            Alert(
                title=f"Simulated Tank Overflow: {tank.name} ({tank.id})",
                description=message,
                severity="CRITICAL",
                category="WATER",
                entity_id=tank.id,
                data_source="VIRTUAL_IOT_SIMULATOR",
                status="ACTIVE",
                requires_approval=True,
                approval_status="PENDING",
            )
        )
    elif payload.action == "stop_supply":
        db.add(
            Alert(
                title=f"Water Supply Halted: {tank.name} ({tank.id})",
                description=message,
                severity="CRITICAL",
                category="WATER",
                entity_id=tank.id,
                data_source="VIRTUAL_IOT_SIMULATOR",
                status="ACTIVE",
                requires_approval=True,
                approval_status="PENDING",
            )
        )

    db.commit()
    db.refresh(tank)
    serialized = serialize_tank(tank)
    await ws_hub.broadcast({"type": "tank_action", "tank_id": tank.id, "action": payload.action, "message": message})
    return {"message": message, "tank": serialized.model_dump(mode="json")}


@router.patch("/{tank_id}/flows", response_model=TankOut)
async def update_tank_flows(tank_id: str, payload: TankFlowUpdateRequest, db: Session = Depends(get_db)):
    tank = db.query(WaterTank).filter(WaterTank.id == tank_id).first()
    if not tank:
        raise HTTPException(status_code=404, detail=f"Tank {tank_id} not found")
    if payload.inlet_rate_lpm is not None:
        tank.inlet_rate_lpm = payload.inlet_rate_lpm
    if payload.consumption_rate_lpm is not None:
        tank.consumption_rate_lpm = payload.consumption_rate_lpm
    tank.last_telemetry_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(tank)
    await ws_hub.broadcast({"type": "tank_flow_updated", "tank_id": tank.id})
    return serialize_tank(tank)
