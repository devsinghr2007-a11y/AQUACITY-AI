import React, { useState } from "react";
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  FlaskConical,
  Play,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { ProvenanceBadge } from "../components/ProvenanceBadge";
import type { AgentExecution, ApprovalRequestItem, PredictionItem } from "../types/aquacity";

interface MultiAgentViewProps {
  executions: AgentExecution[];
  approvals: ApprovalRequestItem[];
  predictions: PredictionItem[];
  onRunAgents: (simulateInsufficientFor?: string) => Promise<void>;
  onDecideApproval: (id: number, decision: "APPROVED" | "REJECTED", note: string) => Promise<void>;
  onVerifyPrediction: (id: number, outcome: string, accuracy: number) => Promise<void>;
  runningAgents: boolean;
}

export const MultiAgentView: React.FC<MultiAgentViewProps> = ({
  executions,
  approvals,
  predictions,
  onRunAgents,
  onDecideApproval,
  onVerifyPrediction,
  runningAgents,
}) => {
  const [selectedRunIdx, setSelectedRunIdx] = useState(0);
  const [notes, setNotes] = useState<Record<number, string>>({});
  const latest = executions[selectedRunIdx] || executions[0];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">
            7-Agent LangGraph AI Control Centre
          </h2>
          <p className="text-sm text-slate-400">
            Seven specialized agents monitoring SVCE simulated telemetry, verifying data quality, forecasting demand, optimizing routes, raising alerts, and gating actions through Administrator Approval.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            disabled={runningAgents}
            onClick={() => onRunAgents()}
            className="flex items-center gap-2 rounded-xl border border-cyan-400/40 bg-cyan-500/20 px-4 py-2 text-xs font-semibold text-cyan-100 transition hover:bg-cyan-500/30 disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            {runningAgents ? "Executing 7-Agent Graph..." : "Execute 7-Agent Graph"}
          </button>
          <button
            disabled={runningAgents}
            onClick={() => onRunAgents("TANK-03")}
            title="Clears TANK-03 telemetry samples to demonstrate Insufficient Evidence guard"
            className="flex items-center gap-2 rounded-xl border border-amber-400/40 bg-amber-500/15 px-3.5 py-2 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/25 disabled:opacity-50"
          >
            <FlaskConical className="h-3.5 w-3.5" />
            Test Insufficient-Evidence Guard
          </button>
        </div>
      </div>

      {/* Safety Guard Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-100">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-300" />
          <span>
            <strong>Autonomous Safety Guardrail:</strong> AI predictions and optimization plans never trigger physical valve or fleet actions automatically — every high-impact recommendation requires explicit Administrator Approval below.
          </span>
        </div>
        <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 font-mono text-[10px] text-emerald-200">
          HUMAN-IN-THE-LOOP ENFORCED
        </span>
      </div>

      {/* 7-Agent Animated Collaboration Network */}
      <div className="glass-panel rounded-2xl p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bot className="h-5 w-5 text-purple-300" />
            <h3 className="font-display text-base font-semibold text-white">
              Animated 7-Agent Communication Network ({latest?.run_id || "—"})
            </h3>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 font-mono text-emerald-300">
              Data Quality: {latest ? `${Math.round(latest.data_quality_score * 100)}%` : "—"}
            </span>
            <span className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 font-mono text-amber-300">
              Anomalies: {latest?.anomalies_detected ?? 0}
            </span>
          </div>
        </div>

        {/* Live Animated Pipeline Connectors */}
        <div className="mb-4 flex flex-wrap items-center justify-center gap-1.5 rounded-xl border border-cyan-500/20 bg-slate-950/60 p-3">
          {(latest?.messages || []).map((msg, idx) => (
            <React.Fragment key={msg.agent}>
              <div className="flex items-center gap-1.5 rounded-lg border border-cyan-400/35 bg-cyan-500/10 px-2.5 py-1.5 text-[11px]">
                <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
                <span className="font-semibold text-white">{msg.agent.replace("Agent", "")}</span>
              </div>
              {idx < (latest?.messages.length ?? 0) - 1 && (
                <div className="flex items-center gap-0.5 text-cyan-400">
                  <span className="h-0.5 w-3 animate-pulse bg-cyan-400" />
                  <ArrowRight className="h-3 w-3" />
                </div>
              )}
            </React.Fragment>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          {(latest?.messages || []).map((msg, idx) => (
            <div key={idx} className="relative rounded-2xl border border-cyan-500/20 bg-black/35 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] text-cyan-400">AGENT 0{idx + 1}</span>
                <span className="rounded-full bg-purple-500/20 px-2 py-0.5 font-mono text-[10px] text-purple-200">
                  {msg.status}
                </span>
              </div>
              <h4 className="mt-1 font-display text-sm font-bold text-white">{msg.agent}</h4>
              <p className="text-[11px] text-slate-400">{msg.role}</p>
              {msg.current_task && (
                <p className="mt-2 rounded-lg border border-white/5 bg-white/5 px-2 py-1 text-[11px] text-cyan-200/90">
                  Task: {msg.current_task}
                </p>
              )}
              <p className="mt-2 text-xs leading-relaxed text-slate-200">{msg.summary}</p>
              <div className="mt-2.5 flex items-center justify-between border-t border-white/10 pt-2 text-[10px] text-slate-400">
                <span className="font-mono text-emerald-300">
                  Confidence: {msg.confidence !== undefined ? `${Math.round(msg.confidence * 100)}%` : "94%"}
                </span>
                <span className="font-mono">{new Date(msg.timestamp).toLocaleTimeString()}</span>
              </div>
              {idx < (latest?.messages.length ?? 0) - 1 && (
                <ArrowRight className="mt-1 hidden h-3.5 w-3.5 text-cyan-500/40 xl:block" />
              )}
            </div>
          ))}
        </div>

        {executions.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/10 pt-3 text-xs">
            <span className="text-slate-400">Activity History Runs:</span>
            {executions.slice(0, 6).map((ex, idx) => (
              <button
                key={ex.run_id}
                onClick={() => setSelectedRunIdx(idx)}
                className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] ${
                  idx === selectedRunIdx
                    ? "border-cyan-400/50 bg-cyan-500/20 text-cyan-200"
                    : "border-white/10 bg-white/5 text-slate-400"
                }`}
              >
                {ex.run_id} · {new Date(ex.created_at).toLocaleTimeString()}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Administrator Approval Queue + Trust-Aware Prediction Verification */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="glass-panel rounded-2xl p-5 lg:col-span-6">
          <div className="mb-3 flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-emerald-300" />
            <h3 className="font-display text-base font-semibold text-white">Supervisor Approval Workflows</h3>
          </div>
          <div className="max-h-96 space-y-3 overflow-y-auto pr-1">
            {approvals.length === 0 ? (
              <p className="text-xs text-slate-400">No approval requests queued yet.</p>
            ) : (
              approvals.map((req) => (
                <div key={req.id} className="rounded-xl border border-white/10 bg-black/30 p-3.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-cyan-300">{req.action_type}</span>
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded px-2 py-0.5 font-mono text-[10px] ${
                          req.risk_level === "HIGH"
                            ? "bg-rose-500/20 text-rose-300"
                            : req.risk_level === "MEDIUM"
                            ? "bg-amber-500/20 text-amber-300"
                            : "bg-emerald-500/20 text-emerald-300"
                        }`}
                      >
                        RISK: {req.risk_level}
                      </span>
                      <span className="rounded bg-white/10 px-2 py-0.5 font-mono text-[10px] text-slate-200">
                        {req.status}
                      </span>
                    </div>
                  </div>
                  <p className="mt-1.5 text-sm font-semibold text-white">{req.title}</p>
                  <p className="mt-1 text-slate-300">{req.rationale}</p>
                  <p className="mt-1 font-mono text-[11px] text-slate-400">
                    Confidence: {Math.round(req.confidence_score * 100)}% · Target: {req.target_entity_id}
                  </p>

                  {req.status === "PENDING" ? (
                    <div className="mt-3 space-y-2">
                      <input
                        type="text"
                        placeholder="Optional administrator decision note..."
                        value={notes[req.id] || ""}
                        onChange={(e) => setNotes((prev) => ({ ...prev, [req.id]: e.target.value }))}
                        className="w-full rounded-lg border border-white/10 bg-slate-950/70 px-3 py-1.5 text-xs text-slate-100 outline-none focus:border-cyan-400"
                      />
                      <div className="flex gap-2">
                        <button
                          onClick={() => onDecideApproval(req.id, "APPROVED", notes[req.id] || "Approved via Control Centre")}
                          className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-500/20 py-2 font-semibold text-emerald-200 ring-1 ring-emerald-400/40 hover:bg-emerald-500/30"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Approve &amp; Execute
                        </button>
                        <button
                          onClick={() => onDecideApproval(req.id, "REJECTED", notes[req.id] || "Rejected by admin")}
                          className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-rose-500/20 py-2 font-semibold text-rose-200 ring-1 ring-rose-400/40 hover:bg-rose-500/30"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Reject
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="mt-2 font-mono text-[11px] text-slate-400">
                      Reviewed by {req.reviewed_by} ({req.reviewer_note || "No note"})
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-5 lg:col-span-6">
          <div className="mb-3 flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-cyan-300" />
            <h3 className="font-display text-base font-semibold text-white">Prediction History &amp; Human Verification</h3>
          </div>
          <div className="max-h-96 space-y-2.5 overflow-y-auto pr-1">
            {predictions.slice(0, 14).map((p) => (
              <div key={p.id} className="rounded-xl border border-white/10 bg-black/30 p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-cyan-300">{p.entity_id}</span>
                    <span className="text-slate-400">{p.target_type}</span>
                  </div>
                  <ProvenanceBadge
                    source={p.evidence_status === "INSUFFICIENT_EVIDENCE" ? "INSUFFICIENT_EVIDENCE" : p.data_source}
                    compact
                  />
                </div>
                <p className="mt-1.5 text-slate-200">{p.summary}</p>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                  <span>
                    Freshness: <strong className="text-slate-200">{p.data_freshness_label}</strong> · Confidence:{" "}
                    <strong className="text-emerald-300">{Math.round(p.confidence_score * 100)}%</strong>
                    {p.uncertainty_margin > 0 ? ` (±${p.uncertainty_margin})` : ""}
                  </span>
                  {p.human_verified ? (
                    <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-emerald-300">
                      Verified ({p.actual_outcome})
                    </span>
                  ) : (
                    <div className="flex gap-1.5">
                      <button
                        onClick={() => onVerifyPrediction(p.id, "Confirmed accurate", 0.94)}
                        className="rounded border border-emerald-400/35 bg-emerald-500/15 px-2 py-0.5 text-emerald-200 hover:bg-emerald-500/25"
                      >
                        Verify Accurate
                      </button>
                      <button
                        onClick={() => onVerifyPrediction(p.id, "FALSE_ALARM", 0.25)}
                        className="rounded border border-rose-400/35 bg-rose-500/15 px-2 py-0.5 text-rose-200 hover:bg-rose-500/25"
                      >
                        Flag False Alarm
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
