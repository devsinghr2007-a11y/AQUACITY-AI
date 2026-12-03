import React from "react";
import { Cpu, ShieldAlert, ShieldCheck } from "lucide-react";

interface ProvenanceBadgeProps {
  source: string;
  compact?: boolean;
}

export const ProvenanceBadge: React.FC<ProvenanceBadgeProps> = ({ source, compact = false }) => {
  const isVerified = source === "VERIFIED_HUMAN_REPORT" || source === "VERIFIED_HUMAN_AUDIT";
  const isInsufficient = source === "INSUFFICIENT_EVIDENCE";

  if (isInsufficient) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/40 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-medium text-amber-300">
        <ShieldAlert className="h-3 w-3" />
        {compact ? "INSUFFICIENT EVIDENCE" : "INSUFFICIENT EVIDENCE (NO GUESSING)"}
      </span>
    );
  }

  if (isVerified) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
        <ShieldCheck className="h-3 w-3" />
        {compact ? "VERIFIED HUMAN" : "VERIFIED HUMAN REPORT"}
      </span>
    );
  }

  if (source === "CITIZEN_REPORT_UNVERIFIED") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-purple-400/40 bg-purple-500/15 px-2.5 py-0.5 text-[11px] font-medium text-purple-300">
        <ShieldAlert className="h-3 w-3" />
        {compact ? "UNVERIFIED CITIZEN" : "CITIZEN REPORT (UNVERIFIED)"}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-cyan-400/35 bg-cyan-500/10 px-2.5 py-0.5 text-[11px] font-medium text-cyan-300">
      <Cpu className="h-3 w-3" />
      {compact ? "SIMULATED IoT" : source}
    </span>
  );
};
