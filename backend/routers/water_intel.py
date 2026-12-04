from datetime import datetime, timezone
import numpy as np
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sklearn.linear_model import Ridge
from sqlalchemy.orm import Session

from backend.services.notification_helpers import ensure_leak_work_notification
from database.models import Alert, TelemetryRecord, WasteBin, WaterTank, WorkNotification
from database.session import get_db

router = APIRouter(prefix="/api", tags=["Water & Scenario Intelligence"])

PIPE_MAP = {
    "TANK-01": {"pipe_id": "PIPE-N01", "section": "Filtration Hub -> North Academic Wing Overhead Tank", "buildings": ["North Academic Wing", "Girls Hostel"]},
    "TANK-02": {"pipe_id": "PIPE-C02", "section": "Filtration Hub -> Main Pyramid Block Rooftop Tank", "buildings": ["Pyramid Clock-Tower", "Auditorium", "Central Library"]},
    "TANK-03": {"pipe_id": "PIPE-E03", "section": "Filtration Hub -> East Solar Wing Rainwater Tank", "buildings": ["East Labs Wing", "Student Cafeteria"]},
    "TANK-04": {"pipe_id": "PIPE-S04", "section": "Filtration Hub -> Courtyard Underground Sump Tank", "buildings": ["Stepped Amphitheatre", "West Gate Plaza"]},
}


class LeakActionRequest(BaseModel):
    action: str = Field(pattern="^(acknowledge|investigate|resolve)$")
    actor: str = "Facilities Admin"
    note: str = ""


class RainwaterRequest(BaseModel):
    rainfall_mm: float = Field(default=38.0, ge=0.0, le=400.0)
    duration_hours: float = Field(default=2.5, ge=0.25, le=72.0)
    roof_area_m2: float = Field(default=5400.0, ge=50.0, le=50000.0)
    runoff_coefficient: float = Field(default=0.82, ge=0.1, le=0.98)
    tank_capacity_liters: float = Field(default=50000.0, ge=1000.0, le=500000.0)


class WhatIfRequest(BaseModel):
    scenario_key: str
    target_tank_id: str = "TANK-02"
    rainfall_drop_pct: float = Field(default=50.0, ge=0.0, le=100.0)
    attendance_increase_pct: float = Field(default=30.0, ge=0.0, le=100.0)
    collection_delay_hours: float = Field(default=12.0, ge=1.0, le=72.0)


class DemandPredictRequest(BaseModel):
    students_count: int = Field(default=3450, ge=100, le=50000)
    expected_attendance_pct: float = Field(default=88.0, ge=10.0, le=100.0)
    rainfall_mm: float = Field(default=12.0, ge=0.0, le=300.0)
    tank_capacity_liters: float = Field(default=170000.0, ge=10000.0, le=2000000.0)
    horizon_hours: int = Field(default=24, ge=6, le=72)


