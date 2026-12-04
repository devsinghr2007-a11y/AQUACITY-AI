import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Droplets,
  HardHat,
  Mail,
  MapPin,
  Phone,
  Recycle,
  Wrench,
} from "lucide-react";
import { api } from "../api/client";
import { SVCECampusCanvas } from "../components/SVCECampusCanvas";
import type {
  AuthUser,
  FocusTarget3D,
  ViewKey,
  WasteBin,
  WaterTank,
  WorkNotificationItem,
} from "../types/aquacity";

interface WorkerPortalViewProps {
  currentUser: AuthUser;
  tanks: WaterTank[];
  bins: WasteBin[];
  onRefresh: () => Promise<void>;
  onNavigate: (view: ViewKey) => void;
  onNotify: (title: string, message: string, severity: "info" | "success" | "warning" | "critical") => void;
}

export const WorkerPortalView: React.FC<WorkerPortalViewProps> = ({
  currentUser,
  tanks,
  bins,
  onRefresh,
  onNavigate,
  onNotify,
}) => {
  const [tasks, setTasks] = useState<WorkNotificationItem[]>([]);
  const [focusTarget, setFocusTarget] = useState<FocusTarget3D | null>(null);
  const [selectedTaskId, setSelectedTaskId] = useState<number | null>(null);
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [busyId, setBusyId] = useState<number | null>(null);

  const loadTasks = useCallback(async () => {
    const rows = await api.getWorkNotifications({
      target_role: "WORKER",
      approval_status: "DISPATCHED",
      work_type: currentUser.work_type || "ALL",
    });
    setTasks(rows);
    if (!focusTarget && rows.length > 0) {
      const firstOpen = rows.find((r) => r.task_status !== "COMPLETED") || rows[0];
      setSelectedTaskId(firstOpen.id);
      setFocusTarget({
        x: firstOpen.focus_coords.x,
        y: firstOpen.focus_coords.y,
        z: firstOpen.focus_coords.z,
        label: `${firstOpen.title} (${firstOpen.zone})`,
        kind: firstOpen.event_type === "WATER_LEAK" ? "WATER_LEAK" : "BIN_FULL",
      });
    }
  }, [currentUser.work_type, focusTarget]);

  useEffect(() => {
    loadTasks();
    const t = setInterval(loadTasks, 6000);
    return () => clearInterval(t);
  }, [loadTasks]);

  const openTasks = tasks.filter((t) => t.task_status !== "COMPLETED");
  const completedTasks = tasks.filter((t) => t.task_status === "COMPLETED");

  const handlePin3D = (task: WorkNotificationItem) => {
    setSelectedTaskId(task.id);
    setFocusTarget({
      x: task.focus_coords.x,
      y: task.focus_coords.y,
      z: task.focus_coords.z,
      label: `${task.title} — ${task.zone}`,
      kind: task.event_type === "WATER_LEAK" ? "WATER_LEAK" : "BIN_FULL",
    });
  };

  const handleComplete = async (task: WorkNotificationItem) => {
    setBusyId(task.id);
    try {
      const res = await api.completeWorkNotification(task.id, {
        worker_name: currentUser.name,
        worker_email: currentUser.email,
        resolution_note: notes[task.id] || "Inspected 3D block location and completed service on site.",
      });
      onNotify("Work Order Completed", res.action_summary, "success");
      await Promise.all([loadTasks(), onRefresh()]);
    } catch (err: any) {
      onNotify("Completion Error", err.message || "Unable to complete work order", "critical");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Verified Worker Header */}
      <div className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/30 bg-amber-500/5 p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-amber-400/40 bg-amber-500/15">
            <HardHat className="h-6 w-6 text-amber-300" />
          </div>
          <div>
            <h2 className="font-display text-xl font-bold text-white">
              Worker Dispatch Portal — {currentUser.name}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
              <span className="rounded-full border border-cyan-400/40 bg-cyan-500/15 px-2.5 py-0.5 font-mono text-[10px] font-bold text-cyan-200">
                WORK TYPE: {(currentUser.work_type || "GENERAL").replace(/_/g, " ")}
              </span>
              <span className="flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                <Mail className="h-3 w-3" /> Email Verified ({currentUser.email})
              </span>
              {currentUser.mobile_number && (
                <span className="flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                  <Phone className="h-3 w-3" /> Mobile Verified ({currentUser.mobile_number})
                </span>
              )}
            </div>
          </div>
        </div>
        <div className="text-right text-xs">
          <p className="font-mono text-lg font-bold text-amber-300">{openTasks.length} Active Tasks</p>
          <p className="text-slate-400">{completedTasks.length} completed</p>
        </div>
      </div>

      {/* Split Layout: Admin-Approved Task Notifications + Interactive 3D SVCE Locator */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="space-y-3 xl:col-span-5">
          <div className="glass-panel rounded-2xl p-4">
            <h3 className="font-display text-base font-bold text-white">
              Admin-Approved Notifications ({openTasks.length})
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">
              Only notifications explicitly approved by the SVCE Admin/Owner appear here. Click <strong>Show in 3D Block</strong> to inspect the exact site before repairing or emptying bins.
            </p>

            <div className="mt-3 space-y-3">
              {openTasks.length === 0 ? (
                <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-4 text-xs text-emerald-200">
                  All Admin-approved tasks for your work type are currently cleared! Wait for new dispatches from Admin.
                </div>
              ) : (
                openTasks.map((t) => {
                  const isLeak = t.event_type === "WATER_LEAK";
                  const selected = selectedTaskId === t.id;
                  return (
                    <div
                      key={t.id}
                      className={`rounded-xl border p-3.5 text-xs transition ${
                        selected
                          ? "border-cyan-400/60 bg-cyan-500/10 shadow-lg"
                          : isLeak
                          ? "border-rose-500/35 bg-rose-500/10"
                          : "border-amber-400/35 bg-amber-500/10"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 font-mono text-[10px] font-bold text-white">
                          {isLeak ? (
                            <Droplets className="h-3.5 w-3.5 text-rose-400" />
                          ) : (
                            <Recycle className="h-3.5 w-3.5 text-amber-300" />
                          )}
                          {t.notification_code} · {t.entity_id}
                        </span>
                        <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-200">
                          ADMIN APPROVED
                        </span>
                      </div>

                      <h4 className="mt-1.5 font-display text-sm font-bold text-white">{t.title}</h4>
                      <p className="mt-1 text-slate-300">{t.description}</p>
                      <p className="mt-1 font-mono text-[10px] text-cyan-200">
                        Block: {t.block_id_3d} · Zone: {t.zone}
                      </p>

                      <input
                        value={notes[t.id] || ""}
                        onChange={(e) => setNotes((p) => ({ ...p, [t.id]: e.target.value }))}
                        placeholder={isLeak ? "Repair note (e.g., Replaced flange gasket)" : "Pickup note (e.g., Emptied wet bin to EV cart)"}
                        className="mt-2 w-full rounded-lg border border-white/15 bg-slate-950 px-2.5 py-1.5 text-[11px] text-white"
                      />

                      <div className="mt-2.5 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => handlePin3D(t)}
                          className="flex items-center gap-1 rounded-lg border border-sky-400/40 bg-sky-500/20 px-2.5 py-1.5 font-semibold text-sky-100 hover:bg-sky-500/30"
                        >
                          <MapPin className="h-3.5 w-3.5" />
                          Show in 3D Block
                        </button>
                        <button
                          type="button"
                          disabled={busyId === t.id}
                          onClick={() => handleComplete(t)}
                          className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-gradient-to-r from-emerald-500 to-cyan-500 px-3 py-1.5 font-bold text-slate-950 disabled:opacity-50"
                        >
                          {isLeak ? <Wrench className="h-3.5 w-3.5" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                          {busyId === t.id
                            ? "Updating Twin..."
                            : t.entity_type === "waste_bin"
                            ? "Empty Bin & Complete"
                            : isLeak
                            ? "Mark Repaired & Seal Leak"
                            : "Mark Cleaned & Done"}
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {completedTasks.length > 0 && (
              <div className="mt-4 border-t border-white/10 pt-3">
                <p className="font-mono text-[11px] font-semibold text-slate-400">
                  Recently Completed ({completedTasks.length})
                </p>
                <div className="mt-2 space-y-1.5">
                  {completedTasks.slice(0, 4).map((c) => (
                    <div key={c.id} className="rounded-lg border border-white/10 bg-black/25 px-3 py-2 text-[11px] text-slate-300">
                      <span className="font-bold text-emerald-300">{c.notification_code}</span> · {c.title} —{" "}
                      <span className="text-slate-400">{c.resolution_note}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Interactive 3D Campus Pinpoint Map for Worker */}
        <div className="glass-panel rounded-2xl p-4 xl:col-span-7">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-white">
              SVCE 3D Block Locator (Leakage &amp; Bin Pinpoint)
            </h3>
            <span className="font-mono text-[11px] text-cyan-300">
              {focusTarget ? `Focused: ${focusTarget.label}` : "Click any task to zoom 3D"}
            </span>
          </div>
          <SVCECampusCanvas
            tanks={tanks}
            bins={bins}
            height={540}
            focusTarget={focusTarget}
            onClearFocusTarget={() => setFocusTarget(null)}
            onNavigate={onNavigate}
            onCollectBin={async (binId) => {
              const matching = openTasks.find((t) => t.entity_id === binId);
              if (matching) {
                await handleComplete(matching);
              }
            }}
            onSelectTankForSim={() => {}}
          />
        </div>
      </div>
    </div>
  );
};
