import React, { useState } from "react";
import { KeyRound, LogOut, RotateCcw, Server, ShieldCheck, UserCheck } from "lucide-react";
import { api } from "../api/client";
import type { AuthUser, SystemHealth } from "../types/aquacity";

interface SettingsViewProps {
  health: SystemHealth | null;
  currentUser: AuthUser | null;
  onAuthChange: (user: AuthUser | null) => void;
  onOpenAuthModal?: (portal?: "ADMIN" | "STUDENT" | "WORKER") => void;
  onRefresh: () => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  health,
  currentUser,
  onAuthChange,
  onOpenAuthModal,
  onRefresh,
}) => {
  const [email, setEmail] = useState("admin@svce.edu.in");
  const [password, setPassword] = useState("admin123");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    try {
      const res = await api.login(email, password);
      onAuthChange({
        email: res.user.email,
        role: res.user.role,
        name: res.user.name,
      });
      setStatusMsg(`Signed in as ${res.user.role}: ${res.user.name}`);
    } catch (err: any) {
      setStatusMsg(err.message || "Authentication failed");
    }
  };

  const handleResetDemo = async () => {
    await api.resetSeed();
    await onRefresh();
    setStatusMsg("Reset SVCE Bengaluru virtual simulation dataset to baseline.");
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-2xl font-bold text-white">Settings, Role Authentication &amp; System Diagnostics</h2>
        <p className="text-sm text-slate-400">
          Switch between SVCE Campus Administrator and Student roles, inspect PostgreSQL/SQLite persistence, or reset simulation state.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="glass-panel space-y-4 rounded-2xl p-5 lg:col-span-6">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-cyan-300" />
              <h3 className="font-display text-base font-bold text-white">Campus Role Authentication (Admin / Student / Worker)</h3>
            </div>
            {onOpenAuthModal && (
              <button
                type="button"
                onClick={() => onOpenAuthModal("WORKER")}
                className="rounded-lg border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-200"
              >
                Worker / Student OTP Signup
              </button>
            )}
          </div>

          {currentUser ? (
            <div className="space-y-3 rounded-xl border border-emerald-400/35 bg-emerald-500/10 p-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 font-semibold text-emerald-200">
                  <UserCheck className="h-4 w-4" />
                  {currentUser.name}
                </span>
                <span className="rounded-full bg-emerald-500/25 px-2.5 py-0.5 font-mono text-[10px] font-bold text-emerald-100">
                  ROLE: {currentUser.role}
                </span>
              </div>
              <p className="text-slate-300">Signed in as {currentUser.email}</p>
              <button
                onClick={() => onAuthChange(null)}
                className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-slate-200 hover:bg-white/10"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </div>
          ) : (
            <form onSubmit={handleLogin} className="space-y-3 text-xs">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEmail("admin@svce.edu.in");
                    setPassword("admin123");
                  }}
                  className="rounded-lg border border-cyan-400/35 bg-cyan-500/15 px-2.5 py-1 text-cyan-200"
                >
                  Fill Admin Demo (admin@svce.edu.in)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEmail("student@svce.edu.in");
                    setPassword("student123");
                  }}
                  className="rounded-lg border border-purple-400/35 bg-purple-500/15 px-2.5 py-1 text-purple-200"
                >
                  Fill Student Demo (student@svce.edu.in)
                </button>
              </div>
              <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Campus Email" className="w-full rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-white" />
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" className="w-full rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-white" />
              <button type="submit" className="w-full rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 py-2.5 font-bold text-slate-950">
                Sign In to AQUACITY AI
              </button>
            </form>
          )}
          {statusMsg && <p className="rounded-lg bg-cyan-500/15 p-2 text-xs text-cyan-200">{statusMsg}</p>}
        </div>

        <div className="glass-panel space-y-4 rounded-2xl p-5 text-xs lg:col-span-6">
          <div className="flex items-center gap-2">
            <Server className="h-5 w-5 text-purple-300" />
            <h3 className="font-display text-base font-bold text-white">Platform &amp; Simulation Environment</h3>
          </div>
          <div className="space-y-2 rounded-xl border border-white/10 bg-black/30 p-3.5 text-slate-300">
            <p><strong>Database Backend:</strong> {health?.database.backend ?? "Checking..."}</p>
            <p><strong>Simulation Mode:</strong> {health?.software_only_mode ? "Software-Only Virtual IoT Simulator" : "Hardware"}</p>
            <p><strong>Simulation Tick Interval:</strong> {health?.simulation.tick_seconds ?? 3}s (Tick #{health?.simulation.tick_count ?? 0})</p>
            <p className="flex items-center gap-1 text-emerald-300">
              <ShieldCheck className="h-4 w-4" />
              Simulated, Historical, Predicted, and Human-Verified data remain strictly separated.
            </p>
          </div>
          {(!currentUser || currentUser.role === "ADMIN") && (
            <button
              onClick={handleResetDemo}
              className="flex items-center gap-2 rounded-xl border border-amber-400/40 bg-amber-500/15 px-4 py-2.5 font-semibold text-amber-200 hover:bg-amber-500/25"
            >
              <RotateCcw className="h-4 w-4" />
              Reset Demo Simulation Dataset
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
