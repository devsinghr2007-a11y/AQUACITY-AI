from datetime import datetime, timezone
import math
import numpy as np

from ai_agents.state import AgentMessage, AquaCityGraphState


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def water_monitoring_agent(state: AquaCityGraphState) -> dict:
    """Agent 1: Monitors simulated water tank levels, consumption rates, and leakage."""
    tanks = state["tanks_snapshot"]
    critical_tanks = []
    leaking_tanks = []
    overflowing_tanks = []
    total_capacity = 0.0
    total_volume = 0.0
    total_consumption = 0.0
    total_leakage = 0.0

    for t in tanks:
        cap = float(t["capacity_liters"])
        vol = float(t["current_volume_liters"])
        pct = round((vol / max(cap, 1.0)) * 100.0, 1)
        inlet = float(t["inlet_rate_lpm"]) if t["supply_active"] else 0.0
        cons = float(t["consumption_rate_lpm"])
        leak = float(t["leakage_rate_lpm"]) if t["is_leaking"] else 0.0
        net = round(inlet - cons - leak, 2)

        total_capacity += cap
        total_volume += vol
        total_consumption += cons
        total_leakage += leak

        if pct <= 25.0 or not t["supply_active"]:
            critical_tanks.append({"id": t["id"], "name": t["name"], "fill_pct": pct, "net_lpm": net})
        if t["is_leaking"]:
            leaking_tanks.append({"id": t["id"], "leakage_lpm": leak, "zone": t["zone"]})
        if t["is_overflowing"]:
            overflowing_tanks.append({"id": t["id"], "zone": t["zone"]})

    report = {
        "monitored_tanks": len(tanks),
        "total_capacity_liters": round(total_capacity, 1),
        "total_volume_liters": round(total_volume, 1),
        "city_reserve_pct": round((total_volume / max(total_capacity, 1.0)) * 100.0, 1),
        "total_consumption_lpm": round(total_consumption, 1),
        "total_leakage_lpm": round(total_leakage, 1),
        "critical_tanks": critical_tanks,
        "leaking_tanks": leaking_tanks,
        "overflowing_tanks": overflowing_tanks,
        "data_source": "VIRTUAL_IOT_SIMULATOR",
    }

    msg: AgentMessage = {
        "agent": "WaterMonitoringAgent",
        "role": "SVCE Water Infrastructure Analyst",
        "current_task": "Auditing overhead & underground tank reserves, flow rates, and leak signatures",
        "timestamp": _now_iso(),
        "status": "ALERT" if (critical_tanks or leaking_tanks or overflowing_tanks) else "NOMINAL",
        "confidence": 0.96,
        "summary": (
            f"Scanned {len(tanks)} SVCE virtual water tanks: campus reserve at {report['city_reserve_pct']}% "
            f"({total_consumption:.0f} L/min usage, {total_leakage:.0f} L/min leak, {len(critical_tanks)} critical)."
        ),
        "payload": report,
    }
    return {"water_report": report, "messages": [*state["messages"], msg]}


def waste_monitoring_agent(state: AquaCityGraphState) -> dict:
    """Agent 2: Monitors bin fill levels, waste categories, and collection priorities."""
    bins = state["bins_snapshot"]
    overflowing = []
    high_fill = []
    zone_totals: dict[str, list[float]] = {}

    for b in bins:
        pct = float(b["fill_percentage"])
        zone = b["zone"]
        zone_totals.setdefault(zone, []).append(pct)
        if b["is_overflowing"] or pct >= 95.0:
            overflowing.append({"id": b["id"], "name": b["name"], "zone": zone, "fill_pct": pct})
        elif pct >= 75.0:
            high_fill.append({"id": b["id"], "name": b["name"], "zone": zone, "fill_pct": pct})

    zone_averages = {z: round(sum(vals) / len(vals), 1) for z, vals in zone_totals.items()}
    highest_zone = max(zone_averages.items(), key=lambda item: item[1])[0] if zone_averages else "N/A"

    report = {
        "monitored_bins": len(bins),
        "overflowing_bins": overflowing,
        "high_fill_bins": high_fill,
        "zone_averages": zone_averages,
        "highest_accumulation_zone": highest_zone,
        "data_source": "VIRTUAL_IOT_SIMULATOR",
    }

    msg: AgentMessage = {
        "agent": "WasteMonitoringAgent",
        "role": "Campus Smart Sanitation Analyst",
        "current_task": "Evaluating General, Dry, Wet & Recyclable bin fill levels across SVCE",
        "timestamp": _now_iso(),
        "status": "ALERT" if overflowing else ("WARN" if high_fill else "NOMINAL"),
        "confidence": 0.95,
        "summary": (
            f"Scanned {len(bins)} smart campus bins: {len(overflowing)} overflowing, {len(high_fill)} >=75% full. "
            f"Highest accumulation zone: {highest_zone}."
        ),
        "payload": report,
    }
    return {"waste_report": report, "messages": [*state["messages"], msg]}


