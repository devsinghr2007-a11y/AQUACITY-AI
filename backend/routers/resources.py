from datetime import datetime, timezone
import uuid
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from backend.ws_hub import ws_hub
from database.models import CampusResource, ResourceBooking
from database.session import get_db

router = APIRouter(prefix="/api/resources", tags=["PS 3.2 Campus Resource Intelligence, Waste Detection & Reallocation"])

_CONFLICTS_PREVENTED_COUNTER = 4


class BookingCreateRequest(BaseModel):
    resource_id: str
    booked_by_email: str
    booked_by_name: str
    booked_by_role: str = "STAFF"
    department: str = "CSE"
    purpose: str = Field(min_length=3, max_length=200)
    booking_date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    start_time: str = Field(pattern=r"^\d{2}:\d{2}$")
    end_time: str = Field(pattern=r"^\d{2}:\d{2}$")
    attendees_count: int = Field(default=35, ge=1, le=500)


class OccupancyStateRequest(BaseModel):
    occupancy_state: str = Field(pattern="^(ACTIVE_IN_USE|UNUSED_NO_SHOW|UNNECESSARILY_OCCUPIED|SCHEDULED)$")


class DemandSpikeRequest(BaseModel):
    department: str = "CSE"
    resource_type: str = "LAB"
    required_seats: int = Field(default=40, ge=5, le=300)
    booking_date: str = Field(default_factory=lambda: datetime.now(timezone.utc).strftime("%Y-%m-%d"))
    start_time: str = "14:00"
    end_time: str = "16:00"
    reason: str = "Unexpected extra batch lab session"


class ResourceCapacityRequest(BaseModel):
    capacity: int = Field(ge=1, le=2000)
    actor_role: str = "ADMIN"


def _overlaps(s1: str, e1: str, s2: str, e2: str) -> bool:
    return s1 < e2 and s2 < e1


def _find_free_alternatives(
    db: Session,
    target_type: str,
    exclude_id: str,
    min_capacity: int,
    booking_date: str,
    start_time: str,
    end_time: str,
) -> list[dict]:
    candidates = (
        db.query(CampusResource)
        .filter(CampusResource.id != exclude_id, CampusResource.status != "MAINTENANCE")
        .order_by(CampusResource.weekly_hours_used)
        .all()
    )
    day_bookings = (
        db.query(ResourceBooking)
        .filter(ResourceBooking.booking_date == booking_date, ResourceBooking.status == "CONFIRMED")
        .all()
    )
    free_list = []
    for cand in candidates:
        c_books = [b for b in day_bookings if b.resource_id == cand.id]
        has_conflict = any(_overlaps(start_time, end_time, b.start_time, b.end_time) for b in c_books)
        if not has_conflict:
            fit_score = 100
            if cand.resource_type == target_type:
                fit_score += 25
            if cand.capacity >= min_capacity:
                fit_score += 20
            fit_score -= int((cand.weekly_hours_used / max(1.0, cand.weekly_hours_available)) * 30)
            free_list.append(
                {
                    "id": cand.id,
                    "name": cand.name,
                    "resource_type": cand.resource_type,
                    "building_block": cand.building_block,
                    "capacity": cand.capacity,
                    "utilization_pct": round((cand.weekly_hours_used / max(1.0, cand.weekly_hours_available)) * 100.0, 1),
                    "fit_score": fit_score,
                    "focus_coords": {"x": cand.focus_x, "y": cand.focus_y, "z": cand.focus_z},
                }
            )
    free_list.sort(key=lambda x: x["fit_score"], reverse=True)
    return free_list[:4]


