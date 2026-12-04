import React from "react";
import { Bell, Database, LogOut, Moon, Pause, Play, RefreshCw, Sun, Wifi, WifiOff } from "lucide-react";
import type { AuthUser, SystemHealth } from "../types/aquacity";

interface TopBarProps {
  health: SystemHealth | null;
  wsConnected: boolean;
  notificationCount: number;
  currentUser: AuthUser | null;
  isAdminSite: boolean;
  theme: "dark" | "light";
  onToggleTheme: () => void;
  onLogout: () => void;
  onToggleNotifications: () => void;
  onToggleSimulation: () => void;
  onRefresh: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  health,
  wsConnected,
  notificationCount,
  currentUser,
  isAdminSite,
  theme,
  onToggleTheme,
  onLogout,
  onToggleNotifications,
  onToggleSimulation,
  onRefresh,
}) => {
  const simRunning = health?.simulation.running ?? false;
  const isAdmin = currentUser?.role === "ADMIN" && isAdminSite;

  return (
    <header className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-3">
      <div className="flex flex-wrap items-center gap-3">
        <span className="inline-flex items-center gap-2 rounded-full border border-slate-700 bg-slate-800/80 px-3 py-1 text-xs font-medium text-slate-200">
          <Database className="h-3.5 w-3.5 text-emerald-400" />
          {health?.database.mongodb?.connected ? "MongoDB Live" : "Local DB"}
        </span>
        {currentUser && (
          <span className="hidden rounded-full border border-sky-400/25 bg-sky-500/10 px-3 py-1 text-xs font-medium text-sky-200 md:inline">
            {currentUser.name}
          </span>
        )}
      </div>

      <div className="flex items-center gap-2">
        <button
          onClick={onToggleTheme}
          title={theme === "dark" ? "Switch to Light Theme" : "Switch to Dark Theme"}
          className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/70 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-sky-400/40"
        >
          {theme === "dark" ? <Sun className="h-3.5 w-3.5 text-amber-300" /> : <Moon className="h-3.5 w-3.5 text-sky-600" />}
          {theme === "dark" ? "Light" : "Dark"}
        </button>

        <div
          className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[11px] ${
            wsConnected
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
              : "border-amber-500/30 bg-amber-500/10 text-amber-300"
          }`}
        >
          {wsConnected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
          {wsConnected ? "LIVE" : "SYNC"}
        </div>

        {isAdmin && (
          <button
            onClick={onToggleSimulation}
            className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/70 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-sky-400/40"
          >
            {simRunning ? <Pause className="h-3.5 w-3.5 text-emerald-400" /> : <Play className="h-3.5 w-3.5 text-amber-300" />}
            Tick #{health?.simulation.tick_count ?? 0}
          </button>
        )}

        <button
          onClick={onRefresh}
          title="Refresh"
          className="rounded-xl border border-slate-700 bg-slate-800/70 p-2 text-slate-300 transition hover:border-sky-400/40"
        >
          <RefreshCw className="h-4 w-4" />
        </button>

        <button
          onClick={onToggleNotifications}
          className="relative rounded-xl border border-slate-700 bg-slate-800/70 p-2 text-slate-300 transition hover:border-sky-400/40"
        >
          <Bell className="h-4 w-4" />
          {notificationCount > 0 && (
            <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-sky-500 px-1 font-mono text-[10px] font-bold text-slate-950">
              {notificationCount > 9 ? "9+" : notificationCount}
            </span>
          )}
        </button>

        {currentUser && (
          <button
            onClick={onLogout}
            className="flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-500/20"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        )}
      </div>
    </header>
  );
};
