from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from backend.schemas import AlertActionRequest
from backend.ws_hub import ws_hub
from database.models import Alert
from database.session import get_db

router = APIRouter(prefix="/api/alerts", tags=["Alert Management"])


@router.get("", response_model=list[dict])
def list_alerts(severity: str | None = None, status: str | None = None, limit: int = 50, db: Session = Depends(get_db)):
    q = db.query(Alert)
    if severity:
        q = q.filter(Alert.severity == severity)
    if status:
        q = q.filter(Alert.status == status)
    rows = q.order_by(Alert.created_at.desc()).limit(limit).all()
    return [
        {
            "id": a.id,
            "title": a.title,
            "description": a.description,
            "severity": a.severity,
            "category": a.category,
            "entity_id": a.entity_id,
            "data_source": a.data_source,
            "status": a.status,
            "acknowledged_by": a.acknowledged_by,
            "acknowledged_at": a.acknowledged_at.isoformat() if a.acknowledged_at else None,
            "requires_approval": a.requires_approval,
            "approval_status": a.approval_status,
            "approved_by": a.approved_by,
            "created_at": a.created_at.isoformat(),
        }
        for a in rows
    ]


@router.post("/{alert_id}/acknowledge", response_model=dict)
async def acknowledge_alert(alert_id: int, payload: AlertActionRequest, db: Session = Depends(get_db)):
    alert = db.query(Alert).filter(Alert.id == alert_id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    alert.status = "FALSE_ALARM" if payload.mark_false_alarm else "ACKNOWLEDGED"
    alert.acknowledged_by = payload.actor
    alert.acknowledged_at = datetime.now(timezone.utc)
    db.commit()
    await ws_hub.broadcast({"type": "alert_updated", "alert_id": alert.id, "status": alert.status})
    return {"id": alert.id, "status": alert.status, "acknowledged_by": alert.acknowledged_by}


@router.post("/{alert_id}/approve", response_model=dict)
async def approve_alert(alert_id: int, payload: AlertActionRequest, db: Session = Depends(get_db)):
    alert = db.query(Alert).filter(Alert.id == alert_id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    alert.approval_status = "APPROVED"
    alert.approved_by = payload.actor
    alert.status = "RESOLVED"
    db.commit()
    await ws_hub.broadcast({"type": "alert_approved", "alert_id": alert.id})
    return {"id": alert.id, "approval_status": alert.approval_status, "status": alert.status}