@router.get("", response_model=dict)
def list_campus_resources(
    resource_type: str | None = None,
    date: str | None = None,
    db: Session = Depends(get_db),
):
    q = db.query(CampusResource)
    if resource_type:
        q = q.filter(CampusResource.resource_type == resource_type.upper())
    resources = q.order_by(CampusResource.resource_type, CampusResource.id).all()
    all_resources_map = {r.id: r for r in db.query(CampusResource).all()}

    target_date = date or datetime.now(timezone.utc).strftime("%Y-%m-%d")
    now_hhmm = datetime.now().strftime("%H:%M")
    bookings = db.query(ResourceBooking).filter(ResourceBooking.booking_date == target_date).all()
    confirmed_bookings = [b for b in bookings if b.status == "CONFIRMED"]
    cancelled_bookings = [b for b in bookings if b.status == "CANCELLED"]

    items = []
    underutilized = []
    peak_resources = []

    for r in resources:
        r_bookings = [b for b in confirmed_bookings if b.resource_id == r.id]
        booked_hours_today = sum(
            max(0.5, (int(b.end_time[:2]) * 60 + int(b.end_time[3:]) - int(b.start_time[:2]) * 60 - int(b.start_time[3:])) / 60.0)
            for b in r_bookings
        )
        util_pct = round(min(100.0, ((r.weekly_hours_used + booked_hours_today) / max(1.0, r.weekly_hours_available)) * 100.0), 1)
        is_occupied_now = any(b.start_time <= now_hhmm < b.end_time for b in r_bookings) or r.status == "OCCUPIED"
        live_status = "MAINTENANCE" if r.status == "MAINTENANCE" else ("OCCUPIED" if is_occupied_now else "AVAILABLE")

        if util_pct < 38.0:
            underutilized.append({"id": r.id, "name": r.name, "type": r.resource_type, "utilization_pct": util_pct, "block": r.building_block})
        elif util_pct >= 75.0:
            peak_resources.append({"id": r.id, "name": r.name, "utilization_pct": util_pct})

        items.append(
            {
                "id": r.id,
                "name": r.name,
                "resource_type": r.resource_type,
                "building_block": r.building_block,
                "block_id_3d": r.block_id_3d,
                "capacity": r.capacity,
                "equipment_specs": r.equipment_specs,
                "weekly_hours_used": round(r.weekly_hours_used + booked_hours_today, 1),
                "weekly_hours_available": r.weekly_hours_available,
                "utilization_pct": util_pct,
                "live_status": live_status,
                "today_bookings_count": len(r_bookings),
                "focus_coords": {"x": r.focus_x, "y": r.focus_y, "z": r.focus_z},
            }
        )

    # Requirement #2: Resource Waste Detection (Booked & Unused, Underutilized, Unnecessarily Occupied)
    waste_detections = []
    for b in confirmed_bookings:
        res_obj = all_resources_map.get(b.resource_id)
        if b.occupancy_state == "UNUSED_NO_SHOW":
            waste_detections.append(
                {
                    "booking_id": b.id,
                    "booking_code": b.booking_code,
                    "waste_type": "BOOKED_AND_UNUSED",
                    "severity": "HIGH",
                    "resource_id": b.resource_id,
                    "resource_name": b.resource_name,
                    "department": b.department,
                    "slot": f"{b.start_time}–{b.end_time}",
                    "detail": f"Booked by {b.department} Department ({b.booked_by_name}) with zero physical check-in detected.",
                    "recommended_action": "Release no-show slot or reallocate to waiting department batch.",
                }
            )
        elif b.occupancy_state == "UNNECESSARILY_OCCUPIED" or (res_obj and res_obj.capacity >= 100 and b.attendees_count <= 25):
            cap = res_obj.capacity if res_obj else 100
            waste_detections.append(
                {
                    "booking_id": b.id,
                    "booking_code": b.booking_code,
                    "waste_type": "UNNECESSARILY_OCCUPIED",
                    "severity": "MEDIUM",
                    "resource_id": b.resource_id,
                    "resource_name": b.resource_name,
                    "department": b.department,
                    "slot": f"{b.start_time}–{b.end_time}",
                    "detail": f"Large venue ({cap} seats) occupied by only {b.attendees_count} attendees from {b.department} Dept (high HVAC waste).",
                    "recommended_action": "Reallocate session to smaller Seminar Pod (RES-CLS-LIB) to save cooling energy.",
                }
            )

    for u in underutilized:
        waste_detections.append(
            {
                "booking_id": None,
                "booking_code": u["id"],
                "waste_type": "UNDERUTILIZED_SPACE",
                "severity": "LOW",
                "resource_id": u["id"],
                "resource_name": u["name"],
                "department": "Campus Pool",
                "slot": "Weekly Schedule",
                "detail": f"Only {u['utilization_pct']}% weekly utilization in {u['block']}.",
                "recommended_action": f"Shift peak overload labs/classes into {u['id']}.",
            }
        )

    # Requirement #3: Intelligent Reallocation Plans (Conflicts, Cancellations, Unexpected Demand)
    reallocation_suggestions = []
    for cb in cancelled_bookings[:3]:
        alts = _find_free_alternatives(db, "CLASSROOM", cb.resource_id, 30, target_date, cb.start_time, cb.end_time)
        reallocation_suggestions.append(
            {
                "trigger": "CANCELLATION_RELEASED",
                "title": f"Freed Slot Recovered: {cb.resource_name} ({cb.start_time}–{cb.end_time})",
                "reason": f"Cancelled {cb.department} reservation freed {cb.attendees_count} seats; ready for high-demand labs.",
                "recommended_targets": alts[:2],
            }
        )
    if peak_resources and underutilized:
        high = peak_resources[0]
        low = underutilized[0]
        reallocation_suggestions.append(
            {
                "trigger": "PEAK_CONGESTION_REBALANCE",
                "title": f"Offload {high['name']} ({high['utilization_pct']}%) → {low['name']} ({low['utilization_pct']}%)",
                "reason": "Reallocates excess academic demand to idle energy-efficient wing.",
                "recommended_targets": [low],
            }
        )
    for wd in [w for w in waste_detections if w["waste_type"] in ("BOOKED_AND_UNUSED", "UNNECESSARILY_OCCUPIED")][:2]:
        alts = _find_free_alternatives(db, "CLASSROOM", wd["resource_id"], 20, target_date, "11:00", "13:00")
        reallocation_suggestions.append(
            {
                "trigger": "WASTE_RECOVERY_SWAP",
                "title": f"Reclaim {wd['resource_name']} ({wd['waste_type'].replace('_', ' ')})",
                "reason": wd["detail"],
                "recommended_targets": alts[:2],
            }
        )

    avg_util = round(sum(i["utilization_pct"] for i in items) / max(1, len(items)), 1)
    recommendations = [r["title"] + " — " + r["reason"] for r in reallocation_suggestions] or [
        "All SVCE classrooms & labs balanced across departments."
    ]

    return {
        "industry_context": "HYPERION 2026 PS 3.2 — Campus Resource Intelligence & Optimization",
        "date": target_date,
        "summary": {
            "total_resources": len(items),
            "available_now": sum(1 for i in items if i["live_status"] == "AVAILABLE"),
            "occupied_now": sum(1 for i in items if i["live_status"] == "OCCUPIED"),
            "avg_utilization_pct": avg_util,
            "underutilized_count": len(underutilized),
            "waste_issues_count": len(waste_detections),
            "conflicts_prevented": _CONFLICTS_PREVENTED_COUNTER,
        },
        "resources": items,
        "underutilized_spaces": underutilized,
        "waste_detections": waste_detections,
        "reallocation_suggestions": reallocation_suggestions,
        "optimization_recommendations": recommendations,
    }


