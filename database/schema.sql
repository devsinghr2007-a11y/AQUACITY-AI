-- AquaCity AI PostgreSQL 16 Database Schema
-- Clearly separates simulated IoT telemetry from verified human/field records.

CREATE TABLE IF NOT EXISTS water_tanks (
    id VARCHAR(32) PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    zone VARCHAR(64) NOT NULL,
    x DOUBLE PRECISION NOT NULL DEFAULT 0,
    y DOUBLE PRECISION NOT NULL DEFAULT 0,
    z DOUBLE PRECISION NOT NULL DEFAULT 0,
    capacity_liters DOUBLE PRECISION NOT NULL,
    current_volume_liters DOUBLE PRECISION NOT NULL,
    inlet_rate_lpm DOUBLE PRECISION NOT NULL DEFAULT 120.0,
    consumption_rate_lpm DOUBLE PRECISION NOT NULL DEFAULT 85.0,
    leakage_rate_lpm DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    supply_active BOOLEAN NOT NULL DEFAULT TRUE,
    is_leaking BOOLEAN NOT NULL DEFAULT FALSE,
    is_overflowing BOOLEAN NOT NULL DEFAULT FALSE,
    simulation_mode VARCHAR(32) NOT NULL DEFAULT 'normal',
    data_source VARCHAR(64) NOT NULL DEFAULT 'VIRTUAL_IOT_SIMULATOR',
    quality_ph DOUBLE PRECISION NOT NULL DEFAULT 7.2,
    pressure_bar DOUBLE PRECISION NOT NULL DEFAULT 3.4,
    last_telemetry_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS waste_bins (
    id VARCHAR(32) PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    zone VARCHAR(64) NOT NULL,
    location_label VARCHAR(160) NOT NULL,
    x DOUBLE PRECISION NOT NULL DEFAULT 0,
    y DOUBLE PRECISION NOT NULL DEFAULT 0,
    z DOUBLE PRECISION NOT NULL DEFAULT 0,
    capacity_kg DOUBLE PRECISION NOT NULL DEFAULT 250.0,
    current_fill_kg DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    fill_percentage DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    accumulation_rate_kg_hr DOUBLE PRECISION NOT NULL DEFAULT 12.0,
    is_overflowing BOOLEAN NOT NULL DEFAULT FALSE,
    collection_status VARCHAR(32) NOT NULL DEFAULT 'NORMAL',
    waste_type VARCHAR(32) NOT NULL DEFAULT 'MIXED_MUNICIPAL',
    data_source VARCHAR(64) NOT NULL DEFAULT 'VIRTUAL_IOT_SIMULATOR',
    last_collected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_telemetry_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS waste_collection_logs (
    id SERIAL PRIMARY KEY,
    bin_id VARCHAR(32) NOT NULL REFERENCES waste_bins(id) ON DELETE CASCADE,
    collected_kg DOUBLE PRECISION NOT NULL,
    truck_id VARCHAR(32) NOT NULL,
    route_efficiency_score DOUBLE PRECISION NOT NULL DEFAULT 0.91,
    data_source VARCHAR(64) NOT NULL DEFAULT 'VIRTUAL_IOT_SIMULATOR',
    collected_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS telemetry_records (
    id SERIAL PRIMARY KEY,
    entity_type VARCHAR(32) NOT NULL,
    entity_id VARCHAR(32) NOT NULL,
    metric_name VARCHAR(64) NOT NULL,
    metric_value DOUBLE PRECISION NOT NULL,
    unit VARCHAR(24) NOT NULL,
    data_source VARCHAR(64) NOT NULL DEFAULT 'VIRTUAL_IOT_SIMULATOR',
    is_verified BOOLEAN NOT NULL DEFAULT FALSE,
    freshness_seconds DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    anomaly_flag BOOLEAN NOT NULL DEFAULT FALSE,
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_telemetry_entity ON telemetry_records (entity_type, entity_id, recorded_at DESC);

CREATE TABLE IF NOT EXISTS alerts (
    id SERIAL PRIMARY KEY,
    title VARCHAR(180) NOT NULL,
    description TEXT NOT NULL,
    severity VARCHAR(24) NOT NULL,
    category VARCHAR(32) NOT NULL,
    entity_id VARCHAR(32),
    data_source VARCHAR(64) NOT NULL DEFAULT 'VIRTUAL_IOT_SIMULATOR',
    status VARCHAR(24) NOT NULL DEFAULT 'ACTIVE',
    acknowledged_by VARCHAR(64),
    acknowledged_at TIMESTAMPTZ,
    requires_approval BOOLEAN NOT NULL DEFAULT FALSE,
    approval_status VARCHAR(24) NOT NULL DEFAULT 'NOT_REQUIRED',
    approved_by VARCHAR(64),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS predictions (
    id SERIAL PRIMARY KEY,
    target_type VARCHAR(48) NOT NULL,
    entity_id VARCHAR(32) NOT NULL,
    summary TEXT NOT NULL,
    predicted_value DOUBLE PRECISION,
    predicted_unit VARCHAR(32) NOT NULL,
    horizon_hours DOUBLE PRECISION NOT NULL DEFAULT 6.0,
    confidence_score DOUBLE PRECISION NOT NULL,
    uncertainty_margin DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    evidence_status VARCHAR(32) NOT NULL DEFAULT 'SUFFICIENT',
    data_freshness_label VARCHAR(24) NOT NULL DEFAULT 'FRESH',
    data_source VARCHAR(64) NOT NULL DEFAULT 'AI_SIMULATION_FORECAST',
    human_verified BOOLEAN NOT NULL DEFAULT FALSE,
    verified_by VARCHAR(64),
    actual_outcome VARCHAR(120),
    accuracy_score DOUBLE PRECISION,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS agent_executions (
    id SERIAL PRIMARY KEY,
    run_id VARCHAR(64) UNIQUE NOT NULL,
    trigger VARCHAR(64) NOT NULL,
    status VARCHAR(32) NOT NULL,
    agent_trace_json TEXT NOT NULL,
    data_quality_score DOUBLE PRECISION NOT NULL,
    anomalies_detected INTEGER NOT NULL DEFAULT 0,
    recommendations_json TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS approval_requests (
    id SERIAL PRIMARY KEY,
    run_id VARCHAR(64) NOT NULL,
    action_type VARCHAR(48) NOT NULL,
    title VARCHAR(180) NOT NULL,
    rationale TEXT NOT NULL,
    target_entity_id VARCHAR(32) NOT NULL,
    proposed_payload_json TEXT NOT NULL,
    confidence_score DOUBLE PRECISION NOT NULL,
    risk_level VARCHAR(16) NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'PENDING',
    reviewer_note TEXT,
    reviewed_by VARCHAR(64),
    reviewed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS citizen_complaints (
    id SERIAL PRIMARY KEY,
    tracking_code VARCHAR(32) UNIQUE NOT NULL,
    citizen_name VARCHAR(120) NOT NULL,
    contact_info VARCHAR(120) NOT NULL,
    category VARCHAR(48) NOT NULL,
    location_text VARCHAR(200) NOT NULL,
    zone VARCHAR(64) NOT NULL,
    description TEXT NOT NULL,
    priority VARCHAR(24) NOT NULL DEFAULT 'MEDIUM',
    ai_recommendation TEXT,
    qr_location_code VARCHAR(64),
    assigned_team VARCHAR(96),
    photo_url VARCHAR(255),
    status VARCHAR(32) NOT NULL DEFAULT 'SUBMITTED',
    data_source VARCHAR(64) NOT NULL DEFAULT 'CITIZEN_REPORT_UNVERIFIED',
    admin_notes TEXT,
    verified_by VARCHAR(64),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS campus_profiles (
    id VARCHAR(32) PRIMARY KEY,
    name VARCHAR(160) NOT NULL,
    city VARCHAR(80) NOT NULL,
    students_count INTEGER NOT NULL DEFAULT 3200,
    roof_area_m2 DOUBLE PRECISION NOT NULL DEFAULT 4200.0,
    water_capacity_liters DOUBLE PRECISION NOT NULL DEFAULT 170000.0,
    sustainability_score DOUBLE PRECISION NOT NULL DEFAULT 78.5,
    is_default BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS green_champions (
    id SERIAL PRIMARY KEY,
    student_name VARCHAR(120) NOT NULL,
    usn VARCHAR(32) UNIQUE NOT NULL,
    department VARCHAR(64) NOT NULL,
    green_points INTEGER NOT NULL DEFAULT 0,
    badges_json TEXT NOT NULL DEFAULT '[]',
    valid_reports_count INTEGER NOT NULL DEFAULT 0,
    false_reports_count INTEGER NOT NULL DEFAULT 0,
    water_saved_liters DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    waste_sorted_kg DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    last_award_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS waste_classification_logs (
    id SERIAL PRIMARY KEY,
    filename VARCHAR(160) NOT NULL,
    predicted_category VARCHAR(48) NOT NULL,
    confidence DOUBLE PRECISION NOT NULL,
    recommended_bin VARCHAR(64) NOT NULL,
    disposal_note TEXT NOT NULL,
    corrected_category VARCHAR(48),
    is_corrected BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
