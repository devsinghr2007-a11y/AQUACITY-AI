from datetime import datetime, timezone
from pathlib import Path
import uuid
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy.orm import Session

from backend.config import UPLOAD_DIR
from backend.schemas import ComplaintVerifyRequest
from backend.ws_hub import ws_hub
from database.models import Alert, CitizenComplaint
from database.session import get_db

router = APIRouter(prefix="/api/complaints", tags=["Citizen Portal"])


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
    photo: UploadFile | None = File(default=None),
    db: Session = Depends(get_db),
):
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
    complaint = CitizenComplaint(
        tracking_code=tracking_code,
        citizen_name=citizen_name,
        contact_info=contact_info,
        category=category,
        location_text=location_text,
        zone=zone,
        description=description,
        photo_url=photo_url,
        status="SUBMITTED",
        data_source="CITIZEN_REPORT_UNVERIFIED",
    )
    db.add(complaint)
    db.add(
        Alert(
            title=f"New Citizen Report [{tracking_code}]: {category.replace('_', ' ')}",
            description=f"{location_text} ({zone}) — {description[:140]}",
            severity="WARNING",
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
    complaint.updated_at = datetime.now(timezone.utc)
    if payload.status in ("VERIFIED", "DISPATCHED", "RESOLVED"):
        complaint.data_source = "VERIFIED_HUMAN_REPORT"

    db.commit()
    db.refresh(complaint)
    await ws_hub.broadcast({"type": "complaint_verified", "tracking_code": complaint.tracking_code, "status": complaint.status})
    return _serialize(complaint)