@router.get("/bookings", response_model=list[dict])
def list_bookings(
    booking_date: str | None = None,
    resource_id: str | None = None,
    booked_by_email: str | None = None,
    db: Session = Depends(get_db),
):
    q = db.query(ResourceBooking)
    if booking_date:
        q = q.filter(ResourceBooking.booking_date == booking_date)
    if resource_id:
        q = q.filter(ResourceBooking.resource_id == resource_id)
    if booked_by_email:
        q = q.filter(ResourceBooking.booked_by_email == booked_by_email.strip().lower())
    rows = q.order_by(ResourceBooking.booking_date.desc(), ResourceBooking.start_time).limit(60).all()
    return [
        {
            "id": b.id,
            "booking_code": b.booking_code,
            "resource_id": b.resource_id,
            "resource_name": b.resource_name,
            "booked_by_email": b.booked_by_email,
            "booked_by_name": b.booked_by_name,
            "booked_by_role": b.booked_by_role,
            "department": b.department,
            "purpose": b.purpose,
            "booking_date": b.booking_date,
            "start_time": b.start_time,
            "end_time": b.end_time,
            "attendees_count": b.attendees_count,
            "occupancy_state": getattr(b, "occupancy_state", "SCHEDULED") or "SCHEDULED",
            "status": b.status,
            "created_at": b.created_at.isoformat(),
        }
        for b in rows
    ]


