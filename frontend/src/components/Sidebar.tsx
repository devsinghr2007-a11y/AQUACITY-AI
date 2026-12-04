import React from "react";
import {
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
    title: "Campus",
    items: [
      { key: "dashboard", label: "Overview", icon: LayoutDashboard },
      { key: "digital-twin", label: "3D", icon: Box },
      { key: "campus-resources", label: "Rooms", icon: CalendarClock },
    ],
  },
  {
    title: "Utilities",
    items: [
      { key: "tank-simulator", label: "Water", icon: Droplets },
      { key: "waste-management", label: "Waste", icon: Recycle },
      { key: "emergency-map", label: "Map", icon: Map },
      { key: "alerts", label: "Alerts", icon: Bell },
    ],
  },
  {
    title: "AI",
    items: [
      { key: "multi-agent", label: "Agents", icon: Bot },
      { key: "ai-predictions", label: "Forecast", icon: BrainCircuit },
      { key: "what-if", label: "Scenarios", icon: FlaskConical },
      { key: "chatbot", label: "Chat", icon: MessageSquareText },
    ],
  },
  {
    title: "Admin",
    items: [
      { key: "login-stats", label: "Logins", icon: UserCheck },
      { key: "citizen-portal", label: "Complaints", icon: Users },
      { key: "sustainability", label: "Eco", icon: Leaf },
      { key: "analytics", label: "Charts", icon: BarChart3 },
      { key: "reports", label: "Reports", icon: FileText },
      { key: "settings", label: "Settings", icon: Settings },
    ],
  },
];

const STAFF_ITEMS = [
  { key: "campus-resources" as ViewKey, label: "Rooms", icon: CalendarClock },
  { key: "digital-twin" as ViewKey, label: "3D", icon: Box },
];

const STUDENT_ITEMS = [
  { key: "citizen-portal" as ViewKey, label: "Complaints", icon: Users },
];

const WORKER_ITEMS = [
  { key: "worker-portal" as ViewKey, label: "Tasks", icon: HardHat },
  { key: "settings" as ViewKey, label: "Profile", icon: Settings },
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
    <aside className="glass-panel flex h-full w-56 shrink-0 flex-col justify-between overflow-y-auto rounded-2xl p-4">
      <div>
        <div className="flex items-center gap-2.5 border-b border-slate-800 pb-3.5">
          <div className="theme-active flex h-9 w-9 items-center justify-center rounded-xl border">
            <Droplets className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-display text-base font-bold text-white">AQUACITY</h1>
            <p className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
              {role || "SVCE"}
            </p>
          </div>
        </div>

        {role === "ADMIN" ? (
          <div className="mt-4 space-y-4">
            {ADMIN_GROUPS.map((grp) => (
              <div key={grp.title}>
                <p className="mb-1 px-2.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500">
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
                        className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-xs font-medium transition ${
                          active
                            ? "theme-active"
                            : "border-transparent text-slate-400 hover:bg-slate-800/60 hover:text-slate-100"
                        }`}
                      >
                        <span className="flex items-center gap-2.5">
                          <Icon className="h-4 w-4 shrink-0" />
                          {item.label}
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
                  className={`flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-xs font-medium transition ${
                    active ? "theme-active" : "border-transparent text-slate-400 hover:bg-slate-800/60 hover:text-white"
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4" />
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
    </aside>
  );
};
