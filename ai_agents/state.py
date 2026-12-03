from typing import Any, TypedDict


class AgentMessage(TypedDict):
    agent: str
    role: str
    current_task: str
    timestamp: str
    status: str
    confidence: float
    summary: str
    payload: dict[str, Any]


class AquaCityGraphState(TypedDict):
    run_id: str
    trigger: str
    tanks_snapshot: list[dict[str, Any]]
    bins_snapshot: list[dict[str, Any]]
    complaints_snapshot: list[dict[str, Any]]
    telemetry_counts: dict[str, int]
    telemetry_series: dict[str, list[float]]
    water_report: dict[str, Any]
    waste_report: dict[str, Any]
    verification_report: dict[str, Any]
    predictions_output: list[dict[str, Any]]
    optimization_plan: dict[str, Any]
    alert_report: dict[str, Any]
    supervisor_decision: dict[str, Any]
    messages: list[AgentMessage]
