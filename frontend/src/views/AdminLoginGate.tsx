import React, { useState } from "react";
import { KeyRound, Moon, ShieldCheck, Sun } from "lucide-react";
import { api } from "../api/client";
import type { AuthUser } from "../types/aquacity";

interface AdminLoginGateProps {
  theme: "dark" | "light";
  onToggleTheme: () => void;
  onAuthenticated: (admin: AuthUser) => void;
}

export const AdminLoginGate: React.FC<AdminLoginGateProps> = ({ theme, onToggleTheme, onAuthenticated }) => {
  const [email, setEmail] = useState("admin@svce.edu.in");
  const [password, setPassword] = useState("admin123");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await api.login(email, password, "ADMIN_WEBSITE");
      if (res.user.role !== "ADMIN") {
        setError("Only Administrators can sign in here.");
        return;
      }
      onAuthenticated({
        email: res.user.email,
        role: "ADMIN",
        work_type: res.user.work_type,
        occupation_type: res.user.occupation_type || "FACILITIES_ADMIN",
        name: res.user.name,
        mobile_number: res.user.mobile_number,
        department: res.user.department,
        email_verified: true,
        mobile_verified: true,
        access_token: res.access_token,
      });
    } catch (err: any) {
      setError(err.message || "Admin login failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="cyber-grid-bg relative flex min-h-screen items-center justify-center p-6">
      <button
        type="button"
        onClick={onToggleTheme}
        className="glass-panel fixed right-5 top-5 flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-slate-200"
      >
        {theme === "dark" ? <Sun className="h-4 w-4 text-amber-300" /> : <Moon className="h-4 w-4 text-sky-600" />}
        {theme === "dark" ? "Light Mode" : "Dark Mode"}
      </button>

      <div className="glass-panel w-full max-w-md space-y-5 rounded-3xl p-8">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-sky-400/35 bg-sky-500/15">
            <ShieldCheck className="h-6 w-6 text-sky-300" />
          </div>
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-widest text-sky-400">
              SVCE ADMIN WEBSITE
            </p>
            <h1 className="font-display text-2xl font-bold text-white">Admin Sign In</h1>
          </div>
        </div>

        <p className="text-xs text-slate-400">
          Manage campus water, waste, classrooms, worker dispatch, and login records.
        </p>

        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
            {error}
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-4 text-xs">
          <div>
            <label className="mb-1.5 block font-medium text-slate-300">Admin Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-sky-400"
            />
          </div>
          <div>
            <label className="mb-1.5 block font-medium text-slate-300">Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-sky-400"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-sky-500 py-3 text-sm font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
          >
            <KeyRound className="h-4 w-4" />
            {busy ? "Signing In..." : "Sign In"}
          </button>
        </form>
      </div>
    </div>
  );
};