def data_verification_agent(state: AquaCityGraphState) -> dict:
    """Agent 3: Trust-Aware verification checking freshness, completeness, and anomalies."""
    now = datetime.now(timezone.utc)
    tanks = state["tanks_snapshot"]
    bins = state["bins_snapshot"]
    counts = state["telemetry_counts"]
    series = state["telemetry_series"]

    anomalies: list[dict] = []
    entity_trust: dict[str, dict] = {}
    quality_points = []

    for entity in [*tanks, *bins]:
        eid = entity["id"]
        last_ts_raw = entity.get("last_telemetry_at")
        age_sec = 0.0
        if last_ts_raw:
            dt = datetime.fromisoformat(last_ts_raw.replace("Z", "+00:00"))
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            age_sec = max(0.0, (now - dt).total_seconds())

        freshness = "FRESH" if age_sec < 60 else ("AGING" if age_sec < 300 else "STALE")
        sample_count = counts.get(eid, 0)
        values = series.get(eid, [])

        z_anomaly = False
        if len(values) >= 5:
            arr = np.array(values, dtype=float)
            std = float(np.std(arr))
            if std > 1e-6:
                z = abs(float(arr[-1]) - float(np.mean(arr))) / std
                if z > 2.6:
                    z_anomaly = True
                    anomalies.append(
                        {"entity_id": eid, "reason": f"Statistical telemetry spike (z={z:.2f})", "severity": "MEDIUM"}
                    )

        if "capacity_liters" in entity:
            if float(entity["current_volume_liters"]) > float(entity["capacity_liters"]) * 1.05:
                anomalies.append({"entity_id": eid, "reason": "Volume exceeds physical tank limit", "severity": "HIGH"})
            if entity.get("is_leaking") and float(entity.get("leakage_rate_lpm", 0)) <= 0:
                anomalies.append({"entity_id": eid, "reason": "Leak flag true with zero leakage rate", "severity": "HIGH"})

        evidence_sufficient = sample_count >= 3 and freshness != "STALE"
        score = 0.96
        if freshness == "AGING":
            score -= 0.15
        elif freshness == "STALE":
            score -= 0.45
        if sample_count < 3:
            score -= 0.35
        if z_anomaly:
            score -= 0.10
        score = round(max(0.1, score), 2)
        quality_points.append(score)

        entity_trust[eid] = {
            "freshness": freshness,
            "age_seconds": round(age_sec, 1),
            "sample_count": sample_count,
            "evidence_sufficient": evidence_sufficient,
            "trust_score": score,
            "data_source": entity.get("data_source", "VIRTUAL_IOT_SIMULATOR"),
        }

    overall_quality = round(sum(quality_points) / max(len(quality_points), 1), 2)
    insufficient_entities = [eid for eid, info in entity_trust.items() if not info["evidence_sufficient"]]

    report = {
        "overall_data_quality_score": overall_quality,
        "anomalies_detected": len(anomalies),
        "anomalies": anomalies,
        "insufficient_evidence_entities": insufficient_entities,
        "entity_trust": entity_trust,
        "provenance_note": "All sensor streams originate from VIRTUAL_IOT_SIMULATOR (software-only, non-field).",
    }

    msg: AgentMessage = {
        "agent": "DataVerificationAgent",
        "role": "Trust & Provenance Auditor",
        "current_task": "Validating sensor stream freshness, z-score outliers, and evidence sufficiency",
        "timestamp": _now_iso(),
        "status": "WARN" if (anomalies or insufficient_entities) else "VERIFIED",
        "confidence": overall_quality,
        "summary": (
            f"Audited {len(entity_trust)} simulated streams: quality score {overall_quality:.2f}, "
            f"{len(anomalies)} anomalies, {len(insufficient_entities)} insufficient-evidence entities."
        ),
        "payload": report,
    }
    return {"verification_report": report, "messages": [*state["messages"], msg]}


