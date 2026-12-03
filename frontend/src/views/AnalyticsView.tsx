import React from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BarChart3, CheckCircle2, Gauge, ShieldAlert } from "lucide-react";
import { StatCard } from "../components/StatCard";
import { ProvenanceBadge } from "../components/ProvenanceBadge";
import type { AnalyticsOverview } from "../types/aquacity";

interface AnalyticsViewProps {
  analytics: AnalyticsOverview | null;
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({ analytics }) => {
  if (!analytics) return <div className="glass-panel rounded-2xl p-6 text-slate-300">Loading analytics...</div>;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">System Analytics & AI Performance</h2>
          <p className="text-sm text-slate-400">{analytics.data_source_note}</p>
        </div>
        <ProvenanceBadge source="VIRTUAL_IOT_SIMULATOR" />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Prediction Accuracy"
          value={`${analytics.prediction_performance.avg_accuracy_pct}%`}
          subtitle={`${analytics.prediction_performance.verified_count} human-verified forecasts`}
          accent="emerald"
          icon={<CheckCircle2 className="h-5 w-5" />}
        />
        <StatCard
          title="False Alarm Rate"
          value={`${analytics.false_alarm_tracking.false_alarm_rate_pct}%`}
          subtitle={`${analytics.false_alarm_tracking.false_alarm_alerts} alert + ${analytics.false_alarm_tracking.false_alarm_predictions} pred flags`}
          accent="purple"
          icon={<ShieldAlert className="h-5 w-5" />}
        />
        <StatCard
          title="Water Reserve Util."
          value={`${analytics.resource_utilization.water_reserve_utilization_pct}%`}
          subtitle="Active municipal storage ratio"
          accent="cyan"
          icon={<Gauge className="h-5 w-5" />}
        />
        <StatCard
          title="EV Truck Route Eff."
          value={`${analytics.resource_utilization.avg_truck_efficiency_pct}%`}
          subtitle={`Waste capacity util: ${analytics.resource_utilization.waste_capacity_utilization_pct}%`}
          accent="blue"
          icon={<BarChart3 className="h-5 w-5" />}
        />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="glass-panel rounded-2xl p-5">
          <h3 className="mb-3 font-display text-base font-semibold text-white">Water Consumption Trends</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={analytics.water_trends}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="time" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} />
                <Tooltip contentStyle={{ backgroundColor: "#090f20", borderColor: "rgba(34,211,238,0.3)", borderRadius: 12 }} />
                <Area type="monotone" dataKey="total_consumption_lpm" stroke="#22d3ee" fill="rgba(34,211,238,0.22)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <h3 className="mb-3 font-display text-base font-semibold text-white">Waste Generation Trends</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={analytics.waste_trends}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="time" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} domain={[0, 100]} />
                <Tooltip contentStyle={{ backgroundColor: "#090f20", borderColor: "rgba(16,185,129,0.3)", borderRadius: 12 }} />
                <Line type="monotone" dataKey="avg_fill_pct" name="Avg Bin Fill %" stroke="#10b981" strokeWidth={2.5} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <h3 className="mb-3 font-display text-base font-semibold text-white">Tank Performance & Hydraulic Efficiency</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.tank_performance}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="id" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} domain={[0, 100]} />
                <Tooltip contentStyle={{ backgroundColor: "#090f20", borderColor: "rgba(59,130,246,0.3)", borderRadius: 12 }} />
                <Bar dataKey="fill_pct" name="Fill %" fill="#38bdf8" radius={[6, 6, 0, 0]} />
                <Bar dataKey="efficiency_score" name="Efficiency %" fill="#a855f7" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <h3 className="mb-3 font-display text-base font-semibold text-white">Collection Efficiency & Prediction Confidence</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.prediction_performance.recent_scores}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="entity_id" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} domain={[0, 100]} />
                <Tooltip contentStyle={{ backgroundColor: "#090f20", borderColor: "rgba(168,85,247,0.3)", borderRadius: 12 }} />
                <Bar dataKey="confidence_pct" name="Confidence %" fill="#22d3ee" radius={[6, 6, 0, 0]} />
                <Bar dataKey="accuracy_pct" name="Verified Score %" fill="#10b981" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};
