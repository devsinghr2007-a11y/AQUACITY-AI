import React from "react";
import { Bell, Cpu, KeyRound, LogOut, Pause, Play, RefreshCw, Wifi, WifiOff } from "lucide-react";
import type { AuthUser, SystemHealth } from "../types/aquacity";

interface TopBarProps {
  health: SystemHealth | null;
  wsConnected: boolean;
  notificationCount: number;
  currentUser?: AuthUser | null;
  onOpenAuth?: (portal?: "ADMIN" | "STUDENT" | "WORKER") => void;
  onLogout?: () => void;
  onToggleNotifications: () => void;
  onToggleSimulation: () => void;
  onRefresh: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  health,
  wsConnected,
  notificationCount,
  currentUser = null,
  onOpenAuth,
  onLogout,
  onToggleNotifications,
  onToggleSimulation,
  onRefresh,
}) => {
  const simRunning = health?.simulation.running ?? false;
  const isAdminOrPreview = !currentUser || currentUser.role === "ADMIN";

  return (
    <header className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-3">
      <div className="flex flex-wrap items-center gap-3">
        <span className="inline-flex items-center gap-2 rounded-full border border-cyan-400/35 bg-cyan-500/10 px-3 py-1 text-xs font-medium text-cyan-200">
          <Cpu className="h-3.5 w-3.5 text-cyan-300" />
          SOFTWARE-ONLY VIRTUAL IoT SIMULATION
        </span>
        <span className="hidden text-xs text-slate-400 md:inline">
          DB: <span className="font-mono text-slate-200">{health?.database.backend ?? "Connecting..."}</span>
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {currentUser ? (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3 py-1 text-xs">
            <span className="font-semibold text-emerald-200">
              {currentUser.role}: {currentUser.name}
            </span>
            {onLogout && (
              <button
                onClick={onLogout}
                title="Sign out"
                className="rounded-lg bg-black/30 p-1 text-slate-300 hover:text-white"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        ) : (
          onOpenAuth && (
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => onOpenAuth("STUDENT")}
                className="flex items-center gap-1 rounded-xl border border-purple-400/35 bg-purple-500/15 px-2.5 py-1.5 text-xs font-semibold text-purple-200 hover:bg-purple-500/25"
              >
                <KeyRound className="h-3.5 w-3.5" />
                Student Login
              </button>
              <button
                onClick={() => onOpenAuth("WORKER")}
                className="flex items-center gap-1 rounded-xl border border-amber-400/35 bg-amber-500/15 px-2.5 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/25"
              >
                <KeyRound className="h-3.5 w-3.5" />
                Worker Login / OTP
              </button>
            </div>
          )
        )}

        <div
          className={`flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-xs ${
            wsConnected
              ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-300"
              : "border-amber-400/30 bg-amber-500/10 text-amber-300"
          }`}
        >
          {wsConnected ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
          {wsConnected ? "WS LIVE" : "POLLING"}
        </div>

        {isAdminOrPreview && (
          <button
            onClick={onToggleSimulation}
            className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
              simRunning
                ? "border-emerald-400/35 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25"
                : "border-slate-600 bg-slate-800/70 text-slate-300 hover:bg-slate-700"
            }`}
          >
            {simRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {simRunning ? `Sim Tick #${health?.simulation.tick_count ?? 0}` : "Resume Sim"}
          </button>
        )}

        <button
          onClick={onRefresh}
          title="Refresh live data"
          className="rounded-xl border border-white/10 bg-white/5 p-2 text-slate-300 transition hover:border-cyan-400/40 hover:text-cyan-200"
        >
          <RefreshCw className="h-4 w-4" />
        </button>

        <button
          onClick={onToggleNotifications}
          className="relative rounded-xl border border-white/10 bg-white/5 p-2 text-slate-300 transition hover:border-cyan-400/40 hover:text-cyan-200"
        >
          <Bell className="h-4 w-4" />
          {notificationCount > 0 && (
            <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-cyan-500 px-1 font-mono text-[10px] font-bold text-slate-950">
              {notificationCount > 9 ? "9+" : notificationCount}
            </span>
          )}
        </button>
      </div>
    </header>
  );
};