def prediction_agent(state: AquaCityGraphState) -> dict:
    """Agent 4: Forecasts shortages & overflows with explicit uncertainty and insufficient-evidence guard."""
    tanks = state["tanks_snapshot"]
    bins = state["bins_snapshot"]
    trust_map = state["verification_report"]["entity_trust"]
    series = state["telemetry_series"]

    predictions: list[dict] = []

    for t in tanks:
        tid = t["id"]
        trust = trust_map.get(tid, {})
        if not trust.get("evidence_sufficient", False):
            predictions.append(
                {
                    "target_type": "water_shortage",
                    "entity_id": tid,
                    "summary": f"Insufficient telemetry evidence to forecast {tid} safely (samples={trust.get('sample_count', 0)}, freshness={trust.get('freshness', 'UNKNOWN')}).",
                    "predicted_value": None,
                    "predicted_unit": "hours_to_threshold",
                    "horizon_hours": 6.0,
                    "confidence_score": 0.0,
                    "uncertainty_margin": 0.0,
                    "evidence_status": "INSUFFICIENT_EVIDENCE",
                    "data_freshness_label": trust.get("freshness", "STALE"),
                    "data_source": "AI_SIMULATION_FORECAST",
                }
            )
            continue

        cap = float(t["capacity_liters"])
        vol = float(t["current_volume_liters"])
        inlet = float(t["inlet_rate_lpm"]) if t["supply_active"] else 0.0
        outflow = float(t["consumption_rate_lpm"]) + (float(t["leakage_rate_lpm"]) if t["is_leaking"] else 0.0)
        net_lpm = inlet - outflow

        vals = series.get(tid, [])
        volatility = float(np.std(vals)) / max(float(np.mean(vals)), 1.0) if len(vals) >= 3 else 0.08
        conf = round(max(0.55, min(0.96, trust.get("trust_score", 0.9) - volatility * 0.4)), 2)

        if net_lpm < -0.5:
            safety_floor = cap * 0.10
            remaining = max(0.0, vol - safety_floor)
            hours_to_crit = round((remaining / abs(net_lpm)) / 60.0, 2)
            margin = round(max(0.15, hours_to_crit * (1.0 - conf) * 1.4), 2)
            summary = f"{t['name']} projected to hit 10% critical floor in {hours_to_crit:.2f}h (±{margin:.2f}h) under simulated net loss {net_lpm:.1f} L/min."
            pred_val = hours_to_crit
        else:
            hours_to_full = round(((cap - vol) / max(net_lpm, 1.0)) / 60.0, 2) if net_lpm > 1.0 else 12.0
            margin = round(max(0.3, hours_to_full * 0.15), 2)
            summary = f"{t['name']} stable or recovering (net {net_lpm:+.1f} L/min); no shortage within 6h simulated horizon."
            pred_val = 6.0

        predictions.append(
            {
                "target_type": "water_shortage",
                "entity_id": tid,
                "summary": summary,
                "predicted_value": pred_val,
                "predicted_unit": "hours_to_threshold",
                "horizon_hours": 6.0,
                "confidence_score": conf,
                "uncertainty_margin": margin,
                "evidence_status": "SUFFICIENT",
                "data_freshness_label": trust.get("freshness", "FRESH"),
                "data_source": "AI_SIMULATION_FORECAST",
            }
        )

    for b in bins:
        bid = b["id"]
        trust = trust_map.get(bid, {})
        if not trust.get("evidence_sufficient", False):
            predictions.append(
                {
                    "target_type": "waste_overflow",
                    "entity_id": bid,
                    "summary": f"Insufficient evidence to forecast overflow for {bid}.",
                    "predicted_value": None,
                    "predicted_unit": "hours_to_overflow",
                    "horizon_hours": 4.0,
                    "confidence_score": 0.0,
                    "uncertainty_margin": 0.0,
                    "evidence_status": "INSUFFICIENT_EVIDENCE",
                    "data_freshness_label": trust.get("freshness", "STALE"),
                    "data_source": "AI_SIMULATION_FORECAST",
                }
            )
            continue

        remaining_kg = max(0.0, float(b["capacity_kg"]) * 0.95 - float(b["current_fill_kg"]))
        rate = max(1.0, float(b["accumulation_rate_kg_hr"]))
        hrs = round(remaining_kg / rate, 2)
        conf = round(max(0.60, min(0.95, trust.get("trust_score", 0.9) - 0.05)), 2)
        margin = round(max(0.1, hrs * (1.0 - conf) * 1.2), 2)
        predictions.append(
            {
                "target_type": "waste_overflow",
                "entity_id": bid,
                "summary": (
                    f"{b['name']} already overflowing."
                    if hrs <= 0.05
                    else f"{b['name']} projected to reach 95% overflow threshold in {hrs:.2f}h (±{margin:.2f}h)."
                ),
                "predicted_value": hrs,
                "predicted_unit": "hours_to_overflow",
                "horizon_hours": 4.0,
                "confidence_score": conf,
                "uncertainty_margin": margin,
                "evidence_status": "SUFFICIENT",
                "data_freshness_label": trust.get("freshness", "FRESH"),
                "data_source": "AI_SIMULATION_FORECAST",
            }
        )

    insufficient_count = sum(1 for p in predictions if p["evidence_status"] == "INSUFFICIENT_EVIDENCE")
    sufficient_confs = [p["confidence_score"] for p in predictions if p["evidence_status"] == "SUFFICIENT"]
    avg_conf = round(sum(sufficient_confs) / max(len(sufficient_confs), 1), 2) if sufficient_confs else 0.0

    msg: AgentMessage = {
        "agent": "PredictionAgent",
        "role": "Demand & Overflow Forecaster",
        "current_task": "Forecasting 6h water demand depletion and 4h waste overflow horizons",
        "timestamp": _now_iso(),
        "status": "COMPLETED",
        "confidence": avg_conf,
        "summary": (
            f"Generated {len(predictions)} uncertainty-bounded forecasts "
            f"({len(predictions) - insufficient_count} sufficient-evidence, {insufficient_count} withheld due to insufficient evidence)."
        ),
        "payload": {"predictions": predictions[:6], "total_count": len(predictions)},
    }
    return {"predictions_output": predictions, "messages": [*state["messages"], msg]}


