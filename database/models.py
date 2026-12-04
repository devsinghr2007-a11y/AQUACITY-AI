from datetime import datetime, timezone
from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from database.session import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class WaterTank(Base):
    __tablename__ = "water_tanks"

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    zone: Mapped[str] = mapped_column(String(64), nullable=False)
    x: Mapped[float] = mapped_column(Float, default=0.0)
    y: Mapped[float] = mapped_column(Float, default=0.0)
    z: Mapped[float] = mapped_column(Float, default=0.0)
    capacity_liters: Mapped[float] = mapped_column(Float, nullable=False)
    current_volume_liters: Mapped[float] = mapped_column(Float, nullable=False)
    inlet_rate_lpm: Mapped[float] = mapped_column(Float, default=120.0)
    consumption_rate_lpm: Mapped[float] = mapped_column(Float, default=85.0)
    leakage_rate_lpm: Mapped[float] = mapped_column(Float, default=0.0)
    supply_active: Mapped[bool] = mapped_column(Boolean, default=True)
    is_leaking: Mapped[bool] = mapped_column(Boolean, default=False)
    is_overflowing: Mapped[bool] = mapped_column(Boolean, default=False)
    auto_shutoff_triggered: Mapped[bool] = mapped_column(Boolean, default=False)
    simulation_mode: Mapped[str] = mapped_column(String(32), default="normal")
    data_source: Mapped[str] = mapped_column(String(64), default="VIRTUAL_IOT_SIMULATOR")
    quality_ph: Mapped[float] = mapped_column(Float, default=7.2)
    pressure_bar: Mapped[float] = mapped_column(Float, default=3.4)
    last_telemetry_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class WasteBin(Base):
    __tablename__ = "waste_bins"

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    zone: Mapped[str] = mapped_column(String(64), nullable=False)
    location_label: Mapped[str] = mapped_column(String(160), nullable=False)
    x: Mapped[float] = mapped_column(Float, default=0.0)
    y: Mapped[float] = mapped_column(Float, default=0.0)
    z: Mapped[float] = mapped_column(Float, default=0.0)
    capacity_kg: Mapped[float] = mapped_column(Float, default=250.0)
    current_fill_kg: Mapped[float] = mapped_column(Float, default=0.0)
    fill_percentage: Mapped[float] = mapped_column(Float, default=0.0)
    accumulation_rate_kg_hr: Mapped[float] = mapped_column(Float, default=12.0)
    is_overflowing: Mapped[bool] = mapped_column(Boolean, default=False)
    collection_status: Mapped[str] = mapped_column(String(32), default="NORMAL")
    waste_type: Mapped[str] = mapped_column(String(32), default="MIXED_MUNICIPAL")
    data_source: Mapped[str] = mapped_column(String(64), default="VIRTUAL_IOT_SIMULATOR")
    last_collected_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    last_telemetry_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    @property
    def suggested_priority(self) -> str:
        if self.is_overflowing or self.fill_percentage >= 90.0:
            return "P1 - URGENT"
        if self.fill_percentage >= 75.0:
            return "P2 - HIGH"
        if self.fill_percentage >= 50.0:
            return "P3 - MEDIUM"
        return "P4 - LOW"


class WasteCollectionLog(Base):
    __tablename__ = "waste_collection_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    bin_id: Mapped[str] = mapped_column(String(32), ForeignKey("waste_bins.id", ondelete="CASCADE"), nullable=False)
    collected_kg: Mapped[float] = mapped_column(Float, nullable=False)
    truck_id: Mapped[str] = mapped_column(String(32), nullable=False)
    route_efficiency_score: Mapped[float] = mapped_column(Float, default=0.91)
    data_source: Mapped[str] = mapped_column(String(64), default="VIRTUAL_IOT_SIMULATOR")
    collected_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class TelemetryRecord(Base):
    __tablename__ = "telemetry_records"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    entity_type: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    entity_id: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    metric_name: Mapped[str] = mapped_column(String(64), nullable=False)
    metric_value: Mapped[float] = mapped_column(Float, nullable=False)
    unit: Mapped[str] = mapped_column(String(24), nullable=False)
    data_source: Mapped[str] = mapped_column(String(64), default="VIRTUAL_IOT_SIMULATOR")
    is_verified: Mapped[bool] = mapped_column(Boolean, default=False)
    freshness_seconds: Mapped[float] = mapped_column(Float, default=0.0)
    anomaly_flag: Mapped[bool] = mapped_column(Boolean, default=False)
    recorded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)


