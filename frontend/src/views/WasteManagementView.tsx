import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  History,
  MapPin,
  PlusCircle,
  Recycle,
  Route,
  Truck,
  Upload,
} from "lucide-react";
import { api } from "../api/client";
import { WasteBin3DModel } from "../components/WasteBin3DModel";
import { ProvenanceBadge } from "../components/ProvenanceBadge";
import type { WasteBin, WasteCollectionLog, WorkerProfileItem } from "../types/aquacity";

interface WasteManagementViewProps {
  bins: WasteBin[];
  history: WasteCollectionLog[];
  workers?: WorkerProfileItem[];
  adminName?: string;
  onNotify?: (title: string, message: string, level?: "info" | "warning" | "critical" | "success") => void;
  onRefresh?: () => Promise<void>;
  onAccumulate: (binId: string, deltaPct?: number) => Promise<void>;
  onCollect: (binId: string, truckId?: string) => Promise<void>;
}

const WASTE_CATEGORIES = ["Wet waste", "Dry waste", "Plastic", "Paper", "Metal", "Glass", "E-waste"];

export const WasteManagementView: React.FC<WasteManagementViewProps> = ({
  bins,
  history,
  workers = [],
  adminName = "SVCE Admin",
  onNotify,
  onRefresh,
  onAccumulate,
  onCollect,
}) => {
  const [selectedBinId, setSelectedBinId] = useState<string>(bins[0]?.id || "BIN-01");
  const [busy, setBusy] = useState(false);
  const [selectedWorkerEmail, setSelectedWorkerEmail] = useState<string>("");
  const [dispatchMsg, setDispatchMsg] = useState<string | null>(null);

  const garbageWorkers = workers.filter((w) => w.work_type === "GARBAGE_TAKER");
  const workerChoices = garbageWorkers.length > 0 ? garbageWorkers : workers;

  useEffect(() => {
    if (!selectedWorkerEmail && workerChoices.length > 0) {
      setSelectedWorkerEmail(workerChoices[0].email);
    }
  }, [workerChoices, selectedWorkerEmail]);

  // Module 7: AI Waste Sorting System
  const [wasteFile, setWasteFile] = useState<File | null>(null);
  const [classifying, setClassifying] = useState(false);
  const [sortResult, setSortResult] = useState<Record<string, any> | null>(null);
  const [manualCategory, setManualCategory] = useState("Plastic");

  // Module 8: OR-Tools Route Optimization + Overflow Prediction (#5)
  const [numVehicles, setNumVehicles] = useState(2);
  const [routePlan, setRoutePlan] = useState<Record<string, any> | null>(null);
  const [overflowPred, setOverflowPred] = useState<Record<string, any> | null>(null);
  const [optimizing, setOptimizing] = useState(false);

  const runOptimizeRoute = async (vehicles = numVehicles) => {
    setOptimizing(true);
    try {
      const [res, ovf] = await Promise.all([
        api.optimizeWasteRoutes(vehicles, 45),
        api.getWasteOverflowPredictions().catch(() => null),
      ]);
      setRoutePlan(res);
      if (ovf) setOverflowPred(ovf);
    } finally {
      setOptimizing(false);
    }
  };

  useEffect(() => {
    runOptimizeRoute(2);
  }, [bins]);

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

  const handleClassify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wasteFile) return;
    setClassifying(true);
    try {
      const res = await api.classifyWasteImage(wasteFile);
      setSortResult(res);
      setManualCategory(res.predicted_category);
    } finally {
      setClassifying(false);
    }
  };

  const handleManualCorrect = async () => {
    if (!sortResult?.id) return;
    const res = await api.correctWasteClassification(sortResult.id, manualCategory);
    setSortResult((prev) => (prev ? { ...prev, ...res } : res));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">
            Waste
          </h2>
        </div>
        <ProvenanceBadge source="VIRTUAL_IOT_SIMULATOR" />
      </div>

      {/* Bin Grid */}
      {overflowPred?.priority_queue && (
        <div className="glass-panel rounded-2xl p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-bold text-white">
                Overflow
              </h3>
            </div>
            <span className="rounded-full bg-rose-500/20 px-3 py-1 font-mono text-xs font-bold text-rose-200">
              {overflowPred.imminent_count} Urgent
            </span>
          </div>
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 lg:grid-cols-3 text-xs">
            {overflowPred.priority_queue.map((p: any) => (
              <div key={p.bin_id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-700/60 bg-slate-900/55 px-3.5 py-2.5">
                <div className="min-w-0 flex-1">
                  <span className="font-mono text-[10px] font-bold text-sky-300">#{p.collection_priority_rank} · {p.bin_id}</span>
                  <p className="truncate font-semibold text-white">{p.name}</p>
                  <p className="truncate text-[11px] text-slate-400">{p.zone}</p>
                </div>
                <div className="shrink-0 text-right">
                  <p className={`font-mono text-sm font-bold ${
                    p.hours_to_overflow <= 1.5 ? "text-rose-300" : p.hours_to_overflow <= 4.0 ? "text-amber-300" : "text-emerald-300"
                  }`}>
                    {p.hours_to_overflow === 0 ? "FULL" : `${p.hours_to_overflow}h`}
                  </p>
                  <p className="font-mono text-[10px] text-slate-400">{p.fill_percentage}%</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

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
                  {b.is_overflowing ? "P1" : b.fill_percentage >= 75 ? "P2" : "P4"}
                </span>
              </div>
              <p className="mt-1.5 flex items-center gap-1 truncate text-xs text-slate-400">
                <MapPin className="h-3 w-3 shrink-0 text-cyan-400" />
                <span className="truncate">{b.zone}</span>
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

          <div className="space-y-4 lg:col-span-6">
            <div className="glass-panel space-y-4 rounded-2xl p-5">
              <div className="flex items-center justify-between">
                <h4 className="font-display text-sm font-semibold text-white">Controls</h4>
                <span className="font-mono text-xs text-cyan-300">{selectedBin.id}</span>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-3 lg:grid-cols-5">
                <div className="rounded-xl border border-white/10 bg-black/30 p-3">
                  <p className="text-[11px] text-slate-400">Fill</p>
                  <p className="mt-1 font-mono text-base font-bold text-emerald-300">{selectedBin.fill_percentage}%</p>
                </div>
                <div className="rounded-xl border border-white/10 bg-black/30 p-3">
                  <p className="text-[11px] text-slate-400">Type</p>
                  <p className="mt-1 truncate font-mono text-xs font-bold text-cyan-200">{selectedBin.waste_type}</p>
                </div>
                <div className="rounded-xl border border-white/10 bg-black/30 p-3">
                  <p className="text-[11px] text-slate-400">Priority</p>
                  <p className="mt-1 font-mono text-sm font-bold text-rose-300">
                    {selectedBin.is_overflowing ? "P1" : selectedBin.fill_percentage >= 75 ? "P2" : "P4"}
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-black/30 p-3">
                  <p className="text-[11px] text-slate-400">Rate</p>
                  <p className="mt-1 font-mono text-sm font-semibold text-cyan-300">
                    {selectedBin.accumulation_rate_kg_hr} kg/h
                  </p>
                </div>
                <div className="col-span-2 rounded-xl border border-white/10 bg-black/30 p-3 sm:col-span-1">
                  <p className="text-[11px] text-slate-400">Status</p>
                  <p className="mt-1 truncate font-mono text-xs font-semibold text-amber-300">
                    {selectedBin.collection_status}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  disabled={busy}
                  onClick={() => handleAccumulate(22)}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-2.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/25 disabled:opacity-50"
                >
                  <PlusCircle className="h-4 w-4" />
                  +22% Fill
                </button>
                <button
                  disabled={busy}
                  onClick={handleCollect}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/20 px-3 py-2.5 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/30 disabled:opacity-50"
                >
                  <Truck className="h-4 w-4" />
                  Empty Bin
                </button>
              </div>

              {/* Admin -> Garbage Taker Request */}
              <div className="space-y-2 rounded-xl border border-cyan-400/25 bg-cyan-500/5 p-3">
                <p className="font-mono text-[11px] font-semibold text-cyan-200">Assign Worker</p>
                <div className="flex flex-wrap gap-2">
                  <select
                    value={selectedWorkerEmail}
                    onChange={(e) => setSelectedWorkerEmail(e.target.value)}
                    className="min-w-0 flex-1 rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-xs text-white"
                  >
                    {workerChoices.length === 0 ? (
                      <option value="">Garbage Taker Crew</option>
                    ) : (
                      workerChoices.map((w) => (
                        <option key={w.email} value={w.email}>
                          {w.full_name}
                        </option>
                      ))
                    )}
                  </select>
                  <button
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      setDispatchMsg(null);
                      try {
                        const target = workerChoices.find((w) => w.email === selectedWorkerEmail);
                        const res = await api.dispatchBinToWorker({
                          bin_id: selectedBin.id,
                          admin_name: adminName,
                          assigned_worker_email: target?.email,
                          assigned_worker_name: target?.full_name || "Garbage Taker Crew",
                        });
                        const msg = `Sent ${selectedBin.id} -> ${res.assigned_worker_name || "Worker"}`;
                        setDispatchMsg(msg);
                        onNotify?.("Sent", msg, "success");
                        await onRefresh?.();
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 transition hover:brightness-110 disabled:opacity-50"
                  >
                    Request Pickup
                  </button>
                </div>
                {dispatchMsg && (
                  <p className="font-mono text-[11px] text-emerald-300">{dispatchMsg}</p>
                )}
              </div>
            </div>

            <div className="glass-panel rounded-2xl p-5">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <History className="h-4 w-4 text-cyan-300" />
                History
              </div>
              <div className="mt-3 max-h-44 space-y-2 overflow-y-auto pr-1">
                {history.map((log) => (
                  <div key={log.id} className="flex items-center justify-between rounded-xl border border-white/10 bg-black/25 px-3 py-2 text-xs">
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

      {/* MODULE 7 & 8: AI WASTE SORTING + OR-TOOLS COLLECTION ROUTE */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="glass-panel rounded-2xl p-5 lg:col-span-6">
          <div className="mb-3 flex items-center gap-2">
            <Camera className="h-5 w-5 text-cyan-300" />
            <div>
              <h3 className="font-display text-base font-bold text-white">AI Waste Sorting System (7 Classes)</h3>
              <p className="text-xs text-slate-400">
                Upload a waste photo for Wet, Dry, Plastic, Paper, Metal, Glass, or E-waste classification with manual correction.
              </p>
            </div>
          </div>

          <form onSubmit={handleClassify} className="space-y-3">
            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-dashed border-cyan-400/35 bg-cyan-500/5 px-3.5 py-3 text-xs text-cyan-200 hover:bg-cyan-500/10">
              <span className="flex items-center gap-2">
                <Upload className="h-4 w-4" />
                {wasteFile ? wasteFile.name : "Upload Waste Image (PNG / JPG / WEBP)"}
              </span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => setWasteFile(e.target.files?.[0] || null)}
              />
            </label>
            <button
              type="submit"
              disabled={!wasteFile || classifying}
              className="w-full rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 py-2 text-xs font-bold text-slate-950 transition hover:brightness-110 disabled:opacity-50"
            >
              {classifying ? "Classifying Image..." : "Classify Waste Item"}
            </button>
          </form>

          {sortResult && (
            <div className="mt-4 space-y-2.5 rounded-xl border border-white/10 bg-black/35 p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-display text-sm font-bold text-emerald-300">
                  {sortResult.corrected_category || sortResult.predicted_category}
                </span>
                <span className="rounded-full bg-cyan-500/20 px-2.5 py-0.5 font-mono text-[11px] text-cyan-200">
                  Confidence: {Math.round((sortResult.confidence || 0.7) * 100)}%
                </span>
              </div>
              <p className="text-slate-200">
                <strong>Recommended Bin:</strong> {sortResult.recommended_bin}
              </p>
              <p className="text-slate-300">{sortResult.disposal_recommendation}</p>
              <p className="text-[11px] text-amber-200/90">{sortResult.disclaimer}</p>

              <div className="flex flex-wrap items-center gap-2 border-t border-white/10 pt-2.5">
                <span className="text-slate-400">Wrong classification? Correct:</span>
                <select
                  value={manualCategory}
                  onChange={(e) => setManualCategory(e.target.value)}
                  className="rounded-lg border border-white/15 bg-slate-950 px-2.5 py-1 text-xs text-white"
                >
                  {WASTE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleManualCorrect}
                  className="flex items-center gap-1 rounded-lg border border-emerald-400/40 bg-emerald-500/20 px-2.5 py-1 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/30"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Apply Correction
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="glass-panel rounded-2xl p-5 lg:col-span-6">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Route className="h-5 w-5 text-emerald-300" />
              <div>
                <h3 className="font-display text-base font-bold text-white">OR-Tools Smart Collection Route</h3>
                <p className="text-xs text-slate-400">Multi-vehicle SVCE route optimization starting from East Recovery Yard.</p>
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs">
              <label className="text-slate-300">Vehicles:</label>
              <select
                value={numVehicles}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  setNumVehicles(n);
                  runOptimizeRoute(n);
                }}
                className="rounded-lg border border-white/15 bg-slate-950 px-2 py-1 text-xs text-white"
              >
                {[1, 2, 3, 4].map((v) => (
                  <option key={v} value={v}>
                    {v} EV Truck{v > 1 ? "s" : ""}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {routePlan && (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-3 gap-2 rounded-xl border border-white/10 bg-black/30 p-3">
                <div>
                  <p className="text-slate-400">Solver</p>
                  <p className="font-mono font-bold text-cyan-300">{routePlan.solver}</p>
                </div>
                <div>
                  <p className="text-slate-400">Total Distance</p>
                  <p className="font-mono font-bold text-white">{routePlan.total_distance_meters} m</p>
                </div>
                <div>
                  <p className="text-slate-400">Est. Time</p>
                  <p className="font-mono font-bold text-emerald-300">{routePlan.estimated_total_minutes} min</p>
                </div>
              </div>

              <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
                {routePlan.routes?.map((r: any) => (
                  <div key={r.vehicle_id} className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3">
                    <div className="flex items-center justify-between font-mono text-[11px]">
                      <span className="font-bold text-emerald-300">{r.vehicle_id}</span>
                      <span className="text-slate-300">
                        {r.distance_meters} m · ~{r.estimated_minutes} min
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {r.stops.map((s: any, idx: number) => (
                        <span key={s.bin_id} className="rounded-lg border border-white/10 bg-black/40 px-2 py-1 text-[11px] text-slate-200">
                          {idx + 1}. {s.bin_id} ({s.fill_percentage}% · {s.waste_type})
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
                {optimizing && <p className="text-cyan-300">Solving OR-Tools VRP...</p>}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