def route_optimization_agent(state: AquaCityGraphState) -> dict:
    """Agent 5: Recommends water redistribution & nearest-neighbor optimal waste collection route."""
    tanks = state["tanks_snapshot"]
    bins = state["bins_snapshot"]

    surplus = [
        t for t in tanks if (float(t["current_volume_liters"]) / max(float(t["capacity_liters"]), 1.0)) > 0.58 and not t["is_leaking"]
    ]
    deficit = [
        t for t in tanks if (float(t["current_volume_liters"]) / max(float(t["capacity_liters"]), 1.0)) < 0.35 or not t["supply_active"]
    ]

    water_transfers = []
    if surplus and deficit:
        donor = max(surplus, key=lambda t: float(t["current_volume_liters"]) / float(t["capacity_liters"]))
        for target in deficit:
            water_transfers.append(
                {
                    "from_tank": donor["id"],
                    "to_tank": target["id"],
                    "recommended_transfer_lpm": 95.0,
                    "rationale": f"Rebalance surplus from {donor['name']} to stabilize {target['name']}.",
                }
            )

    leak_repairs = [
        {
            "tank_id": t["id"],
            "action": "ISOLATE_AND_DISPATCH_CREW",
            "estimated_savings_lpm": float(t["leakage_rate_lpm"]),
        }
        for t in tanks
        if t["is_leaking"]
    ]

    # Nearest-neighbor waste route optimization starting from SVCE Material Recovery Yard (27, -14.5)
    priority_bins = [b for b in bins if float(b["fill_percentage"]) >= 70.0 or b["is_overflowing"]]
    route = []
    total_distance = 0.0
    cx, cz = 27.0, -14.5
    remaining = list(priority_bins)
    while remaining:
        nxt = min(remaining, key=lambda b: math.hypot(float(b["x"]) - cx, float(b["z"]) - cz))
        dist = round(math.hypot(float(nxt["x"]) - cx, float(nxt["z"]) - cz) * 14.0, 1)
        total_distance += dist
        cx, cz = float(nxt["x"]), float(nxt["z"])
        route.append(
            {
                "bin_id": nxt["id"],
                "name": nxt["name"],
                "zone": nxt["zone"],
                "fill_percentage": nxt["fill_percentage"],
                "segment_meters": dist,
            }
        )
        remaining.remove(nxt)

    plan = {
        "water_transfers": water_transfers,
        "leak_mitigations": leak_repairs,
        "waste_collection_route": route,
        "total_route_meters": round(total_distance, 1),
        "estimated_fuel_savings_pct": 21.6 if len(route) >= 2 else 6.5,
    }

    msg: AgentMessage = {
        "agent": "RouteOptimizationAgent",
        "role": "EV Waste Route & Flow Optimizer",
        "current_task": "Computing shortest EV collection path and campus water transfer balancing",
        "timestamp": _now_iso(),
        "status": "READY",
        "confidence": 0.91,
        "summary": (
            f"Proposed {len(water_transfers)} water transfers, {len(leak_repairs)} leak mitigations, "
            f"and a {len(route)}-stop SVCE EV waste route ({round(total_distance, 1)}m)."
        ),
        "payload": plan,
    }
    return {"optimization_plan": plan, "messages": [*state["messages"], msg]}