class Alert(Base):
    __tablename__ = "alerts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    title: Mapped[str] = mapped_column(String(180), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    severity: Mapped[str] = mapped_column(String(24), nullable=False)
    category: Mapped[str] = mapped_column(String(32), nullable=False)
    entity_id: Mapped[str | None] = mapped_column(String(32), nullable=True)
    data_source: Mapped[str] = mapped_column(String(64), default="VIRTUAL_IOT_SIMULATOR")
    status: Mapped[str] = mapped_column(String(24), default="ACTIVE")
    acknowledged_by: Mapped[str | None] = mapped_column(String(64), nullable=True)
    acknowledged_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    requires_approval: Mapped[bool] = mapped_column(Boolean, default=False)
    approval_status: Mapped[str] = mapped_column(String(24), default="NOT_REQUIRED")
    approved_by: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Prediction(Base):
    __tablename__ = "predictions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    target_type: Mapped[str] = mapped_column(String(48), nullable=False)
    entity_id: Mapped[str] = mapped_column(String(32), nullable=False)
    summary: Mapped[str] = mapped_column(Text, nullable=False)
    predicted_value: Mapped[float | None] = mapped_column(Float, nullable=True)
    predicted_unit: Mapped[str] = mapped_column(String(32), nullable=False)
    horizon_hours: Mapped[float] = mapped_column(Float, default=6.0)
    confidence_score: Mapped[float] = mapped_column(Float, nullable=False)
    uncertainty_margin: Mapped[float] = mapped_column(Float, default=0.0)
    evidence_status: Mapped[str] = mapped_column(String(32), default="SUFFICIENT")
    data_freshness_label: Mapped[str] = mapped_column(String(24), default="FRESH")
    data_source: Mapped[str] = mapped_column(String(64), default="AI_SIMULATION_FORECAST")
    human_verified: Mapped[bool] = mapped_column(Boolean, default=False)
    verified_by: Mapped[str | None] = mapped_column(String(64), nullable=True)
    actual_outcome: Mapped[str | None] = mapped_column(String(120), nullable=True)
    accuracy_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class AgentExecution(Base):
    __tablename__ = "agent_executions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    run_id: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    trigger: Mapped[str] = mapped_column(String(64), nullable=False)
    status: Mapped[str] = mapped_column(String(32), nullable=False)
    agent_trace_json: Mapped[str] = mapped_column(Text, nullable=False)
    data_quality_score: Mapped[float] = mapped_column(Float, nullable=False)
    anomalies_detected: Mapped[int] = mapped_column(Integer, default=0)
    recommendations_json: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class ApprovalRequest(Base):
    __tablename__ = "approval_requests"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    run_id: Mapped[str] = mapped_column(String(64), nullable=False)
    action_type: Mapped[str] = mapped_column(String(48), nullable=False)
    title: Mapped[str] = mapped_column(String(180), nullable=False)
    rationale: Mapped[str] = mapped_column(Text, nullable=False)
    target_entity_id: Mapped[str] = mapped_column(String(32), nullable=False)
    proposed_payload_json: Mapped[str] = mapped_column(Text, nullable=False)
    confidence_score: Mapped[float] = mapped_column(Float, nullable=False)
    risk_level: Mapped[str] = mapped_column(String(16), nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="PENDING")
    reviewer_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    reviewed_by: Mapped[str | None] = mapped_column(String(64), nullable=True)
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class CitizenComplaint(Base):
    __tablename__ = "citizen_complaints"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    tracking_code: Mapped[str] = mapped_column(String(32), unique=True, nullable=False)
    citizen_name: Mapped[str] = mapped_column(String(120), nullable=False)
    contact_info: Mapped[str] = mapped_column(String(120), nullable=False)
    category: Mapped[str] = mapped_column(String(48), nullable=False)
    location_text: Mapped[str] = mapped_column(String(200), nullable=False)
    zone: Mapped[str] = mapped_column(String(64), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    priority: Mapped[str] = mapped_column(String(24), default="MEDIUM")
    ai_recommendation: Mapped[str | None] = mapped_column(Text, nullable=True)
    qr_location_code: Mapped[str | None] = mapped_column(String(64), nullable=True)
    assigned_team: Mapped[str | None] = mapped_column(String(96), nullable=True)
    photo_url: Mapped[str | None] = mapped_column(String(255), nullable=True)
    status: Mapped[str] = mapped_column(String(32), default="SUBMITTED")
    data_source: Mapped[str] = mapped_column(String(64), default="CITIZEN_REPORT_UNVERIFIED")
    admin_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    verified_by: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class CampusProfile(Base):
    __tablename__ = "campus_profiles"

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    city: Mapped[str] = mapped_column(String(80), nullable=False)
    students_count: Mapped[int] = mapped_column(Integer, default=3200)
    roof_area_m2: Mapped[float] = mapped_column(Float, default=4200.0)
    water_capacity_liters: Mapped[float] = mapped_column(Float, default=170000.0)
    sustainability_score: Mapped[float] = mapped_column(Float, default=78.5)
    is_default: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class GreenChampion(Base):
    __tablename__ = "green_champions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    student_name: Mapped[str] = mapped_column(String(120), nullable=False)
    usn: Mapped[str] = mapped_column(String(32), unique=True, nullable=False)
    department: Mapped[str] = mapped_column(String(64), nullable=False)
    green_points: Mapped[int] = mapped_column(Integer, default=0)
    badges_json: Mapped[str] = mapped_column(Text, default="[]")
    valid_reports_count: Mapped[int] = mapped_column(Integer, default=0)
    false_reports_count: Mapped[int] = mapped_column(Integer, default=0)
    water_saved_liters: Mapped[float] = mapped_column(Float, default=0.0)
    waste_sorted_kg: Mapped[float] = mapped_column(Float, default=0.0)
    last_award_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class WasteClassificationLog(Base):
    __tablename__ = "waste_classification_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    filename: Mapped[str] = mapped_column(String(160), nullable=False)
    predicted_category: Mapped[str] = mapped_column(String(48), nullable=False)
    confidence: Mapped[float] = mapped_column(Float, nullable=False)
    recommended_bin: Mapped[str] = mapped_column(String(64), nullable=False)
    disposal_note: Mapped[str] = mapped_column(Text, nullable=False)
    corrected_category: Mapped[str | None] = mapped_column(String(48), nullable=True)
    is_corrected: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class AppUser(Base):
    __tablename__ = "app_users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    email: Mapped[str] = mapped_column(String(160), unique=True, nullable=False, index=True)
    full_name: Mapped[str] = mapped_column(String(120), nullable=False)
    role: Mapped[str] = mapped_column(String(24), nullable=False)  # ADMIN | STAFF | WORKER | STUDENT
    work_type: Mapped[str] = mapped_column(String(48), default="NONE")  # GARBAGE_TAKER | PLUMBER_REPAIR | CLEANING_SANITATION | CAMPUS_MAINTENANCE | NONE
    occupation_type: Mapped[str] = mapped_column(String(64), default="GENERAL")  # FACULTY_STAFF | LAB_COORDINATOR | GARBAGE_TAKER | PLUMBER_REPAIR | CLEANING_SANITATION | STUDENT | FACILITIES_ADMIN
    mobile_number: Mapped[str] = mapped_column(String(32), default="")
    department: Mapped[str] = mapped_column(String(80), default="General")
    password_hash: Mapped[str] = mapped_column(String(128), nullable=False)
    email_verified: Mapped[bool] = mapped_column(Boolean, default=False)
    mobile_verified: Mapped[bool] = mapped_column(Boolean, default=False)
    admin_approved: Mapped[bool] = mapped_column(Boolean, default=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class OtpVerification(Base):
    __tablename__ = "otp_verifications"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    target: Mapped[str] = mapped_column(String(160), nullable=False, index=True)
    channel: Mapped[str] = mapped_column(String(16), nullable=False)  # EMAIL | MOBILE
    otp_code: Mapped[str] = mapped_column(String(12), nullable=False)
    purpose: Mapped[str] = mapped_column(String(24), default="REGISTER")
    delivery_mode: Mapped[str] = mapped_column(String(32), default="SIMULATED_LOCAL_OTP")
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    verified: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class CampusResource(Base):
    __tablename__ = "campus_resources"

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    resource_type: Mapped[str] = mapped_column(String(32), nullable=False)  # CLASSROOM | LAB | EQUIPMENT | AUDITORIUM
    building_block: Mapped[str] = mapped_column(String(120), nullable=False)
    block_id_3d: Mapped[str] = mapped_column(String(64), nullable=False)
    capacity: Mapped[int] = mapped_column(Integer, default=60)
    equipment_specs: Mapped[str] = mapped_column(Text, default="")
    weekly_hours_used: Mapped[float] = mapped_column(Float, default=18.0)
    weekly_hours_available: Mapped[float] = mapped_column(Float, default=45.0)
    status: Mapped[str] = mapped_column(String(24), default="AVAILABLE")
    focus_x: Mapped[float] = mapped_column(Float, default=0.0)
    focus_y: Mapped[float] = mapped_column(Float, default=3.0)
    focus_z: Mapped[float] = mapped_column(Float, default=0.0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class ResourceBooking(Base):
    __tablename__ = "resource_bookings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    booking_code: Mapped[str] = mapped_column(String(32), unique=True, nullable=False)
    resource_id: Mapped[str] = mapped_column(String(32), ForeignKey("campus_resources.id", ondelete="CASCADE"), nullable=False, index=True)
    resource_name: Mapped[str] = mapped_column(String(160), nullable=False)
    booked_by_email: Mapped[str] = mapped_column(String(160), nullable=False)
    booked_by_name: Mapped[str] = mapped_column(String(120), nullable=False)
    booked_by_role: Mapped[str] = mapped_column(String(24), default="STAFF")
    department: Mapped[str] = mapped_column(String(80), default="CSE")
    purpose: Mapped[str] = mapped_column(String(200), nullable=False)
    booking_date: Mapped[str] = mapped_column(String(16), nullable=False, index=True)  # YYYY-MM-DD
    start_time: Mapped[str] = mapped_column(String(8), nullable=False)  # HH:MM
    end_time: Mapped[str] = mapped_column(String(8), nullable=False)  # HH:MM
    attendees_count: Mapped[int] = mapped_column(Integer, default=40)
    occupancy_state: Mapped[str] = mapped_column(String(32), default="SCHEDULED")  # SCHEDULED | ACTIVE_IN_USE | UNUSED_NO_SHOW | UNNECESSARILY_OCCUPIED
    status: Mapped[str] = mapped_column(String(24), default="CONFIRMED")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class WorkNotification(Base):
    __tablename__ = "work_notifications"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    notification_code: Mapped[str] = mapped_column(String(32), unique=True, nullable=False)
    event_type: Mapped[str] = mapped_column(String(32), nullable=False)  # BIN_FULL | WATER_LEAK | TANK_FULL_AUTO_STOP | COMPLAINT_CLEANUP
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    entity_id: Mapped[str] = mapped_column(String(48), nullable=False, index=True)
    entity_type: Mapped[str] = mapped_column(String(32), nullable=False)  # waste_bin | water_tank | citizen_complaint
    zone: Mapped[str] = mapped_column(String(96), nullable=False)
    block_id_3d: Mapped[str] = mapped_column(String(64), default="svce-pyramid")
    focus_x: Mapped[float] = mapped_column(Float, default=0.0)
    focus_y: Mapped[float] = mapped_column(Float, default=2.0)
    focus_z: Mapped[float] = mapped_column(Float, default=0.0)
    severity: Mapped[str] = mapped_column(String(16), default="WARNING")
    target_role: Mapped[str] = mapped_column(String(24), default="WORKER")  # ADMIN | WORKER
    target_work_type: Mapped[str] = mapped_column(String(48), default="ALL")  # GARBAGE_TAKER | PLUMBER_REPAIR | CLEANING_SANITATION | ALL
    approval_status: Mapped[str] = mapped_column(String(32), default="PENDING_ADMIN_APPROVAL")  # PENDING_ADMIN_APPROVAL | DISPATCHED | ADMIN_ALERT_ONLY | REJECTED
    task_status: Mapped[str] = mapped_column(String(24), default="OPEN")  # OPEN | IN_PROGRESS | COMPLETED | AUTO_STOPPED
    approved_by: Mapped[str | None] = mapped_column(String(120), nullable=True)
    approved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    assigned_worker_email: Mapped[str | None] = mapped_column(String(160), nullable=True)
    assigned_worker_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    completed_by: Mapped[str | None] = mapped_column(String(120), nullable=True)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    resolution_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    data_source: Mapped[str] = mapped_column(String(64), default="VIRTUAL_IOT_SIMULATOR")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class LoginSessionLog(Base):
    __tablename__ = "login_session_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_email: Mapped[str] = mapped_column(String(160), nullable=False, index=True)
    full_name: Mapped[str] = mapped_column(String(120), nullable=False)
    role: Mapped[str] = mapped_column(String(24), nullable=False)
    occupation_type: Mapped[str] = mapped_column(String(64), nullable=False)
    department: Mapped[str] = mapped_column(String(80), default="General")
    mobile_number: Mapped[str] = mapped_column(String(32), default="")
    portal_origin: Mapped[str] = mapped_column(String(32), default="CAMPUS_PORTAL")
    logged_in_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
