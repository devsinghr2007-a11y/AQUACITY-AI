import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Database, LogOut, Mail, RotateCcw, Server, ShieldCheck, UserCheck } from "lucide-react";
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

  // Admin Gmail OTP Gateway Setup (.env)
  const [gwStatus, setGwStatus] = useState<Record<string, any> | null>(null);
  const [smtpHost, setSmtpHost] = useState("smtp.gmail.com");
  const [smtpPort, setSmtpPort] = useState("587");
  const [smtpUser, setSmtpUser] = useState("");
  const [smtpPassword, setSmtpPassword] = useState("");
  const [strictLive, setStrictLive] = useState(false);
  const [savingGw, setSavingGw] = useState(false);

  const loadGw = useCallback(async () => {
    if (currentUser?.role !== "ADMIN") return;
    try {
      const cfg = await api.getOtpGatewayConfig();
      setGwStatus(cfg);
      if (cfg.smtp_host) setSmtpHost(cfg.smtp_host);
      if (cfg.smtp_port) setSmtpPort(String(cfg.smtp_port));
      if (cfg.smtp_user) setSmtpUser(cfg.smtp_user);
      setStrictLive(Boolean(cfg.strict_live));
    } catch {
      // ignore if non-admin
    }
  }, [currentUser?.role]);

  useEffect(() => {
    loadGw();
  }, [loadGw]);

  const handleSaveGateway = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingGw(true);
    setStatusMsg(null);
    try {
      const saved = await api.saveOtpGatewayConfig({
        smtp_host: smtpHost,
        smtp_port: smtpPort,
        smtp_user: smtpUser,
        smtp_password: smtpPassword,
        otp_strict_live: strictLive,
      });
      setGwStatus(saved);
      setSmtpPassword("");
      setStatusMsg(
        `Saved Gmail OTP Gateway config to .env! Email Delivery: ${saved.email_configured ? "READY" : "Not configured"}.`
      );
    } catch (err: any) {
      setStatusMsg(err.message || "Failed to save Gmail OTP settings");
    } finally {
      setSavingGw(false);
    }
  };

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
          Verified session identity, Gmail Email OTP delivery settings, MongoDB Compass sync, and simulation controls.
        </p>
      </div>

      {statusMsg && (
        <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200">
          {statusMsg}
        </div>
      )}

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

      {/* Admin Gmail Email OTP Gateway Setup */}
      {currentUser?.role === "ADMIN" && (
        <form onSubmit={handleSaveGateway} className="glass-panel space-y-5 rounded-2xl p-6 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
            <div>
              <h3 className="font-display text-lg font-bold text-white">
                Gmail Email OTP Delivery Gateway (.env)
              </h3>
              <p className="mt-1 text-slate-400">
                Verification OTPs are sent directly to Staff, Worker, and Student Gmail inboxes via Gmail SMTP.
              </p>
            </div>
            <span className={`flex items-center gap-1.5 rounded-full px-3 py-1 font-mono text-[11px] font-semibold ${
              gwStatus?.email_configured ? "bg-emerald-500/20 text-emerald-300" : "bg-amber-500/15 text-amber-200"
            }`}>
              <Mail className="h-3.5 w-3.5" />
              {gwStatus?.email_configured ? "Gmail SMTP Ready" : "Gmail Not Configured"}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <label className="mb-1 block text-slate-400">SMTP Host</label>
                <input value={smtpHost} onChange={(e) => setSmtpHost(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white" />
              </div>
              <div>
                <label className="mb-1 block text-slate-400">Port</label>
                <input value={smtpPort} onChange={(e) => setSmtpPort(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white" />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-slate-400">Sender Gmail Address</label>
              <input
                type="email"
                value={smtpUser}
                onChange={(e) => setSmtpUser(e.target.value)}
                placeholder="yourcollege.alerts@gmail.com"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-slate-400">16-Character Gmail App Password</label>
              <input
                type="password"
                value={smtpPassword}
                onChange={(e) => setSmtpPassword(e.target.value)}
                placeholder={gwStatus?.email_configured ? "•••••••• (already configured; leave blank to keep)" : "abcd efgh ijkl mnop"}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white"
              />
            </div>
            <label className="flex items-center gap-2 pt-4 text-slate-300">
              <input
                type="checkbox"
                checked={strictLive}
                onChange={(e) => setStrictLive(e.target.checked)}
                className="rounded accent-sky-500"
              />
              Require Live Email Delivery Only (Block signup if Gmail SMTP fails)
            </label>
          </div>

          <button
            type="submit"
            disabled={savingGw}
            className="flex items-center gap-2 rounded-xl bg-sky-500 px-5 py-2.5 text-xs font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
          >
            <CheckCircle2 className="h-4 w-4" />
            {savingGw ? "Saving to .env..." : "Save Gmail OTP Gateway Settings"}
          </button>
        </form>
      )}
    </div>
  );
};