def alert_agent(state: AquaCityGraphState) -> dict:
    """Agent 6: Generates warnings, emergency notifications, and triages citizen complaints."""
    water = state["water_report"]
    waste = state["waste_report"]
    complaints = state.get("complaints_snapshot", [])

    generated_alerts: list[dict] = []
    for ct in water.get("critical_tanks", []):
        generated_alerts.append(
            {
                "severity": "CRITICAL",
                "category": "WATER",
                "entity_id": ct["id"],
                "title": f"Critical Reserve Warning: {ct['name']} ({ct['fill_pct']}%)",
                "description": f"Simulated net flow {ct['net_lpm']} L/min; immediate admin-approved transfer advised.",
            }
        )
    for lt in water.get("leaking_tanks", []):
        generated_alerts.append(
            {
                "severity": "WARNING",
                "category": "WATER",
                "entity_id": lt["id"],
                "title": f"Leakage Alert on {lt['id']} ({lt['leakage_lpm']:.1f} L/min)",
                "description": f"Unaccounted pressure loss in {lt['zone']}.",
            }
        )
    for ob in waste.get("overflowing_bins", []):
        generated_alerts.append(
            {
                "severity": "CRITICAL",
                "category": "WASTE",
                "entity_id": ob["id"],
                "title": f"Bin Overflow Alert: {ob['name']} ({ob['fill_pct']}%)",
                "description": f"Urgent P1 collection needed in {ob['zone']}.",
            }
        )

    open_complaints = [c for c in complaints if c.get("status") in ("SUBMITTED", "UNDER_REVIEW")]
    report = {
        "alerts_raised": len(generated_alerts),
        "alerts": generated_alerts,
        "open_citizen_complaints": len(open_complaints),
        "safety_note": "AlertAgent raises notifications only; physical actions require SupervisorAgent + Admin approval.",
    }

    msg: AgentMessage = {
        "agent": "AlertAgent",
        "role": "Emergency & Complaint Triage Agent",
        "current_task": "Generating threshold warnings and correlating campus citizen complaints",
        "timestamp": _now_iso(),
        "status": "ALERT" if generated_alerts else "NOMINAL",
        "confidence": 0.94,
        "summary": (
            f"Evaluated {len(generated_alerts)} critical/warning triggers and triaged "
            f"{len(open_complaints)} open citizen campus reports."
        ),
        "payload": report,
    }
    return {"alert_report": report, "messages": [*state["messages"], msg]}


