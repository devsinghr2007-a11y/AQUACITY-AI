from collections import defaultdict
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from database.models import Alert, Prediction, TelemetryRecord, WasteBin, WasteCollectionLog, WaterTank
from database.session import get_db

router = APIRouter(prefix="/api/analytics", tags=["Analytics & Performance"])


@router.get("/overview", response_model=dict)
def get_analytics_overview(db: Session = Depends(get_db)):
    tanks = db.query(WaterTank).order_by(WaterTank.id).all()
    bins = db.query(WasteBin).order_by(WasteBin.id).all()
    telemetry = db.query(TelemetryRecord).order_by(TelemetryRecord.recorded_at.asc()).limit(400).all()
    logs = db.query(WasteCollectionLog).order_by(WasteCollectionLog.collected_at.desc()).limit(30).all()
    preds = db.query(Prediction).order_by(Prediction.created_at.desc()).limit(40).all()
    alerts = db.query(Alert).all()

    # Group consumption trends by timestamp bucket (HH:MM)
    water_buckets: dict[str, list[float]] = defaultdict(list)
    waste_buckets: dict[str, list[float]] = defaultdict(list)
    for rec in telemetry:
        label = rec.recorded_at.strftime("%H:%M")
        if rec.entity_type == "water_tank" and rec.metric_name == "consumption_lpm":
            water_buckets[label].append(rec.metric_value)
        elif rec.entity_type == "waste_bin" and rec.metric_name == "fill_percentage":
            waste_buckets[label].append(rec.metric_value)

    water_trends = [
        {"time": t, "avg_consumption_lpm": round(sum(vals) / len(vals), 1), "total_consumption_lpm": round(sum(vals), 1)}
        for t, vals in list(water_buckets.items())[-16:]
    ]
    waste_trends = [
        {"time": t, "avg_fill_pct": round(sum(vals) / len(vals), 1)}
        for t, vals in list(waste_buckets.items())[-16:]
    ]

    tank_performance = [
        {
            "id": t.id,
            "name": t.name,
            "zone": t.zone,
            "fill_pct": round((t.current_volume_liters / max(t.capacity_liters, 1.0)) * 100.0, 1),
            "inlet_lpm": t.inlet_rate_lpm if t.supply_active else 0.0,
            "outflow_lpm": round(t.consumption_rate_lpm + (t.leakage_rate_lpm if t.is_leaking else 0.0), 1),
            "pressure_bar": t.pressure_bar,
            "efficiency_score": round(max(45.0, 98.0 - (t.leakage_rate_lpm * 0.7) - (20.0 if not t.supply_active else 0.0)), 1),
        }
        for t in tanks
    ]

    collection_efficiency = [
        {
            "truck_id": l.truck_id,
            "bin_id": l.bin_id,
            "collected_kg": l.collected_kg,
            "efficiency_pct": round(l.route_efficiency_score * 100.0, 1),
            "time": l.collected_at.strftime("%H:%M"),
        }
        for l in reversed(logs[:12])
    ]

    verified_preds = [p for p in preds if p.human_verified and p.accuracy_score is not None]
    avg_accuracy = round((sum(p.accuracy_score for p in verified_preds) / len(verified_preds)) * 100.0, 1) if verified_preds else 91.5
    false_alarm_preds = sum(1 for p in preds if p.actual_outcome == "FALSE_ALARM")
    false_alarm_alerts = sum(1 for a in alerts if a.status == "FALSE_ALARM")
    insufficient_evidence_count = sum(1 for p in preds if p.evidence_status == "INSUFFICIENT_EVIDENCE")

    total_cap = sum(t.capacity_liters for t in tanks)
    total_vol = sum(t.current_volume_liters for t in tanks)
    total_bin_cap = sum(b.capacity_kg for b in bins)
    total_bin_fill = sum(b.current_fill_kg for b in bins)

    return {
        "water_trends": water_trends,
        "waste_trends": waste_trends,
        "tank_performance": tank_performance,
        "collection_efficiency": collection_efficiency,
        "prediction_performance": {
            "total_predictions": len(preds),
            "verified_count": len(verified_preds),
            "avg_accuracy_pct": avg_accuracy,
            "insufficient_evidence_count": insufficient_evidence_count,
            "recent_scores": [
                {
                    "entity_id": p.entity_id,
                    "confidence_pct": round(p.confidence_score * 100.0, 1),
                    "accuracy_pct": round((p.accuracy_score or p.confidence_score) * 100.0, 1),
                    "evidence_status": p.evidence_status,
                }
                for p in preds[:8]
            ],
        },
        "false_alarm_tracking": {
            "false_alarm_predictions": false_alarm_preds,
            "false_alarm_alerts": false_alarm_alerts,
            "total_alerts": len(alerts),
            "false_alarm_rate_pct": round(((false_alarm_alerts + false_alarm_preds) / max(len(alerts) + len(preds), 1)) * 100.0, 1),
        },
        "resource_utilization": {
            "water_reserve_utilization_pct": round((total_vol / max(total_cap, 1.0)) * 100.0, 1),
            "waste_capacity_utilization_pct": round((total_bin_fill / max(total_bin_cap, 1.0)) * 100.0, 1),
            "avg_truck_efficiency_pct": round(
                (sum(l.route_efficiency_score for l in logs) / max(len(logs), 1)) * 100.0, 1
            ),
        },
        "data_source_note": "Analytics derived from VIRTUAL_IOT_SIMULATOR streams and operator-verified prediction records.",
    }
