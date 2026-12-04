import React, { useState } from "react";
import { Database, LogOut, RotateCcw, Server, ShieldCheck, UserCheck } from "lucide-react";
import { api } from "../api/client";
import type { AuthUser, SystemHealth } from "../types/aquacity";

interface SettingsViewProps {
  health: SystemHealth | null;
  currentUser: AuthUser | null;
  onAuthChange: (user: AuthUser | null) => void;
  onRefresh: () => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  health,
  currentUser,
  onAuthChange,
  onRefresh,
}) => {
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const mongo = (health?.database as Record<string, any> | undefined)?.mongodb;

  const handleResetDemo = async () => {
    await api.resetSeed();
    await onRefresh();
    setStatusMsg("Reset SVCE Bengaluru dataset & synced all collections to MongoDB Compass.");
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-white">Account &amp; System Diagnostics</h2>
        <p className="mt-1 text-sm text-slate-400">
          Verified session identity, MongoDB Compass database synchronization, and simulation controls.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="glass-panel space-y-4 rounded-2xl p-6 lg:col-span-6">
          <div className="flex items-center gap-2">
            <UserCheck className="h-5 w-5 text-sky-400" />
            <h3 className="font-display text-base font-bold text-white">Verified Profile</h3>
          </div>

          {currentUser && (
            <div className="space-y-3 rounded-xl border border-slate-700/70 bg-slate-900/60 p-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-white">{currentUser.name}</span>
                <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
                  {currentUser.role}
                </span>
              </div>
              <div className="space-y-1 text-slate-300">
                <p><strong>Email:</strong> {currentUser.email}</p>
                <p>
                  <strong>Occupation:</strong>{" "}
                  {(currentUser.occupation_type || currentUser.work_type || currentUser.role).replace(/_/g, " ")}
                </p>
                {currentUser.department && <p><strong>Department:</strong> {currentUser.department}</p>}
                {currentUser.mobile_number && <p><strong>Mobile:</strong> {currentUser.mobile_number}</p>}
              </div>
              <button
                onClick={() => onAuthChange(null)}
                className="flex items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2 font-semibold text-rose-200 hover:bg-rose-500/20"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </div>
          )}
          {statusMsg && <p className="rounded-xl bg-sky-500/15 p-3 text-xs text-sky-200">{statusMsg}</p>}
        </div>

        <div className="glass-panel space-y-4 rounded-2xl p-6 text-xs lg:col-span-6">
          <div className="flex items-center gap-2">
            <Server className="h-5 w-5 text-emerald-400" />
            <h3 className="font-display text-base font-bold text-white">Database &amp; Simulation Telemetry</h3>
          </div>
          <div className="space-y-2.5 rounded-xl border border-slate-700/70 bg-slate-900/60 p-4 text-slate-300">
            <p><strong>Active Storage:</strong> {health?.database.backend ?? "Checking..."}</p>
            {mongo && (
              <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 p-3">
                <p className="flex items-center gap-1.5 font-semibold text-emerald-300">
                  <Database className="h-4 w-4" />
                  MongoDB Compass: {mongo.connected ? "Connected Live" : "Standby"}
                </p>
                <p className="mt-1 font-mono text-[11px] text-white">
                  Connection String: {mongo.compass_connection_string || "mongodb://localhost:27017/"}
                </p>
                <p className="text-[11px] text-slate-300">
                  Database: <span className="font-mono">{mongo.database}</span> ·{" "}
                  {Object.keys(mongo.collections || {}).length} collections ({mongo.total_documents ?? 0} documents)
                </p>
              </div>
            )}
            <p><strong>Simulation Tick:</strong> {health?.simulation.tick_seconds ?? 3}s (#{health?.simulation.tick_count ?? 0})</p>
            <p className="flex items-center gap-1.5 text-emerald-300">
              <ShieldCheck className="h-4 w-4" />
              Simulated, predicted, and verified operational records stay strictly tagged.
            </p>
          </div>
          {currentUser?.role === "ADMIN" && (
            <button
              onClick={handleResetDemo}
              className="flex items-center gap-2 rounded-xl border border-amber-400/40 bg-amber-500/15 px-4 py-2.5 font-semibold text-amber-200 hover:bg-amber-500/25"
            >
              <RotateCcw className="h-4 w-4" />
              Reset Baseline Dataset &amp; Resync MongoDB
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
