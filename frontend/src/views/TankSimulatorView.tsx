import React from "react";
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  Droplets,
  Gauge,
  Power,
  PowerOff,
  RotateCcw,
  Waves,
} from "lucide-react";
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
  {
    action: "fill",
    code: "A",
    label: "Fill Tank",
    icon: ArrowUpFromLine,
    style: "border-cyan-400/40 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25",
  },
  {
    action: "drain",
    code: "B",
    label: "Drain Tank",
    icon: ArrowDownToLine,
    style: "border-blue-400/40 bg-blue-500/15 text-blue-200 hover:bg-blue-500/25",
  },
  {
    action: "leak",
    code: "C",
    label: "Simulate Leakage",
    icon: AlertTriangle,
    style: "border-amber-400/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25",
  },
  {
    action: "stop_supply",
    code: "D",
    label: "Stop Water Supply",
    icon: PowerOff,
    style: "border-rose-400/40 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25",
  },
  {
    action: "restore_supply",
    code: "E",
    label: "Restore Water Supply",
    icon: Power,
    style: "border-emerald-400/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25",
  },
  {
    action: "overflow",
    code: "F",
    label: "Simulate Overflow",
    icon: Waves,
    style: "border-purple-400/40 bg-purple-500/15 text-purple-200 hover:bg-purple-500/25",
  },
  {
    action: "reset",
    code: "G",
    label: "Reset Simulation",
    icon: RotateCcw,
    style: "border-slate-500/40 bg-slate-700/30 text-slate-200 hover:bg-slate-700/50",
  },
];

export const TankSimulatorView: React.FC<TankSimulatorViewProps> = ({
  tanks,
  selectedTankId,
  onSelectTank,
  onSimulateAction,
  busyAction,
}) => {
  const tank = tanks.find((t) => t.id === selectedTankId) || tanks[0];
  if (!tank) return <div className="glass-panel rounded-2xl p-6 text-slate-300">Loading tanks...</div>;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">Virtual Water Tank Simulator</h2>
          <p className="text-sm text-slate-400">
            Interactive 3D transparent tank hydraulics with animated water surface, pipe flow particles, and live backend telemetry dispatch.
          </p>
        </div>
        <ProvenanceBadge source={tank.data_source} />
      </div>

      {/* Tank selector tabs */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {tanks.map((t) => {
          const active = t.id === tank.id;
          return (
            <button
              key={t.id}
              onClick={() => onSelectTank(t.id)}
              className={`glass-panel rounded-2xl p-3.5 text-left transition ${
                active
                  ? "border-cyan-400/60 bg-cyan-500/15 shadow-lg shadow-cyan-500/10"
                  : "hover:border-cyan-400/30"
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
        {/* 3D Interactive Tank Canvas */}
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

        {/* Telemetry Readout + A-G Controls */}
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
                <p className="mt-1 font-mono text-lg font-bold text-cyan-300">
                  {tank.current_volume_liters.toLocaleString()} L
                </p>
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
                <p className="text-slate-400">Leakage Sensor</p>
                <p className={`mt-1 font-mono text-sm font-semibold ${tank.is_leaking ? "text-rose-400" : "text-slate-300"}`}>
                  {tank.is_leaking ? `${tank.leakage_rate_lpm} L/min LEAK` : "0.0 L/min (Sealed)"}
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
            <h4 className="font-display text-sm font-semibold text-white">Simulation Controls (Dispatches Live Telemetry)</h4>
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
    </div>
  );
};
