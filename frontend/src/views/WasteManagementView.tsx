import React, { useState } from "react";
import { AlertCircle, History, MapPin, PlusCircle, Recycle, Truck } from "lucide-react";
import { WasteBin3DModel } from "../components/WasteBin3DModel";
import { ProvenanceBadge } from "../components/ProvenanceBadge";
import type { WasteBin, WasteCollectionLog } from "../types/aquacity";

interface WasteManagementViewProps {
  bins: WasteBin[];
  history: WasteCollectionLog[];
  onAccumulate: (binId: string, deltaPct?: number) => Promise<void>;
  onCollect: (binId: string, truckId?: string) => Promise<void>;
}

export const WasteManagementView: React.FC<WasteManagementViewProps> = ({
  bins,
  history,
  onAccumulate,
  onCollect,
}) => {
  const [selectedBinId, setSelectedBinId] = useState<string>(bins[0]?.id || "BIN-01");
  const [busy, setBusy] = useState(false);

  const selectedBin = bins.find((b) => b.id === selectedBinId) || bins[0];

  const handleAccumulate = async (delta: number) => {
    if (!selectedBin) return;
    setBusy(true);
    try {
      await onAccumulate(selectedBin.id, delta);
    } finally {
      setBusy(false);
    }
  };

  const handleCollect = async () => {
    if (!selectedBin) return;
    setBusy(true);
    try {
      await onCollect(selectedBin.id, "TRUCK-EV-01");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">Smart Waste Management</h2>
          <p className="text-sm text-slate-400">
            Interactive 3D smart bin monitors, dynamic accumulation simulation, overflow detection, and EV fleet collection history.
          </p>
        </div>
        <ProvenanceBadge source="VIRTUAL_IOT_SIMULATOR" />
      </div>

      {/* Bin Grid */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {bins.map((b) => {
          const active = selectedBin?.id === b.id;
          return (
            <button
              key={b.id}
              onClick={() => setSelectedBinId(b.id)}
              className={`glass-panel rounded-2xl p-4 text-left transition ${
                active ? "border-emerald-400/60 bg-emerald-500/10" : "hover:border-emerald-400/30"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-bold text-emerald-300">{b.id}</span>
                <span
                  className={`rounded-full px-2 py-0.5 font-mono text-[11px] ${
                    b.is_overflowing
                      ? "bg-rose-500/25 text-rose-200"
                      : b.fill_percentage >= 75
                      ? "bg-amber-500/25 text-amber-200"
                      : "bg-emerald-500/20 text-emerald-200"
                  }`}
                >
                  {b.fill_percentage}%
                </span>
              </div>
              <p className="mt-1 truncate text-sm font-semibold text-white">{b.name}</p>
              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px]">
                <span className="rounded border border-cyan-400/30 bg-cyan-500/10 px-1.5 py-0.5 font-mono text-cyan-200">
                  {b.waste_type}
                </span>
                <span className="rounded border border-amber-400/30 bg-amber-500/10 px-1.5 py-0.5 font-mono text-amber-200">
                  {b.suggested_priority || (b.is_overflowing ? "P1 - URGENT" : b.fill_percentage >= 75 ? "P2 - HIGH" : "P4 - LOW")}
                </span>
              </div>
              <p className="mt-1 flex items-center gap-1 text-xs text-slate-400">
                <MapPin className="h-3 w-3 text-cyan-400" />
                {b.zone} — {b.location_label}
              </p>
              <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className={`h-full transition-all duration-500 ${
                    b.is_overflowing ? "bg-rose-500" : b.fill_percentage >= 75 ? "bg-amber-400" : "bg-emerald-400"
                  }`}
                  style={{ width: `${Math.min(100, b.fill_percentage)}%` }}
                />
              </div>
            </button>
          );
        })}
      </div>

      {selectedBin && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* 3D Garbage Bin Model */}
          <div className="glass-panel rounded-2xl p-4 lg:col-span-6">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Recycle className="h-5 w-5 text-emerald-300" />
                <h3 className="font-display text-base font-semibold text-white">{selectedBin.name}</h3>
              </div>
              {selectedBin.is_overflowing && (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/25 px-2.5 py-0.5 font-mono text-xs text-rose-200">
                  <AlertCircle className="h-3.5 w-3.5" />
                  OVERFLOW DETECTED
                </span>
              )}
            </div>
            <WasteBin3DModel bin={selectedBin} height={350} />
          </div>

          {/* Controls + History */}
          <div className="space-y-4 lg:col-span-6">
            <div className="glass-panel rounded-2xl p-5">
              <h4 className="font-display text-sm font-semibold text-white">Bin Telemetry & Simulation Controls</h4>
              <div className="mt-3 grid grid-cols-2 gap-3 text-xs sm:grid-cols-5">
                <div className="rounded-xl border border-white/10 bg-black/30 p-3">
                  <p className="text-slate-400">Fill</p>
                  <p className="mt-1 font-mono text-lg font-bold text-emerald-300">{selectedBin.fill_percentage}%</p>
                </div>
                <div className="rounded-xl border border-white/10 bg-black/30 p-3">
                  <p className="text-slate-400">Category</p>
                  <p className="mt-1 font-mono text-sm font-bold text-cyan-200">{selectedBin.waste_type}</p>
                </div>
                <div className="rounded-xl border border-white/10 bg-black/30 p-3">
                  <p className="text-slate-400">Priority</p>
                  <p className="mt-1 font-mono text-xs font-bold text-rose-300">
                    {selectedBin.suggested_priority || (selectedBin.is_overflowing ? "P1 - URGENT" : "P3 - MEDIUM")}
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-black/30 p-3">
                  <p className="text-slate-400">Rate</p>
                  <p className="mt-1 font-mono text-base font-semibold text-cyan-300">
                    {selectedBin.accumulation_rate_kg_hr} kg/h
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-black/30 p-3">
                  <p className="text-slate-400">Status</p>
                  <p className="mt-1 font-mono text-xs font-semibold text-amber-300">{selectedBin.collection_status}</p>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-2.5">
                <button
                  disabled={busy}
                  onClick={() => handleAccumulate(22)}
                  className="flex items-center gap-2 rounded-xl border border-amber-400/40 bg-amber-500/15 px-4 py-2.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/25 disabled:opacity-50"
                >
                  <PlusCircle className="h-4 w-4" />
                  Simulate Accumulation (+22%)
                </button>
                <button
                  disabled={busy}
                  onClick={handleCollect}
                  className="flex items-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/20 px-4 py-2.5 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/30 disabled:opacity-50"
                >
                  <Truck className="h-4 w-4" />
                  Dispatch Collection & Empty
                </button>
              </div>
            </div>

            <div className="glass-panel rounded-2xl p-5">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <History className="h-4 w-4 text-cyan-300" />
                Recent Waste Collection History
              </div>
              <div className="mt-3 max-h-48 space-y-2 overflow-y-auto pr-1">
                {history.map((log) => (
                  <div
                    key={log.id}
                    className="flex items-center justify-between rounded-xl border border-white/10 bg-black/25 px-3 py-2 text-xs"
                  >
                    <div>
                      <span className="font-mono font-semibold text-emerald-300">{log.bin_id}</span>
                      <span className="mx-2 text-slate-500">·</span>
                      <span className="text-slate-200">{log.collected_kg.toFixed(1)} kg</span>
                      <span className="mx-2 text-slate-500">·</span>
                      <span className="font-mono text-cyan-300">{log.truck_id}</span>
                    </div>
                    <div className="text-right text-[11px] text-slate-400">
                      <span>Eff {(log.route_efficiency_score * 100).toFixed(0)}%</span>
                      <span className="ml-2 font-mono">{new Date(log.collected_at).toLocaleTimeString()}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
