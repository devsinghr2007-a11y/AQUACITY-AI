from datetime import datetime, timezone
import json
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ai_agents.graph import run_aquacity_agents
from backend.schemas import AgentRunRequest, ApprovalDecisionRequest
from backend.ws_hub import ws_hub
from database.models import AgentExecution, ApprovalRequest, TelemetryRecord, WasteBin, WaterTank
from database.session import get_db
from simulation.waste_sim import collect_waste_bin
from simulation.water_sim import apply_tank_action

router = APIRouter(prefix="/api/agents", tags=["Multi-Agent AI & Approvals"])


@router.post("/run", response_model=dict)
async def execute_agents(payload: AgentRunRequest, db: Session = Depends(get_db)):
    # Optional demo hook: if user wants to test Trust-Aware Insufficient Evidence guard,
    # temporarily clear telemetry for one entity before running, or run directly on live state.
    if payload.simulate_insufficient_evidence_for:
        db.query(TelemetryRecord).filter(
            TelemetryRecord.entity_id == payload.simulate_insufficient_evidence_for
        ).delete()
        db.commit()

    result = run_aquacity_agents(db, trigger=payload.trigger)
    await ws_hub.broadcast({"type": "agents_completed", "run_id": result["run_id"], "status": result["status"]})
    return result


@router.get("/executions", response_model=list[dict])
def list_executions(limit: int = 10, db: Session = Depends(get_db)):
    rows = db.query(AgentExecution).order_by(AgentExecution.created_at.desc()).limit(limit).all()
    return [
        {
            "id": r.id,
            "run_id": r.run_id,
            "trigger": r.trigger,
            "status": r.status,
            "data_quality_score": r.data_quality_score,
            "anomalies_detected": r.anomalies_detected,
            "messages": json.loads(r.agent_trace_json),
            "optimization_plan": json.loads(r.recommendations_json),
            "created_at": r.created_at.isoformat(),
        }
        for r in rows
    ]


@router.get("/approvals", response_model=list[dict])
def list_approvals(status: str | None = None, db: Session = Depends(get_db)):
    q = db.query(ApprovalRequest)
    if status:
        q = q.filter(ApprovalRequest.status == status)
    rows = q.order_by(ApprovalRequest.created_at.desc()).limit(30).all()
    return [
        {
            "id": r.id,
            "run_id": r.run_id,
            "action_type": r.action_type,
            "title": r.title,
            "rationale": r.rationale,
            "target_entity_id": r.target_entity_id,
            "proposed_payload": json.loads(r.proposed_payload_json),
            "confidence_score": r.confidence_score,
            "risk_level": r.risk_level,
            "status": r.status,
            "reviewer_note": r.reviewer_note,
            "reviewed_by": r.reviewed_by,
            "reviewed_at": r.reviewed_at.isoformat() if r.reviewed_at else None,
            "created_at": r.created_at.isoformat(),
        }
        for r in rows
    ]


@router.post("/approvals/{approval_id}/decide", response_model=dict)
async def decide_approval(approval_id: int, payload: ApprovalDecisionRequest, db: Session = Depends(get_db)):
    req = db.query(ApprovalRequest).filter(ApprovalRequest.id == approval_id).first()
    if not req:
        raise HTTPException(status_code=404, detail="Approval request not found")

    req.status = payload.decision
    req.reviewed_by = payload.reviewed_by
    req.reviewer_note = payload.reviewer_note
    req.reviewed_at = datetime.now(timezone.utc)

    execution_note = "Rejected by administrator; no simulated control applied."
    if payload.decision == "APPROVED":
        proposed = json.loads(req.proposed_payload_json)
        if req.action_type == "WATER_REDISTRIBUTION":
            target = db.query(WaterTank).filter(WaterTank.id == req.target_entity_id).first()
            donor = db.query(WaterTank).filter(WaterTank.id == proposed.get("from_tank")).first()
            transfer = float(proposed.get("recommended_transfer_lpm", 95.0))
            if target:
                target.supply_active = True
                target.inlet_rate_lpm = round(target.inlet_rate_lpm + transfer, 1)
                target.simulation_mode = "filling"
            if donor:
                donor.consumption_rate_lpm = round(donor.consumption_rate_lpm + transfer * 0.5, 1)
            execution_note = f"Approved & executed water redistribution (+{transfer:.0f} L/min to {req.target_entity_id})."
        elif req.action_type == "VALVE_SHUTOFF":
            tank = db.query(WaterTank).filter(WaterTank.id == req.target_entity_id).first()
            if tank:
                execution_note = apply_tank_action(tank, "restore_supply")
        elif req.action_type == "WASTE_ROUTE_DISPATCH":
            route = proposed.get("route", [])
            collected_ids = []
            for stop in route:
                b = db.query(WasteBin).filter(WasteBin.id == stop["bin_id"]).first()
                if b:
                    collect_waste_bin(db, b, truck_id="TRUCK-EV-AI")
                    collected_ids.append(b.id)
            execution_note = f"Dispatched AI-optimized EV waste route; collected bins: {', '.join(collected_ids)}."

    db.commit()
    await ws_hub.broadcast({"type": "approval_decided", "id": req.id, "decision": req.status, "note": execution_note})
    return {"id": req.id, "status": req.status, "execution_note": execution_note}
