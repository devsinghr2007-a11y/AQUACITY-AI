import json
import math
from datetime import datetime, timedelta, timezone
from pathlib import Path

from sqlalchemy.orm import Session

from database.models import (
    Alert,
    CampusProfile,
    CitizenComplaint,
    GreenChampion,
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
                title="Critical Low Reserve: SVCE Pyramid Block Rooftop Tank (TANK-02)",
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
                description="Unaccounted outflow of 32.0 L/min detected on SVCE Courtyard Underground Sump Tank pipeline.",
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
                title="Waste Overflow Alert: Amphitheatre & Canteen Wet Waste Hub (BIN-03)",
                description="Simulated ultrasonic fill sensor reads 97.9% (274 / 280 kg). Immediate EV dispatch advised.",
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
                title="Nominal Operating Pressure: SVCE North Academic Wing Overhead Tank",
                description="All simulated pressure and pH metrics within nominal SLA bands.",
                severity="NORMAL",
                category="WATER",
                entity_id="TANK-01",
                data_source="VIRTUAL_IOT_SIMULATOR",
                status="ACKNOWLEDGED",
                acknowledged_by="Campus Supervisor",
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
                summary="Projected depletion below 10% safety threshold within 1.8 hours if Pyramid Block inlet remains at 65 L/min.",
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
                summary="Amphitheatre & Canteen Wet Waste Hub projected to exceed 95% capacity within 1.2 hours.",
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
                summary="Early transient demand spike flagged false shortage risk during SVCE garden irrigation test.",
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
                citizen_name="Aarav Mehta (CSE 3rd Yr)",
                contact_info="aarav.svce@campus.example",
                category="WATER_LEAKAGE",
                location_text="Courtyard Amphitheatre Valve Pit near West Lawn",
                zone="Amphitheatre & Central Courtyard",
                description="Visible water pooling near pipeline junction connected to Courtyard Underground Sump Tank.",
                priority="HIGH",
                ai_recommendation="AlertAgent + WaterMonitoringAgent: Matches TANK-04 simulated 32.0 L/min leak signature. Recommend isolating booster valve pending admin verification.",
                status="VERIFIED",
                data_source="VERIFIED_HUMAN_REPORT",
                admin_notes="Cross-checked with TANK-04 pressure drop; maintenance crew dispatched.",
                verified_by="Campus Facilities Engineer",
                created_at=now - timedelta(hours=2),
                updated_at=now - timedelta(minutes=30),
            ),
            CitizenComplaint(
                tracking_code="AC-2026-1002",
                citizen_name="Priya Nair (ECE Dept)",
                contact_info="priya.svce@campus.example",
                category="OVERFLOWING_BIN",
                location_text="Amphitheatre Outer Canteen Plaza",
                zone="Amphitheatre & Central Courtyard",
                description="Wet waste bin lid cannot close near student canteen seating.",
                priority="CRITICAL",
                ai_recommendation="WasteMonitoringAgent + RouteOptimizationAgent: BIN-03 reads 97.9% fill (OVERFLOW_CRITICAL). Prioritized as Stop #1 on EV collection route.",
                status="UNDER_REVIEW",
                data_source="CITIZEN_REPORT_UNVERIFIED",
                created_at=now - timedelta(minutes=25),
                updated_at=now - timedelta(minutes=25),
            ),
            CitizenComplaint(
                tracking_code="AC-2026-1003",
                citizen_name="Liam Chen (Mech Lab Staff)",
                contact_info="liam.svce@campus.example",
                category="WATER_SHORTAGE",
                location_text="Main Pyramid Block 2nd Floor Restrooms",
                zone="Main Pyramid & Auditorium Block",
                description="Low tap pressure reported on upper floors since morning peak.",
                priority="HIGH",
                ai_recommendation="WaterMonitoringAgent: TANK-02 reserve at 20.5% with net outflow deficit. SupervisorAgent queued redistribution transfer for admin approval.",
                status="SUBMITTED",
                data_source="CITIZEN_REPORT_UNVERIFIED",
                created_at=now - timedelta(minutes=12),
                updated_at=now - timedelta(minutes=12),
            ),
        ]
    )

    db.commit()

    # Seed Campus Profiles (SVCE Bengaluru default + regional benchmark campus)
    if db.query(CampusProfile).count() == 0:
        db.add_all(
            [
                CampusProfile(
                    id="SVCE-BLR",
                    name="Sri Venkateshwara College of Engineering (SVCE)",
                    city="Bengaluru, Karnataka",
                    students_count=3450,
                    roof_area_m2=5400.0,
                    water_capacity_liters=170000.0,
                    sustainability_score=76.8,
                    is_default=True,
                ),
                CampusProfile(
                    id="PARTNER-BLR-02",
                    name="Vidyanagar Innovation Institute (Benchmark Campus)",
                    city="Bengaluru North",
                    students_count=2600,
                    roof_area_m2=3900.0,
                    water_capacity_liters=135000.0,
                    sustainability_score=71.2,
                    is_default=False,
                ),
            ]
        )

    # Seed Student Green Champions
    if db.query(GreenChampion).count() == 0:
        db.add_all(
            [
                GreenChampion(
                    student_name="Aarav Mehta",
                    usn="1VE23CS004",
                    department="CSE",
                    green_points=460,
                    badges_json=json.dumps(["Leak Spotter", "Water Guardian", "Eco Leader"]),
                    valid_reports_count=5,
                    water_saved_liters=1850.0,
                    waste_sorted_kg=42.0,
                ),
                GreenChampion(
                    student_name="Priya Nair",
                    usn="1VE23EC021",
                    department="ECE",
                    green_points=410,
                    badges_json=json.dumps(["Zero-Waste Hero", "Segregation Star"]),
                    valid_reports_count=4,
                    water_saved_liters=920.0,
                    waste_sorted_kg=64.0,
                ),
                GreenChampion(
                    student_name="Rohan Kulkarni",
                    usn="1VE22CV018",
                    department="Civil",
                    green_points=375,
                    badges_json=json.dumps(["Rainwater Pioneer", "Pipe Auditor"]),
                    valid_reports_count=4,
                    water_saved_liters=2100.0,
                    waste_sorted_kg=28.0,
                ),
                GreenChampion(
                    student_name="Ananya Rao",
                    usn="1VE23AI012",
                    department="CSE (AI)",
                    green_points=340,
                    badges_json=json.dumps(["AI Eco Sentinel"]),
                    valid_reports_count=3,
                    water_saved_liters=780.0,
                    waste_sorted_kg=39.0,
                ),
                GreenChampion(
                    student_name="Karthik Shetty",
                    usn="1VE23IS033",
                    department="ISE",
                    green_points=295,
                    badges_json=json.dumps(["Campus Steward"]),
                    valid_reports_count=3,
                    water_saved_liters=640.0,
                    waste_sorted_kg=31.0,
                ),
            ]
        )

    db.commit()
    return {"seeded": True, "tanks": len(tanks_data), "bins": len(bins_data)}
