import json
import math
from datetime import datetime, timedelta, timezone
from pathlib import Path

from sqlalchemy.orm import Session

from database.models import (
    Alert,
    CitizenComplaint,
    Prediction,
    TelemetryRecord,
    WasteBin,
    WasteCollectionLog,
    WaterTank,
)

DATASETS_DIR = Path(__file__).resolve().parent.parent / "datasets"


def seed_database(db: Session, force: bool = False) -> dict:
    """Populate initial realistic simulated datasets if empty or when forced."""
    existing_tanks = db.query(WaterTank).count()
    if existing_tanks > 0 and not force:
        return {"seeded": False, "reason": "Database already populated"}

    if force:
        db.query(TelemetryRecord).delete()
        db.query(WasteCollectionLog).delete()
        db.query(Alert).delete()
        db.query(Prediction).delete()
        db.query(CitizenComplaint).delete()
        db.query(WasteBin).delete()
        db.query(WaterTank).delete()
        db.commit()

    now = datetime.now(timezone.utc)

    tanks_data = json.loads((DATASETS_DIR / "sample_tanks.json").read_text(encoding="utf-8"))
    for t in tanks_data:
        db.add(
            WaterTank(
                **t,
                data_source="VIRTUAL_IOT_SIMULATOR",
                last_telemetry_at=now,
                updated_at=now,
            )
        )

    bins_data = json.loads((DATASETS_DIR / "sample_waste_bins.json").read_text(encoding="utf-8"))
    for b in bins_data:
        db.add(
            WasteBin(
                **b,
                data_source="VIRTUAL_IOT_SIMULATOR",
                last_collected_at=now - timedelta(hours=8),
                last_telemetry_at=now,
            )
        )

    db.flush()

    # Generate 24 hours of hourly synthetic history for analytics and prediction models
    for hour_offset in range(24, 0, -1):
        ts = now - timedelta(hours=hour_offset)
        diurnal = 1.0 + 0.28 * math.sin((24 - hour_offset) * math.pi / 12.0)
        for idx, t in enumerate(tanks_data):
            cons = round(t["consumption_rate_lpm"] * diurnal * (0.94 + 0.06 * ((idx + hour_offset) % 3)), 2)
            ratio = 0.65 + 0.15 * math.cos(hour_offset * 0.25 + idx)
            vol = round(min(t["capacity_liters"], max(t["capacity_liters"] * 0.12, t["capacity_liters"] * ratio)), 1)
            db.add(
                TelemetryRecord(
                    entity_type="water_tank",
                    entity_id=t["id"],
                    metric_name="consumption_lpm",
                    metric_value=cons,
                    unit="L/min",
                    data_source="VIRTUAL_IOT_SIMULATOR",
                    is_verified=False,
                    freshness_seconds=float(hour_offset * 3600),
                    anomaly_flag=(t["id"] == "TANK-04" and hour_offset <= 3),
                    recorded_at=ts,
                )
            )
            db.add(
                TelemetryRecord(
                    entity_type="water_tank",
                    entity_id=t["id"],
                    metric_name="volume_liters",
                    metric_value=vol,
                    unit="L",
                    data_source="VIRTUAL_IOT_SIMULATOR",
                    is_verified=False,
                    freshness_seconds=float(hour_offset * 3600),
                    anomaly_flag=False,
                    recorded_at=ts,
                )
            )

        for idx, b in enumerate(bins_data):
            fill_pct = round(min(100.0, max(10.0, b["fill_percentage"] - hour_offset * 2.4 + (idx * 3) % 7)), 1)
            db.add(
                TelemetryRecord(
                    entity_type="waste_bin",
                    entity_id=b["id"],
                    metric_name="fill_percentage",
                    metric_value=fill_pct,
                    unit="%",
                    data_source="VIRTUAL_IOT_SIMULATOR",
                    is_verified=False,
                    freshness_seconds=float(hour_offset * 3600),
                    anomaly_flag=(fill_pct >= 95.0),
                    recorded_at=ts,
                )
            )

    # Seed waste collection history
    collection_seeds = [
        ("BIN-01", 265.0, "TRUCK-EV-01", 0.94, 18),
        ("BIN-02", 210.0, "TRUCK-EV-02", 0.91, 14),
        ("BIN-03", 275.0, "TRUCK-EV-01", 0.89, 10),
        ("BIN-04", 180.0, "TRUCK-EV-03", 0.96, 9),
        ("BIN-05", 230.0, "TRUCK-EV-02", 0.92, 7),
        ("BIN-06", 195.0, "TRUCK-EV-03", 0.93, 6),
    ]
    for bin_id, kg, truck, eff, hrs in collection_seeds:
        db.add(
            WasteCollectionLog(
                bin_id=bin_id,
                collected_kg=kg,
                truck_id=truck,
                route_efficiency_score=eff,
                data_source="VIRTUAL_IOT_SIMULATOR",
                collected_at=now - timedelta(hours=hrs),
            )
        )

    # Seed initial alerts
    db.add_all(
        [
            Alert(
                title="Critical Low Reserve: Central High-Rise Tower Tank (TANK-02)",
                description="Simulated tank level dropped to 20.5% (8,200 L / 40,000 L) while outflow exceeds inlet.",
                severity="CRITICAL",
                category="WATER",
                entity_id="TANK-02",
                data_source="VIRTUAL_IOT_SIMULATOR",
                status="ACTIVE",
                requires_approval=True,
                approval_status="PENDING",
                created_at=now - timedelta(minutes=14),
            ),
            Alert(
                title="Simulated Leakage Signature Detected on TANK-04",
                description="Unaccounted outflow of 32.0 L/min detected on South Harbor Pressure Tank pipeline.",
                severity="WARNING",
                category="WATER",
                entity_id="TANK-04",
                data_source="VIRTUAL_IOT_SIMULATOR",
                status="ACTIVE",
                requires_approval=True,
                approval_status="PENDING",
                created_at=now - timedelta(minutes=22),
            ),
            Alert(
                title="Waste Overflow Alert: South Market Organic Hub (BIN-03)",
                description="Simulated ultrasonic fill sensor reads 97.9% (274 / 280 kg). Immediate dispatch advised.",
                severity="CRITICAL",
                category="WASTE",
                entity_id="BIN-03",
                data_source="VIRTUAL_IOT_SIMULATOR",
                status="ACTIVE",
                requires_approval=False,
                approval_status="NOT_REQUIRED",
                created_at=now - timedelta(minutes=8),
            ),
            Alert(
                title="Nominal Operating Pressure: North Sector Reservoir Alpha",
                description="All simulated pressure and pH metrics within nominal SLA bands.",
                severity="NORMAL",
                category="WATER",
                entity_id="TANK-01",
                data_source="VIRTUAL_IOT_SIMULATOR",
                status="ACKNOWLEDGED",
                acknowledged_by="System Supervisor",
                acknowledged_at=now - timedelta(hours=1),
                created_at=now - timedelta(hours=2),
            ),
        ]
    )

    # Seed historical predictions for analytics tracking (including verified & false alarm samples)
    db.add_all(
        [
            Prediction(
                target_type="water_shortage",
                entity_id="TANK-02",
                summary="Projected depletion below 10% safety threshold within 1.8 hours if inlet remains at 65 L/min.",
                predicted_value=1.8,
                predicted_unit="hours_to_threshold",
                horizon_hours=6.0,
                confidence_score=0.89,
                uncertainty_margin=0.35,
                evidence_status="SUFFICIENT",
                data_freshness_label="FRESH",
                data_source="AI_SIMULATION_FORECAST",
                human_verified=True,
                verified_by="Chief Operator",
                actual_outcome="Confirmed depletion trajectory",
                accuracy_score=0.92,
                created_at=now - timedelta(hours=4),
            ),
            Prediction(
                target_type="waste_overflow",
                entity_id="BIN-03",
                summary="South Market Organic Hub projected to exceed 95% capacity within 1.2 hours.",
                predicted_value=1.2,
                predicted_unit="hours_to_overflow",
                horizon_hours=4.0,
                confidence_score=0.93,
                uncertainty_margin=0.25,
                evidence_status="SUFFICIENT",
                data_freshness_label="FRESH",
                data_source="AI_SIMULATION_FORECAST",
                human_verified=True,
                verified_by="Sanitation Lead",
                actual_outcome="Overflow occurred at 1.1h",
                accuracy_score=0.95,
                created_at=now - timedelta(hours=3),
            ),
            Prediction(
                target_type="water_shortage",
                entity_id="TANK-03",
                summary="Early transient demand spike flagged false shortage risk during park irrigation test.",
                predicted_value=3.4,
                predicted_unit="hours_to_threshold",
                horizon_hours=6.0,
                confidence_score=0.61,
                uncertainty_margin=1.1,
                evidence_status="SUFFICIENT",
                data_freshness_label="FRESH",
                data_source="AI_SIMULATION_FORECAST",
                human_verified=True,
                verified_by="Chief Operator",
                actual_outcome="FALSE_ALARM",
                accuracy_score=0.35,
                created_at=now - timedelta(hours=9),
            ),
        ]
    )

    # Seed citizen complaints (clearly marked unverified vs admin verified)
    db.add_all(
        [
            CitizenComplaint(
                tracking_code="AC-2026-1001",
                citizen_name="Aarav Mehta",
                contact_info="aarav.m@aquacity.example",
                category="WATER_LEAKAGE",
                location_text="Harbor Boulevard near Pier 4 Valve Box",
                zone="South Commercial",
                description="Visible water pooling near pipeline junction connected to South Harbor Pressure Tank.",
                status="VERIFIED",
                data_source="VERIFIED_HUMAN_REPORT",
                admin_notes="Cross-checked with TANK-04 pressure drop; crew dispatched.",
                verified_by="Admin Engineer",
                created_at=now - timedelta(hours=2),
                updated_at=now - timedelta(minutes=30),
            ),
            CitizenComplaint(
                tracking_code="AC-2026-1002",
                citizen_name="Priya Nair",
                contact_info="priya.n@aquacity.example",
                category="OVERFLOWING_BIN",
                location_text="Harbor Market Pier 3 Entrance",
                zone="South Commercial",
                description="Organic waste bin lid cannot close and odor is spreading.",
                status="UNDER_REVIEW",
                data_source="CITIZEN_REPORT_UNVERIFIED",
                created_at=now - timedelta(minutes=25),
                updated_at=now - timedelta(minutes=25),
            ),
            CitizenComplaint(
                tracking_code="AC-2026-1003",
                citizen_name="Liam Chen",
                contact_info="liam.c@aquacity.example",
                category="WATER_SHORTAGE",
                location_text="Central Tech District Block 9",
                zone="Central Tech District",
                description="Low tap pressure reported on upper floors since morning peak.",
                status="SUBMITTED",
                data_source="CITIZEN_REPORT_UNVERIFIED",
                created_at=now - timedelta(minutes=12),
                updated_at=now - timedelta(minutes=12),
            ),
        ]
    )

    db.commit()
    return {"seeded": True, "tanks": len(tanks_data), "bins": len(bins_data)}
