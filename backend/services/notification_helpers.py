import uuid
from sqlalchemy.orm import Session

from database.models import Alert, CitizenComplaint, WasteBin, WaterTank, WorkNotification

ZONE_3D_MAP = {
    "North Academic Block": {"block_id_3d": "svce-left-wing", "x": -12.5, "y": 3.0, "z": -14.0},
    "Main Pyramid & Auditorium Block": {"block_id_3d": "svce-pyramid", "x": 6.5, "y": 4.0, "z": 0.0},
    "East Labs & Canteen Zone": {"block_id_3d": "svce-right-wing", "x": 19.5, "y": 3.0, "z": 10.5},
    "Amphitheatre & Central Courtyard": {"block_id_3d": "svce-amphitheatre", "x": -15.0, "y": 2.0, "z": 3.0},
    "West Campus Entrance & Parking": {"block_id_3d": "svce-entrance-gate", "x": -10.0, "y": 2.0, "z": 21.0},
    "Central Library": {"block_id_3d": "svce-library", "x": 18.0, "y": 3.0, "z": -5.0},
}


def resolve_zone_3d(zone: str) -> dict:
    for key, val in ZONE_3D_MAP.items():
        if key.lower() in zone.lower() or zone.lower() in key.lower():
            return val
    return {"block_id_3d": "svce-pyramid", "x": 6.5, "y": 3.5, "z": 0.0}


def ensure_bin_full_work_notification(db: Session, bin_obj: WasteBin) -> WorkNotification | None:
    """Queue an Admin-Approval notification so Admin can dispatch a Garbage Taker when a bin gets full."""
    existing = (
        db.query(WorkNotification)
        .filter(
            WorkNotification.entity_id == bin_obj.id,
            WorkNotification.event_type == "BIN_FULL",
            WorkNotification.task_status != "COMPLETED",
            WorkNotification.approval_status != "REJECTED",
        )
        .first()
    )
    if existing:
        return None
    z3d = resolve_zone_3d(bin_obj.zone)
    item = WorkNotification(
        notification_code=f"WN-{uuid.uuid4().hex[:6].upper()}",
        event_type="BIN_FULL",
        title=f"Full Garbage Bin Alert: {bin_obj.id} ({bin_obj.fill_percentage:.1f}% {bin_obj.waste_type})",
        description=(
            f"{bin_obj.name} at {bin_obj.location_label} reached {bin_obj.fill_percentage:.1f}% capacity. "
            "Admin approval required to dispatch Garbage Taker."
        ),
        entity_id=bin_obj.id,
        entity_type="waste_bin",
        zone=bin_obj.zone,
        block_id_3d=z3d["block_id_3d"],
        focus_x=bin_obj.x,
        focus_y=1.2,
        focus_z=bin_obj.z,
        severity="CRITICAL" if bin_obj.is_overflowing or bin_obj.fill_percentage >= 95 else "WARNING",
        target_role="WORKER",
        target_work_type="GARBAGE_TAKER",
        approval_status="PENDING_ADMIN_APPROVAL",
        task_status="OPEN",
        data_source="VIRTUAL_IOT_SIMULATOR",
    )
    db.add(item)
    return item


def ensure_leak_work_notification(db: Session, tank: WaterTank) -> WorkNotification | None:
    """Queue an Admin-Approval leakage work order so Admin can dispatch Repair Crew with 3D pinpoint."""
    existing = (
        db.query(WorkNotification)
        .filter(
            WorkNotification.entity_id == tank.id,
            WorkNotification.event_type == "WATER_LEAK",
            WorkNotification.task_status != "COMPLETED",
            WorkNotification.approval_status != "REJECTED",
        )
        .first()
    )
    if existing:
        return None
    z3d = resolve_zone_3d(tank.zone)
    item = WorkNotification(
        notification_code=f"WN-{uuid.uuid4().hex[:6].upper()}",
        event_type="WATER_LEAK",
        title=f"Water Leakage Alert: {tank.name} ({tank.leakage_rate_lpm:.1f} L/min)",
        description=(
            f"Simulated pipeline leakage ({tank.leakage_rate_lpm:.1f} L/min) on {tank.id} in {tank.zone}. "
            "Approve to notify Repair Team with 3D block pinpoint."
        ),
        entity_id=tank.id,
        entity_type="water_tank",
        zone=tank.zone,
        block_id_3d=z3d["block_id_3d"],
        focus_x=tank.x,
        focus_y=max(1.2, tank.y),
        focus_z=tank.z,
        severity="CRITICAL" if tank.leakage_rate_lpm >= 45 else "WARNING",
        target_role="WORKER",
        target_work_type="PLUMBER_REPAIR",
        approval_status="PENDING_ADMIN_APPROVAL",
        task_status="OPEN",
        data_source="VIRTUAL_IOT_SIMULATOR",
    )
    db.add(item)
    return item


