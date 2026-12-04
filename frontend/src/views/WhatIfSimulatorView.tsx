import React, { useEffect, useState } from "react";
import { AlertTriangle, FlaskConical, Play, ShieldCheck } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "../api/client";
import { ProvenanceBadge } from "../components/ProvenanceBadge";
import type { WaterTank } from "../types/aquacity";

interface WhatIfSimulatorViewProps {
  tanks: WaterTank[];
}

const SCENARIOS = [
  { key: "consumption_up_40", label: "1. Water consumption increases by 40%" },
  { key: "tank_unavailable", label: "2. A water tank becomes unavailable" },
  { key: "pipeline_leak", label: "3. A pipeline starts leaking" },
  { key: "rainfall_decrease", label: "4. Rainfall decreases" },
  { key: "bins_full", label: "5. Multiple dustbins become full" },
  { key: "collection_delayed", label: "6. Waste collection is delayed" },
  { key: "attendance_increase", label: "7. Student attendance increases" },
  { key: "supply_interrupted", label: "8. Water supply is interrupted" },
];

export const WhatIfSimulatorView: React.FC<WhatIfSimulatorViewProps> = ({ tanks }) => {
  const [scenarioKey, setScenarioKey] = useState(SCENARIOS[0].key);
  const [targetTank, setTargetTank] = useState("TANK-02");
  const [result, setResult] = useState<Record<string, any> | null>(null);
  const [running, setRunning] = useState(false);

  const run = async (key = scenarioKey, tid = targetTank) => {
    setRunning(true);
    try {
      const res = await api.runScenario({ scenario_key: key, target_tank_id: tid });
      setResult(res);
    } finally {
      setRunning(false);
    }
  };

  useEffect(() => {
    run(scenarioKey, targetTank);
  }, []);

  const compareChartData = result
    ? [
        { metric: "Reserve %", Baseline: result.baseline.reserve_pct, Simulated: result.simulated.reserve_pct },
        { metric: "Avg Bin Fill %", Baseline: result.baseline.avg_bin_fill_pct, Simulated: result.simulated.avg_bin_fill_pct },
        {
          metric: "Consumption (x10 L/m)",
          Baseline: Math.round(result.baseline.consumption_lpm / 10),
          Simulated: Math.round(result.simulated.consumption_lpm / 10),
        },
      ]
    : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">AI What-If Scenario Simulator</h2>
          <p className="text-sm text-slate-400">
            Stress-test SVCE Bengaluru water &amp; waste resilience across 8 contingency scenarios and compare normal vs. simulated impacts side-by-side.
          </p>
        </div>
        <ProvenanceBadge source="VIRTUAL_IOT_SIMULATOR" />
      </div>

      <div className="glass-panel rounded-2xl p-5">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
          {SCENARIOS.map((sc) => (
            <button
              key={sc.key}
              onClick={() => {
                setScenarioKey(sc.key);
                run(sc.key, targetTank);
              }}
              className={`rounded-xl border p-3 text-left text-xs font-semibold transition ${
                scenarioKey === sc.key
                  ? "border-cyan-400/60 bg-cyan-500/20 text-cyan-100"
                  : "border-white/10 bg-black/30 text-slate-300 hover:border-cyan-400/30"
              }`}
            >
              {sc.label}
            </button>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-400">Target Tank (for outage/leak scenarios):</span>
            <select
              value={targetTank}
              onChange={(e) => setTargetTank(e.target.value)}
              className="rounded-xl border border-white/15 bg-slate-950 px-3 py-1.5 text-xs text-white"
            >
              {(tanks.length ? tanks : [{ id: "TANK-01" }, { id: "TANK-02" }, { id: "TANK-03" }, { id: "TANK-04" }]).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.id}
                </option>
              ))}
            </select>
          </div>
          <button
            onClick={() => run(scenarioKey, targetTank)}
            disabled={running}
            className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-4 py-2 text-xs font-bold text-slate-950 hover:brightness-110"
          >
            <Play className="h-3.5 w-3.5" />
            {running ? "Simulating..." : "Run What-If Comparison"}
          </button>
        </div>
      </div>

      {result && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Side-by-Side Comparison */}
            <div className="glass-panel rounded-2xl p-5 lg:col-span-6">
              <div className="mb-3 flex items-center gap-2">
                <FlaskConical className="h-5 w-5 text-cyan-300" />
                <h3 className="font-display text-base font-bold text-white">{result.scenario_title}</h3>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/5 p-3.5">
                  <p className="font-mono text-[11px] font-bold text-emerald-300">NORMAL BASELINE</p>
                  <p className="mt-2 text-slate-300">Reserve: <strong className="text-white">{result.baseline.reserve_pct}%</strong></p>
                  <p className="text-slate-300">Usage: <strong className="text-white">{result.baseline.consumption_lpm} L/min</strong></p>
                  <p className="text-slate-300">Leakage: <strong className="text-white">{result.baseline.leakage_lpm} L/min</strong></p>
                  <p className="text-slate-300">Avg Bin Fill: <strong className="text-white">{result.baseline.avg_bin_fill_pct}%</strong></p>
                  <p className="text-slate-300">
                    Depletion: <strong>{result.baseline.est_depletion_hours ? `${result.baseline.est_depletion_hours}h` : "Stable"}</strong>
                  </p>
                </div>

                <div className="rounded-xl border border-rose-400/35 bg-rose-500/10 p-3.5">
                  <p className="font-mono text-[11px] font-bold text-rose-300">SIMULATED IMPACT</p>
                  <p className="mt-2 text-slate-200">Reserve: <strong className="text-rose-200">{result.simulated.reserve_pct}%</strong></p>
                  <p className="text-slate-200">Usage: <strong className="text-rose-200">{result.simulated.consumption_lpm} L/min</strong></p>
                  <p className="text-slate-200">Leakage: <strong className="text-rose-200">{result.simulated.leakage_lpm} L/min</strong></p>
                  <p className="text-slate-200">Avg Bin Fill: <strong className="text-rose-200">{result.simulated.avg_bin_fill_pct}%</strong></p>
                  <p className="text-slate-200">
                    Depletion: <strong className="text-rose-200">{result.simulated.est_depletion_hours ? `${result.simulated.est_depletion_hours}h` : "Stable"}</strong>
                  </p>
                </div>
              </div>

              <div className="mt-4 space-y-2 rounded-xl border border-amber-400/25 bg-amber-500/10 p-3 text-xs">
                <p className="flex items-center gap-1.5 font-semibold text-amber-200">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Estimated Resource Loss: {result.estimated_resource_loss}
                </p>
                <p className="text-slate-200">
                  <strong>Affected SVCE Locations:</strong> {result.affected_locations.join(" · ")}
                </p>
              </div>
            </div>

            <div className="glass-panel rounded-2xl p-5 lg:col-span-6">
              <h3 className="mb-3 font-display text-base font-semibold text-white">Baseline vs. Simulated Metrics</h3>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={compareChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                    <XAxis dataKey="metric" stroke="#94a3b8" fontSize={11} />
                    <YAxis stroke="#94a3b8" fontSize={11} />
                    <Tooltip contentStyle={{ backgroundColor: "#090f20", borderColor: "rgba(34,211,238,0.3)", borderRadius: 12, fontSize: 12 }} />
                    <Legend />
                    <Bar dataKey="Baseline" fill="#10b981" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="Simulated" fill="#f43f5e" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="mt-3 space-y-1.5">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                  <ShieldCheck className="h-4 w-4" />
                  Recommended Preventive Measures
                </p>
                {result.preventive_measures.map((m: string, i: number) => (
                  <p key={i} className="text-xs text-slate-300">
                    • {m}
                  </p>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
