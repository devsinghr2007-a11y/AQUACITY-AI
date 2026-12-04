import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Database, LogOut, Mail, Phone, RotateCcw, Server, ShieldCheck, UserCheck } from "lucide-react";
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

  // Admin OTP Gateway Setup (.env)
  const [gwStatus, setGwStatus] = useState<Record<string, any> | null>(null);
  const [smtpHost, setSmtpHost] = useState("smtp.gmail.com");
  const [smtpPort, setSmtpPort] = useState("587");
  const [smtpUser, setSmtpUser] = useState("");
  const [smtpPassword, setSmtpPassword] = useState("");
  const [fast2smsKey, setFast2smsKey] = useState("");
  const [twilioSid, setTwilioSid] = useState("");
  const [twilioToken, setTwilioToken] = useState("");
  const [twilioFrom, setTwilioFrom] = useState("");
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
      if (cfg.twilio_from_number) setTwilioFrom(cfg.twilio_from_number);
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
        fast2sms_api_key: fast2smsKey,
        twilio_account_sid: twilioSid,
        twilio_auth_token: twilioToken,
        twilio_from_number: twilioFrom,
        otp_strict_live: strictLive,
      });
      setGwStatus(saved);
      setSmtpPassword("");
      setFast2smsKey("");
      setTwilioToken("");
      setStatusMsg(
        `Saved OTP Gateway config to .env! Gmail Delivery: ${saved.email_configured ? "READY" : "Not set"} · SMS Delivery: ${saved.sms_configured ? saved.sms_provider : "Not set"}.`
      );
    } catch (err: any) {
      setStatusMsg(err.message || "Failed to save OTP gateway settings");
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
          Verified session identity, real Gmail/SMS OTP gateway settings, MongoDB Compass sync, and simulation controls.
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

      {/* Admin Real Gmail & Mobile SMS OTP Delivery Configuration */}
      {currentUser?.role === "ADMIN" && (
        <form onSubmit={handleSaveGateway} className="glass-panel space-y-5 rounded-2xl p-6 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
            <div>
              <h3 className="font-display text-lg font-bold text-white">
                Real Gmail &amp; Mobile SMS OTP Delivery Gateway (.env)
              </h3>
              <p className="mt-1 text-slate-400">
                Configure your Gmail App Password and SMS gateway (Fast2SMS / Twilio) so OTPs go directly to user inboxes &amp; phones without on-screen fallback previews.
              </p>
            </div>
            <div className="flex gap-2">
              <span className={`flex items-center gap-1.5 rounded-full px-3 py-1 font-mono text-[11px] font-semibold ${
                gwStatus?.email_configured ? "bg-emerald-500/20 text-emerald-300" : "bg-amber-500/15 text-amber-200"
              }`}>
                <Mail className="h-3.5 w-3.5" />
                {gwStatus?.email_configured ? "Gmail SMTP Ready" : "Gmail Not Configured"}
              </span>
              <span className={`flex items-center gap-1.5 rounded-full px-3 py-1 font-mono text-[11px] font-semibold ${
                gwStatus?.sms_configured ? "bg-emerald-500/20 text-emerald-300" : "bg-amber-500/15 text-amber-200"
              }`}>
                <Phone className="h-3.5 w-3.5" />
                {gwStatus?.sms_configured ? `SMS: ${gwStatus.sms_provider}` : "SMS Not Configured"}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Gmail SMTP Card */}
            <div className="space-y-3 rounded-xl border border-slate-700/70 bg-slate-900/50 p-4">
              <h4 className="flex items-center gap-2 font-display text-sm font-bold text-sky-200">
                <Mail className="h-4 w-4 text-sky-400" /> 1. Gmail Email OTP Settings
              </h4>
              <p className="text-[11px] text-slate-400">
                In your Google Account → Security → 2-Step Verification → <strong>App passwords</strong>, generate a 16-character App Password and paste it below.
              </p>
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
            </div>

            {/* Mobile SMS Gateway Card */}
            <div className="space-y-3 rounded-xl border border-slate-700/70 bg-slate-900/50 p-4">
              <h4 className="flex items-center gap-2 font-display text-sm font-bold text-amber-200">
                <Phone className="h-4 w-4 text-amber-400" /> 2. Mobile SMS OTP Gateway (Fast2SMS or Twilio)
              </h4>
              <div>
                <label className="mb-1 block text-slate-400">Option A (India): Fast2SMS API Key</label>
                <input
                  type="password"
                  value={fast2smsKey}
                  onChange={(e) => setFast2smsKey(e.target.value)}
                  placeholder={gwStatus?.sms_provider === "FAST2SMS" ? "•••••••• (configured)" : "Paste Fast2SMS authorization key"}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                />
              </div>
              <div className="border-t border-slate-800 pt-2">
                <label className="mb-1 block text-slate-400">Option B (Global): Twilio SID / Token / From Phone</label>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <input
                    value={twilioSid}
                    onChange={(e) => setTwilioSid(e.target.value)}
                    placeholder="Account SID (AC...)"
                    className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-white"
                  />
                  <input
                    type="password"
                    value={twilioToken}
                    onChange={(e) => setTwilioToken(e.target.value)}
                    placeholder="Auth Token"
                    className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-white"
                  />
                  <input
                    value={twilioFrom}
                    onChange={(e) => setTwilioFrom(e.target.value)}
                    placeholder="+1XXXXXXXXXX"
                    className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-white"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 pt-2 text-slate-300">
                <input
                  type="checkbox"
                  checked={strictLive}
                  onChange={(e) => setStrictLive(e.target.checked)}
                  className="rounded accent-sky-500"
                />
                Require Live Delivery Only (Block signup OTPs if Gmail/SMS gateway fails)
              </label>
            </div>
          </div>

          <button
            type="submit"
            disabled={savingGw}
            className="flex items-center gap-2 rounded-xl bg-sky-500 px-5 py-2.5 text-xs font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
          >
            <CheckCircle2 className="h-4 w-4" />
            {savingGw ? "Saving to .env..." : "Save Gmail & SMS OTP Gateway Settings"}
          </button>
        </form>
      )}
    </div>
  );
};