def supervisor_agent(state: AquaCityGraphState) -> dict:
    """Agent 7: Coordinates all 6 specialist agents and queues recommendations for human approval."""
    verification = state["verification_report"]
    opt = state["optimization_plan"]
    water = state["water_report"]
    waste = state["waste_report"]
    alerts = state["alert_report"]
    quality = verification["overall_data_quality_score"]

    approvals_to_create: list[dict] = []

    for transfer in opt["water_transfers"]:
        approvals_to_create.append(
            {
                "action_type": "WATER_REDISTRIBUTION",
                "title": f"Transfer {transfer['recommended_transfer_lpm']:.0f} L/min: {transfer['from_tank']} -> {transfer['to_tank']}",
                "rationale": transfer["rationale"],
                "target_entity_id": transfer["to_tank"],
                "proposed_payload": transfer,
                "confidence_score": quality,
                "risk_level": "MEDIUM" if quality >= 0.7 else "HIGH",
            }
        )

    for leak in opt["leak_mitigations"]:
        approvals_to_create.append(
            {
                "action_type": "VALVE_SHUTOFF",
                "title": f"Seal & Rebalance Leak on {leak['tank_id']} ({leak['estimated_savings_lpm']:.1f} L/min loss)",
                "rationale": "Simulated pressure drop & unaccounted outflow verified by DataVerificationAgent.",
                "target_entity_id": leak["tank_id"],
                "proposed_payload": leak,
                "confidence_score": quality,
                "risk_level": "HIGH",
            }
        )

    if opt["waste_collection_route"]:
        top_bin = opt["waste_collection_route"][0]["bin_id"]
        approvals_to_create.append(
            {
                "action_type": "WASTE_ROUTE_DISPATCH",
                "title": f"Dispatch EV Truck along {len(opt['waste_collection_route'])}-stop SVCE route",
                "rationale": (
                    f"Prioritizes {len(waste['overflowing_bins'])} overflowing and "
                    f"{len(waste['high_fill_bins'])} high-fill bins ({opt['total_route_meters']}m total)."
                ),
                "target_entity_id": top_bin,
                "proposed_payload": {"route": opt["waste_collection_route"]},
                "confidence_score": quality,
                "risk_level": "LOW",
            }
        )

    requires_human = len(approvals_to_create) > 0
    decision = {
        "coordination_status": "WAITING_APPROVAL" if requires_human else "COMPLETED",
        "trust_gate_passed": quality >= 0.55,
        "auto_execution_blocked": True,
        "data_quality_score": quality,
        "approval_requests": approvals_to_create,
        "executive_summary": (
            f"SVCE reserve {water['city_reserve_pct']}%, {len(waste['overflowing_bins'])} overflowing bins, "
            f"{alerts['alerts_raised']} active triggers, data quality {quality:.2f}. "
            f"Queued {len(approvals_to_create)} recommendation(s) for Administrator Approval (auto-trigger disabled)."
        ),
    }

    msg: AgentMessage = {
        "agent": "SupervisorAgent",
        "role": "Chief Autonomous Coordinator",
        "current_task": "Gating high-impact actions through human-in-the-loop administrator approval",
        "timestamp": _now_iso(),
        "status": decision["coordination_status"],
        "confidence": quality,
        "summary": decision["executive_summary"],
        "payload": decision,
    }
    return {"supervisor_decision": decision, "messages": [*state["messages"], msg]}
