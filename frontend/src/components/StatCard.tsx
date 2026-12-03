import React from "react";

interface StatCardProps {
  title: string;
  value: string;
  subtitle: string;
  accent: "cyan" | "blue" | "emerald" | "purple" | "rose" | "amber";
  icon: React.ReactNode;
  badge?: string;
  onClick?: () => void;
}

const ACCENT_MAP: Record<StatCardProps["accent"], string> = {
  cyan: "from-cyan-500/20 to-cyan-500/5 border-cyan-400/25 text-cyan-300",
  blue: "from-blue-500/20 to-blue-500/5 border-blue-400/25 text-blue-300",
  emerald: "from-emerald-500/20 to-emerald-500/5 border-emerald-400/25 text-emerald-300",
  purple: "from-purple-500/20 to-purple-500/5 border-purple-400/25 text-purple-300",
  rose: "from-rose-500/25 to-rose-500/5 border-rose-400/35 text-rose-300",
  amber: "from-amber-500/25 to-amber-500/5 border-amber-400/35 text-amber-300",
};

export const StatCard: React.FC<StatCardProps> = ({
  title,
  value,
  subtitle,
  accent,
  icon,
  badge,
  onClick,
}) => {
  return (
    <div
      onClick={onClick}
      className={`glass-panel glass-card-hover rounded-2xl p-4 ${onClick ? "cursor-pointer" : ""}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className={`flex h-10 w-10 items-center justify-center rounded-xl border bg-gradient-to-br ${ACCENT_MAP[accent]}`}>
          {icon}
        </div>
        {badge && (
          <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-slate-300">
            {badge}
          </span>
        )}
      </div>
      <div className="mt-3">
        <p className="text-xs font-medium uppercase tracking-wider text-slate-400">{title}</p>
        <p className="mt-1 font-display text-2xl font-bold tracking-tight text-white">{value}</p>
        <p className="mt-1 text-xs text-slate-400">{subtitle}</p>
      </div>
    </div>
  );
};
