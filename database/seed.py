import json
import math
from datetime import datetime, timedelta, timezone
import hashlib
from pathlib import Path

from sqlalchemy.orm import Session

from database.models import (
    Alert,
    AppUser,
    CampusProfile,
    CampusResource,
    CitizenComplaint,
    GreenChampion,
    LoginSessionLog,
    Prediction,
    ResourceBooking,
    TelemetryRecord,
    WasteBin,
    WasteCollectionLog,
    WaterTank,
    WorkNotification,
)
from database.mongo_store import sync_all_collections_to_mongo

def _hash_pw(password: str) -> str:
    return hashlib.sha256(f"svce-aquacity:{password}".encode("utf-8")).hexdigest()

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
        db.query(WorkNotification).delete()
        db.query(ResourceBooking).delete()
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

    # Seed verified demo accounts (Admin, Staff, Student, Workers)
    demo_accounts = [
        AppUser(
            email="admin@svce.edu.in",
            full_name="SVCE Chief Facilities Admin",
            role="ADMIN",
            work_type="NONE",
            occupation_type="FACILITIES_ADMIN",
            mobile_number="+919845011001",
            department="Facilities & Infrastructure",
            password_hash=_hash_pw("admin123"),
            email_verified=True,
            mobile_verified=True,
            admin_approved=True,
        ),
        AppUser(
            email="staff@svce.edu.in",
            full_name="Dr. Kavitha S (Dept. of CSE)",
            role="STAFF",
            work_type="NONE",
            occupation_type="FACULTY_STAFF",
            mobile_number="+919845011010",
            department="CSE",
            password_hash=_hash_pw("staff123"),
            email_verified=True,
            mobile_verified=True,
            admin_approved=True,
        ),
        AppUser(
            email="labstaff@svce.edu.in",
            full_name="Prof. Arvind Rao (ECE Lab Coordinator)",
            role="STAFF",
            work_type="NONE",
            occupation_type="LAB_COORDINATOR",
            mobile_number="+919845011011",
            department="ECE",
            password_hash=_hash_pw("staff123"),
            email_verified=True,
            mobile_verified=True,
            admin_approved=True,
        ),
        AppUser(
            email="student@svce.edu.in",
            full_name="Aarav Mehta (1VE23CS004)",
            role="STUDENT",
            work_type="NONE",
            occupation_type="STUDENT",
            mobile_number="+919845011002",
            department="CSE",
            password_hash=_hash_pw("student123"),
            email_verified=True,
            mobile_verified=True,
            admin_approved=True,
        ),
        AppUser(
            email="garbage.worker@svce.edu.in",
            full_name="Ramesh Kumar (EV Sanitation)",
            role="WORKER",
            work_type="GARBAGE_TAKER",
            occupation_type="GARBAGE_TAKER",
            mobile_number="+919845022001",
            department="Campus Waste & Sanitation",
            password_hash=_hash_pw("worker123"),
            email_verified=True,
            mobile_verified=True,
            admin_approved=True,
        ),
        AppUser(
            email="repair.worker@svce.edu.in",
            full_name="Suresh Gowda (Plumbing & Pipe Repair)",
            role="WORKER",
            work_type="PLUMBER_REPAIR",
            occupation_type="PLUMBER_REPAIR",
            mobile_number="+919845022002",
            department="Water & Pipeline Maintenance",
            password_hash=_hash_pw("worker123"),
            email_verified=True,
            mobile_verified=True,
            admin_approved=True,
        ),
        AppUser(
            email="cleaning.worker@svce.edu.in",
            full_name="Lakshmi Devi (Campus Dust & Cleaning)",
            role="WORKER",
            work_type="CLEANING_SANITATION",
            occupation_type="CLEANING_SANITATION",
            mobile_number="+919845022003",
            department="Campus Hygiene & Dust Control",
            password_hash=_hash_pw("worker123"),
            email_verified=True,
            mobile_verified=True,
            admin_approved=True,
        ),
    ]
    for acc in demo_accounts:
        existing_u = db.query(AppUser).filter(AppUser.email == acc.email).first()
        if not existing_u:
            db.add(acc)
        elif not existing_u.occupation_type or existing_u.occupation_type == "GENERAL":
            existing_u.occupation_type = acc.occupation_type

    # Seed PS 3.2 Campus Resource Intelligence Inventory (Classrooms, Labs, Equipment, Auditoriums)
    if db.query(CampusResource).count() == 0:
        db.add_all(
            [
                CampusResource(
                    id="RES-CLS-N101",
                    name="Smart Lecture Hall N-101 (CSE)",
                    resource_type="CLASSROOM",
                    building_block="North Academic Wing",
                    block_id_3d="svce-left-wing",
                    capacity=72,
                    equipment_specs="4K Interactive Smartboard, Dual Mic Array, Lecture Capture",
                    weekly_hours_used=36.0,
                    weekly_hours_available=45.0,
                    status="OCCUPIED",
                    focus_x=-12.5,
                    focus_y=3.0,
                    focus_z=-14.0,
                ),
                CampusResource(
                    id="RES-CLS-N204",
                    name="Tutorial Hall N-204 (ISE / Basic Science)",
                    resource_type="CLASSROOM",
                    building_block="North Academic Wing",
                    block_id_3d="svce-left-wing",
                    capacity=64,
                    equipment_specs="Short-Throw Projector, Acoustic Panels, 64 Ergo Desks",
                    weekly_hours_used=11.0,
                    weekly_hours_available=45.0,
                    status="AVAILABLE",
                    focus_x=-12.5,
                    focus_y=3.0,
                    focus_z=-14.0,
                ),
                CampusResource(
                    id="RES-CLS-E202",
                    name="AI & Data Science Classroom E-202",
                    resource_type="CLASSROOM",
                    building_block="East Academic Wing",
                    block_id_3d="svce-right-wing",
                    capacity=68,
                    equipment_specs="Dual Display Matrix, USB-C Desk Docks, Wi-Fi 6E",
                    weekly_hours_used=14.0,
                    weekly_hours_available=45.0,
                    status="AVAILABLE",
                    focus_x=19.5,
                    focus_y=3.0,
                    focus_z=10.5,
                ),
                CampusResource(
                    id="RES-LAB-AI01",
                    name="NVIDIA AI & Deep Learning Lab",
                    resource_type="LAB",
                    building_block="East Academic Wing",
                    block_id_3d="svce-right-wing",
                    capacity=45,
                    equipment_specs="45x GPU Workstations, CUDA Cluster, Cooling HVAC",
                    weekly_hours_used=39.0,
                    weekly_hours_available=45.0,
                    status="OCCUPIED",
                    focus_x=19.5,
                    focus_y=3.0,
                    focus_z=10.5,
                ),
                CampusResource(
                    id="RES-LAB-HYD",
                    name="Civil Hydraulics & Water Testing Lab",
                    resource_type="LAB",
                    building_block="Center-Rear Engineering & Research Block",
                    block_id_3d="svce-rear-block",
                    capacity=36,
                    equipment_specs="Flow Pipe Rig, Digital Turbidity/pH Benches, Bernoulli Testbed",
                    weekly_hours_used=12.5,
                    weekly_hours_available=45.0,
                    status="AVAILABLE",
                    focus_x=4.5,
                    focus_y=3.0,
                    focus_z=-17.5,
                ),
                CampusResource(
                    id="RES-LAB-ECE",
                    name="VLSI & Embedded IoT Lab (North Wing)",
                    resource_type="LAB",
                    building_block="North Academic Wing",
                    block_id_3d="svce-left-wing",
                    capacity=42,
                    equipment_specs="40x FPGA/ESP32 Kits, Digital Storage Oscilloscopes",
                    weekly_hours_used=15.0,
                    weekly_hours_available=45.0,
                    status="AVAILABLE",
                    focus_x=-12.5,
                    focus_y=3.0,
                    focus_z=-14.0,
                ),
                CampusResource(
                    id="RES-EQP-3DP",
                    name="Industrial SLA/FDM 3D Printer Pod (4 Units)",
                    resource_type="EQUIPMENT",
                    building_block="Center-Rear Engineering & Research Block",
                    block_id_3d="svce-rear-block",
                    capacity=12,
                    equipment_specs="4x Bambu/Prusa Additive Manufacturing Rigs + Curing Station",
                    weekly_hours_used=9.0,
                    weekly_hours_available=40.0,
                    status="AVAILABLE",
                    focus_x=4.5,
                    focus_y=3.0,
                    focus_z=-17.5,
                ),
                CampusResource(
                    id="RES-EQP-WQK",
                    name="Portable Water Quality & Leak Acoustic Kit",
                    resource_type="EQUIPMENT",
                    building_block="Central Library & Resource Hall",
                    block_id_3d="svce-library",
                    capacity=8,
                    equipment_specs="Ultrasonic Flow Logger, Handheld DO/pH Probe, Acoustic Stethoscope",
                    weekly_hours_used=8.0,
                    weekly_hours_available=40.0,
                    status="AVAILABLE",
                    focus_x=18.0,
                    focus_y=3.0,
                    focus_z=-5.0,
                ),
                CampusResource(
                    id="RES-AUD-PYR",
                    name="SVCE Pyramid Seminar Hall & Auditorium",
                    resource_type="AUDITORIUM",
                    building_block="SVCE Pyramid Block",
                    block_id_3d="svce-pyramid",
                    capacity=280,
                    equipment_specs="Line-Array PA, 4K Laser Projection, Livestream Switcher",
                    weekly_hours_used=28.0,
                    weekly_hours_available=45.0,
                    status="AVAILABLE",
                    focus_x=6.5,
                    focus_y=4.0,
                    focus_z=0.0,
                ),
                CampusResource(
                    id="RES-CLS-LIB",
                    name="Central Library Collaborative Seminar Pod",
                    resource_type="CLASSROOM",
                    building_block="Central Library & Resource Hall",
                    block_id_3d="svce-library",
                    capacity=32,
                    equipment_specs="Glass Soundproof Enclosure, Dual Whiteboards, Fiber Uplink",
                    weekly_hours_used=10.0,
                    weekly_hours_available=45.0,
                    status="AVAILABLE",
                    focus_x=18.0,
                    focus_y=3.0,
                    focus_z=-5.0,
                ),
            ]
        )

    today_str = now.strftime("%Y-%m-%d")
    if db.query(ResourceBooking).count() == 0:
        db.add_all(
            [
                ResourceBooking(
                    booking_code="BK-2026-0101",
                    resource_id="RES-CLS-N101",
                    resource_name="Smart Lecture Hall N-101 (CSE)",
                    booked_by_email="staff@svce.edu.in",
                    booked_by_name="Dr. Kavitha S (Dept. of CSE)",
                    booked_by_role="STAFF",
                    department="CSE",
                    purpose="Operating Systems Core Lecture (Sec A)",
                    booking_date=today_str,
                    start_time="09:00",
                    end_time="11:00",
                    attendees_count=64,
                    occupancy_state="ACTIVE_IN_USE",
                    status="CONFIRMED",
                ),
                ResourceBooking(
                    booking_code="BK-2026-0102",
                    resource_id="RES-LAB-AI01",
                    resource_name="NVIDIA AI & Deep Learning Lab",
                    booked_by_email="labstaff@svce.edu.in",
                    booked_by_name="Prof. Arvind Rao (ECE Lab Coordinator)",
                    booked_by_role="STAFF",
                    department="ECE",
                    purpose="Neural Signal Processing Lab Batch B",
                    booking_date=today_str,
                    start_time="14:00",
                    end_time="16:00",
                    attendees_count=38,
                    occupancy_state="UNUSED_NO_SHOW",
                    status="CONFIRMED",
                ),
                ResourceBooking(
                    booking_code="BK-2026-0103",
                    resource_id="RES-AUD-PYR",
                    resource_name="SVCE Pyramid Seminar Hall & Auditorium",
                    booked_by_email="staff@svce.edu.in",
                    booked_by_name="Prof. Meera Nair (ISE)",
                    booked_by_role="STAFF",
                    department="ISE",
                    purpose="Mini Project Review Panel (14 students in 280-seat hall)",
                    booking_date=today_str,
                    start_time="11:30",
                    end_time="13:00",
                    attendees_count=14,
                    occupancy_state="UNNECESSARILY_OCCUPIED",
                    status="CONFIRMED",
                ),
            ]
        )

    if db.query(LoginSessionLog).count() == 0:
        db.add_all(
            [
                LoginSessionLog(
                    user_email="staff@svce.edu.in",
                    full_name="Dr. Kavitha S (Dept. of CSE)",
                    role="STAFF",
                    occupation_type="FACULTY_STAFF",
                    department="CSE",
                    mobile_number="+919845011010",
                    portal_origin="CAMPUS_PORTAL",
                    logged_in_at=now - timedelta(minutes=45),
                ),
                LoginSessionLog(
                    user_email="garbage.worker@svce.edu.in",
                    full_name="Ramesh Kumar (EV Sanitation)",
                    role="WORKER",
                    occupation_type="GARBAGE_TAKER",
                    department="Campus Waste & Sanitation",
                    mobile_number="+919845022001",
                    portal_origin="CAMPUS_PORTAL",
                    logged_in_at=now - timedelta(minutes=30),
                ),
                LoginSessionLog(
                    user_email="repair.worker@svce.edu.in",
                    full_name="Suresh Gowda (Plumbing & Pipe Repair)",
                    role="WORKER",
                    occupation_type="PLUMBER_REPAIR",
                    department="Water & Pipeline Maintenance",
                    mobile_number="+919845022002",
                    portal_origin="CAMPUS_PORTAL",
                    logged_in_at=now - timedelta(minutes=22),
                ),
                LoginSessionLog(
                    user_email="student@svce.edu.in",
                    full_name="Aarav Mehta (1VE23CS004)",
                    role="STUDENT",
                    occupation_type="STUDENT",
                    department="CSE",
                    mobile_number="+919845011002",
                    portal_origin="CAMPUS_PORTAL",
                    logged_in_at=now - timedelta(minutes=10),
                ),
            ]
        )

    if db.query(WorkNotification).count() == 0:
        db.add_all(
            [
                WorkNotification(
                    notification_code="WN-BIN03-INIT",
                    event_type="BIN_FULL",
                    title="Full Garbage Bin Alert: BIN-03 (97.9% Wet Waste)",
                    description="Amphitheatre & Canteen Wet Waste Hub reached 97.9% overflow capacity. Awaiting Admin/Owner approval to dispatch Garbage Taker.",
                    entity_id="BIN-03",
                    entity_type="waste_bin",
                    zone="Amphitheatre & Central Courtyard",
                    block_id_3d="svce-amphitheatre",
                    focus_x=-12.0,
                    focus_y=1.5,
                    focus_z=9.8,
                    severity="CRITICAL",
                    target_role="WORKER",
                    target_work_type="GARBAGE_TAKER",
                    approval_status="PENDING_ADMIN_APPROVAL",
                    task_status="OPEN",
                    data_source="VIRTUAL_IOT_SIMULATOR",
                ),
                WorkNotification(
                    notification_code="WN-LEAK04-INIT",
                    event_type="WATER_LEAK",
                    title="Suspected Sump/Pipe Leakage: TANK-04 (32.0 L/min)",
                    description="SVCE Courtyard Underground Sump Tank shows simulated leakage signature (32.0 L/min drop). Needs Admin approval to notify Plumbing Repair team with 3D pinpoint.",
                    entity_id="TANK-04",
                    entity_type="water_tank",
                    zone="Amphitheatre & Central Courtyard",
                    block_id_3d="svce-amphitheatre",
                    focus_x=-22.5,
                    focus_y=1.2,
                    focus_z=6.0,
                    severity="WARNING",
                    target_role="WORKER",
                    target_work_type="PLUMBER_REPAIR",
                    approval_status="PENDING_ADMIN_APPROVAL",
                    task_status="OPEN",
                    data_source="VIRTUAL_IOT_SIMULATOR",
                ),
            ]
        )

    db.commit()
    sync_all_collections_to_mongo(db)
    return {"seeded": True, "tanks": len(tanks_data), "bins": len(bins_data)}