@router.get("/leak-detective/scan", response_model=dict)
def scan_suspected_leaks(db: Session = Depends(get_db)):
    tanks = db.query(WaterTank).order_by(WaterTank.id).all()
    alerts = db.query(Alert).filter(Alert.category == "WATER").order_by(Alert.created_at.desc()).limit(15).all()

    findings = []
    for t in tanks:
        meta = PIPE_MAP.get(t.id, {"pipe_id": f"PIPE-{t.id}", "section": t.zone, "buildings": [t.zone]})
        effective_inlet = t.inlet_rate_lpm if t.supply_active else 0.0
        net_lpm = effective_inlet - t.consumption_rate_lpm - (t.leakage_rate_lpm if t.is_leaking else 0.0)
        fill_pct = round((t.current_volume_liters / max(1.0, t.capacity_liters)) * 100.0, 1)

        # Indirect/simulation anomaly scoring
        pressure_deficit = max(0.0, 3.2 - t.pressure_bar)
        suspected = t.is_leaking or (pressure_deficit > 0.65 and net_lpm < -25.0)
        if t.is_leaking:
            ensure_leak_work_notification(db, t)
        est_loss_lpm = round(t.leakage_rate_lpm if t.is_leaking else (pressure_deficit * 18.0 if suspected else 0.0), 1)
        confidence = 0.89 if t.is_leaking else (0.64 if suspected else 0.12)

        recs = []
        if suspected:
            recs = [
                f"Dispatch physical valve inspection crew to {meta['pipe_id']} ({meta['section']}).",
                "Verify acoustic flow meter before closing isolation valve (software-only suspicion).",
                f"Rebalance backup supply to {', '.join(meta['buildings'])} if pressure drops further.",
            ]
        else:
            recs = ["Maintain routine simulated pressure monitoring."]

        findings.append(
            {
                "tank_id": t.id,
                "tank_name": t.name,
                "zone": t.zone,
                "pipe_id": meta["pipe_id"],
                "pipeline_section": meta["section"],
                "affected_buildings": meta["buildings"],
                "fill_percentage": fill_pct,
                "inlet_lpm": effective_inlet,
                "consumption_lpm": t.consumption_rate_lpm,
                "pressure_bar": t.pressure_bar,
                "suspected_leak": suspected,
                "status_label": "SUSPECTED_LEAKAGE_SIMULATED" if suspected else "NOMINAL_SIMULATED",
                "estimated_loss_lpm": est_loss_lpm,
                "estimated_loss_liters_per_day": round(est_loss_lpm * 1440.0, 0),
                "detection_confidence": confidence,
                "disclaimer": "Suspected leakage inferred from simulated level/pressure drop; requires physical inspection to confirm.",
                "recommendations": recs,
            }
        )

    db.commit()
    return {
        "scanned_at": datetime.now(timezone.utc).isoformat(),
        "data_source": "VIRTUAL_IOT_SIMULATOR",
        "suspected_count": sum(1 for f in findings if f["suspected_leak"]),
        "total_estimated_loss_lpm": round(sum(f["estimated_loss_lpm"] for f in findings), 1),
        "findings": findings,
        "recent_water_alerts": [
            {
                "id": a.id,
                "title": a.title,
                "description": a.description,
                "severity": a.severity,
                "entity_id": a.entity_id,
                "status": a.status,
                "created_at": a.created_at.isoformat(),
            }
            for a in alerts
        ],
    }


