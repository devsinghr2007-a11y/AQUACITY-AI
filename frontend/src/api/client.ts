import type {
  AgentExecution,
  AlertItem,
  AnalyticsOverview,
  ApprovalRequestItem,
  CitizenComplaint,
  PredictionItem,
  ResourceBookingItem,
  SystemHealth,
  TankSimAction,
  WasteBin,
  WasteCollectionLog,
  WaterTank,
  WorkNotificationItem,
  WorkerProfileItem,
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
    let conflictData: Record<string, any> | undefined;
    try {
      const errBody = await res.json();
      if (errBody?.detail && typeof errBody.detail === "object") {
        detail = errBody.detail.message || JSON.stringify(errBody.detail);
        conflictData = errBody.detail;
      } else {
        detail = errBody.detail || detail;
      }
    } catch {
      // ignore parse failure
    }
    const err = new Error(detail) as Error & { conflictData?: Record<string, any> };
    if (conflictData) err.conflictData = conflictData;
    throw err;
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
  verifyComplaint: (id: number, status: string, verified_by: string, admin_notes: string, assigned_team?: string) =>
    request<CitizenComplaint>(`/api/complaints/${id}/verify`, {
      method: "POST",
      body: JSON.stringify({ status, verified_by, admin_notes, assigned_team }),
    }),

  getAnalytics: () => request<AnalyticsOverview>("/api/analytics/overview"),
  chat: (question: string) =>
    request<{ answer: string; confidence: number; citations: Array<{ source: string; label: string }> }>("/api/chat", {
      method: "POST",
      body: JSON.stringify({ question }),
    }),

  // Phase 2-7 Intelligence, Sustainability, Optimization, Champions & Auth
  scanLeaks: () => request<Record<string, any>>("/api/leak-detective/scan"),
  actOnLeakAlert: (alertId: number, action: "acknowledge" | "investigate" | "resolve", actor = "SVCE Admin") =>
    request<Record<string, any>>(`/api/leak-detective/alerts/${alertId}/action`, {
      method: "POST",
      body: JSON.stringify({ action, actor }),
    }),
  simulateRainwater: (payload: {
    rainfall_mm: number;
    duration_hours: number;
    roof_area_m2: number;
    runoff_coefficient: number;
    tank_capacity_liters: number;
  }) =>
    request<Record<string, any>>("/api/rainwater/simulate", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  runScenario: (payload: Record<string, any>) =>
    request<Record<string, any>>("/api/scenarios/run", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  predictDemand: (payload: {
    students_count: number;
    expected_attendance_pct: number;
    rainfall_mm: number;
    tank_capacity_liters: number;
    horizon_hours: number;
  }) =>
    request<Record<string, any>>("/api/demand/predict", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  classifyWasteImage: (file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return request<Record<string, any>>("/api/waste/classify", { method: "POST", body: fd });
  },
  correctWasteClassification: (logId: number, corrected_category: string) =>
    request<Record<string, any>>(`/api/waste/classify/${logId}/correct`, {
      method: "POST",
      body: JSON.stringify({ corrected_category }),
    }),
  getWasteClassifications: () => request<Array<Record<string, any>>>("/api/waste/classifications"),
  optimizeWasteRoutes: (num_vehicles: number, min_fill_pct = 50) =>
    request<Record<string, any>>("/api/waste/optimize-route", {
      method: "POST",
      body: JSON.stringify({ num_vehicles, min_fill_pct }),
    }),
  getEmergencyIncidents: () => request<Record<string, any>>("/api/emergency/incidents"),
  getSustainabilityBreakdown: () => request<Record<string, any>>("/api/sustainability/breakdown"),
  calculateFinancials: (payload: {
    water_cost_per_1000l_inr: number;
    collection_cost_per_trip_inr: number;
    trips_per_week: number;
    proposed_upgrade_cost_inr: number;
  }) =>
    request<Record<string, any>>("/api/finance/calculate", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getChampions: () => request<Record<string, any>>("/api/champions"),
  awardChampion: (payload: {
    usn: string;
    student_name: string;
    department: string;
    activity_type: string;
    points: number;
  }) =>
    request<Record<string, any>>("/api/champions/award", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getCampuses: () => request<Array<Record<string, any>>>("/api/campuses"),
  registerCampus: (payload: Record<string, any>) =>
    request<Record<string, any>>("/api/campuses", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  login: (email: string, password: string, portal_origin = "CAMPUS_PORTAL") =>
    request<{ access_token: string; token_type: string; user: Record<string, any> }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password, portal_origin }),
    }),
  registerStaff: (payload: {
    full_name: string;
    department: string;
    occupation_type: string;
    mobile_number: string;
    email: string;
    password: string;
    email_otp?: string;
    mobile_otp?: string;
  }) =>
    request<{ access_token: string; token_type: string; user: Record<string, any> }>("/api/auth/register-staff", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getAdminLoginStats: () => request<Record<string, any>>("/api/admin/login-stats"),
  getOtpGatewayConfig: () => request<Record<string, any>>("/api/admin/otp-config"),
  saveOtpGatewayConfig: (payload: Record<string, any>) =>
    request<Record<string, any>>("/api/admin/otp-config", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getWaterDepletionIntelligence: () => request<Record<string, any>>("/api/water/depletion-intelligence"),
  getWaterEquityMonitor: () => request<Record<string, any>>("/api/water/equity-monitor"),
  getWasteOverflowPredictions: () => request<Record<string, any>>("/api/waste/overflow-predictions"),
  updateBookingOccupancy: (bookingId: number, occupancy_state: string) =>
    request<Record<string, any>>(`/api/resources/bookings/${bookingId}/occupancy`, {
      method: "POST",
      body: JSON.stringify({ occupancy_state }),
    }),
  updateResourceCapacity: (resourceId: string, capacity: number, actor_role = "ADMIN") =>
    request<{ id: string; name: string; capacity: number }>(`/api/resources/${resourceId}/capacity`, {
      method: "PATCH",
      body: JSON.stringify({ capacity, actor_role }),
    }),
  planDemandSpike: (payload: {
    department: string;
    resource_type: string;
    required_seats: number;
    booking_date: string;
    start_time: string;
    end_time: string;
    reason: string;
  }) =>
    request<Record<string, any>>("/api/resources/demand-spike", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  sendOtp: (target: string, channel: "EMAIL" | "MOBILE", purpose: "REGISTER" | "LOGIN" = "REGISTER") =>
    request<Record<string, any>>("/api/auth/send-otp", {
      method: "POST",
      body: JSON.stringify({ target, channel, purpose }),
    }),
  verifyOtp: (target: string, channel: "EMAIL" | "MOBILE", otp_code: string) =>
    request<{ verified: boolean; target: string; channel: string }>("/api/auth/verify-otp", {
      method: "POST",
      body: JSON.stringify({ target, channel, otp_code }),
    }),
  registerWorker: (payload: {
    full_name: string;
    work_type: string;
    mobile_number: string;
    email: string;
    password: string;
    department?: string;
    email_otp?: string;
    mobile_otp?: string;
  }) =>
    request<{ access_token: string; token_type: string; user: Record<string, any> }>("/api/auth/register-worker", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  registerStudent: (payload: {
    full_name: string;
    department: string;
    mobile_number: string;
    email: string;
    password: string;
    email_otp?: string;
    mobile_otp?: string;
  }) =>
    request<{ access_token: string; token_type: string; user: Record<string, any> }>("/api/auth/register-student", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // PS 3.2 Campus Resource Intelligence & Conflict-Free Booking
  getCampusResources: (resourceType?: string, date?: string) => {
    const params = new URLSearchParams();
    if (resourceType) params.set("resource_type", resourceType);
    if (date) params.set("date", date);
    const qs = params.toString();
    return request<Record<string, any>>(`/api/resources${qs ? `?${qs}` : ""}`);
  },
  getResourceBookings: (filters?: { booking_date?: string; resource_id?: string; booked_by_email?: string }) => {
    const params = new URLSearchParams();
    if (filters?.booking_date) params.set("booking_date", filters.booking_date);
    if (filters?.resource_id) params.set("resource_id", filters.resource_id);
    if (filters?.booked_by_email) params.set("booked_by_email", filters.booked_by_email);
    const qs = params.toString();
    return request<ResourceBookingItem[]>(`/api/resources/bookings${qs ? `?${qs}` : ""}`);
  },
  createResourceBooking: (payload: {
    resource_id: string;
    booked_by_email: string;
    booked_by_name: string;
    booked_by_role: string;
    department: string;
    purpose: string;
    booking_date: string;
    start_time: string;
    end_time: string;
    attendees_count: number;
  }) =>
    request<Record<string, any>>("/api/resources/bookings", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  cancelResourceBooking: (bookingId: number) =>
    request<Record<string, any>>(`/api/resources/bookings/${bookingId}/cancel`, { method: "POST" }),

  // Admin Approval & Worker Task Dispatch Notifications
  getWorkNotifications: (filters?: {
    work_type?: string;
    approval_status?: string;
    target_role?: string;
    task_status?: string;
  }) => {
    const params = new URLSearchParams();
    if (filters?.work_type) params.set("work_type", filters.work_type);
    if (filters?.approval_status) params.set("approval_status", filters.approval_status);
    if (filters?.target_role) params.set("target_role", filters.target_role);
    if (filters?.task_status) params.set("task_status", filters.task_status);
    const qs = params.toString();
    return request<WorkNotificationItem[]>(`/api/work-notifications${qs ? `?${qs}` : ""}`);
  },
  dispatchBinToWorker: (payload: {
    bin_id: string;
    admin_name?: string;
    assigned_worker_email?: string;
    assigned_worker_name?: string;
    note?: string;
  }) =>
    request<WorkNotificationItem>("/api/work-notifications/dispatch-bin", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  approveWorkNotification: (
    id: number,
    payload: { admin_name?: string; assigned_worker_email?: string; assigned_worker_name?: string; note?: string }
  ) =>
    request<WorkNotificationItem>(`/api/work-notifications/${id}/approve`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  rejectWorkNotification: (id: number) =>
    request<WorkNotificationItem>(`/api/work-notifications/${id}/reject`, { method: "POST" }),
  completeWorkNotification: (
    id: number,
    payload: { worker_name: string; worker_email?: string; resolution_note?: string }
  ) =>
    request<{ notification: WorkNotificationItem; action_summary: string }>(`/api/work-notifications/${id}/complete`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getWorkersDirectory: () => request<WorkerProfileItem[]>("/api/work-notifications/workers/directory"),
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
