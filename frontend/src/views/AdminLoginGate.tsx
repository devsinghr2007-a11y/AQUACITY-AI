import React, { useState } from "react";
import { KeyRound, ShieldCheck } from "lucide-react";
import { api } from "../api/client";
import type { AuthUser } from "../types/aquacity";
import { ThemePicker, type AccentColor } from "../components/ThemePicker";

interface AdminLoginGateProps {
  theme: "dark" | "light";
  accent: AccentColor;
  onToggleTheme: () => void;
  onSelectAccent: (c: AccentColor) => void;
  onAuthenticated: (admin: AuthUser) => void;
}

export const AdminLoginGate: React.FC<AdminLoginGateProps> = ({
  theme,
  accent,
  onToggleTheme,
  onSelectAccent,
  onAuthenticated,
}) => {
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
        setError("Unauthorized");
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
      setError(err.message || "Invalid login");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="cyber-grid-bg relative flex min-h-screen items-center justify-center p-6">
      <div className="fixed right-5 top-5">
        <ThemePicker
          theme={theme}
          accent={accent}
          onToggleTheme={onToggleTheme}
          onSelectAccent={onSelectAccent}
        />
      </div>

      <div className="glass-panel w-full max-w-sm space-y-5 rounded-3xl p-8">
        <div className="flex items-center gap-3">
          <div className="theme-active flex h-11 w-11 items-center justify-center rounded-2xl border">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div>
            <p className="font-mono text-[10px] uppercase tracking-widest text-slate-400">SVCE</p>
            <h1 className="font-display text-2xl font-bold text-white">Admin</h1>
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
            {error}
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-4 text-xs">
          <div>
            <label className="mb-1 block text-slate-400">Email</label>
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white" />
          </div>
          <div>
            <label className="mb-1 block text-slate-400">Password</label>
            <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white" />
          </div>
          <button type="submit" disabled={busy} className="theme-btn flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold disabled:opacity-50">
            <KeyRound className="h-4 w-4" />
            {busy ? "..." : "Login"}
          </button>
        </form>
      </div>
    </div>
  );
};
