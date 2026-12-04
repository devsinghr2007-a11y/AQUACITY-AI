import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  CheckCircle2,
  Droplets,
  Gauge,
  Power,
  PowerOff,
  RotateCcw,
  Search,
  ShieldAlert,
  Waves,
} from "lucide-react";
import { api } from "../api/client";
import { Tank3DModel } from "../components/Tank3DModel";
import { ProvenanceBadge } from "../components/ProvenanceBadge";
import type { TankSimAction, WaterTank } from "../types/aquacity";

interface TankSimulatorViewProps {
  tanks: WaterTank[];
  selectedTankId: string;
  onSelectTank: (id: string) => void;
  onSimulateAction: (tankId: string, action: TankSimAction) => Promise<void>;
  busyAction: string | null;
}

const CONTROLS: Array<{
  action: TankSimAction;
  code: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  style: string;
}> = [
  { action: "fill", code: "A", label: "Increase Level (Fill)", icon: ArrowUpFromLine, style: "border-cyan-400/40 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25" },
  { action: "drain", code: "B", label: "Decrease Level (Drain)", icon: ArrowDownToLine, style: "border-blue-400/40 bg-blue-500/15 text-blue-200 hover:bg-blue-500/25" },
  { action: "leak", code: "C", label: "Simulate Leakage", icon: AlertTriangle, style: "border-amber-400/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25" },
  { action: "stop_supply", code: "D", label: "Stop Water Supply", icon: PowerOff, style: "border-rose-400/40 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25" },
  { action: "restore_supply", code: "E", label: "Restore Water Supply", icon: Power, style: "border-emerald-400/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25" },
  { action: "overflow", code: "F", label: "Simulate Overflow", icon: Waves, style: "border-purple-400/40 bg-purple-500/15 text-purple-200 hover:bg-purple-500/25" },
  { action: "reset", code: "G", label: "Reset Simulation", icon: RotateCcw, style: "border-slate-500/40 bg-slate-700/30 text-slate-200 hover:bg-slate-700/50" },
];

