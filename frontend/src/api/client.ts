import type {
  AgentExecution,
  AlertItem,
  AnalyticsOverview,
  ApprovalRequestItem,
  CitizenComplaint,
  PredictionItem,
  SystemHealth,
  TankSimAction,
  WasteBin,
  WasteCollectionLog,
  WaterTank,
} from "../types/aquacity";

const API_BASE = "";

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      ...(options?.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      ...(options?.headers || {}),
    },
  });
  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const errBody = await res.json();
      detail = errBody.detail || detail;
    } catch {
      // ignore parse failure
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getHealth: () => request<SystemHealth>("/api/system/health"),
  toggleSimulation: (running: boolean) =>
    request<{ running: boolean; tick_count: number }>(`/api/system/simulation/toggle?running=${running}`, {
      method: "POST",
    }),
  manualTick: () => request<Record<string, any>>("/api/system/simulation/tick", { method: "POST" }),
  resetSeed: () => request<Record<string, any>>("/api/system/seed/reset", { method: "POST" }),

  getTanks: () => request<WaterTank[]>("/api/tanks"),
  simulateTank: (tankId: string, action: TankSimAction) =>
    request<{ message: string; tank: WaterTank }>(`/api/tanks/${tankId}/simulate`, {
      method: "POST",
      body: JSON.stringify({ action }),
    }),
  updateTankFlows: (tankId: string, inlet_rate_lpm: number, consumption_rate_lpm: number) =>
    request<WaterTank>(`/api/tanks/${tankId}/flows`, {
      method: "PATCH",
      body: JSON.stringify({ inlet_rate_lpm, consumption_rate_lpm }),
    }),

  getBins: () => request<WasteBin[]>("/api/waste/bins"),
  accumulateBin: (binId: string, delta_pct = 20) =>
    request<{ message: string; bin: WasteBin }>(`/api/waste/bins/${binId}/accumulate`, {
      method: "POST",
      body: JSON.stringify({ delta_pct }),
    }),
  collectBin: (binId: string, truck_id = "TRUCK-EV-01") =>
    request<{ message: string; bin: WasteBin; collection_log: WasteCollectionLog }>(
      `/api/waste/bins/${binId}/collect`,
      {
        method: "POST",
        body: JSON.stringify({ truck_id }),
      }
    ),
  getWasteHistory: () => request<WasteCollectionLog[]>("/api/waste/history"),

  getTelemetry: (entityId?: string) =>
    request<Array<Record<string, any>>>(`/api/telemetry${entityId ? `?entity_id=${entityId}` : ""}`),

  runAgents: (trigger = "manual_operator_run", simulate_insufficient_evidence_for?: string) =>
    request<Record<string, any>>("/api/agents/run", {
      method: "POST",
      body: JSON.stringify({ trigger, simulate_insufficient_evidence_for }),
    }),
  getExecutions: () => request<AgentExecution[]>("/api/agents/executions"),
  getApprovals: () => request<ApprovalRequestItem[]>("/api/agents/approvals"),
  decideApproval: (id: number, decision: "APPROVED" | "REJECTED", reviewed_by: string, reviewer_note: string) =>
    request<{ id: number; status: string; execution_note: string }>(`/api/agents/approvals/${id}/decide`, {
      method: "POST",
      body: JSON.stringify({ decision, reviewed_by, reviewer_note }),
    }),

  getPredictions: () => request<PredictionItem[]>("/api/predictions"),
  verifyPrediction: (id: number, verified_by: string, actual_outcome: string, accuracy_score: number) =>
    request<Record<string, any>>(`/api/predictions/${id}/verify`, {
      method: "POST",
      body: JSON.stringify({ verified_by, actual_outcome, accuracy_score }),
    }),

  getAlerts: () => request<AlertItem[]>("/api/alerts"),
  acknowledgeAlert: (id: number, actor: string, mark_false_alarm = false) =>
    request<Record<string, any>>(`/api/alerts/${id}/acknowledge`, {
      method: "POST",
      body: JSON.stringify({ actor, mark_false_alarm }),
    }),
  approveAlert: (id: number, actor: string) =>
    request<Record<string, any>>(`/api/alerts/${id}/approve`, {
      method: "POST",
      body: JSON.stringify({ actor }),
    }),

  getComplaints: (trackingCode?: string) =>
    request<CitizenComplaint[]>(
      `/api/complaints${trackingCode ? `?tracking_code=${encodeURIComponent(trackingCode)}` : ""}`
    ),
  submitComplaint: (formData: FormData) =>
    request<CitizenComplaint>("/api/complaints", {
      method: "POST",
      body: formData,
    }),
  verifyComplaint: (id: number, status: string, verified_by: string, admin_notes: string) =>
    request<CitizenComplaint>(`/api/complaints/${id}/verify`, {
      method: "POST",
      body: JSON.stringify({ status, verified_by, admin_notes }),
    }),

  getAnalytics: () => request<AnalyticsOverview>("/api/analytics/overview"),
  chat: (question: string) =>
    request<{ answer: string; confidence: number; citations: Array<{ source: string; label: string }> }>("/api/chat", {
      method: "POST",
      body: JSON.stringify({ question }),
    }),
};

export function createLiveWebSocket(onMessage: (data: Record<string, any>) => void, onStatus: (connected: boolean) => void) {
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  const wsUrl = `${protocol}//${window.location.host}/ws/live`;
  const ws = new WebSocket(wsUrl);
  ws.onopen = () => onStatus(true);
  ws.onclose = () => onStatus(false);
  ws.onerror = () => onStatus(false);
  ws.onmessage = (event) => {
    try {
      onMessage(JSON.parse(event.data));
    } catch {
      // ignore malformed messages
    }
  };
  return ws;
}