@router.post("/leak-detective/alerts/{alert_id}/action", response_model=dict)
def act_on_leak_alert(alert_id: int, payload: LeakActionRequest, db: Session = Depends(get_db)):
    alert = db.query(Alert).filter(Alert.id == alert_id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    if payload.action == "acknowledge":
        alert.status = "ACKNOWLEDGED"
    elif payload.action == "investigate":
        alert.status = "INVESTIGATING"
    elif payload.action == "resolve":
        alert.status = "RESOLVED"
        if alert.entity_id:
            tank = db.query(WaterTank).filter(WaterTank.id == alert.entity_id).first()
            if tank and tank.is_leaking:
                tank.is_leaking = False
                tank.leakage_rate_lpm = 0.0
                tank.simulation_mode = "normal"
            for wn in (
                db.query(WorkNotification)
                .filter(WorkNotification.entity_id == alert.entity_id, WorkNotification.event_type == "WATER_LEAK", WorkNotification.task_status != "COMPLETED")
                .all()
            ):
                wn.task_status = "COMPLETED"
                wn.completed_by = payload.actor
                wn.completed_at = datetime.now(timezone.utc)
    alert.acknowledged_by = payload.actor
    alert.acknowledged_at = datetime.now(timezone.utc)
    db.commit()
    return {"id": alert.id, "status": alert.status, "actor": payload.actor}


@router.post("/rainwater/simulate", response_model=dict)
def simulate_rainwater_harvesting(payload: RainwaterRequest, db: Session = Depends(get_db)):
    """Harvested Water (L) = Rainfall (mm) * Roof Area (m2) * Runoff Coefficient."""
    total_harvested_liters = round(payload.rainfall_mm * payload.roof_area_m2 * payload.runoff_coefficient, 1)
    captured_liters = round(min(payload.tank_capacity_liters, total_harvested_liters), 1)
    overflow_liters = round(max(0.0, total_harvested_liters - payload.tank_capacity_liters), 1)
    tank_fill_pct = round((captured_liters / max(1.0, payload.tank_capacity_liters)) * 100.0, 1)

    tanks = db.query(WaterTank).all()
    daily_campus_demand = sum(t.consumption_rate_lpm for t in tanks) * 1440.0
    demand_offset_pct = round(min(100.0, (captured_liters / max(1.0, daily_campus_demand)) * 100.0), 1)
    estimated_savings_inr = round((captured_liters / 1000.0) * 65.0, 2)  # ~INR 65 per kL municipal tanker equivalent

    hourly_rate_lph = round(total_harvested_liters / max(0.25, payload.duration_hours), 1)
    hourly_series = []
    steps = max(2, min(12, int(round(payload.duration_hours * 2))))
    cum = 0.0
    for i in range(1, steps + 1):
        hrs = round((i / steps) * payload.duration_hours, 2)
        cum = min(payload.tank_capacity_liters, (i / steps) * total_harvested_liters)
        hourly_series.append({"hour": f"{hrs}h", "stored_liters": round(cum, 0), "cumulative_runoff": round((i / steps) * total_harvested_liters, 0)})

    return {
        "formula": "Harvested Water (L) = Rainfall (mm) x Roof Area (m2) x Runoff Coefficient",
        "inputs": payload.model_dump(),
        "total_harvested_liters": total_harvested_liters,
        "captured_storage_liters": captured_liters,
        "overflow_bypass_liters": overflow_liters,
        "storage_fill_pct": tank_fill_pct,
        "hourly_inflow_lph": hourly_rate_lph,
        "daily_campus_demand_liters": round(daily_campus_demand, 0),
        "demand_offset_pct": demand_offset_pct,
        "estimated_savings_inr": estimated_savings_inr,
        "hourly_series": hourly_series,
        "data_source": "SIMULATION_MODEL",
    }


@router.post("/scenarios/run", response_model=dict)
def run_what_if_scenario(payload: WhatIfRequest, db: Session = Depends(get_db)):
    tanks = db.query(WaterTank).all()
    bins = db.query(WasteBin).all()

    base_cap = sum(t.capacity_liters for t in tanks)
    base_avail = sum(t.current_volume_liters for t in tanks)
    base_cons_lpm = sum(t.consumption_rate_lpm for t in tanks)
    base_inlet_lpm = sum(t.inlet_rate_lpm for t in tanks if t.supply_active)
    base_leak_lpm = sum(t.leakage_rate_lpm for t in tanks if t.is_leaking)
    base_avg_bin = sum(b.fill_percentage for b in bins) / max(1, len(bins))
    base_overflow_bins = sum(1 for b in bins if b.is_overflowing or b.fill_percentage >= 95.0)
    base_reserve_pct = round((base_avail / max(1.0, base_cap)) * 100.0, 1)

    sim_cap = base_cap
    sim_avail = base_avail
    sim_cons_lpm = base_cons_lpm
    sim_inlet_lpm = base_inlet_lpm
    sim_leak_lpm = base_leak_lpm
    sim_avg_bin = base_avg_bin
    sim_overflow_bins = base_overflow_bins

    affected_locations = []
    preventive_measures = []
    resource_loss_summary = ""
    scenario_title = payload.scenario_key

    key = payload.scenario_key
    if key == "consumption_up_40":
        scenario_title = "Water Consumption Increases by 40%"
        sim_cons_lpm = base_cons_lpm * 1.4
        sim_avail = max(0.0, base_avail - (sim_cons_lpm - base_cons_lpm) * 180.0)
        affected_locations = [t.zone for t in tanks]
        resource_loss_summary = f"+{(sim_cons_lpm - base_cons_lpm) * 360:,.0f} L extra demand over 6h"
        preventive_measures = [
            "Throttle non-essential landscape irrigation on Amphitheatre lawns.",
            "Transfer surplus from TANK-01 (North Wing) to TANK-02 (Pyramid Block).",
        ]
    elif key == "tank_unavailable":
        target = next((t for t in tanks if t.id == payload.target_tank_id), tanks[0] if tanks else None)
        scenario_title = f"Water Tank Unavailable ({target.id if target else 'TANK-02'})"
        if target:
            sim_cap = max(1.0, base_cap - target.capacity_liters)
            sim_avail = max(0.0, base_avail - target.current_volume_liters)
            sim_inlet_lpm = max(0.0, base_inlet_lpm - (target.inlet_rate_lpm if target.supply_active else 0.0))
            affected_locations = [target.zone, "Connected Academic Wings"]
            resource_loss_summary = f"{target.current_volume_liters:,.0f} L reserve offline ({target.capacity_liters:,.0f} L capacity lost)"
        preventive_measures = [
            "Activate bypass manifold from Filtration Hub to neighboring zone tanks.",
            "Queue SupervisorAgent water redistribution plan for admin approval.",
        ]
    elif key == "pipeline_leak":
        target = next((t for t in tanks if t.id == payload.target_tank_id), tanks[0] if tanks else None)
        scenario_title = f"Major Pipeline Leakage on {target.id if target else 'TANK-02'}"
        extra_leak = 65.0
        sim_leak_lpm = base_leak_lpm + extra_leak
        sim_avail = max(0.0, base_avail - extra_leak * 180.0)
        affected_locations = PIPE_MAP.get(target.id if target else "TANK-02", {}).get("buildings", ["Main Campus"])
        resource_loss_summary = f"{extra_leak * 60:,.0f} L/hr ({extra_leak * 1440:,.0f} L/day) suspected water loss"
        preventive_measures = [
            "Isolate suspected pipeline segment after physical acoustic check.",
            "Dispatch SVCE Plumbing Rapid Response team via Emergency Map.",
        ]
    elif key == "rainfall_decrease":
        scenario_title = f"Rainfall Decreases by {payload.rainfall_drop_pct:.0f}%"
        harvest_loss_l = 5400.0 * 35.0 * 0.82 * (payload.rainfall_drop_pct / 100.0)
        sim_avail = max(0.0, base_avail - harvest_loss_l * 0.35)
        affected_locations = ["East Solar Wing Rainwater Tank (TANK-03)", "Campus Gardens"]
        resource_loss_summary = f"-{harvest_loss_l:,.0f} L rainwater harvesting potential lost per storm event"
        preventive_measures = [
            "Switch courtyard irrigation to treated greywater recycling.",
            "Increase borewell/municipal buffer reserve targets by 15%.",
        ]
    elif key == "bins_full":
        scenario_title = "Multiple Campus Dustbins Reach Capacity"
        sim_avg_bin = min(99.0, base_avg_bin + 32.0)
        sim_overflow_bins = max(base_overflow_bins + 3, min(len(bins), 5))
        affected_locations = [b.location_label for b in bins[:4]]
        resource_loss_summary = f"{sim_overflow_bins} of {len(bins)} bins overflowing; sanitation SLA breach risk"
        preventive_measures = [
            "Run OR-Tools optimizer with 2–3 EV collection vehicles.",
            "Prioritize Wet & Canteen waste hubs (BIN-03, BIN-01) first.",
        ]
    elif key == "collection_delayed":
        scenario_title = f"Waste Collection Delayed by {payload.collection_delay_hours:.0f} Hours"
        added_pct = min(45.0, payload.collection_delay_hours * 3.1)
        sim_avg_bin = min(99.5, base_avg_bin + added_pct)
        sim_overflow_bins = sum(1 for b in bins if (b.fill_percentage + added_pct) >= 95.0)
        affected_locations = [b.zone for b in bins if (b.fill_percentage + added_pct) >= 85.0] or ["Amphitheatre & Canteen"]
        resource_loss_summary = f"Average campus bin fill rises to {sim_avg_bin:.1f}% ({sim_overflow_bins} overflows)"
        preventive_measures = [
            "Deploy backup EV collection cart to high-traffic cafeteria & portico bins.",
            "Direct dry/recyclable streams to East Material Recovery Yard.",
        ]
    elif key == "attendance_increase":
        scenario_title = f"Student Attendance Increases by {payload.attendance_increase_pct:.0f}%"
        factor = 1.0 + (payload.attendance_increase_pct / 100.0) * 0.85
        sim_cons_lpm = base_cons_lpm * factor
        sim_avail = max(0.0, base_avail - (sim_cons_lpm - base_cons_lpm) * 180.0)
        sim_avg_bin = min(98.0, base_avg_bin + payload.attendance_increase_pct * 0.45)
        sim_overflow_bins = sum(1 for b in bins if (b.fill_percentage + payload.attendance_increase_pct * 0.45) >= 95.0)
        affected_locations = ["Main Pyramid Block", "North Academic Wing", "Student Cafeteria", "Hostels"]
        resource_loss_summary = f"+{(sim_cons_lpm - base_cons_lpm):.1f} L/min water load & +{payload.attendance_increase_pct * 0.45:.1f}% bin fill"
        preventive_measures = [
            "Pre-fill overhead tanks TANK-01 & TANK-02 ahead of peak campus hours.",
            "Schedule mid-day EV waste sweep around Cafeteria and Amphitheatre.",
        ]
    elif key == "supply_interrupted":
        scenario_title = "Campus Main Water Supply Interrupted"
        sim_inlet_lpm = 0.0
        sim_avail = max(0.0, base_avail - (base_cons_lpm + base_leak_lpm) * 120.0)
        affected_locations = [t.zone for t in tanks]
        resource_loss_summary = f"0 L/min inflow; total reserve drops at {(base_cons_lpm + base_leak_lpm):.1f} L/min"
        preventive_measures = [
            "Switch to emergency reserve ration mode across Hostels & Academic wings.",
            "Prioritize Courtyard Underground Sump (TANK-04) & rainwater reserves.",
        ]
    else:
        raise HTTPException(status_code=400, detail=f"Unknown scenario_key: {payload.scenario_key}")

    def _depletion_hrs(avail: float, inlet: float, cons: float, leak: float) -> float | None:
        net = inlet - cons - leak
        if net >= -0.5:
            return None
        return round(avail / (abs(net) * 60.0), 2)

    base_dep_h = _depletion_hrs(base_avail, base_inlet_lpm, base_cons_lpm, base_leak_lpm)
    sim_dep_h = _depletion_hrs(sim_avail, sim_inlet_lpm, sim_cons_lpm, sim_leak_lpm)
    sim_reserve_pct = round((sim_avail / max(1.0, sim_cap)) * 100.0, 1)

    return {
        "scenario_key": key,
        "scenario_title": scenario_title,
        "data_source": "WHAT_IF_SIMULATION_ENGINE",
        "baseline": {
            "water_capacity_liters": round(base_cap, 0),
            "water_available_liters": round(base_avail, 0),
            "reserve_pct": base_reserve_pct,
            "consumption_lpm": round(base_cons_lpm, 1),
            "inlet_lpm": round(base_inlet_lpm, 1),
            "leakage_lpm": round(base_leak_lpm, 1),
            "est_depletion_hours": base_dep_h,
            "avg_bin_fill_pct": round(base_avg_bin, 1),
            "overflowing_bins": base_overflow_bins,
        },
        "simulated": {
            "water_capacity_liters": round(sim_cap, 0),
            "water_available_liters": round(sim_avail, 0),
            "reserve_pct": sim_reserve_pct,
            "consumption_lpm": round(sim_cons_lpm, 1),
            "inlet_lpm": round(sim_inlet_lpm, 1),
            "leakage_lpm": round(sim_leak_lpm, 1),
            "est_depletion_hours": sim_dep_h,
            "avg_bin_fill_pct": round(sim_avg_bin, 1),
            "overflowing_bins": sim_overflow_bins,
        },
        "affected_locations": affected_locations,
        "estimated_resource_loss": resource_loss_summary,
        "preventive_measures": preventive_measures,
    }


@router.post("/demand/predict", response_model=dict)
def predict_campus_water_demand(payload: DemandPredictRequest, db: Session = Depends(get_db)):
    """Scikit-learn Ridge regression forecast trained on historical telemetry + baseline synthetic profile."""
    tanks = db.query(WaterTank).all()
    hist_recs = (
        db.query(TelemetryRecord)
        .filter(TelemetryRecord.entity_type == "water_tank", TelemetryRecord.metric_name == "consumption_lpm")
        .order_by(TelemetryRecord.recorded_at.asc())
        .limit(120)
        .all()
    )

    # Build training matrix [hour_sin, hour_cos, attendance_ratio, rainfall_norm] -> campus_consumption_lpm
    base_lpm = sum(t.consumption_rate_lpm for t in tanks) or 433.0
    X_train = []
    y_train = []

    used_synthetic_aug = len(hist_recs) < 24
    # Add historical hourly aggregates if present
    for idx, rec in enumerate(hist_recs):
        hr = rec.recorded_at.hour
        X_train.append([np.sin(2 * np.pi * hr / 24.0), np.cos(2 * np.pi * hr / 24.0), 0.85, 0.1])
        y_train.append(float(rec.metric_value) * max(1, len(tanks)))

    # Augment with transparent diurnal engineering baseline so model learns attendance & rainfall sensitivity
    for hr in range(24):
        diurnal = 1.0 + 0.30 * np.sin((hr - 7) * np.pi / 12.0)
        for att in (0.65, 0.85, 1.0):
            for rain in (0.0, 25.0):
                y_val = base_lpm * diurnal * (0.55 + 0.50 * att) - rain * 0.45
                X_train.append([np.sin(2 * np.pi * hr / 24.0), np.cos(2 * np.pi * hr / 24.0), att, rain / 100.0])
                y_train.append(max(120.0, y_val))

    model = Ridge(alpha=1.0)
    model.fit(np.array(X_train), np.array(y_train))

    att_ratio = payload.expected_attendance_pct / 100.0
    student_scale = payload.students_count / 3450.0
    rain_norm = payload.rainfall_mm / 100.0
    current_vol = sum(t.current_volume_liters for t in tanks)
    now_hr = datetime.now(timezone.utc).hour

    forecast_series = []
    total_predicted_liters = 0.0
    running_reserve = min(payload.tank_capacity_liters, current_vol)
    inlet_lpm = sum(t.inlet_rate_lpm for t in tanks if t.supply_active)
    shortage_hour = None

    for h_step in range(1, payload.horizon_hours + 1):
        hr = (now_hr + h_step) % 24
        feat = np.array([[np.sin(2 * np.pi * hr / 24.0), np.cos(2 * np.pi * hr / 24.0), att_ratio, rain_norm]])
        pred_lpm = float(model.predict(feat)[0]) * student_scale
        pred_lpm = max(90.0, round(pred_lpm, 1))
        hourly_liters = round(pred_lpm * 60.0, 0)
        total_predicted_liters += hourly_liters

        running_reserve = max(0.0, min(payload.tank_capacity_liters, running_reserve + (inlet_lpm - pred_lpm) * 60.0))
        if shortage_hour is None and running_reserve <= payload.tank_capacity_liters * 0.15:
            shortage_hour = h_step

        uncertainty_lpm = round(pred_lpm * (0.09 if not used_synthetic_aug else 0.14), 1)
        forecast_series.append(
            {
                "hour_offset": f"+{h_step}h",
                "predicted_lpm": pred_lpm,
                "lower_lpm": round(max(40.0, pred_lpm - uncertainty_lpm), 1),
                "upper_lpm": round(pred_lpm + uncertainty_lpm, 1),
                "projected_reserve_liters": round(running_reserve, 0),
            }
        )

    avg_lpm = round(total_predicted_liters / (payload.horizon_hours * 60.0), 1)
    confidence = 0.87 if len(hist_recs) >= 24 else 0.76
    refill_needed = max(0.0, round(total_predicted_liters - current_vol, 0))

    return {
        "model_used": "Scikit-learn Ridge Regression (Diurnal + Attendance + Rainfall)",
        "historical_samples_count": len(hist_recs),
        "augmented_with_synthetic_baseline": used_synthetic_aug,
        "confidence_score": confidence,
        "uncertainty_pct": 9.0 if not used_synthetic_aug else 14.0,
        "estimated_total_demand_liters": round(total_predicted_liters, 0),
        "avg_demand_lpm": avg_lpm,
        "current_stored_liters": round(current_vol, 0),
        "recommended_refill_liters": refill_needed,
        "shortage_risk_hour": shortage_hour,
        "assumptions": [
            f"SVCE baseline enrollment scaled to {payload.students_count} students at {payload.expected_attendance_pct:.0f}% attendance.",
            f"Rainfall credit of {payload.rainfall_mm:.1f} mm lowers outdoor irrigation draw.",
            "Predictions carry explicit ±uncertainty bounds and combine historical records with baseline curves when sparse.",
        ],
        "forecast_series": forecast_series,
        "data_source": "AI_SIMULATION_FORECAST",
    }


def _format_minutes_label(minutes: float | None) -> str:
    if minutes is None:
        return "Stable (Net Inflow >= Outflow)"
    if minutes <= 0:
        return "0 mins (Depleted)"
    hrs = int(minutes // 60)
    mins = int(round(minutes % 60))
    if hrs >= 24:
        days = hrs // 24
        rem_h = hrs % 24
        return f"{days}d {rem_h}h remaining"
    if hrs > 0:
        return f"{hrs}h {mins}m remaining"
    return f"{mins} mins remaining"


@router.get("/water/depletion-intelligence", response_model=dict)
def get_water_depletion_intelligence(db: Session = Depends(get_db)):
    """Requirement #4: Estimate remaining runtime before each SVCE water tank or sump runs out."""
    tanks = db.query(WaterTank).order_by(WaterTank.id).all()
    items = []
    for t in tanks:
        effective_inlet = t.inlet_rate_lpm if t.supply_active else 0.0
        leak_lpm = t.leakage_rate_lpm if t.is_leaking else 0.0
        net_lpm = effective_inlet - t.consumption_rate_lpm - leak_lpm
        fill_pct = round((t.current_volume_liters / max(1.0, t.capacity_liters)) * 100.0, 1)

        if net_lpm < -0.05:
            mins_left = round(max(0.0, t.current_volume_liters / abs(net_lpm)), 1)
            urgency = "CRITICAL" if mins_left <= 120 else ("HIGH" if mins_left <= 360 else "MODERATE")
            drawdown_lph = round(abs(net_lpm) * 60.0, 0)
        else:
            mins_left = None
            urgency = "STABLE"
            drawdown_lph = 0.0

        items.append(
            {
                "tank_id": t.id,
                "name": t.name,
                "zone": t.zone,
                "fill_percentage": fill_pct,
                "current_volume_liters": round(t.current_volume_liters, 0),
                "capacity_liters": round(t.capacity_liters, 0),
                "net_flow_lpm": round(net_lpm, 1),
                "drawdown_liters_per_hour": drawdown_lph,
                "minutes_remaining": mins_left,
                "time_remaining_label": _format_minutes_label(mins_left),
                "urgency": urgency,
                "supply_active": t.supply_active,
                "auto_shutoff_triggered": bool(getattr(t, "auto_shutoff_triggered", False)),
                "is_leaking": t.is_leaking,
            }
        )

    critical_soonest = min((i["minutes_remaining"] for i in items if i["minutes_remaining"] is not None), default=None)
    return {
        "data_source": "VIRTUAL_IOT_SIMULATOR",
        "soonest_empty_minutes": critical_soonest,
        "soonest_empty_label": _format_minutes_label(critical_soonest),
        "depleting_tanks_count": sum(1 for i in items if i["minutes_remaining"] is not None),
        "tanks": items,
    }


@router.get("/water/equity-monitor", response_model=dict)
def get_water_distribution_equity(db: Session = Depends(get_db)):
    """Requirement #7: Measure how evenly water is distributed across SVCE community zones."""
    zone_pop_map = {
        "North Academic Block": 1150,
        "Main Pyramid & Auditorium Block": 980,
        "East Labs & Canteen Zone": 760,
        "Amphitheatre & Central Courtyard": 560,
    }
    tanks = db.query(WaterTank).order_by(WaterTank.id).all()
    total_vol = sum(t.current_volume_liters for t in tanks)
    total_cap = sum(t.capacity_liters for t in tanks)
    total_pop = sum(zone_pop_map.get(t.zone, 800) for t in tanks) or 1
    campus_avg_lpc = total_vol / total_pop
    campus_avg_fill = (total_vol / max(1.0, total_cap)) * 100.0

    zones = []
    ratios = []
    for t in tanks:
        pop = zone_pop_map.get(t.zone, 800)
        lpc = round(t.current_volume_liters / pop, 2)
        fill_pct = round((t.current_volume_liters / max(1.0, t.capacity_liters)) * 100.0, 1)
        dev_pct = round(((lpc - campus_avg_lpc) / max(0.01, campus_avg_lpc)) * 100.0, 1)
        ratios.append(fill_pct)

        if fill_pct < 32.0 or dev_pct < -28.0:
            equity_status = "UNDERSERVED"
        elif dev_pct > 25.0 or fill_pct > 78.0:
            equity_status = "SURPLUS"
        else:
            equity_status = "BALANCED"

        zones.append(
            {
                "zone": t.zone,
                "tank_id": t.id,
                "tank_name": t.name,
                "population_served": pop,
                "available_liters": round(t.current_volume_liters, 0),
                "fill_percentage": fill_pct,
                "liters_per_capita": lpc,
                "pressure_bar": t.pressure_bar,
                "deviation_from_campus_avg_pct": dev_pct,
                "equity_status": equity_status,
            }
        )

    spread_std = float(np.std(ratios)) if ratios else 0.0
    equity_score = round(max(12.0, min(99.0, 100.0 - spread_std * 1.45)), 1)
    underserved = [z for z in zones if z["equity_status"] == "UNDERSERVED"]
    surplus = [z for z in zones if z["equity_status"] == "SURPLUS"]
    rebalance_advice = (
        f"Transfer +45 L/min from {surplus[0]['zone']} ({surplus[0]['fill_percentage']}%) to underserved {underserved[0]['zone']} ({underserved[0]['fill_percentage']}%)."
        if underserved and surplus
        else "Distribution spread across SVCE zones is within acceptable balance thresholds."
    )

    return {
        "data_source": "VIRTUAL_IOT_SIMULATOR",
        "equity_score": equity_score,
        "campus_avg_fill_pct": round(campus_avg_fill, 1),
        "campus_avg_liters_per_person": round(campus_avg_lpc, 2),
        "spread_std_pct": round(spread_std, 1),
        "underserved_count": len(underserved),
        "rebalance_recommendation": rebalance_advice,
        "zones": zones,
    }
