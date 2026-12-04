import React, { useState } from "react";
import { AlertTriangle, Bell, Check, CheckCircle2, Droplets, MapPin, Recycle, Send, ShieldAlert, XCircle } from "lucide-react";
import { ProvenanceBadge } from "../components/ProvenanceBadge";
import type { AlertItem, FocusTarget3D, WorkNotificationItem, WorkerProfileItem } from "../types/aquacity";

interface AlertsViewProps {
  alerts: AlertItem[];
  workNotifications?: WorkNotificationItem[];
  workers?: WorkerProfileItem[];
  onAcknowledge: (id: number, falseAlarm?: boolean) => Promise<void>;
  onApprove: (id: number) => Promise<void>;
  onApproveWorkNotification?: (id: number, workerEmail?: string, workerName?: string) => Promise<void>;
  onRejectWorkNotification?: (id: number) => Promise<void>;
  onInspect3D?: (target: FocusTarget3D) => void;
}

export const AlertsView: React.FC<AlertsViewProps> = ({
  alerts,
  workNotifications = [],
  workers = [],
  onAcknowledge,
  onApprove,
  onApproveWorkNotification,
  onRejectWorkNotification,
  onInspect3D,
}) => {
  const [filter, setFilter] = useState<"ALL" | "CRITICAL" | "WARNING" | "NORMAL">("ALL");
  const [chosenWorker, setChosenWorker] = useState<Record<number, string>>({});

  const pendingDispatch = workNotifications.filter((w) => w.approval_status === "PENDING_ADMIN_APPROVAL");
  const autoStopped = workNotifications.filter((w) => w.event_type === "TANK_FULL_AUTO_STOP");
  const dispatched = workNotifications.filter((w) => w.approval_status === "DISPATCHED" && w.task_status !== "COMPLETED");
  const completedTasks = workNotifications.filter((w) => w.task_status === "COMPLETED");

  const visible = filter === "ALL" ? alerts : alerts.filter((a) => a.severity === filter);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">Alerts</h2>
        </div>
        <div className="flex gap-1.5 rounded-xl border border-white/10 bg-black/40 p-1 text-xs">
          {(["ALL", "CRITICAL", "WARNING", "NORMAL"] as const).map((sev) => (
            <button
              key={sev}
              onClick={() => setFilter(sev)}
              className={`rounded-lg px-3 py-1.5 font-mono font-semibold transition ${
                filter === sev ? "bg-cyan-500/25 text-cyan-200" : "text-slate-400 hover:text-white"
              }`}
            >
              {sev}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        {/* Tank/Sump Full Auto-Shutoff Notifications for Admin */}
        {autoStopped.length > 0 && (
          <div className="glass-panel space-y-2 rounded-2xl border border-cyan-400/40 bg-cyan-500/10 p-4">
            <h3 className="flex items-center gap-2 font-display text-sm font-bold text-cyan-200">
              <Droplets className="h-4 w-4 text-cyan-300" />
              Tank &amp; Sump Full Auto-Shutoff Notifications ({autoStopped.length})
            </h3>
            {autoStopped.slice(0, 4).map((w) => (
              <div key={w.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/35 px-3 py-2 text-xs">
                <div>
                  <p className="font-semibold text-white">{w.title}</p>
                  <p className="text-slate-300">{w.description}</p>
                </div>
                {onInspect3D && (
                  <button
                    onClick={() =>
                      onInspect3D({
                        x: w.focus_coords.x,
                        y: w.focus_coords.y,
                        z: w.focus_coords.z,
                        label: w.title,
                        kind: "WATER_LEAK",
                      })
                    }
                    className="flex items-center gap-1 rounded-lg border border-sky-400/40 bg-sky-500/20 px-2.5 py-1 text-[11px] font-semibold text-sky-100"
                  >
                    <MapPin className="h-3 w-3" />
                    Inspect 3D
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Admin Approval Queue to Dispatch Full Garbage Bins -> Garbage Takers & Leaks -> Repair Team */}
        <div className="glass-panel space-y-3 rounded-2xl border border-amber-400/35 bg-amber-500/5 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-bold text-white">
                Dispatch ({pendingDispatch.length} · {dispatched.length})
              </h3>
            </div>
          </div>

          {pendingDispatch.length === 0 ? (
            <p className="rounded-xl border border-white/10 bg-black/25 p-3 text-xs text-slate-400">
              Empty
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {pendingDispatch.map((wn) => {
                const matchingWorkers = workers.filter((wk) => wk.work_type === wn.target_work_type);
                const selectedEmail = chosenWorker[wn.id] || matchingWorkers[0]?.email || "";
                const selectedObj = matchingWorkers.find((wk) => wk.email === selectedEmail);
                const isLeak = wn.event_type === "WATER_LEAK";
                return (
                  <div
                    key={wn.id}
                    className={`rounded-xl border p-3.5 text-xs ${
                      isLeak ? "border-rose-500/40 bg-rose-500/10" : "border-amber-400/40 bg-amber-500/10"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 font-mono text-[10px] font-bold text-white">
                        {isLeak ? <Droplets className="h-3.5 w-3.5 text-rose-400" /> : <Recycle className="h-3.5 w-3.5 text-amber-300" />}
                        {wn.notification_code} · {isLeak ? "Plumbing" : "Garbage"}
                      </span>
                      <span className="rounded bg-black/40 px-2 py-0.5 font-mono text-[10px] text-amber-200">
                        Pending
                      </span>
                    </div>
                    <h4 className="mt-1 truncate font-display text-sm font-bold text-white">{wn.title}</h4>
                    <p className="mt-1 truncate font-mono text-[10px] text-cyan-200">{wn.block_id_3d} · {wn.zone}</p>

                    {matchingWorkers.length > 0 && (
                      <select
                        value={selectedEmail}
                        onChange={(e) => setChosenWorker((p) => ({ ...p, [wn.id]: e.target.value }))}
                        className="mt-2 w-full rounded-lg border border-white/15 bg-slate-950 px-2.5 py-1.5 text-[11px] text-white"
                      >
                        {matchingWorkers.map((wk) => (
                          <option key={wk.email} value={wk.email}>
                            {wk.full_name}
                          </option>
                        ))}
                      </select>
                    )}

                    <div className="mt-2.5 flex flex-wrap gap-2">
                      {onInspect3D && (
                        <button
                          onClick={() =>
                            onInspect3D({
                              x: wn.focus_coords.x,
                              y: wn.focus_coords.y,
                              z: wn.focus_coords.z,
                              label: wn.title,
                              kind: isLeak ? "WATER_LEAK" : "BIN_FULL",
                            })
                          }
                          className="flex items-center gap-1 rounded-lg border border-sky-400/40 bg-sky-500/15 px-2.5 py-1.5 font-semibold text-sky-100"
                        >
                          <MapPin className="h-3.5 w-3.5" /> 3D
                        </button>
                      )}
                      {onApproveWorkNotification && (
                        <button
                          onClick={() => onApproveWorkNotification(wn.id, selectedObj?.email, selectedObj?.full_name)}
                          className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-gradient-to-r from-emerald-500 to-cyan-500 px-3 py-1.5 font-bold text-slate-950"
                        >
                          <Send className="h-3.5 w-3.5" />
                          Approve
                        </button>
                      )}
                      {onRejectWorkNotification && (
                        <button
                          onClick={() => onRejectWorkNotification(wn.id)}
                          className="flex items-center gap-1 rounded-lg border border-white/15 bg-black/40 px-2.5 py-1.5 text-slate-300"
                        >
                          <XCircle className="h-3.5 w-3.5" /> Dismiss
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {completedTasks.length > 0 && (
          <div className="glass-panel space-y-2.5 rounded-2xl border border-emerald-400/30 bg-emerald-500/5 p-4">
            <h3 className="font-display text-sm font-bold text-emerald-200">
              Cleared ({completedTasks.length})
            </h3>
            <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
              {completedTasks.slice(0, 6).map((c) => (
                <div key={c.id} className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-xs">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-white">{c.entity_id} · {c.completed_by || "Worker"}</p>
                    <p className="truncate text-[11px] text-emerald-300">{c.resolution_note || "Cleared"}</p>
                  </div>
                  <span className="shrink-0 rounded bg-emerald-500/20 px-2 py-0.5 font-mono text-[10px] text-emerald-200">
                    Done
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {visible.map((a) => {
          const sevStyle =
            a.severity === "CRITICAL"
              ? "border-rose-500/40 bg-rose-500/10"
              : a.severity === "WARNING"
              ? "border-amber-400/35 bg-amber-500/10"
              : "border-emerald-400/30 bg-emerald-500/5";
          return (
            <div key={a.id} className={`glass-panel rounded-2xl border p-4 ${sevStyle}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {a.severity === "CRITICAL" ? (
                      <ShieldAlert className="h-4 w-4 text-rose-400" />
                    ) : a.severity === "WARNING" ? (
                      <AlertTriangle className="h-4 w-4 text-amber-300" />
                    ) : (
                      <Bell className="h-4 w-4 text-emerald-300" />
                    )}
                    <span className="font-mono text-xs font-bold text-white">{a.severity}</span>
                    <span className="rounded bg-white/10 px-2 py-0.5 font-mono text-[10px] text-slate-300">
                      {a.category}
                    </span>
                    <ProvenanceBadge source={a.data_source} compact />
                    <span className="rounded bg-black/40 px-2 py-0.5 font-mono text-[10px] text-cyan-300">
                      {a.status}
                    </span>
                  </div>
                  <h3 className="font-display text-base font-semibold text-white">{a.title}</h3>
                  <p className="font-mono text-[11px] text-slate-400">
                    {new Date(a.created_at).toLocaleTimeString()}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2 text-xs">
                  {a.status === "ACTIVE" && (
                    <>
                      <button
                        onClick={() => onAcknowledge(a.id, false)}
                        className="flex items-center gap-1 rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-3 py-1.5 font-semibold text-cyan-200 hover:bg-cyan-500/25"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Ack
                      </button>
                      <button
                        onClick={() => onAcknowledge(a.id, true)}
                        className="rounded-xl border border-slate-500/40 bg-slate-800/70 px-3 py-1.5 font-semibold text-slate-300 hover:bg-slate-700"
                      >
                        False
                      </button>
                    </>
                  )}
                  {a.requires_approval && a.approval_status === "PENDING" && (
                    <button
                      onClick={() => onApprove(a.id)}
                      className="flex items-center gap-1 rounded-xl border border-emerald-400/40 bg-emerald-500/20 px-3 py-1.5 font-semibold text-emerald-200 hover:bg-emerald-500/30"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Approve
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
