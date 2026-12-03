from sqlalchemy.orm import Session
from database.models import Alert, CitizenComplaint, Prediction, WasteBin, WaterTank
from simulation.water_sim import compute_depletion_minutes


def answer_aquacity_question(db: Session, question: str) -> dict:
    """
    AquaCity Intelligent Assistant grounded strictly in live PostgreSQL/SQLite state.
    Clearly distinguishes VIRTUAL_IOT_SIMULATOR values from VERIFIED_HUMAN_REPORT data.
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
        {"source": "VIRTUAL_IOT_SIMULATOR", "label": f"{len(tanks)} water tanks & {len(bins)} smart bins"},
        {"source": "AI_SIMULATION_FORECAST", "label": f"{len(preds)} recent prediction records"},
    ]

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
            answer = "Based on **VIRTUAL_IOT_SIMULATOR** telemetry, these tanks need attention:\n" + "\n".join(lines)
        return {"answer": answer, "confidence": 0.94, "citations": citations}

    if "waste" in q or "garbage" in q or "bin" in q or "area" in q:
        if "route" in q or "optimal" in q:
            priority = [b for b in bins_sorted if b.fill_percentage >= 70.0 or b.is_overflowing]
            if not priority:
                priority = bins_sorted[:3]
            stops = " -> ".join(f"{b.id} ({b.zone}, {b.fill_percentage:.1f}%)" for b in priority)
            answer = (
                f"Recommended **OptimizationAgent** collection route (prioritizing >=70% fill & overflow alerts):\n"
                f"**Depot -> {stops}**.\n"
                f"Highest-fill bin right now is **{bins_sorted[0].name} ({bins_sorted[0].id})** at **{bins_sorted[0].fill_percentage:.1f}%**."
            )
        else:
            top_zone = max(zone_avgs.items(), key=lambda x: x[1]) if zone_avgs else ("N/A", 0.0)
            top_bin = bins_sorted[0] if bins_sorted else None
            answer = (
                f"According to **VIRTUAL_IOT_SIMULATOR** waste sensors, **{top_zone[0]}** has the highest average accumulation at **{top_zone[1]}%**.\n"
                + (
                    f"The fullest individual bin is **{top_bin.name} ({top_bin.id})** at **{top_bin.fill_percentage:.1f}%** "
                    f"({top_bin.current_fill_kg:.1f} / {top_bin.capacity_kg:.0f} kg, status: `{top_bin.collection_status}`)."
                    if top_bin
                    else ""
                )
            )
        return {"answer": answer, "confidence": 0.92, "citations": citations}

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
            f"**Simulated 6-Hour City Water Requirement:** ~**{req_6h:,.0f} L** "
            f"({total_cons_lpm:.1f} L/min consumption + {total_leak_lpm:.1f} L/min simulated leakage) vs **{total_avail:,.0f} L** currently stored.\n\n"
            f"**Latest PredictionAgent Outputs:**\n{pred_lines or 'Run the Multi-Agent workflow to refresh predictions.'}"
        )
        return {"answer": answer, "confidence": 0.88, "citations": citations}

    if "alert" in q or "latest" in q or "explain" in q:
        if not alerts:
            return {"answer": "There are currently no alerts recorded in AquaCity AI.", "confidence": 0.95, "citations": citations}
        latest = alerts[0]
        answer = (
            f"**Latest Alert [{latest.severity}] — {latest.title}**\n"
            f"- Status: `{latest.status}` | Source: `{latest.data_source}`\n"
            f"- Details: {latest.description}\n"
            f"- Approval Gate: `{latest.approval_status}`"
        )
        return {"answer": answer, "confidence": 0.95, "citations": citations}

    if "recommend" in q or "distribution" in q or "plan" in q:
        surplus = [t for t in tank_stats_sorted if t["pct"] >= 58.0 and not t["leaking"]]
        deficit = [t for t in tank_stats_sorted if t["pct"] <= 35.0 or not t["supply_active"]]
        if surplus and deficit:
            donor = surplus[-1]
            targets = ", ".join(f"{d['id']} ({d['pct']}%)" for d in deficit)
            answer = (
                f"**Recommended Water Distribution Plan (Simulation-Based):**\n"
                f"1. Rebalance **95 L/min** from **{donor['name']} ({donor['id']}, {donor['pct']}%)** to **{targets}**.\n"
                f"2. Repair or isolate any active leaks (leaking tanks: {', '.join(t['id'] for t in tank_stats if t['leaking']) or 'None'}).\n"
                f"3. Submit plan in the **Multi-Agent AI** view for Administrator Approval before execution."
            )
        else:
            answer = "All active tanks are within balanced reserve margins; maintain nominal inlet flow and monitor consumption peaks."
        return {"answer": answer, "confidence": 0.90, "citations": citations}

    if "complaint" in q or "citizen" in q:
        verified = sum(1 for c in complaints if c.data_source == "VERIFIED_HUMAN_REPORT")
        answer = (
            f"There are **{len(complaints)}** recent citizen reports (**{verified}** admin-verified as `VERIFIED_HUMAN_REPORT`, "
            f"others remain `CITIZEN_REPORT_UNVERIFIED` pending review)."
        )
        citations.append({"source": "CITIZEN_PORTAL", "label": f"{len(complaints)} citizen reports"})
        return {"answer": answer, "confidence": 0.91, "citations": citations}

    # General city status summary
    total_cap = sum(t.capacity_liters for t in tanks)
    total_vol = sum(t.current_volume_liters for t in tanks)
    active_crit = sum(1 for a in alerts if a.status == "ACTIVE" and a.severity == "CRITICAL")
    return {
        "answer": (
            f"**AquaCity Live Summary (Simulated IoT Telemetry):**\n"
            f"- Water Availability: **{total_vol:,.0f} / {total_cap:,.0f} L** ({(total_vol / max(total_cap, 1)) * 100:.1f}%)\n"
            f"- Active Critical Alerts: **{active_crit}**\n"
            f"- Highest Waste Bin: **{bins_sorted[0].id} ({bins_sorted[0].fill_percentage:.1f}%)**\n"
            f"Try asking: *'Which water tank is critical?'*, *'Which area has the highest waste accumulation?'*, "
            f"*'Recommend a water distribution plan'*, or *'Which garbage collection route is optimal?'*"
        ),
        "confidence": 0.91,
        "citations": citations,
    }
