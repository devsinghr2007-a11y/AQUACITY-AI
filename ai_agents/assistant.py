from sqlalchemy.orm import Session
from database.models import Alert, CitizenComplaint, Prediction, WasteBin, WaterTank
from simulation.water_sim import compute_depletion_minutes


def answer_aquacity_question(db: Session, question: str) -> dict:
    """
    AQUA ASSIST grounded strictly in live PostgreSQL/SQLite state.
    Clearly distinguishes VIRTUAL_IOT_SIMULATOR values from VERIFIED_HUMAN_REPORT data
    and never fabricates live sensor readings.
    """
    q = question.lower().strip()
    tanks = db.query(WaterTank).all()
    bins = db.query(WasteBin).all()
    alerts = db.query(Alert).order_by(Alert.created_at.desc()).limit(10).all()
    preds = db.query(Prediction).order_by(Prediction.created_at.desc()).limit(12).all()
    complaints = db.query(CitizenComplaint).order_by(CitizenComplaint.created_at.desc()).limit(10).all()

    tank_stats = [
        {
            "id": t.id,
            "name": t.name,
            "zone": t.zone,
            "pct": round((t.current_volume_liters / max(t.capacity_liters, 1.0)) * 100.0, 1),
            "vol": round(t.current_volume_liters, 0),
            "cap": round(t.capacity_liters, 0),
            "cons_lpm": round(t.consumption_rate_lpm, 1),
            "leaking": t.is_leaking,
            "leak_lpm": t.leakage_rate_lpm,
            "supply_active": t.supply_active,
            "depletion_min": compute_depletion_minutes(t),
        }
        for t in tanks
    ]
    tank_stats_sorted = sorted(tank_stats, key=lambda x: x["pct"])

    bins_sorted = sorted(bins, key=lambda b: b.fill_percentage, reverse=True)
    zone_waste: dict[str, list[float]] = {}
    for b in bins:
        zone_waste.setdefault(b.zone, []).append(b.fill_percentage)
    zone_avgs = {z: round(sum(v) / len(v), 1) for z, v in zone_waste.items()}

    citations = [
        {"source": "VIRTUAL_IOT_SIMULATOR", "label": f"{len(tanks)} SVCE water tanks & {len(bins)} smart bins"},
        {"source": "AI_SIMULATION_FORECAST", "label": f"{len(preds)} recent prediction records"},
    ]

    if "depletion" in q or "run out" in q or "empty" in q or ("soonest" in q and "tank" in q):
        depleting = sorted([t for t in tank_stats if t["depletion_min"] is not None], key=lambda x: x["depletion_min"])
        if not depleting:
            return {
                "answer": "All SVCE water tanks currently have net inflow >= outflow (`Stable`), with zero imminent depletion risk.",
                "confidence": 0.96,
                "citations": citations,
            }
        lines = "\n".join(
            f"- **{t['name']} ({t['id']})**: **{t['depletion_min']:.0f} mins remaining** ({t['pct']}% reserve left)"
            for t in depleting
        )
        return {
            "answer": f"**Water Depletion Intelligence (`VIRTUAL_IOT_SIMULATOR`):**\nSoonest tank to run out is **{depleting[0]['name']}** in **{depleting[0]['depletion_min']:.0f} mins**:\n{lines}",
            "confidence": 0.96,
            "citations": citations,
        }

    if "equity" in q or "evenly" in q or "distribution" in q:
        lines = "\n".join(
            f"- **{t['zone']}** ({t['id']}): **{t['pct']}%** fill ({t['vol']:,.0f} L)"
            for t in tank_stats_sorted
        )
        return {
            "answer": f"**Water Distribution Equity Overview (`VIRTUAL_IOT_SIMULATOR`):**\n{lines}\nUse **Water & Equity** in the dashboard to inspect zone-by-zone Liters/person parity.",
            "confidence": 0.94,
            "citations": citations,
        }

    if "overflow" in q and ("bin" in q or "dustbin" in q or "waste" in q or "soonest" in q):
        ranked = sorted(
            bins,
            key=lambda b: (0.0 if (b.is_overflowing or b.fill_percentage >= 95.0) else (max(0.0, b.capacity_kg - b.current_fill_kg) / max(0.5, b.accumulation_rate_kg_hr))),
        )
        lines = "\n".join(
            f"- **{b.id} ({b.zone})**: {b.fill_percentage:.1f}% — {'OVERFLOWING NOW' if b.is_overflowing else f'{max(0.0, b.capacity_kg - b.current_fill_kg) / max(0.5, b.accumulation_rate_kg_hr):.1f}h to overflow'}"
            for b in ranked[:4]
        )
        return {
            "answer": f"**Waste Overflow Risk Priority Queue (`AI_SIMULATION_FORECAST`):**\n{lines}",
            "confidence": 0.95,
            "citations": citations,
        }

    if "unavailable" in q or "what happens" in q or "offline" in q:
        if not tank_stats_sorted:
            return {"answer": "No tank records available.", "confidence": 0.5, "citations": citations}
        t_big = max(tank_stats, key=lambda t: t["cap"])
        total_cap = sum(t["cap"] for t in tank_stats)
        total_vol = sum(t["vol"] for t in tank_stats)
        rem_cap = max(1.0, total_cap - t_big["cap"])
        rem_vol = max(0.0, total_vol - t_big["vol"])
        return {
            "answer": (
                f"**What-If Analysis (If {t_big['name']} / {t_big['id']} Becomes Unavailable):**\n"
                f"- Campus capacity drops from **{total_cap:,.0f} L** to **{rem_cap:,.0f} L**, losing **{t_big['vol']:,.0f} L** active reserve.\n"
                f"- Remaining campus reserve: **{rem_vol:,.0f} L** ({(rem_vol / rem_cap) * 100:.1f}%).\n"
                f"- **Mitigation:** Open the **What-If Simulator** tab to run full side-by-side comparisons and activate bypass manifold transfers."
            ),
            "confidence": 0.91,
            "citations": citations,
        }

    if "sustainability" in q or "improve" in q and "score" in q:
        leak_cnt = sum(1 for t in tank_stats if t["leaking"])
        over_cnt = sum(1 for b in bins if b.is_overflowing or b.fill_percentage >= 95.0)
        return {
            "answer": (
                f"**How SVCE Can Improve Its Sustainability Score (Live Diagnostic):**\n"
                f"1. **Leakage Prevention:** Currently **{leak_cnt}** tank(s) have suspected leaks — inspecting & sealing recovers lost L/min and raises Leakage Prevention score.\n"
                f"2. **Overflow Elimination:** **{over_cnt}** smart bin(s) are overflowing — dispatching OR-Tools EV routes removes overflow penalties.\n"
                f"3. **Rainwater & Student Participation:** Route monsoon rooftop runoff to `TANK-03` and resolve verified QR student complaints."
            ),
            "confidence": 0.93,
            "citations": citations,
        }

    if "lowest" in q and "tank" in q:
        if not tank_stats_sorted:
            return {"answer": "No tanks found.", "confidence": 0.5, "citations": citations}
        low = tank_stats_sorted[0]
        return {
            "answer": (
                f"According to **VIRTUAL_IOT_SIMULATOR**, **{low['name']} ({low['id']})** in **{low['zone']}** "
                f"currently has the lowest water level at **{low['pct']}%** ({low['vol']:,.0f} / {low['cap']:,.0f} L)."
            ),
            "confidence": 0.97,
            "citations": citations,
        }

    if "reduce" in q or "wastage" in q or "save water" in q or "conserve" in q:
        leaking = [t for t in tank_stats if t["leaking"]]
        leak_total = sum(t["leak_lpm"] for t in leaking)
        top_consumer = max(tank_stats, key=lambda t: t["cons_lpm"]) if tank_stats else None
        answer = (
            f"**SVCE Water Conservation Recommendations (Grounded in VIRTUAL_IOT_SIMULATOR):**\n"
            + (
                f"1. **Repair Active Simulated Leaks:** Sealing {', '.join(t['id'] for t in leaking)} immediately recovers **{leak_total:.1f} L/min** ({leak_total * 60:,.0f} L/hr).\n"
                if leaking
                else "1. **Zero Active Leaks:** All monitored pipelines are currently sealed.\n"
            )
            + (
                f"2. **Peak Zone Demand Balancing:** **{top_consumer['zone']}** ({top_consumer['id']}) draws **{top_consumer['cons_lpm']:.1f} L/min**; shift non-potable garden irrigation to rainwater tank `TANK-03`.\n"
                if top_consumer
                else ""
            )
            + "3. **Human-in-the-Loop Valve Control:** Submit redistribution transfers through `SupervisorAgent` for Administrator Approval."
        )
        return {"answer": answer, "confidence": 0.93, "citations": citations}

    if "highest" in q and ("water" in q or "consumption" in q or "usage" in q):
        if not tank_stats:
            return {"answer": "No simulated tank telemetry available.", "confidence": 0.5, "citations": citations}
        top_cons = max(tank_stats, key=lambda t: t["cons_lpm"])
        lines = "\n".join(
            f"- **{t['zone']}** ({t['id']}): **{t['cons_lpm']} L/min**"
            for t in sorted(tank_stats, key=lambda x: x["cons_lpm"], reverse=True)
        )
        return {
            "answer": (
                f"Based on **VIRTUAL_IOT_SIMULATOR** flow meters, **{top_cons['zone']}** ({top_cons['name']}) "
                f"currently has the highest water consumption at **{top_cons['cons_lpm']} L/min**:\n{lines}"
            ),
            "confidence": 0.95,
            "citations": citations,
        }

    if "leak" in q:
        leaking = [t for t in tank_stats if t["leaking"]]
        if not leaking:
            return {
                "answer": "No tanks currently have an active simulated leakage warning in **VIRTUAL_IOT_SIMULATOR**.",
                "confidence": 0.95,
                "citations": citations,
            }
        lines = "\n".join(
            f"- **{t['name']} ({t['id']})** in {t['zone']}: leaking **{t['leak_lpm']:.1f} L/min** (current reserve {t['pct']}%)"
            for t in leaking
        )
        return {
            "answer": f"Simulated leakage warnings detected by **WaterMonitoringAgent** (`VIRTUAL_IOT_SIMULATOR`):\n{lines}",
            "confidence": 0.96,
            "citations": citations,
        }

    if ("current" in q and "water" in q and "level" in q) or ("water level" in q):
        total_cap = sum(t["cap"] for t in tank_stats)
        total_vol = sum(t["vol"] for t in tank_stats)
        pct = round((total_vol / max(total_cap, 1.0)) * 100.0, 1)
        lines = "\n".join(
            f"- **{t['name']} ({t['id']})**: **{t['pct']}%** ({t['vol']:,.0f} / {t['cap']:,.0f} L)"
            for t in tank_stats
        )
        return {
            "answer": f"**Current Simulated SVCE Water Reserve (`VIRTUAL_IOT_SIMULATOR`):** **{pct}%** ({total_vol:,.0f} / {total_cap:,.0f} L)\n{lines}",
            "confidence": 0.96,
            "citations": citations,
        }

    if "critical" in q or ("tank" in q and ("low" in q or "which" in q or "status" in q)):
        critical = [t for t in tank_stats_sorted if t["pct"] <= 30.0 or t["leaking"] or not t["supply_active"]]
        if not critical:
            lowest = tank_stats_sorted[0] if tank_stats_sorted else None
            answer = (
                f"No water tanks are currently below the 30% critical threshold. "
                f"The lowest simulated tank is {lowest['name']} ({lowest['id']}) at {lowest['pct']}% ({lowest['vol']:,.0f} L)."
                if lowest
                else "No tanks found in the database."
            )
        else:
            lines = [
                f"- **{t['name']} ({t['id']})** in {t['zone']}: **{t['pct']}%** ({t['vol']:,.0f} / {t['cap']:,.0f} L)"
                + (f", leaking {t['leak_lpm']:.1f} L/min" if t["leaking"] else "")
                + (f", est. depletion {t['depletion_min']} min" if t["depletion_min"] is not None else "")
                for t in critical
            ]
            answer = "Based on **VIRTUAL_IOT_SIMULATOR** telemetry, these SVCE tanks need attention:\n" + "\n".join(lines)
        return {"answer": answer, "confidence": 0.94, "citations": citations}

    if "waste" in q or "garbage" in q or "dustbin" in q or "bin" in q or "collection" in q or "area" in q:
        if "route" in q or "optimal" in q:
            priority = [b for b in bins_sorted if b.fill_percentage >= 70.0 or b.is_overflowing] or bins_sorted[:3]
            stops = " -> ".join(f"{b.id} ({b.zone}, {b.fill_percentage:.1f}%)" for b in priority)
            answer = (
                f"Recommended **RouteOptimizationAgent** EV collection route (prioritizing >=70% fill & overflow alerts):\n"
                f"**Recovery Yard -> {stops}**.\n"
                f"Highest-fill bin right now is **{bins_sorted[0].name} ({bins_sorted[0].id})** at **{bins_sorted[0].fill_percentage:.1f}%**."
            )
        else:
            needs_collection = [b for b in bins_sorted if b.fill_percentage >= 75.0 or b.is_overflowing]
            top_zone = max(zone_avgs.items(), key=lambda x: x[1]) if zone_avgs else ("N/A", 0.0)
            lines = "\n".join(
                f"- **{b.name} ({b.id})** [{b.waste_type}]: **{b.fill_percentage:.1f}%** ({b.suggested_priority}, {b.location_label})"
                for b in (needs_collection or bins_sorted[:2])
            )
            answer = (
                f"According to **VIRTUAL_IOT_SIMULATOR** waste sensors, **{top_zone[0]}** averages **{top_zone[1]}%** fill.\n"
                f"**Bins needing collection:**\n{lines}"
            )
        return {"answer": answer, "confidence": 0.93, "citations": citations}

    if "predict" in q or "require" in q or "forecast" in q or "demand" in q:
        total_cons_lpm = sum(t.consumption_rate_lpm for t in tanks)
        total_leak_lpm = sum(t.leakage_rate_lpm for t in tanks if t.is_leaking)
        req_6h = (total_cons_lpm + total_leak_lpm) * 360.0
        total_avail = sum(t.current_volume_liters for t in tanks)
        water_preds = [p for p in preds if p.target_type == "water_shortage"][:4]
        pred_lines = "\n".join(
            f"- **{p.entity_id}** ({p.evidence_status}, conf {p.confidence_score:.0%}): {p.summary}"
            for p in water_preds
        )
        answer = (
            f"**Simulated 6-Hour SVCE Water Requirement:** ~**{req_6h:,.0f} L** "
            f"({total_cons_lpm:.1f} L/min consumption + {total_leak_lpm:.1f} L/min simulated leakage) vs **{total_avail:,.0f} L** currently stored.\n\n"
            f"**Latest PredictionAgent Outputs:**\n{pred_lines or 'Run the Multi-Agent workflow to refresh predictions.'}"
        )
        return {"answer": answer, "confidence": 0.88, "citations": citations}

    if "alert" in q or "latest" in q or "explain" in q:
        active = [a for a in alerts if a.status == "ACTIVE"][:4]
        if not active:
            return {"answer": "There are currently no active alerts recorded in SVCE AquaCity AI.", "confidence": 0.95, "citations": citations}
        lines = "\n".join(
            f"- **[{a.severity}] {a.title}** (`{a.data_source}`, status `{a.status}`): {a.description}"
            for a in active
        )
        return {"answer": f"**Latest SVCE Campus Alerts:**\n{lines}", "confidence": 0.95, "citations": citations}

    if "recommend" in q or "distribution" in q or "plan" in q:
        surplus = [t for t in tank_stats_sorted if t["pct"] >= 58.0 and not t["leaking"]]
        deficit = [t for t in tank_stats_sorted if t["pct"] <= 35.0 or not t["supply_active"]]
        if surplus and deficit:
            donor = surplus[-1]
            targets = ", ".join(f"{d['id']} ({d['pct']}%)" for d in deficit)
            answer = (
                f"**Recommended SVCE Water Distribution Plan (Simulation-Based):**\n"
                f"1. Rebalance **95 L/min** from **{donor['name']} ({donor['id']}, {donor['pct']}%)** to **{targets}**.\n"
                f"2. Repair or isolate active leaks (leaking tanks: {', '.join(t['id'] for t in tank_stats if t['leaking']) or 'None'}).\n"
                f"3. Submit plan in the **Multi-Agent AI** view for Administrator Approval before execution."
            )
        else:
            answer = "All active SVCE tanks are within balanced reserve margins; maintain nominal inlet flow."
        return {"answer": answer, "confidence": 0.90, "citations": citations}

    if "complaint" in q or "citizen" in q:
        verified = sum(1 for c in complaints if c.data_source == "VERIFIED_HUMAN_REPORT")
        answer = (
            f"There are **{len(complaints)}** recent campus reports (**{verified}** admin-verified as `VERIFIED_HUMAN_REPORT`, "
            f"others remain `CITIZEN_REPORT_UNVERIFIED` pending review)."
        )
        citations.append({"source": "CITIZEN_PORTAL", "label": f"{len(complaints)} campus reports"})
        return {"answer": answer, "confidence": 0.91, "citations": citations}

    total_cap = sum(t.capacity_liters for t in tanks)
    total_vol = sum(t.current_volume_liters for t in tanks)
    active_crit = sum(1 for a in alerts if a.status == "ACTIVE" and a.severity == "CRITICAL")
    return {
        "answer": (
            f"**AQUA ASSIST — SVCE Live Summary (`VIRTUAL_IOT_SIMULATOR`):**\n"
            f"- Water Availability: **{total_vol:,.0f} / {total_cap:,.0f} L** ({(total_vol / max(total_cap, 1)) * 100:.1f}%)\n"
            f"- Active Critical Alerts: **{active_crit}**\n"
            f"- Highest Waste Bin: **{bins_sorted[0].id} ({bins_sorted[0].fill_percentage:.1f}%)**\n"
            f"Try asking: *'What is the current simulated water level?'*, *'Which tank has a leakage warning?'*, "
            f"*'Which dustbin needs collection?'*, or *'How can we reduce water wastage?'*"
        ),
        "confidence": 0.92,
        "citations": citations,
    }
