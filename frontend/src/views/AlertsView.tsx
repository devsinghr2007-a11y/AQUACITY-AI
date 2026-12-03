import React, { useState } from "react";
import { AlertTriangle, Bell, Check, CheckCircle2, ShieldAlert } from "lucide-react";
import { ProvenanceBadge } from "../components/ProvenanceBadge";
import type { AlertItem } from "../types/aquacity";

interface AlertsViewProps {
  alerts: AlertItem[];
  onAcknowledge: (id: number, falseAlarm?: boolean) => Promise<void>;
  onApprove: (id: number) => Promise<void>;
}

export const AlertsView: React.FC<AlertsViewProps> = ({ alerts, onAcknowledge, onApprove }) => {
  const [filter, setFilter] = useState<"ALL" | "CRITICAL" | "WARNING" | "NORMAL">("ALL");

  const visible = filter === "ALL" ? alerts : alerts.filter((a) => a.severity === filter);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">Alert Management Center</h2>
          <p className="text-sm text-slate-400">
            Real-time severity classification, acknowledgement workflow, false-alarm tracking, and administrator approval gates.
          </p>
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
                  <p className="text-xs text-slate-300">{a.description}</p>
                  <p className="font-mono text-[11px] text-slate-400">
                    Created: {new Date(a.created_at).toLocaleString()}
                    {a.acknowledged_by ? ` · Ack by ${a.acknowledged_by}` : ""}
                    {a.approved_by ? ` · Approved by ${a.approved_by}` : ""}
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
                        Acknowledge
                      </button>
                      <button
                        onClick={() => onAcknowledge(a.id, true)}
                        className="rounded-xl border border-slate-500/40 bg-slate-800/70 px-3 py-1.5 font-semibold text-slate-300 hover:bg-slate-700"
                      >
                        Mark False Alarm
                      </button>
                    </>
                  )}
                  {a.requires_approval && a.approval_status === "PENDING" && (
                    <button
                      onClick={() => onApprove(a.id)}
                      className="flex items-center gap-1 rounded-xl border border-emerald-400/40 bg-emerald-500/20 px-3 py-1.5 font-semibold text-emerald-200 hover:bg-emerald-500/30"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Admin Approve Action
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
