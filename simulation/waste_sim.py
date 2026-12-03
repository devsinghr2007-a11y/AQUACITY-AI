from datetime import datetime, timezone
import random
from sqlalchemy.orm import Session
from database.models import WasteBin, WasteCollectionLog


def step_waste_bin(bin_obj: WasteBin, dt_seconds: float) -> dict:
    """Advance simulated garbage accumulation over dt_seconds."""
    # Accelerated demo scaling: 1 real second simulates ~1.2 minutes of urban accumulation
    sim_hours = (dt_seconds * 72.0) / 3600.0
    jitter = 1.0 + random.uniform(-0.08, 0.08)
    added_kg = bin_obj.accumulation_rate_kg_hr * sim_hours * jitter

    bin_obj.current_fill_kg = round(min(bin_obj.capacity_kg * 1.05, bin_obj.current_fill_kg + added_kg), 2)
    pct = (bin_obj.current_fill_kg / max(bin_obj.capacity_kg, 1.0)) * 100.0
    bin_obj.fill_percentage = round(min(100.0, pct), 1)
    bin_obj.is_overflowing = pct >= 95.0

    if bin_obj.is_overflowing:
        bin_obj.collection_status = "OVERFLOW_CRITICAL"
    elif bin_obj.fill_percentage >= 75.0:
        if bin_obj.collection_status != "DISPATCHED":
            bin_obj.collection_status = "SCHEDULED"
    elif bin_obj.collection_status == "COLLECTED" and bin_obj.fill_percentage > 12.0:
        bin_obj.collection_status = "NORMAL"

    bin_obj.last_telemetry_at = datetime.now(timezone.utc)
    bin_obj.data_source = "VIRTUAL_IOT_SIMULATOR"

    return {
        "bin_id": bin_obj.id,
        "fill_percentage": bin_obj.fill_percentage,
        "is_overflowing": bin_obj.is_overflowing,
    }


def simulate_bin_accumulation(bin_obj: WasteBin, delta_pct: float = 18.0) -> str:
    """Manually push simulated accumulation to test overflow detection."""
    added = (delta_pct / 100.0) * bin_obj.capacity_kg
    bin_obj.current_fill_kg = round(min(bin_obj.capacity_kg * 1.03, bin_obj.current_fill_kg + added), 2)
    pct = (bin_obj.current_fill_kg / max(bin_obj.capacity_kg, 1.0)) * 100.0
    bin_obj.fill_percentage = round(min(100.0, pct), 1)
    bin_obj.is_overflowing = pct >= 95.0
    bin_obj.collection_status = "OVERFLOW_CRITICAL" if bin_obj.is_overflowing else ("SCHEDULED" if pct >= 75 else "NORMAL")
    bin_obj.last_telemetry_at = datetime.now(timezone.utc)
    return f"Simulated +{delta_pct:.0f}% waste accumulation on {bin_obj.id} (now {bin_obj.fill_percentage:.1f}%)."


def collect_waste_bin(db: Session, bin_obj: WasteBin, truck_id: str = "TRUCK-EV-01") -> WasteCollectionLog:
    """Simulate automated waste collection and record audit log."""
    now = datetime.now(timezone.utc)
    collected_kg = round(bin_obj.current_fill_kg, 2)
    efficiency = round(min(0.99, max(0.75, 0.72 + (bin_obj.fill_percentage / 100.0) * 0.25)), 2)

    bin_obj.current_fill_kg = 0.0
    bin_obj.fill_percentage = 0.0
    bin_obj.is_overflowing = False
    bin_obj.collection_status = "COLLECTED"
    bin_obj.last_collected_at = now
    bin_obj.last_telemetry_at = now

    log = WasteCollectionLog(
        bin_id=bin_obj.id,
        collected_kg=collected_kg,
        truck_id=truck_id,
        route_efficiency_score=efficiency,
        data_source="VIRTUAL_IOT_SIMULATOR",
        collected_at=now,
    )
    db.add(log)
    return log
