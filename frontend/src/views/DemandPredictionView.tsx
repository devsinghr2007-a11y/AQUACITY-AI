import React, { useEffect, useState } from "react";
import { BrainCircuit, Sparkles } from "lucide-react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "../api/client";
import { ProvenanceBadge } from "../components/ProvenanceBadge";

export const DemandPredictionView: React.FC = () => {
  const [students, setStudents] = useState(3450);
  const [attendance, setAttendance] = useState(88);
  const [rainfallMm, setRainfallMm] = useState(12);
  const [capacityL, setCapacityL] = useState(170000);
  const [horizonHrs, setHorizonHrs] = useState(24);
  const [pred, setPred] = useState<Record<string, any> | null>(null);
  const [loading, setLoading] = useState(false);

  const runForecast = async () => {
    setLoading(true);
    try {
      const res = await api.predictDemand({
        students_count: students,
        expected_attendance_pct: attendance,
        rainfall_mm: rainfallMm,
        tank_capacity_liters: capacityL,
        horizon_hours: horizonHrs,
      });
      setPred(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    runForecast();
  }, []);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">Smart Campus Water Demand Prediction (Scikit-learn)</h2>
          <p className="text-sm text-slate-400">
            Ridge regression forecasting trained on SVCE historical telemetry &amp; diurnal campus consumption baselines with explicit uncertainty bounds.
          </p>
        </div>
        <ProvenanceBadge source="AI_SIMULATION_FORECAST" />
      </div>

      <div className="glass-panel rounded-2xl p-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <label className="space-y-1 text-xs text-slate-300">
            <span>SVCE Students Count</span>
            <input type="number" value={students} onChange={(e) => setStudents(Number(e.target.value))} className="w-full rounded-xl border border-white/15 bg-slate-950 px-3 py-2 font-mono text-white" />
          </label>
          <label className="space-y-1 text-xs text-slate-300">
            <span>Expected Attendance (%)</span>
            <input type="number" min={10} max={100} value={attendance} onChange={(e) => setAttendance(Number(e.target.value))} className="w-full rounded-xl border border-white/15 bg-slate-950 px-3 py-2 font-mono text-white" />
          </label>
          <label className="space-y-1 text-xs text-slate-300">
            <span>Rainfall Assumption (mm)</span>
            <input type="number" min={0} max={300} value={rainfallMm} onChange={(e) => setRainfallMm(Number(e.target.value))} className="w-full rounded-xl border border-white/15 bg-slate-950 px-3 py-2 font-mono text-white" />
          </label>
          <label className="space-y-1 text-xs text-slate-300">
            <span>Total Tank Capacity (L)</span>
            <input type="number" step={5000} value={capacityL} onChange={(e) => setCapacityL(Number(e.target.value))} className="w-full rounded-xl border border-white/15 bg-slate-950 px-3 py-2 font-mono text-white" />
          </label>
          <div className="flex items-end">
            <button
              onClick={runForecast}
              disabled={loading}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 py-2.5 text-xs font-bold text-slate-950 hover:brightness-110"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {loading ? "Predicting..." : `Run ${horizonHrs}h ML Forecast`}
            </button>
          </div>
        </div>
      </div>

      {pred && (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="glass-panel rounded-2xl p-4 text-xs">
              <p className="text-slate-400">Est. {horizonHrs}h Demand</p>
              <p className="mt-1 font-mono text-xl font-bold text-cyan-300">{pred.estimated_total_demand_liters.toLocaleString()} L</p>
              <p className="mt-1 text-slate-400">Avg {pred.avg_demand_lpm} L/min</p>
            </div>
            <div className="glass-panel rounded-2xl p-4 text-xs">
              <p className="text-slate-400">Recommended Refill</p>
              <p className="mt-1 font-mono text-xl font-bold text-amber-300">{pred.recommended_refill_liters.toLocaleString()} L</p>
              <p className="mt-1 text-slate-400">Stored: {pred.current_stored_liters.toLocaleString()} L</p>
            </div>
            <div className="glass-panel rounded-2xl p-4 text-xs">
              <p className="text-slate-400">Shortage Risk Horizon</p>
              <p className={`mt-1 font-mono text-xl font-bold ${pred.shortage_risk_hour ? "text-rose-400" : "text-emerald-300"}`}>
                {pred.shortage_risk_hour ? `Hour +${pred.shortage_risk_hour}h` : "No Shortage"}
              </p>
              <p className="mt-1 text-slate-400">15% critical reserve floor</p>
            </div>
            <div className="glass-panel rounded-2xl p-4 text-xs">
              <p className="text-slate-400">Confidence &amp; Uncertainty</p>
              <p className="mt-1 font-mono text-xl font-bold text-emerald-300">{Math.round(pred.confidence_score * 100)}%</p>
              <p className="mt-1 text-slate-400">±{pred.uncertainty_pct}% bound ({pred.historical_samples_count} samples)</p>
            </div>
          </div>

          <div className="glass-panel rounded-2xl p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BrainCircuit className="h-5 w-5 text-purple-300" />
                <h3 className="font-display text-base font-semibold text-white">{pred.model_used}</h3>
              </div>
              <span className="font-mono text-[11px] text-amber-200">
                {pred.augmented_with_synthetic_baseline ? "Historical + Synthetic Baseline Augmentation" : "Historical Telemetry Trained"}
              </span>
            </div>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={pred.forecast_series}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                  <XAxis dataKey="hour_offset" stroke="#94a3b8" fontSize={11} />
                  <YAxis stroke="#94a3b8" fontSize={11} />
                  <Tooltip contentStyle={{ backgroundColor: "#090f20", borderColor: "rgba(34,211,238,0.3)", borderRadius: 12, fontSize: 12 }} />
                  <Area type="monotone" dataKey="upper_lpm" name="Upper Bound (L/min)" stroke="#a855f7" fill="#a855f715" strokeDasharray="4 4" />
                  <Area type="monotone" dataKey="predicted_lpm" name="Predicted Demand (L/min)" stroke="#22d3ee" fill="#22d3ee33" strokeWidth={2.5} />
                  <Area type="monotone" dataKey="lower_lpm" name="Lower Bound (L/min)" stroke="#38bdf8" fill="transparent" strokeDasharray="4 4" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-3 space-y-1 border-t border-white/10 pt-3 text-xs text-slate-300">
              {pred.assumptions?.map((a: string, i: number) => (
                <p key={i}>• {a}</p>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
