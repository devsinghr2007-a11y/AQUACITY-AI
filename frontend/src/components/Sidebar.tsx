import React from "react";
import {
  Activity,
  BarChart3,
  Bell,
  Bot,
  Box,
  BrainCircuit,
  CalendarClock,
  CloudRain,
  Droplets,
  FileText,
  FlaskConical,
  HardHat,
  KeyRound,
  LayoutDashboard,
  Leaf,
  Map,
  MessageSquareText,
  Recycle,
  Settings,
  ShieldCheck,
  Users,
} from "lucide-react";
import type { AuthUser, ViewKey } from "../types/aquacity";

interface SidebarProps {
  activeView: ViewKey;
  onSelect: (view: ViewKey) => void;
  criticalAlerts: number;
  pendingApprovals: number;
  pendingDispatches?: number;
  workerTaskCount?: number;
  currentUser?: AuthUser | null;
  onOpenAuth?: () => void;
  collapsed?: boolean;
}

const ADMIN_NAV_ITEMS: Array<{
  key: ViewKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  tag?: string;
}> = [
  { key: "dashboard", label: "Overview", icon: LayoutDashboard },
  { key: "digital-twin", label: "3D Campus", icon: Box, tag: "SVCE" },
  { key: "campus-resources", label: "Classrooms & Labs", icon: CalendarClock, tag: "PS3.2" },
  { key: "tank-simulator", label: "Water Management", icon: Droplets, tag: "Leak" },
  { key: "waste-management", label: "Waste Management", icon: Recycle, tag: "OR" },
  { key: "rainwater", label: "Rainwater Harvesting", icon: CloudRain, tag: "3D" },
  { key: "ai-predictions", label: "AI Predictions", icon: BrainCircuit, tag: "ML" },
  { key: "what-if", label: "What-If Simulator", icon: FlaskConical, tag: "8x" },
  { key: "multi-agent", label: "AI Command Centre", icon: Bot, tag: "7x" },
  { key: "emergency-map", label: "Emergency Map", icon: Map },
  { key: "citizen-portal", label: "Complaints", icon: Users, tag: "QR" },
  { key: "sustainability", label: "Sustainability", icon: Leaf, tag: "ROI" },
  { key: "reports", label: "Reports", icon: FileText, tag: "PDF" },
  { key: "chatbot", label: "AQUA ASSIST", icon: MessageSquareText, tag: "3D" },
  { key: "alerts", label: "Alerts & Dispatch", icon: Bell },
  { key: "analytics", label: "Analytics", icon: BarChart3 },
  { key: "settings", label: "Settings & Auth", icon: Settings },
];

const STUDENT_NAV_ITEMS: Array<{
  key: ViewKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  tag?: string;
}> = [
  { key: "campus-resources", label: "Book Classes & Labs", icon: CalendarClock, tag: "PS3.2" },
  { key: "citizen-portal", label: "Garbage & Dust Reports", icon: Users, tag: "QR" },
];

const WORKER_NAV_ITEMS: Array<{
  key: ViewKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  tag?: string;
}> = [
  { key: "worker-portal", label: "Dispatch & 3D Block", icon: HardHat, tag: "3D" },
  { key: "settings", label: "Verified Account", icon: Settings },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeView,
  onSelect,
  criticalAlerts,
  pendingApprovals,
  pendingDispatches = 0,
  workerTaskCount = 0,
  currentUser = null,
  onOpenAuth,
}) => {
  const navItems =
    currentUser?.role === "STUDENT"
      ? STUDENT_NAV_ITEMS
      : currentUser?.role === "WORKER"
      ? WORKER_NAV_ITEMS
      : ADMIN_NAV_ITEMS;
  const totalAlertBadge = criticalAlerts + pendingDispatches;
  return (
    <aside className="glass-panel flex h-full w-64 shrink-0 flex-col justify-between overflow-y-auto rounded-2xl p-4">
      <div>
        <div className="flex items-center gap-3 border-b border-cyan-500/15 pb-3.5">
          <div className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-400/40 bg-gradient-to-br from-cyan-500/25 via-blue-600/20 to-purple-600/25 shadow-lg shadow-cyan-500/15">
            <Droplets className="h-5 w-5 text-cyan-300" />
            <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
          </div>
          <div>
            <h1 className="font-display text-base font-bold tracking-wide text-white">
              AQUACITY <span className="text-cyan-400">AI</span>
            </h1>
            <p className="font-mono text-[10px] uppercase tracking-widest text-cyan-300/75">
              SVCE Bengaluru Twin
            </p>
          </div>
        </div>

        <nav className="mt-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.key;
            return (
              <button
                key={item.key}
                onClick={() => onSelect(item.key)}
                className={`group flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-medium transition-all ${
                  active
                    ? "border border-cyan-400/40 bg-gradient-to-r from-cyan-500/20 via-blue-500/15 to-purple-500/10 text-white shadow-md shadow-cyan-500/10"
                    : "border border-transparent text-slate-400 hover:border-white/10 hover:bg-white/5 hover:text-slate-100"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon
                    className={`h-4 w-4 transition-colors ${
                      active ? "text-cyan-300" : "text-slate-400 group-hover:text-cyan-300"
                    }`}
                  />
                  {item.label}
                </span>
                {item.key === "alerts" && totalAlertBadge > 0 ? (
                  <span className="rounded-full bg-rose-500/25 px-2 py-0.5 font-mono text-[10px] font-semibold text-rose-300">
                    {totalAlertBadge}
                  </span>
                ) : item.key === "worker-portal" && workerTaskCount > 0 ? (
                  <span className="rounded-full bg-amber-500/25 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-300">
                    {workerTaskCount}
                  </span>
                ) : item.key === "multi-agent" && pendingApprovals > 0 ? (
                  <span className="rounded-full bg-purple-500/25 px-2 py-0.5 font-mono text-[10px] font-semibold text-purple-300">
                    {pendingApprovals}
                  </span>
                ) : item.tag ? (
                  <span className="rounded-md border border-white/10 bg-white/5 px-1.5 py-0.5 font-mono text-[9px] text-cyan-300/80">
                    {item.tag}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        {onOpenAuth && (
          <button
            onClick={onOpenAuth}
            className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl border border-cyan-400/35 bg-cyan-500/15 px-3 py-2 text-xs font-semibold text-cyan-100 hover:bg-cyan-500/25"
          >
            <KeyRound className="h-3.5 w-3.5" />
            {currentUser ? `Switch Role (${currentUser.role})` : "Student / Worker / Admin Login"}
          </button>
        )}
      </div>

      <div className="mt-4 space-y-2.5 border-t border-cyan-500/15 pt-3">
        <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-2.5">
          <div className="flex items-center gap-2 text-[11px] font-semibold text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            Trust-Aware AI Guard
          </div>
          <p className="mt-1 text-[10px] leading-relaxed text-slate-300">
            Simulated, Historical, Predicted &amp; Verified data are separated and labeled.
          </p>
        </div>

        <div className="flex items-center justify-between px-1 text-[10px] text-slate-400">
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
