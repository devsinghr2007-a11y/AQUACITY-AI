from datetime import datetime
from typing import Any, Literal
from pydantic import BaseModel, Field


class TankOut(BaseModel):
    id: str
    name: str
    zone: str
    x: float
    y: float
    z: float
    capacity_liters: float
    current_volume_liters: float
    fill_percentage: float
    inlet_rate_lpm: float
    consumption_rate_lpm: float
    leakage_rate_lpm: float
    supply_active: bool
    is_leaking: bool
    is_overflowing: bool
    auto_shutoff_triggered: bool = False
    simulation_mode: str
    data_source: str
    quality_ph: float
    pressure_bar: float
    depletion_minutes: float | None
    last_telemetry_at: datetime


class TankSimActionRequest(BaseModel):
    action: Literal["fill", "drain", "leak", "stop_supply", "restore_supply", "overflow", "reset"]


class TankFlowUpdateRequest(BaseModel):
    inlet_rate_lpm: float | None = Field(default=None, ge=0, le=1000)
    consumption_rate_lpm: float | None = Field(default=None, ge=0, le=1000)


class WasteBinOut(BaseModel):
    id: str
    name: str
    zone: str
    location_label: str
    x: float
    y: float
    z: float
    capacity_kg: float
    current_fill_kg: float
    fill_percentage: float
    accumulation_rate_kg_hr: float
    is_overflowing: bool
    collection_status: str
    waste_type: str
    suggested_priority: str = "P4 - LOW"
    data_source: str
    last_collected_at: datetime
    last_telemetry_at: datetime


class WasteAccumulateRequest(BaseModel):
    delta_pct: float = Field(default=20.0, ge=1.0, le=100.0)


class WasteCollectRequest(BaseModel):
    truck_id: str = "TRUCK-EV-01"


class TelemetryIngestRequest(BaseModel):
    entity_type: Literal["water_tank", "waste_bin"]
    entity_id: str
    metric_name: str
    metric_value: float
    unit: str
    data_source: str = "VIRTUAL_IOT_SIMULATOR"


class AlertActionRequest(BaseModel):
    actor: str = "Admin Operator"
    resolution_note: str | None = None
    mark_false_alarm: bool = False


class ApprovalDecisionRequest(BaseModel):
    decision: Literal["APPROVED", "REJECTED"]
    reviewed_by: str = "Chief City Administrator"
    reviewer_note: str = ""


class PredictionVerifyRequest(BaseModel):
    verified_by: str = "Chief Operator"
    actual_outcome: str
    accuracy_score: float = Field(ge=0.0, le=1.0)


class ChatRequest(BaseModel):
    question: str = Field(min_length=1, max_length=600)


class ComplaintVerifyRequest(BaseModel):
    status: Literal["UNDER_REVIEW", "UNDER_VERIFICATION", "ASSIGNED", "IN_PROGRESS", "VERIFIED", "DISPATCHED", "RESOLVED", "REJECTED"]
    verified_by: str = "Admin Inspector"
    admin_notes: str = ""
    assigned_team: str | None = None


class AgentRunRequest(BaseModel):
    trigger: str = "manual_operator_run"
    simulate_insufficient_evidence_for: str | None = None
