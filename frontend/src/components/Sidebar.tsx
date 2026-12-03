import React from "react";
import {
  Activity,
  BarChart3,
  Bell,
  Bot,
  Box,
  Droplets,
  LayoutDashboard,
  MessageSquareText,
  Recycle,
  ShieldCheck,
  Users,
} from "lucide-react";
import type { ViewKey } from "../types/aquacity";

interface SidebarProps {
  activeView: ViewKey;
  onSelect: (view: ViewKey) => void;
  criticalAlerts: number;
  pendingApprovals: number;
  collapsed?: boolean;
}

const NAV_ITEMS: Array<{
  key: ViewKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  tag?: string;
}> = [
  { key: "dashboard", label: "SVCE Control Centre", icon: LayoutDashboard },
  { key: "digital-twin", label: "3D SVCE Twin", icon: Box, tag: "3D" },
  { key: "tank-simulator", label: "Water Tank Sim", icon: Droplets, tag: "IoT" },
  { key: "waste-management", label: "Smart Waste 3D", icon: Recycle, tag: "3D" },
  { key: "multi-agent", label: "Multi-Agent AI", icon: Bot, tag: "7x" },
  { key: "chatbot", label: "AQUA ASSIST", icon: MessageSquareText, tag: "3D" },
  { key: "citizen-portal", label: "Citizen Portal", icon: Users },
  { key: "alerts", label: "Alert Center", icon: Bell },
  { key: "analytics", label: "Analytics", icon: BarChart3 },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeView,
  onSelect,
  criticalAlerts,
  pendingApprovals,
}) => {
  return (
    <aside className="glass-panel flex h-full w-64 shrink-0 flex-col justify-between rounded-2xl p-4">
      <div>
        <div className="flex items-center gap-3 border-b border-cyan-500/15 pb-4">
          <div className="relative flex h-11 w-11 items-center justify-center rounded-xl border border-cyan-400/40 bg-gradient-to-br from-cyan-500/25 via-blue-600/20 to-purple-600/25 shadow-lg shadow-cyan-500/15">
            <Droplets className="h-6 w-6 text-cyan-300" />
            <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
          </div>
          <div>
            <h1 className="font-display text-lg font-bold tracking-wide text-white">
              AQUACITY <span className="text-cyan-400">AI</span>
            </h1>
            <p className="font-mono text-[10px] uppercase tracking-widest text-cyan-300/75">
              Smart City Twin v1.0
            </p>
          </div>
        </div>

        <nav className="mt-4 space-y-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.key;
            return (
              <button
                key={item.key}
                onClick={() => onSelect(item.key)}
                className={`group flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition-all ${
                  active
                    ? "border border-cyan-400/40 bg-gradient-to-r from-cyan-500/20 via-blue-500/15 to-purple-500/10 text-white shadow-md shadow-cyan-500/10"
                    : "border border-transparent text-slate-400 hover:border-white/10 hover:bg-white/5 hover:text-slate-100"
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon
                    className={`h-4 w-4 transition-colors ${
                      active ? "text-cyan-300" : "text-slate-400 group-hover:text-cyan-300"
                    }`}
                  />
                  {item.label}
                </span>
                {item.key === "alerts" && criticalAlerts > 0 ? (
                  <span className="rounded-full bg-rose-500/25 px-2 py-0.5 font-mono text-[11px] font-semibold text-rose-300">
                    {criticalAlerts}
                  </span>
                ) : item.key === "multi-agent" && pendingApprovals > 0 ? (
                  <span className="rounded-full bg-purple-500/25 px-2 py-0.5 font-mono text-[11px] font-semibold text-purple-300">
                    {pendingApprovals}
                  </span>
                ) : item.tag ? (
                  <span className="rounded-md border border-white/10 bg-white/5 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300/80">
                    {item.tag}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="space-y-3 border-t border-cyan-500/15 pt-4">
        <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
            <ShieldCheck className="h-4 w-4" />
            Trust-Aware AI Guard
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
            Software-only telemetry is explicitly badged <span className="font-mono text-cyan-300">SIMULATED</span> and separated from human-verified records.
          </p>
        </div>

        <div className="flex items-center justify-between px-1 text-[11px] text-slate-400">
          <span className="flex items-center gap-1.5">
            <Activity className="h-3.5 w-3.5 text-cyan-400" />
            LangGraph 7-Agent
          </span>
          <span className="font-mono text-emerald-400">READY</span>
        </div>
      </div>
    </aside>
  );
};
