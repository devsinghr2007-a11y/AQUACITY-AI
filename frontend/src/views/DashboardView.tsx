import React from "react";
import {
  Activity,
  AlertTriangle,
  Bot,
  Box,
  Droplets,
  Gauge,
  Leaf,
  Recycle,
  ShieldCheck,
  Sparkles,
  Waves,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { StatCard } from "../components/StatCard";
import { ProvenanceBadge } from "../components/ProvenanceBadge";
import { SVCECampusCanvas } from "../components/SVCECampusCanvas";
import type {
  AgentExecution,
  AnalyticsOverview,
  PredictionItem,
  SystemHealth,
  TankSimAction,
  ViewKey,
  WasteBin,
  WaterTank,
} from "../types/aquacity";

interface DashboardViewProps {
  health: SystemHealth | null;
  tanks: WaterTank[];
  bins: WasteBin[];
  analytics: AnalyticsOverview | null;
  predictions: PredictionItem[];
  latestExecution: AgentExecution | null;
  onNavigate: (view: ViewKey) => void;
  onRunAgents: () => Promise<void>;
  runningAgents: boolean;
  onCollectBin: (binId: string) => Promise<void>;
  onSelectTankForSim: (tankId: string) => void;
  onSimulateTank?: (tankId: string, action: TankSimAction) => Promise<void>;
  busyAction?: string | null;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  health,
  tanks,
  bins,
  analytics,
  predictions,
  latestExecution,
  onNavigate,
  onRunAgents,
  runningAgents,
  onCollectBin,
  onSelectTankForSim,
  onSimulateTank,
  busyAction,
}) => {
  const totalCap = health?.summary.total_water_capacity_liters ?? tanks.reduce((a, b) => a + b.capacity_liters, 0);
  const totalAvail =
    health?.summary.current_water_availability_liters ?? tanks.reduce((a, b) => a + b.current_volume_liters, 0);
  const reservePct = totalCap > 0 ? ((totalAvail / totalCap) * 100).toFixed(1) : "0.0";
  const totalConsLpm =
    health?.summary.total_consumption_lpm ?? tanks.reduce((a, b) => a + b.consumption_rate_lpm, 0);
  const estLeakLpm =
    health?.summary.estimated_leakage_lpm ?? tanks.reduce((a, b) => a + (b.is_leaking ? b.leakage_rate_lpm : 0), 0);
  const avgWasteFill =
    bins.length > 0 ? (bins.reduce((a, b) => a + b.fill_percentage, 0) / bins.length).toFixed(1) : "0.0";
  const overflowingBins =
    health?.summary.overflowing_bins ?? bins.filter((b) => b.is_overflowing || b.fill_percentage >= 95).length;
  const sustainabilityScore = health?.summary.campus_sustainability_score ?? 82.5;
  const soonestDepletion = tanks
    .map((t) => t.depletion_minutes)
    .filter((m): m is number => m !== null && m !== undefined)
    .sort((a, b) => a - b)[0];
  const depletionLabel =
    soonestDepletion !== undefined
      ? `Soonest empty: ${Math.floor(soonestDepletion / 60)}h ${Math.round(soonestDepletion % 60)}m`
      : "All tanks stable inflow";

  return (
    <div className="space-y-5">
      {/* SVCE Bengaluru 3D Campus Hero (Main Visual Attraction) */}
      <div className="glass-panel relative overflow-hidden rounded-2xl p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <ProvenanceBadge source="VIRTUAL_IOT_SIMULATOR" />
              <span className="rounded-full border border-sky-400/35 bg-sky-500/15 px-2.5 py-0.5 font-mono text-[11px] text-sky-200">
                SVCE BENGALURU · VIDYANAGAR CAMPUS TWIN
              </span>
              <span className="rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[11px] text-emerald-200">
                SUSTAINABILITY {sustainabilityScore}/100
              </span>
            </div>
            <h2 className="mt-2 font-display text-2xl font-bold text-white md:text-3xl">
              SVCE AI Campus Control Centre
            </h2>
            <p className="mt-1 max-w-3xl text-sm text-slate-300">
              Interactive 3D digital twin of Sri Venkateshwara College of Engineering, Bengaluru — inspect buildings, simulate overhead &amp; underground water tanks, track waste collection routes, and coordinate 7 Trust-Aware AI agents.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <button
              onClick={() => onNavigate("digital-twin")}
              className="flex items-center gap-2 rounded-xl border border-cyan-400/40 bg-cyan-500/20 px-4 py-2.5 text-xs font-semibold text-cyan-100 transition hover:bg-cyan-500/30"
            >
              <Box className="h-4 w-4" />
              Fullscreen 3D Twin
            </button>
            <button
              disabled={runningAgents}
              onClick={onRunAgents}
              className="flex items-center gap-2 rounded-xl border border-purple-400/40 bg-purple-500/20 px-4 py-2.5 text-xs font-semibold text-purple-100 transition hover:bg-purple-500/30 disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" />
              {runningAgents ? "Running 7 Agents..." : "Run 7 AI Agents Now"}
            </button>
          </div>
        </div>

        <SVCECampusCanvas
          tanks={tanks}
          bins={bins}
          height={460}
          onNavigate={onNavigate}
          onCollectBin={onCollectBin}
          onSelectTankForSim={onSelectTankForSim}
          onSimulateTank={onSimulateTank}
          busyAction={busyAction}
        />
      </div>

      {/* Campus Control Centre KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Total Campus Water Capacity"
          value={`${(totalCap / 1000).toFixed(1)}k L`}
          subtitle={`${health?.summary.monitored_tanks ?? tanks.length} overhead & underground tanks`}
          accent="blue"
          badge="SIMULATED"
          icon={<Droplets className="h-5 w-5" />}
          onClick={() => onNavigate("tank-simulator")}
        />
        <StatCard
          title="Simulated Water Availability"
          value={`${(totalAvail / 1000).toFixed(1)}k L`}
          subtitle={`${reservePct}% reserve · ${depletionLabel}`}
          accent="cyan"
          badge="DEPLETION"
          icon={<Gauge className="h-5 w-5" />}
          onClick={() => onNavigate("tank-simulator")}
        />
        <StatCard
          title="Water Consumption & Leakage"
          value={`${totalConsLpm.toFixed(0)} L/m`}
          subtitle={`Est. leakage: ${estLeakLpm.toFixed(1)} L/min`}
          accent={estLeakLpm > 0 ? "amber" : "cyan"}
          badge="SIMULATED"
          icon={<Waves className="h-5 w-5" />}
          onClick={() => onNavigate("tank-simulator")}
        />
        <StatCard
          title="Campus Sustainability Score"
          value={`${sustainabilityScore} / 100`}
          subtitle={`Trust quality: ${Math.round((health?.summary.last_data_quality_score ?? 0.94) * 100)}%`}
          accent="emerald"
          badge="AI INDEX"
          icon={<Leaf className="h-5 w-5" />}
          onClick={() => onNavigate("analytics")}
        />
        <StatCard
          title="Total Campus Waste Bins"
          value={`${health?.summary.total_waste_points ?? bins.length} Bins`}
          subtitle={`General · Dry · Wet · Recyclable (${avgWasteFill}% avg)`}
          accent="emerald"
          badge="SIMULATED"
          icon={<Recycle className="h-5 w-5" />}
          onClick={() => onNavigate("waste-management")}
        />
        <StatCard
          title="Waste Collection & Overflows"
          value={`${overflowingBins} Overflow`}
          subtitle={`${bins.filter((b) => b.collection_status === "SCHEDULED").length} scheduled for EV pickup`}
          accent={overflowingBins > 0 ? "rose" : "emerald"}
          badge="ALERTING"
          icon={<AlertTriangle className="h-5 w-5" />}
          onClick={() => onNavigate("waste-management")}
        />
        <StatCard
          title="Active Campus Alerts"
          value={`${(health?.summary.critical_alerts ?? 0) + (health?.summary.warning_alerts ?? 0)}`}
          subtitle={`${health?.summary.critical_alerts ?? 0} critical · ${health?.summary.warning_alerts ?? 0} warnings`}
          accent={(health?.summary.critical_alerts ?? 0) > 0 ? "rose" : "amber"}
          badge="ALERTS"
          icon={<AlertTriangle className="h-5 w-5" />}
          onClick={() => onNavigate("alerts")}
        />
        <StatCard
          title="7-Agent Approvals Queue"
          value={`${health?.summary.pending_approvals ?? 0} Pending`}
          subtitle="Human-in-the-loop safety gate active"
          accent="purple"
          badge="VERIFIED"
          icon={<ShieldCheck className="h-5 w-5" />}
          onClick={() => onNavigate("multi-agent")}
        />
      </div>

      {/* Interactive Charts Row */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="glass-panel rounded-2xl p-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-semibold text-white">Water Consumption Telemetry</h3>
              <p className="text-xs text-slate-400">Simulated campus-wide outflow (L/min)</p>
            </div>
            <ProvenanceBadge source="VIRTUAL_IOT_SIMULATOR" compact />
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={analytics?.water_trends || []}>
                <defs>
                  <linearGradient id="waterGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#22d3ee" stopOpacity={0.45} />
                    <stop offset="95%" stopColor="#22d3ee" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="time" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#090f20",
                    borderColor: "rgba(34,211,238,0.3)",
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="total_consumption_lpm"
                  name="Total Consumption (L/min)"
                  stroke="#22d3ee"
                  fill="url(#waterGrad)"
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-semibold text-white">Campus Waste Fill Statistics</h3>
              <p className="text-xs text-slate-400">Current simulated fill % across SVCE smart bins</p>
            </div>
            <ProvenanceBadge source="VIRTUAL_IOT_SIMULATOR" compact />
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={bins}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="id" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} domain={[0, 100]} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#090f20",
                    borderColor: "rgba(16,185,129,0.3)",
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="fill_percentage" name="Fill %" fill="#10b981" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Bottom Row: AI Predictions + 7-Agent Activity */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="glass-panel rounded-2xl p-5 lg:col-span-7">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-white">AI Prediction Reports (Uncertainty-Aware)</h3>
            <button onClick={() => onNavigate("multi-agent")} className="text-xs font-medium text-cyan-300 hover:underline">
              Inspect Trust Details →
            </button>
          </div>
          <div className="space-y-2.5">
            {predictions.slice(0, 4).map((p) => (
              <div key={p.id} className="rounded-xl border border-white/10 bg-black/30 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-cyan-300">{p.entity_id}</span>
                    <span className="rounded bg-white/5 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                      {p.target_type}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {p.evidence_status === "INSUFFICIENT_EVIDENCE" ? (
                      <ProvenanceBadge source="INSUFFICIENT_EVIDENCE" compact />
                    ) : (
                      <span className="font-mono text-xs text-emerald-300">
                        Conf {Math.round(p.confidence_score * 100)}% · {p.data_freshness_label}
                      </span>
                    )}
                  </div>
                </div>
                <p className="mt-1.5 text-xs text-slate-300">{p.summary}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-5 lg:col-span-5">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bot className="h-4 w-4 text-purple-300" />
              <h3 className="font-display text-base font-semibold text-white">7-Agent Activity Status</h3>
            </div>
            <span className="font-mono text-[11px] text-slate-400">{latestExecution?.run_id || "—"}</span>
          </div>
          <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
            {(latestExecution?.messages || []).map((m, idx) => (
              <div key={idx} className="flex items-start gap-2.5 rounded-xl border border-white/10 bg-black/25 p-2.5 text-xs">
                <Activity className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-300" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-white">{m.agent}</span>
                    <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300">
                      {m.status}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-400">{m.summary}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
