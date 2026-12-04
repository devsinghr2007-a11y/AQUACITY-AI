export type ViewKey =
  | "dashboard"
  | "digital-twin"
  | "tank-simulator"
  | "waste-management"
  | "campus-resources"
  | "worker-portal"
  | "ai-predictions"
  | "what-if"
  | "multi-agent"
  | "emergency-map"
  | "citizen-portal"
  | "sustainability"
  | "login-stats"
  | "reports"
  | "settings"
  | "chatbot"
  | "alerts"
  | "analytics";

export type TankSimAction =
  | "fill"
  | "drain"
  | "leak"
  | "stop_supply"
  | "restore_supply"
  | "overflow"
  | "reset";

export interface WaterTank {
  id: string;
  name: string;
  zone: string;
  x: number;
  y: number;
  z: number;
  capacity_liters: number;
  current_volume_liters: number;
  fill_percentage: number;
  inlet_rate_lpm: number;
  consumption_rate_lpm: number;
  leakage_rate_lpm: number;
  supply_active: boolean;
  is_leaking: boolean;
  is_overflowing: boolean;
  auto_shutoff_triggered?: boolean;
  simulation_mode: string;
  data_source: string;
  quality_ph: number;
  pressure_bar: number;
  depletion_minutes: number | null;
  last_telemetry_at: string;
}

export interface WasteBin {
  id: string;
  name: string;
  zone: string;
  location_label: string;
  x: number;
  y: number;
  z: number;
  capacity_kg: number;
  current_fill_kg: number;
  fill_percentage: number;
  accumulation_rate_kg_hr: number;
  is_overflowing: boolean;
  collection_status: string;
  waste_type: string;
  suggested_priority?: string;
  data_source: string;
  last_collected_at: string;
  last_telemetry_at: string;
}

export interface WasteCollectionLog {
  id: number;
  bin_id: string;
  collected_kg: number;
  truck_id: string;
  route_efficiency_score: number;
  data_source: string;
  collected_at: string;
}

export interface AlertItem {
  id: number;
  title: string;
  description: string;
  severity: "CRITICAL" | "WARNING" | "NORMAL";
  category: string;
  entity_id: string | null;
  data_source: string;
  status: "ACTIVE" | "ACKNOWLEDGED" | "RESOLVED" | "FALSE_ALARM";
  acknowledged_by: string | null;
  acknowledged_at: string | null;
  requires_approval: boolean;
  approval_status: string;
  approved_by: string | null;
  created_at: string;
}

export interface PredictionItem {
  id: number;
  target_type: string;
  entity_id: string;
  summary: string;
  predicted_value: number | null;
  predicted_unit: string;
  horizon_hours: number;
  confidence_score: number;
  uncertainty_margin: number;
  evidence_status: "SUFFICIENT" | "INSUFFICIENT_EVIDENCE";
  data_freshness_label: string;
  data_source: string;
  human_verified: boolean;
  verified_by: string | null;
  actual_outcome: string | null;
  accuracy_score: number | null;
  created_at: string;
}

export interface AgentMessage {
  agent: string;
  role: string;
  current_task?: string;
  timestamp: string;
  status: string;
  confidence?: number;
  summary: string;
  payload: Record<string, any>;
}

export interface AgentExecution {
  id: number;
  run_id: string;
  trigger: string;
  status: string;
  data_quality_score: number;
  anomalies_detected: number;
  messages: AgentMessage[];
  optimization_plan: {
    water_transfers: Array<{
      from_tank: string;
      to_tank: string;
      recommended_transfer_lpm: number;
      rationale: string;
    }>;
    leak_mitigations: Array<{
      tank_id: string;
      action: string;
      estimated_savings_lpm: number;
    }>;
    waste_collection_route: Array<{
      bin_id: string;
      name: string;
      zone: string;
      fill_percentage: number;
      segment_meters: number;
    }>;
    total_route_meters: number;
    estimated_fuel_savings_pct: number;
  };
  created_at: string;
}

export interface ApprovalRequestItem {
  id: number;
  run_id: string;
  action_type: string;
  title: string;
  rationale: string;
  target_entity_id: string;
  proposed_payload: Record<string, any>;
  confidence_score: number;
  risk_level: "LOW" | "MEDIUM" | "HIGH";
  status: "PENDING" | "APPROVED" | "REJECTED";
  reviewer_note: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
}