export const TankSimulatorView: React.FC<TankSimulatorViewProps> = ({
  tanks,
  selectedTankId,
  onSelectTank,
  onSimulateAction,
  busyAction,
}) => {
  const [leakReport, setLeakReport] = useState<Record<string, any> | null>(null);
  const [depletionIntel, setDepletionIntel] = useState<Record<string, any> | null>(null);
  const [equityMonitor, setEquityMonitor] = useState<Record<string, any> | null>(null);
  const [scanning, setScanning] = useState(false);

  const runLeakScan = useCallback(async () => {
    setScanning(true);
    try {
      const [leakData, depData, eqData] = await Promise.all([
        api.scanLeaks(),
        api.getWaterDepletionIntelligence().catch(() => null),
        api.getWaterEquityMonitor().catch(() => null),
      ]);
      setLeakReport(leakData);
      if (depData) setDepletionIntel(depData);
      if (eqData) setEquityMonitor(eqData);
    } finally {
      setScanning(false);
    }
  }, []);

  useEffect(() => {
    runLeakScan();
  }, [runLeakScan, tanks]);

  const handleAlertAction = async (alertId: number, action: "acknowledge" | "investigate" | "resolve") => {
    await api.actOnLeakAlert(alertId, action);
    await runLeakScan();
  };

  const tank = tanks.find((t) => t.id === selectedTankId) || tanks[0];
  if (!tank) return <div className="glass-panel rounded-2xl p-6 text-slate-300">Loading tanks...</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">SVCE Water Management &amp; AI Leak Detective</h2>
          <p className="text-sm text-slate-400">
            Interactive 3D overhead &amp; underground tank hydraulics paired with indirect AI suspected-leakage diagnostics.
          </p>
        </div>
        <ProvenanceBadge source={tank.data_source} />
      </div>

      {/* Auto-Shutoff Notification Banner when Tank/Sump hits full capacity */}
      {(tank.auto_shutoff_triggered || tank.simulation_mode === "auto_shutoff_full") && (
        <div className="glass-panel flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-cyan-400/50 bg-cyan-500/15 px-4 py-3 text-xs text-cyan-100">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-cyan-300" />
            <span>
              <strong>Auto-Shutoff Protection Active:</strong> {tank.name} reached 100% capacity — inlet valve stopped automatically (0 L/min) and Admin has been notified to prevent overflow.
            </span>
          </div>
          <button
            onClick={() => onSimulateAction(tank.id, "drain")}
            className="rounded-lg border border-cyan-300/40 bg-cyan-500/20 px-3 py-1 font-semibold text-white"
          >
            Simulate Drawdown
          </button>
        </div>
      )}

      {/* Tank selector tabs */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {tanks.map((t) => {
          const active = t.id === tank.id;
          return (
            <button
              key={t.id}
              onClick={() => onSelectTank(t.id)}
              className={`glass-panel rounded-2xl p-3.5 text-left transition ${
                active ? "border-cyan-400/60 bg-cyan-500/15 shadow-lg shadow-cyan-500/10" : "hover:border-cyan-400/30"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-bold text-cyan-300">{t.id}</span>
                <span
                  className={`rounded-full px-2 py-0.5 font-mono text-[10px] ${
                    t.is_overflowing
                      ? "bg-purple-500/25 text-purple-200"
                      : t.fill_percentage <= 20 || !t.supply_active
                      ? "bg-rose-500/25 text-rose-200"
                      : t.is_leaking
                      ? "bg-amber-500/25 text-amber-200"
                      : "bg-emerald-500/20 text-emerald-200"
                  }`}
                >
                  {t.fill_percentage}%
                </span>
              </div>
              <p className="mt-1 truncate text-sm font-semibold text-white">{t.name}</p>
              <p className="text-xs text-slate-400">{t.zone}</p>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="glass-panel rounded-2xl p-4 lg:col-span-7">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Droplets className="h-5 w-5 text-cyan-300" />
              <h3 className="font-display text-base font-semibold text-white">
                {tank.name} ({tank.id})
              </h3>
            </div>
            <span className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 font-mono text-xs uppercase text-cyan-200">
              MODE: {tank.simulation_mode}
            </span>
          </div>

          <Tank3DModel tank={tank} height={410} />

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
            <span>Left Pipe: Supply Inlet ({tank.supply_active ? `${tank.inlet_rate_lpm} L/min` : "VALVE CLOSED"})</span>
            <span>Right Pipe: Distribution Outlet ({tank.consumption_rate_lpm} L/min)</span>
          </div>
        </div>

        <div className="space-y-4 lg:col-span-5">
          <div className="glass-panel rounded-2xl p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Gauge className="h-4 w-4 text-cyan-300" />
              Live Simulated Tank Telemetry
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl border border-white/10 bg-black/30 p-3">
                <p className="text-slate-400">Tank Capacity</p>
                <p className="mt-1 font-mono text-lg font-bold text-white">{tank.capacity_liters.toLocaleString()} L</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-black/30 p-3">
                <p className="text-slate-400">Current Volume</p>
                <p className="mt-1 font-mono text-lg font-bold text-cyan-300">{tank.current_volume_liters.toLocaleString()} L</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-black/30 p-3">
                <p className="text-slate-400">Consumption Rate</p>
                <p className="mt-1 font-mono text-base font-semibold text-emerald-300">{tank.consumption_rate_lpm} L/min</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-black/30 p-3">
                <p className="text-slate-400">Est. Depletion Time</p>
                <p className="mt-1 font-mono text-base font-semibold text-amber-300">
                  {tank.depletion_minutes !== null ? `${tank.depletion_minutes} min` : "Stable / Filling"}
                </p>
              </div>
              <div className="rounded-xl border border-white/10 bg-black/30 p-3">
                <p className="text-slate-400">Leakage Sensor (Sim)</p>
                <p className={`mt-1 font-mono text-sm font-semibold ${tank.is_leaking ? "text-rose-400" : "text-slate-300"}`}>
                  {tank.is_leaking ? `${tank.leakage_rate_lpm} L/min SUSPECTED` : "0.0 L/min (Sealed)"}
                </p>
              </div>
              <div className="rounded-xl border border-white/10 bg-black/30 p-3">
                <p className="text-slate-400">Pressure / pH</p>
                <p className="mt-1 font-mono text-sm font-semibold text-slate-200">
                  {tank.pressure_bar} bar · pH {tank.quality_ph}
                </p>
              </div>
            </div>
          </div>

          <div className="glass-panel rounded-2xl p-5">
            <h4 className="font-display text-sm font-semibold text-white">Simulation Controls</h4>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {CONTROLS.map((ctrl) => {
                const Icon = ctrl.icon;
                const isBusy = busyAction === `${tank.id}:${ctrl.action}`;
                return (
                  <button
                    key={ctrl.action}
                    disabled={Boolean(busyAction)}
                    onClick={() => onSimulateAction(tank.id, ctrl.action)}
                    className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-xs font-semibold transition disabled:opacity-50 ${ctrl.style} ${
                      ctrl.action === "reset" ? "sm:col-span-2" : ""
                    }`}
                  >
                    <span className="flex h-5 w-5 items-center justify-center rounded-md bg-black/35 font-mono text-[11px]">
                      {ctrl.code}
                    </span>
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{isBusy ? "Updating..." : ctrl.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* REQUIREMENTS #4 & #7: WATER DEPLETION INTELLIGENCE + WATER DISTRIBUTION EQUITY MONITOR */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="glass-panel space-y-3 rounded-2xl p-5 lg:col-span-6">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-bold text-white">
                Water Depletion Intelligence (Time Remaining)
              </h3>
              <p className="text-xs text-slate-400">
                Estimates exact runtime remaining before each SVCE tank or underground sump runs empty.
              </p>
            </div>
            {depletionIntel?.soonest_empty_label && (
              <span className="rounded-full border border-rose-400/35 bg-rose-500/15 px-3 py-1 font-mono text-[11px] font-bold text-rose-200">
                Soonest: {depletionIntel.soonest_empty_label}
              </span>
            )}
          </div>
          <div className="space-y-2.5 text-xs">
            {(depletionIntel?.tanks || []).map((dt: any) => (
              <div key={dt.tank_id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-700/60 bg-slate-900/50 px-3.5 py-2.5">
                <div>
                  <p className="font-semibold text-white">{dt.name}</p>
                  <p className="text-[11px] text-slate-400">
                    {dt.zone} · Drawdown: {dt.drawdown_liters_per_hour} L/hr
                  </p>
                </div>
                <div className="text-right">
                  <p className={`font-mono text-sm font-bold ${
                    dt.urgency === "CRITICAL" ? "text-rose-300" : dt.urgency === "HIGH" ? "text-amber-300" : "text-emerald-300"
                  }`}>
                    {dt.time_remaining_label}
                  </p>
                  <p className="font-mono text-[10px] text-slate-400">{dt.fill_percentage}% level</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="glass-panel space-y-3 rounded-2xl p-5 lg:col-span-6">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-bold text-white">
                Water Distribution Equity Monitor
              </h3>
              <p className="text-xs text-slate-400">
                Tracks how evenly available water reaches different campus blocks &amp; community zones.
              </p>
            </div>
            <span className={`rounded-full px-3 py-1 font-mono text-xs font-bold ${
              (equityMonitor?.equity_score ?? 80) >= 75 ? "bg-emerald-500/20 text-emerald-300" : "bg-amber-500/20 text-amber-200"
            }`}>
              Equity {equityMonitor?.equity_score ?? 0}/100
            </span>
          </div>
          <div className="space-y-2.5 text-xs">
            {(equityMonitor?.zones || []).map((z: any) => (
              <div key={z.zone} className="rounded-xl border border-slate-700/60 bg-slate-900/50 p-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-white">{z.zone}</span>
                  <span className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${
                    z.equity_status === "UNDERSERVED"
                      ? "bg-rose-500/20 text-rose-300"
                      : z.equity_status === "SURPLUS"
                      ? "bg-sky-500/20 text-sky-300"
                      : "bg-emerald-500/20 text-emerald-300"
                  }`}>
                    {z.equity_status} ({z.liters_per_capita} L/person)
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full ${z.equity_status === "UNDERSERVED" ? "bg-rose-500" : "bg-sky-400"}`}
                    style={{ width: `${Math.min(100, z.fill_percentage)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
          {equityMonitor?.rebalance_recommendation && (
            <p className="rounded-xl border border-sky-500/25 bg-sky-500/10 p-2.5 text-xs text-sky-200">
              {equityMonitor.rebalance_recommendation}
            </p>
          )}
        </div>
      </div>

      {/* MODULE 2: AI WATER LEAK DETECTIVE */}
      <div className="glass-panel rounded-2xl p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="h-5 w-5 text-rose-400" />
            <div>
              <h3 className="font-display text-lg font-bold text-white">AI Water Leak Detective</h3>
              <p className="text-xs text-slate-400">
                Compares simulated inlet vs. outflow &amp; pressure drops to flag suspected leaking pipeline sections (never claims physical confirmation without inspection).
              </p>
            </div>
          </div>
          <button
            onClick={runLeakScan}
            disabled={scanning}
            className="flex items-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-3.5 py-2 text-xs font-semibold text-cyan-100 hover:bg-cyan-500/25"
          >
            <Search className="h-3.5 w-3.5" />
            {scanning ? "Scanning..." : "Scan Pipelines Now"}
          </button>
        </div>

        {leakReport && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {leakReport.findings?.map((f: any) => (
                <div
                  key={f.tank_id}
                  className={`rounded-xl border p-4 text-xs ${
                    f.suspected_leak ? "border-rose-500/40 bg-rose-500/10" : "border-white/10 bg-black/30"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-cyan-300">
                      {f.pipe_id} · {f.tank_id}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                        f.suspected_leak ? "bg-rose-500/25 text-rose-200" : "bg-emerald-500/20 text-emerald-200"
                      }`}
                    >
                      {f.suspected_leak ? `SUSPECTED LEAK (${Math.round(f.detection_confidence * 100)}% CONF)` : "NOMINAL"}
                    </span>
                  </div>
                  <p className="mt-1 font-semibold text-white">{f.pipeline_section}</p>
                  <p className="mt-1 text-slate-300">
                    Inlet {f.inlet_lpm} L/m · Usage {f.consumption_lpm} L/m · Est. Loss:{" "}
                    <strong className={f.suspected_leak ? "text-rose-300" : "text-slate-200"}>
                      {f.estimated_loss_lpm} L/min ({f.estimated_loss_liters_per_day.toLocaleString()} L/day)
                    </strong>
                  </p>
                  <p className="mt-1 text-[11px] text-slate-400">
                    Affected Buildings: {f.affected_buildings.join(", ")}
                  </p>
                  {f.suspected_leak && (
                    <div className="mt-2 rounded-lg border border-amber-400/25 bg-amber-500/10 p-2 text-[11px] text-amber-100">
                      {f.disclaimer}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {leakReport.recent_water_alerts?.length > 0 && (
              <div className="space-y-2 border-t border-white/10 pt-3">
                <p className="text-xs font-semibold text-slate-300">Water Leak Alert Triage Actions</p>
                {leakReport.recent_water_alerts.slice(0, 4).map((a: any) => (
                  <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/25 px-3 py-2 text-xs">
                    <div>
                      <span className="font-semibold text-white">{a.title}</span>
                      <span className="ml-2 rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-cyan-200">
                        {a.status}
                      </span>
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        onClick={() => handleAlertAction(a.id, "acknowledge")}
                        className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] text-slate-200 hover:bg-white/10"
                      >
                        Acknowledge
                      </button>
                      <button
                        onClick={() => handleAlertAction(a.id, "investigate")}
                        className="rounded-lg border border-amber-400/35 bg-amber-500/15 px-2.5 py-1 text-[11px] text-amber-200 hover:bg-amber-500/25"
                      >
                        Investigate
                      </button>
                      <button
                        onClick={() => handleAlertAction(a.id, "resolve")}
                        className="flex items-center gap-1 rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-1 text-[11px] text-emerald-200 hover:bg-emerald-500/25"
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        Resolve
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