@router.post("/bookings", response_model=dict)
async def create_resource_booking(payload: BookingCreateRequest, db: Session = Depends(get_db)):
    global _CONFLICTS_PREVENTED_COUNTER

    # Requirement #1: Only STAFF and ADMIN can book rooms/labs/equipment; STUDENTS are forbidden
    clean_role = payload.booked_by_role.strip().upper()
    if clean_role not in {"STAFF", "ADMIN"}:
        raise HTTPException(
            status_code=403,
            detail="Access Restricted: Only Staff/Faculty and Admin can book classrooms, labs, or equipment. Students do not have room booking permission.",
        )

    if payload.start_time >= payload.end_time:
        raise HTTPException(status_code=400, detail="End time must be strictly after start time.")

    res = db.query(CampusResource).filter(CampusResource.id == payload.resource_id).first()
    if not res:
        raise HTTPException(status_code=404, detail="Campus resource not found.")
    if payload.attendees_count > res.capacity:
        alts = _find_free_alternatives(db, res.resource_type, res.id, payload.attendees_count, payload.booking_date, payload.start_time, payload.end_time)
        alt_text = f" Recommended larger alternative: {alts[0]['name']} (Cap {alts[0]['capacity']})." if alts else ""
        raise HTTPException(status_code=400, detail=f"{res.name} max capacity is {res.capacity} (requested {payload.attendees_count}).{alt_text}")

    existing = (
        db.query(ResourceBooking)
        .filter(
            ResourceBooking.resource_id == res.id,
            ResourceBooking.booking_date == payload.booking_date,
            ResourceBooking.status == "CONFIRMED",
        )
        .all()
    )
    conflict = next((b for b in existing if _overlaps(payload.start_time, payload.end_time, b.start_time, b.end_time)), None)
    if conflict:
        _CONFLICTS_PREVENTED_COUNTER += 1
        alternatives = _find_free_alternatives(
            db, res.resource_type, res.id, payload.attendees_count, payload.booking_date, payload.start_time, payload.end_time
        )
        # Requirement #6: Clearly show which Department booked this particular room
        conflict_msg = (
            f"This particular room ({res.name}) is already booked by the {conflict.department} Department "
            f"from {conflict.start_time} to {conflict.end_time} ({conflict.booked_by_name} — {conflict.purpose})."
        )
        raise HTTPException(
            status_code=409,
            detail={
                "message": conflict_msg,
                "booked_by_department": conflict.department,
                "booked_by_name": conflict.booked_by_name,
                "conflict_slot": f"{conflict.start_time}–{conflict.end_time}",
                "alternatives": alternatives,
            },
        )

    occ_state = "UNNECESSARILY_OCCUPIED" if (res.capacity >= 100 and payload.attendees_count <= 25) else "SCHEDULED"
    booking = ResourceBooking(
        booking_code=f"BK-2026-{uuid.uuid4().hex[:4].upper()}",
        resource_id=res.id,
        resource_name=res.name,
        booked_by_email=payload.booked_by_email.strip().lower(),
        booked_by_name=payload.booked_by_name.strip(),
        booked_by_role=clean_role,
        department=payload.department,
        purpose=payload.purpose,
        booking_date=payload.booking_date,
        start_time=payload.start_time,
        end_time=payload.end_time,
        attendees_count=payload.attendees_count,
        occupancy_state=occ_state,
        status="CONFIRMED",
    )
    db.add(booking)
    db.commit()
    db.refresh(booking)
    await ws_hub.broadcast({"type": "resource_booked", "booking_code": booking.booking_code, "resource_id": res.id})
    return {
        "booking_code": booking.booking_code,
        "resource_id": res.id,
        "resource_name": res.name,
        "department": booking.department,
        "booking_date": booking.booking_date,
        "start_time": booking.start_time,
        "end_time": booking.end_time,
        "occupancy_state": booking.occupancy_state,
        "status": booking.status,
    }


