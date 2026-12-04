import React, { useState } from "react";
import { Calendar, Download, FileText } from "lucide-react";
import { ProvenanceBadge } from "../components/ProvenanceBadge";
import type { PredictionItem, SystemHealth, WasteBin, WaterTank } from "../types/aquacity";

interface ReportsViewProps {
  health: SystemHealth | null;
  tanks: WaterTank[];
  bins: WasteBin[];
  predictions: PredictionItem[];
}

export const ReportsView: React.FC<ReportsViewProps> = ({ health, tanks, bins, predictions }) => {
  const [period, setPeriod] = useState<"daily" | "weekly" | "monthly">("weekly");
  const [startDate, setStartDate] = useState("2026-11-27");
  const [endDate, setEndDate] = useState("2026-12-04");

  const downloadPdf = () => {
    const url = `/api/reports/pdf?period=${period}&start_date=${encodeURIComponent(startDate)}&end_date=${encodeURIComponent(endDate)}`;
    window.open(url, "_blank");
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">AI Sustainability PDF Report Generator</h2>
          <p className="text-sm text-slate-400">
            Export daily, weekly, or monthly SVCE Bengaluru sustainability reports covering water, leakage, waste, rainwater, predictions &amp; recommendations.
          </p>
        </div>
        <ProvenanceBadge source="VIRTUAL_IOT_SIMULATOR" />
      </div>

      <div className="glass-panel rounded-2xl p-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
          <label className="space-y-1 text-xs text-slate-300">
            <span>Report Frequency</span>
            <select value={period} onChange={(e) => setPeriod(e.target.value as any)} className="w-full rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-white">
              <option value="daily">Daily Report</option>
              <option value="weekly">Weekly Report</option>
              <option value="monthly">Monthly Report</option>
            </select>
          </label>
          <label className="space-y-1 text-xs text-slate-300">
            <span className="flex items-center gap-1"><Calendar className="h-3.5 w-3.5" /> Start Date</span>
            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-white" />
          </label>
          <label className="space-y-1 text-xs text-slate-300">
            <span className="flex items-center gap-1"><Calendar className="h-3.5 w-3.5" /> End Date</span>
            <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-full rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-white" />
          </label>
          <div className="flex items-end">
            <button
              onClick={downloadPdf}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 py-2.5 text-xs font-bold text-slate-950 transition hover:brightness-110"
            >
              <Download className="h-4 w-4" />
              Download PDF Report
            </button>
          </div>
        </div>
      </div>

      {/* Report Preview */}
      <div className="glass-panel space-y-4 rounded-2xl p-6 text-xs">
        <div className="flex items-center gap-2 border-b border-white/10 pb-3">
          <FileText className="h-5 w-5 text-cyan-300" />
          <div>
            <h3 className="font-display text-base font-bold text-white">
              SVCE Bengaluru — {period.toUpperCase()} Sustainability Audit Preview
            </h3>
            <p className="text-slate-400">{startDate} to {endDate}</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-white/10 bg-black/30 p-3">
            <p className="text-slate-400">Water Availability</p>
            <p className="mt-1 font-mono text-base font-bold text-cyan-300">
              {((health?.summary.current_water_availability_liters ?? 0) / 1000).toFixed(1)}k L
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-black/30 p-3">
            <p className="text-slate-400">Est. Leakage</p>
            <p className="mt-1 font-mono text-base font-bold text-rose-300">
              {(health?.summary.estimated_leakage_lpm ?? 0).toFixed(1)} L/min
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-black/30 p-3">
            <p className="text-slate-400">Waste Pods</p>
            <p className="mt-1 font-mono text-base font-bold text-emerald-300">{bins.length} Monitored</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-black/30 p-3">
            <p className="text-slate-400">Sustainability Score</p>
            <p className="mt-1 font-mono text-base font-bold text-white">
              {health?.summary.campus_sustainability_score ?? 76.8} / 100
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-white/10 bg-black/25 p-4">
            <p className="font-semibold text-white">Included Water &amp; Leakage Summary</p>
            <ul className="mt-2 space-y-1 text-slate-300">
              {tanks.map((t) => (
                <li key={t.id}>• {t.id}: {t.fill_percentage}% ({t.consumption_rate_lpm} L/m usage{t.is_leaking ? `, ${t.leakage_rate_lpm} L/m leak` : ""})</li>
              ))}
            </ul>
          </div>
          <div className="rounded-xl border border-white/10 bg-black/25 p-4">
            <p className="font-semibold text-white">Included AI Forecast Highlights</p>
            <ul className="mt-2 space-y-1 text-slate-300">
              {predictions.slice(0, 4).map((p) => (
                <li key={p.id}>• [{p.entity_id}] {p.summary}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};