export interface CitizenComplaint {
  id: number;
  tracking_code: string;
  citizen_name: string;
  contact_info: string;
  category:
    | "WATER_SHORTAGE"
    | "WATER_LEAKAGE"
    | "WATER_WASTAGE"
    | "OVERFLOWING_BIN"
    | "UNCOLLECTED_WASTE"
    | "SANITATION_OTHER";
  location_text: string;
  zone: string;
  description: string;
  priority?: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  ai_recommendation?: string | null;
  qr_location_code?: string | null;
  assigned_team?: string | null;
  photo_url: string | null;
  status: string;
  data_source: string;
  admin_notes: string | null;
  verified_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface SystemHealth {
  status: string;
  software_only_mode: boolean;
  simulation_disclaimer: string;
  database: {
    backend: string;
    healthy: boolean;
    postgres_configured: boolean;
    using_fallback: boolean;
    mongodb?: Record<string, any>;
  };
  simulation: {
    running: boolean;
    tick_seconds: number;
    tick_count: number;
  };
  summary: {
    total_water_capacity_liters: number;
    current_water_availability_liters: number;
    total_consumption_lpm?: number;
    estimated_leakage_lpm?: number;
    monitored_tanks: number;
    total_waste_points: number;
    overflowing_bins?: number;
    campus_sustainability_score?: number;
    critical_alerts: number;
    warning_alerts: number;
    pending_approvals: number;
    citizen_complaints: number;
    last_agent_run_id: string | null;
    last_data_quality_score: number;
  };
}

export interface AnalyticsOverview {
  water_trends: Array<{ time: string; avg_consumption_lpm: number; total_consumption_lpm: number }>;
  waste_trends: Array<{ time: string; avg_fill_pct: number }>;
  tank_performance: Array<{
    id: string;
    name: string;
    zone: string;
    fill_pct: number;
    inlet_lpm: number;
    outflow_lpm: number;
    pressure_bar: number;
    efficiency_score: number;
  }>;
  collection_efficiency: Array<{
    truck_id: string;
    bin_id: string;
    collected_kg: number;
    efficiency_pct: number;
    time: string;
  }>;
  prediction_performance: {
    total_predictions: number;
    verified_count: number;
    avg_accuracy_pct: number;
    insufficient_evidence_count: number;
    recent_scores: Array<{
      entity_id: string;
      confidence_pct: number;
      accuracy_pct: number;
      evidence_status: string;
    }>;
  };
  false_alarm_tracking: {
    false_alarm_predictions: number;
    false_alarm_alerts: number;
    total_alerts: number;
    false_alarm_rate_pct: number;
  };
  resource_utilization: {
    water_reserve_utilization_pct: number;
    waste_capacity_utilization_pct: number;
    avg_truck_efficiency_pct: number;
  };
  data_source_note: string;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  severity: "info" | "success" | "warning" | "critical";
  timestamp: string;
}

export interface AuthUser {
  email: string;
  role: "ADMIN" | "STAFF" | "WORKER" | "STUDENT";
  work_type?: "GARBAGE_TAKER" | "PLUMBER_REPAIR" | "CLEANING_SANITATION" | "CAMPUS_MAINTENANCE" | "NONE";
  occupation_type?: string;
  name: string;
  mobile_number?: string;
  department?: string;
  email_verified?: boolean;
  mobile_verified?: boolean;
  access_token?: string;
}

export interface FocusTarget3D {
  x: number;
  y: number;
  z: number;
  label: string;
  kind?: "WATER_LEAK" | "BIN_FULL" | "COMPLAINT" | "RESOURCE";
}

export interface CampusResourceItem {
  id: string;
  name: string;
  resource_type: "CLASSROOM" | "LAB" | "EQUIPMENT" | "AUDITORIUM";
  building_block: string;
  block_id_3d: string;
  capacity: number;
  equipment_specs: string;
  weekly_hours_used: number;
  weekly_hours_available: number;
  utilization_pct: number;
  live_status: "AVAILABLE" | "OCCUPIED" | "MAINTENANCE";
  today_bookings_count: number;
  focus_coords: { x: number; y: number; z: number };
}

export interface ResourceBookingItem {
  id: number;
  booking_code: string;
  resource_id: string;
  resource_name: string;
  booked_by_email: string;
  booked_by_name: string;
  booked_by_role: string;
  department: string;
  purpose: string;
  booking_date: string;
  start_time: string;
  end_time: string;
  attendees_count: number;
  occupancy_state?: string;
  status: string;
  created_at: string;
}

export interface WorkNotificationItem {
  id: number;
  notification_code: string;
  event_type: "BIN_FULL" | "WATER_LEAK" | "TANK_FULL_AUTO_STOP" | "COMPLAINT_CLEANUP" | "RESOURCE_MAINTENANCE";
  title: string;
  description: string;
  entity_id: string;
  entity_type: string;
  zone: string;
  block_id_3d: string;
  focus_coords: { x: number; y: number; z: number };
  severity: string;
  target_role: string;
  target_work_type: string;
  approval_status: "PENDING_ADMIN_APPROVAL" | "DISPATCHED" | "ADMIN_ALERT_ONLY" | "REJECTED";
  task_status: "OPEN" | "IN_PROGRESS" | "COMPLETED" | "AUTO_STOPPED";
  approved_by: string | null;
  approved_at: string | null;
  assigned_worker_email: string | null;
  assigned_worker_name: string | null;
  completed_by: string | null;
  completed_at: string | null;
  resolution_note: string | null;
  data_source: string;
  created_at: string;
}

export interface WorkerProfileItem {
  id: number;
  full_name: string;
  email: string;
  mobile_number: string;
  work_type: string;
  department: string;
  email_verified: boolean;
  mobile_verified: boolean;
}