def ensure_tank_full_admin_notification(db: Session, tank: WaterTank) -> WorkNotification | None:
    """Notify Admin when any Tank or Underground Sump reaches full capacity & inlet auto-stops."""
    existing = (
        db.query(WorkNotification)
        .filter(
            WorkNotification.entity_id == tank.id,
            WorkNotification.event_type == "TANK_FULL_AUTO_STOP",
            WorkNotification.task_status == "AUTO_STOPPED",
        )
        .first()
    )
    if existing:
        return None
    z3d = resolve_zone_3d(tank.zone)
    alert_title = f"Auto-Shutoff Activated: {tank.name} ({tank.id}) Full"
    alert_desc = (
        f"{tank.name} reached {tank.capacity_liters:,.0f} L (100% full). "
        "Inlet supply valve automatically stopped (0 L/min) to prevent overflow; Admin notified."
    )
    if not (
        db.query(Alert)
        .filter(Alert.entity_id == tank.id, Alert.title == alert_title, Alert.status == "ACTIVE")
        .first()
    ):
        db.add(
            Alert(
                title=alert_title,
                description=alert_desc,
                severity="WARNING",
                category="WATER",
                entity_id=tank.id,
                data_source="VIRTUAL_IOT_SIMULATOR",
                status="ACTIVE",
                requires_approval=False,
                approval_status="NOT_REQUIRED",
            )
        )
    item = WorkNotification(
        notification_code=f"WN-{uuid.uuid4().hex[:6].upper()}",
        event_type="TANK_FULL_AUTO_STOP",
        title=alert_title,
        description=alert_desc,
        entity_id=tank.id,
        entity_type="water_tank",
        zone=tank.zone,
        block_id_3d=z3d["block_id_3d"],
        focus_x=tank.x,
        focus_y=max(1.2, tank.y),
        focus_z=tank.z,
        severity="WARNING",
        target_role="ADMIN",
        target_work_type="PLUMBER_REPAIR",
        approval_status="ADMIN_ALERT_ONLY",
        task_status="AUTO_STOPPED",
        data_source="VIRTUAL_IOT_SIMULATOR",
    )
    db.add(item)
    return item


def ensure_complaint_work_notification(db: Session, complaint: CitizenComplaint) -> WorkNotification | None:
    """Link garbage/dust or water leak citizen complaints into the Admin-approval worker dispatch queue."""
    existing = (
        db.query(WorkNotification)
        .filter(
            WorkNotification.entity_id == complaint.tracking_code,
            WorkNotification.task_status != "COMPLETED",
            WorkNotification.approval_status != "REJECTED",
        )
        .first()
    )
    if existing:
        return None
    z3d = resolve_zone_3d(complaint.zone)
    is_water = complaint.category in ("WATER_LEAKAGE", "WATER_WASTAGE", "WATER_SHORTAGE", "EMPTY_WATER_TANK")
    target_work = "PLUMBER_REPAIR" if is_water else "GARBAGE_TAKER"
    event_type = "WATER_LEAK" if is_water else "COMPLAINT_CLEANUP"
    item = WorkNotification(
        notification_code=f"WN-{uuid.uuid4().hex[:6].upper()}",
        event_type=event_type,
        title=f"Complaint [{complaint.tracking_code}]: {complaint.category.replace('_', ' ')}",
        description=f"{complaint.location_text} ({complaint.zone}) — {complaint.description}",
        entity_id=complaint.tracking_code,
        entity_type="citizen_complaint",
        zone=complaint.zone,
        block_id_3d=z3d["block_id_3d"],
        focus_x=z3d["x"],
        focus_y=z3d["y"],
        focus_z=z3d["z"],
        severity="CRITICAL" if complaint.priority == "CRITICAL" else "WARNING",
        target_role="WORKER",
        target_work_type=target_work,
        approval_status="PENDING_ADMIN_APPROVAL",
        task_status="OPEN",
        data_source=complaint.data_source,
    )
    db.add(item)
    return item
