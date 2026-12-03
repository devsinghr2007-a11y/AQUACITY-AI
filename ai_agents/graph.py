import json
import uuid
from sqlalchemy.orm import Session
from langgraph.graph import END, START, StateGraph

from ai_agents.nodes import (
    alert_agent,
    data_verification_agent,
    prediction_agent,
    route_optimization_agent,
    supervisor_agent,
    waste_monitoring_agent,
    water_monitoring_agent,
)
from ai_agents.state import AquaCityGraphState
from database.models import (
    AgentExecution,
    Alert,
    ApprovalRequest,
    CitizenComplaint,
    Prediction,
    TelemetryRecord,
    WasteBin,
    WaterTank,
)


def _build_graph():
    builder = StateGraph(AquaCityGraphState)
    builder.add_node("water_monitoring", water_monitoring_agent)
    builder.add_node("waste_monitoring", waste_monitoring_agent)
    builder.add_node("data_verification", data_verification_agent)
    builder.add_node("prediction", prediction_agent)
    builder.add_node("route_optimization", route_optimization_agent)
    builder.add_node("alert_agent", alert_agent)
    builder.add_node("supervisor", supervisor_agent)

    builder.add_edge(START, "water_monitoring")
    builder.add_edge("water_monitoring", "waste_monitoring")
    builder.add_edge("waste_monitoring", "data_verification")
    builder.add_edge("data_verification", "prediction")
    builder.add_edge("prediction", "route_optimization")
    builder.add_edge("route_optimization", "alert_agent")
    builder.add_edge("alert_agent", "supervisor")
    builder.add_edge("supervisor", END)
    return builder.compile()


AQUACITY_GRAPH = _build_graph()


def run_aquacity_agents(db: Session, trigger: str = "manual_command") -> dict:
    """Execute the 7-agent LangGraph workflow against live PostgreSQL/SQLite state."""
    run_id = f"RUN-{uuid.uuid4().hex[:8].upper()}"
    tanks = db.query(WaterTank).all()
    bins = db.query(WasteBin).all()
    complaints = db.query(CitizenComplaint).order_by(CitizenComplaint.created_at.desc()).limit(20).all()

    tanks_snapshot = [
        {
            "id": t.id,
            "name": t.name,
            "zone": t.zone,
            "x": t.x,
            "z": t.z,
            "capacity_liters": t.capacity_liters,
            "current_volume_liters": t.current_volume_liters,
            "inlet_rate_lpm": t.inlet_rate_lpm,
            "consumption_rate_lpm": t.consumption_rate_lpm,
            "leakage_rate_lpm": t.leakage_rate_lpm,
            "supply_active": t.supply_active,
            "is_leaking": t.is_leaking,
            "is_overflowing": t.is_overflowing,
            "data_source": t.data_source,
            "last_telemetry_at": t.last_telemetry_at.isoformat() if t.last_telemetry_at else None,
        }
        for t in tanks
    ]

    bins_snapshot = [
        {
            "id": b.id,
            "name": b.name,
            "zone": b.zone,
            "x": b.x,
            "z": b.z,
            "capacity_kg": b.capacity_kg,
            "current_fill_kg": b.current_fill_kg,
            "fill_percentage": b.fill_percentage,
            "accumulation_rate_kg_hr": b.accumulation_rate_kg_hr,
            "is_overflowing": b.is_overflowing,
            "collection_status": b.collection_status,
            "waste_type": b.waste_type,
            "data_source": b.data_source,
            "last_telemetry_at": b.last_telemetry_at.isoformat() if b.last_telemetry_at else None,
        }
        for b in bins
    ]

    complaints_snapshot = [
        {
            "id": c.id,
            "tracking_code": c.tracking_code,
            "category": c.category,
            "zone": c.zone,
            "priority": c.priority,
            "status": c.status,
        }
        for c in complaints
    ]

    telemetry_counts: dict[str, int] = {}
    telemetry_series: dict[str, list[float]] = {}
    for entity in [*tanks_snapshot, *bins_snapshot]:
        eid = entity["id"]
        recs = (
            db.query(TelemetryRecord)
            .filter(TelemetryRecord.entity_id == eid)
            .order_by(TelemetryRecord.recorded_at.desc())
            .limit(20)
            .all()
        )
        telemetry_counts[eid] = len(recs)
        telemetry_series[eid] = [r.metric_value for r in reversed(recs)]

    initial_state: AquaCityGraphState = {
        "run_id": run_id,
        "trigger": trigger,
        "tanks_snapshot": tanks_snapshot,
        "bins_snapshot": bins_snapshot,
        "complaints_snapshot": complaints_snapshot,
        "telemetry_counts": telemetry_counts,
        "telemetry_series": telemetry_series,
        "water_report": {},
        "waste_report": {},
        "verification_report": {},
        "predictions_output": [],
        "optimization_plan": {},
        "alert_report": {},
        "supervisor_decision": {},
        "messages": [],
    }

    final_state = AQUACITY_GRAPH.invoke(initial_state)

    for pred in final_state["predictions_output"]:
        db.add(Prediction(**pred))

    # Persist AlertAgent alerts without duplicating active alerts for the same entity
    for a in final_state["alert_report"].get("alerts", []):
        existing_alert = (
            db.query(Alert)
            .filter(Alert.entity_id == a["entity_id"], Alert.category == a["category"], Alert.status == "ACTIVE")
            .first()
        )
        if not existing_alert:
            db.add(
                Alert(
                    title=a["title"],
                    description=a["description"],
                    severity=a["severity"],
                    category=a["category"],
                    entity_id=a["entity_id"],
                    data_source="VIRTUAL_IOT_SIMULATOR",
                    status="ACTIVE",
                    requires_approval=(a["category"] == "WATER"),
                    approval_status="PENDING" if a["category"] == "WATER" else "NOT_REQUIRED",
                )
            )

    created_approvals = []
    for req in final_state["supervisor_decision"]["approval_requests"]:
        existing = (
            db.query(ApprovalRequest)
            .filter(
                ApprovalRequest.target_entity_id == req["target_entity_id"],
                ApprovalRequest.action_type == req["action_type"],
                ApprovalRequest.status == "PENDING",
            )
            .first()
        )
        if not existing:
            item = ApprovalRequest(
                run_id=run_id,
                action_type=req["action_type"],
                title=req["title"],
                rationale=req["rationale"],
                target_entity_id=req["target_entity_id"],
                proposed_payload_json=json.dumps(req["proposed_payload"]),
                confidence_score=req["confidence_score"],
                risk_level=req["risk_level"],
                status="PENDING",
            )
            db.add(item)
            created_approvals.append(req["title"])

    exec_record = AgentExecution(
        run_id=run_id,
        trigger=trigger,
        status=final_state["supervisor_decision"]["coordination_status"],
        agent_trace_json=json.dumps(final_state["messages"]),
        data_quality_score=final_state["verification_report"]["overall_data_quality_score"],
        anomalies_detected=final_state["verification_report"]["anomalies_detected"],
        recommendations_json=json.dumps(final_state["optimization_plan"]),
    )
    db.add(exec_record)
    db.commit()

    return {
        "run_id": run_id,
        "status": exec_record.status,
        "data_quality_score": exec_record.data_quality_score,
        "anomalies_detected": exec_record.anomalies_detected,
        "messages": final_state["messages"],
        "optimization_plan": final_state["optimization_plan"],
        "predictions": final_state["predictions_output"],
        "created_approvals": created_approvals,
    }
