from datetime import datetime, timezone
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from backend.schemas import TelemetryIngestRequest
from backend.ws_hub import ws_hub
from database.models import TelemetryRecord
from database.session import get_db

router = APIRouter(prefix="/api/telemetry", tags=["Virtual IoT Telemetry"])


@router.get("", response_model=list[dict])
def list_telemetry(entity_id: str | None = None, limit: int = 60, db: Session = Depends(get_db)):
    q = db.query(TelemetryRecord)
    if entity_id:
        q = q.filter(TelemetryRecord.entity_id == entity_id)
    rows = q.order_by(TelemetryRecord.recorded_at.desc()).limit(limit).all()
    now = datetime.now(timezone.utc)
    result = []
    for r in rows:
        rec_ts = r.recorded_at
        if rec_ts.tzinfo is None:
            rec_ts = rec_ts.replace(tzinfo=timezone.utc)
        age = round(max(0.0, (now - rec_ts).total_seconds()), 1)
        result.append(
            {
                "id": r.id,
                "entity_type": r.entity_type,
                "entity_id": r.entity_id,
                "metric_name": r.metric_name,
                "metric_value": r.metric_value,
                "unit": r.unit,
                "data_source": r.data_source,
                "is_verified": r.is_verified,
                "freshness_seconds": age,
                "anomaly_flag": r.anomaly_flag,
                "recorded_at": rec_ts.isoformat(),
            }
        )
    return result


@router.post("", response_model=dict)
async def ingest_telemetry(payload: TelemetryIngestRequest, db: Session = Depends(get_db)):
    now = datetime.now(timezone.utc)
    rec = TelemetryRecord(
        entity_type=payload.entity_type,
        entity_id=payload.entity_id,
        metric_name=payload.metric_name,
        metric_value=payload.metric_value,
        unit=payload.unit,
        data_source=payload.data_source,
        is_verified=(payload.data_source == "VERIFIED_HUMAN_AUDIT"),
        freshness_seconds=0.0,
        anomaly_flag=False,
        recorded_at=now,
    )
    db.add(rec)
    db.commit()
    db.refresh(rec)
    await ws_hub.broadcast({"type": "telemetry_ingested", "entity_id": rec.entity_id, "metric": rec.metric_name})
    return {"id": rec.id, "status": "ingested", "data_source": rec.data_source, "recorded_at": now.isoformat()}