@router.post("/bookings/{booking_id}/occupancy", response_model=dict)
async def update_booking_occupancy(booking_id: int, payload: OccupancyStateRequest, db: Session = Depends(get_db)):
    b = db.query(ResourceBooking).filter(ResourceBooking.id == booking_id).first()
    if not b:
        raise HTTPException(status_code=404, detail="Booking not found")
    b.occupancy_state = payload.occupancy_state
    db.commit()
    await ws_hub.broadcast({"type": "resource_occupancy_updated", "booking_code": b.booking_code, "occupancy_state": b.occupancy_state})
    return {"id": b.id, "booking_code": b.booking_code, "occupancy_state": b.occupancy_state}


@router.post("/bookings/{booking_id}/cancel", response_model=dict)
async def cancel_booking(booking_id: int, db: Session = Depends(get_db)):
    b = db.query(ResourceBooking).filter(ResourceBooking.id == booking_id).first()
    if not b:
        raise HTTPException(status_code=404, detail="Booking not found")
    b.status = "CANCELLED"
    db.commit()
    alternatives = _find_free_alternatives(db, "CLASSROOM", b.resource_id, b.attendees_count, b.booking_date, b.start_time, b.end_time)
    await ws_hub.broadcast({"type": "booking_cancelled", "booking_code": b.booking_code})
    return {"id": b.id, "booking_code": b.booking_code, "status": b.status, "reallocation_candidates": alternatives}


@router.post("/demand-spike", response_model=dict)
def plan_demand_spike_reallocation(payload: DemandSpikeRequest, db: Session = Depends(get_db)):
    """Compute alternative rooms/equipment when unexpected demand spikes arise."""
    alts = _find_free_alternatives(
        db,
        payload.resource_type.upper(),
        exclude_id="",
        min_capacity=payload.required_seats,
        booking_date=payload.booking_date,
        start_time=payload.start_time,
        end_time=payload.end_time,
    )
    return {
        "scenario": f"Unexpected {payload.department} Demand Spike ({payload.required_seats} seats, {payload.start_time}–{payload.end_time})",
        "reason": payload.reason,
        "recommended_alternatives": alts,
    }


@router.patch("/{resource_id}/capacity", response_model=dict)
async def update_resource_capacity(resource_id: str, payload: ResourceCapacityRequest, db: Session = Depends(get_db)):
    """Allow Admin to update total number of seats in a classroom, lab, or auditorium."""
    if payload.actor_role.strip().upper() != "ADMIN":
        raise HTTPException(status_code=403, detail="Only Admin can update classroom/lab seat capacity.")
    res = db.query(CampusResource).filter(CampusResource.id == resource_id).first()
    if not res:
        raise HTTPException(status_code=404, detail="Classroom or lab not found.")
    res.capacity = payload.capacity
    db.commit()
    db.refresh(res)
    await ws_hub.broadcast({"type": "resource_capacity_updated", "resource_id": res.id, "capacity": res.capacity})
    return {"id": res.id, "name": res.name, "capacity": res.capacity}
