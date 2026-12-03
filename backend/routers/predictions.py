from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from backend.schemas import PredictionVerifyRequest
from database.models import Prediction
from database.session import get_db

router = APIRouter(prefix="/api/predictions", tags=["Trust-Aware Predictions"])


@router.get("", response_model=list[dict])
def list_predictions(limit: int = 30, db: Session = Depends(get_db)):
    rows = db.query(Prediction).order_by(Prediction.created_at.desc()).limit(limit).all()
    return [
        {
            "id": r.id,
            "target_type": r.target_type,
            "entity_id": r.entity_id,
            "summary": r.summary,
            "predicted_value": r.predicted_value,
            "predicted_unit": r.predicted_unit,
            "horizon_hours": r.horizon_hours,
            "confidence_score": r.confidence_score,
            "uncertainty_margin": r.uncertainty_margin,
            "evidence_status": r.evidence_status,
            "data_freshness_label": r.data_freshness_label,
            "data_source": r.data_source,
            "human_verified": r.human_verified,
            "verified_by": r.verified_by,
            "actual_outcome": r.actual_outcome,
            "accuracy_score": r.accuracy_score,
            "created_at": r.created_at.isoformat(),
        }
        for r in rows
    ]


@router.post("/{prediction_id}/verify", response_model=dict)
def verify_prediction(prediction_id: int, payload: PredictionVerifyRequest, db: Session = Depends(get_db)):
    pred = db.query(Prediction).filter(Prediction.id == prediction_id).first()
    if not pred:
        raise HTTPException(status_code=404, detail="Prediction not found")
    pred.human_verified = True
    pred.verified_by = payload.verified_by
    pred.actual_outcome = payload.actual_outcome
    pred.accuracy_score = payload.accuracy_score
    db.commit()
    return {"id": pred.id, "human_verified": True, "accuracy_score": pred.accuracy_score}
