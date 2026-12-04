import React from "react";
import {
  Activity,
  BarChart3,
  Bell,
  Bot,
  Box,
  BrainCircuit,
  CalendarClock,
  Droplets,
  FileText,
  FlaskConical,
  HardHat,
  LayoutDashboard,
  Leaf,
  Map,
  MessageSquareText,
  Recycle,
  Settings,
  ShieldCheck,
  UserCheck,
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
}

const ADMIN_GROUPS: Array<{
  title: string;
  items: Array<{
    key: ViewKey;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }>;
}> = [
  {
    title: "Campus Twin & Spaces",
    items: [
      { key: "dashboard", label: "Overview", icon: LayoutDashboard },
      { key: "digital-twin", label: "3D Campus Twin", icon: Box },
      { key: "campus-resources", label: "Rooms, Waste & Realloc", icon: CalendarClock },
    ],
  },
  {
    title: "Water & Waste Intel",
    items: [
      { key: "tank-simulator", label: "Water, Depletion & Equity", icon: Droplets },
      { key: "waste-management", label: "Waste & Overflow Risk", icon: Recycle },
      { key: "emergency-map", label: "Emergency Map", icon: Map },
      { key: "alerts", label: "Alerts & Worker Dispatch", icon: Bell },
    ],
  },
  {
    title: "AI & Operations",
    items: [
      { key: "multi-agent", label: "7-Agent Command", icon: Bot },
      { key: "ai-predictions", label: "Demand Predictions", icon: BrainCircuit },
      { key: "what-if", label: "What-If Scenarios", icon: FlaskConical },
      { key: "chatbot", label: "AQUA ASSIST", icon: MessageSquareText },
    ],
  },
  {
    title: "Governance & Telemetry",
    items: [
      { key: "login-stats", label: "Logins & Occupations", icon: UserCheck },
      { key: "citizen-portal", label: "Complaints Queue", icon: Users },
      { key: "sustainability", label: "Sustainability & ROI", icon: Leaf },
      { key: "analytics", label: "Analytics", icon: BarChart3 },
      { key: "reports", label: "PDF Reports", icon: FileText },
      { key: "settings", label: "System Settings", icon: Settings },
    ],
  },
];

const STAFF_ITEMS = [
  { key: "campus-resources" as ViewKey, label: "Rooms, Waste & Realloc", icon: CalendarClock },
  { key: "digital-twin" as ViewKey, label: "3D Campus Blocks", icon: Box },
];

const STUDENT_ITEMS = [
  { key: "citizen-portal" as ViewKey, label: "Garbage & Dust Reports", icon: Users },
];

const WORKER_ITEMS = [
  { key: "worker-portal" as ViewKey, label: "Dispatch Tasks & 3D Map", icon: HardHat },
  { key: "settings" as ViewKey, label: "Verified Occupation Info", icon: Settings },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeView,
  onSelect,
  criticalAlerts,
  pendingApprovals,
  pendingDispatches = 0,
  workerTaskCount = 0,
  currentUser = null,
}) => {
  const role = currentUser?.role;
  const totalAlertBadge = criticalAlerts + pendingDispatches;

  return (
    <aside className="glass-panel flex h-full w-64 shrink-0 flex-col justify-between overflow-y-auto rounded-2xl p-4">
      <div>
        {/* Clean Brand Header */}
        <div className="flex items-center gap-3 border-b border-slate-800 pb-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500/15 border border-sky-400/30">
            <Droplets className="h-5 w-5 text-sky-400" />
          </div>
          <div>
            <h1 className="font-display text-base font-bold text-white">
              AQUACITY <span className="text-sky-400">AI</span>
            </h1>
            <p className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
              {role === "ADMIN" ? "SVCE Admin Website" : `SVCE ${role || "Campus"} Portal`}
            </p>
          </div>
        </div>

        {/* Navigation Groups */}
        {role === "ADMIN" ? (
          <div className="mt-4 space-y-4">
            {ADMIN_GROUPS.map((grp) => (
              <div key={grp.title}>
                <p className="mb-1.5 px-2.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  {grp.title}
                </p>
                <div className="space-y-0.5">
                  {grp.items.map((item) => {
                    const Icon = item.icon;
                    const active = activeView === item.key;
                    return (
                      <button
                        key={item.key}
                        onClick={() => onSelect(item.key)}
                        className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-medium transition ${
                          active
                            ? "bg-sky-500/15 text-sky-200 border border-sky-400/30"
                            : "text-slate-400 hover:bg-slate-800/60 hover:text-slate-100 border border-transparent"
                        }`}
                      >
                        <span className="flex items-center gap-2.5 truncate">
                          <Icon className={`h-4 w-4 shrink-0 ${active ? "text-sky-400" : "text-slate-500"}`} />
                          <span className="truncate">{item.label}</span>
                        </span>
                        {item.key === "alerts" && totalAlertBadge > 0 && (
                          <span className="rounded-full bg-rose-500/20 px-2 py-0.5 font-mono text-[10px] font-bold text-rose-300">
                            {totalAlertBadge}
                          </span>
                        )}
                        {item.key === "multi-agent" && pendingApprovals > 0 && (
                          <span className="rounded-full bg-indigo-500/20 px-2 py-0.5 font-mono text-[10px] font-bold text-indigo-300">
                            {pendingApprovals}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-4 space-y-1">
            {(role === "STAFF" ? STAFF_ITEMS : role === "WORKER" ? WORKER_ITEMS : STUDENT_ITEMS).map((item) => {
              const Icon = item.icon;
              const active = activeView === item.key;
              return (
                <button
                  key={item.key}
                  onClick={() => onSelect(item.key)}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-xs font-medium transition ${
                    active
                      ? "bg-sky-500/15 text-sky-200 border border-sky-400/30"
                      : "text-slate-400 hover:bg-slate-800/60 hover:text-white border border-transparent"
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className={`h-4 w-4 ${active ? "text-sky-400" : "text-slate-500"}`} />
                    {item.label}
                  </span>
                  {item.key === "worker-portal" && workerTaskCount > 0 && (
                    <span className="rounded-full bg-amber-500/20 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                      {workerTaskCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Footer Guard Badge */}
      <div className="mt-4 space-y-2 border-t border-slate-800 pt-3">
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
          <div className="flex items-center gap-2 text-[11px] font-semibold text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            Verified Campus Platform
          </div>
          <p className="mt-1 text-[10px] leading-relaxed text-slate-400">
            MongoDB Compass &amp; Multi-Agent telemetry active.
          </p>
        </div>
        <div className="flex items-center justify-between px-1 text-[10px] text-slate-500">
          <span className="flex items-center gap-1">
            <Activity className="h-3 w-3 text-sky-400" />
            {currentUser?.occupation_type || currentUser?.role || "SESSION"}
          </span>
          <span className="font-mono text-emerald-400">LIVE</span>
        </div>
      </div>
    </aside>
  );
};
