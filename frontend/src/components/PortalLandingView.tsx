import React, { useState } from "react";
import { Briefcase, CheckCircle2, Droplets, GraduationCap, HardHat, Mail, Phone, UserPlus } from "lucide-react";
import { api } from "../api/client";
import type { AuthUser } from "../types/aquacity";
import { ThemePicker, type AccentColor } from "./ThemePicker";

interface PortalLandingViewProps {
  theme: "dark" | "light";
  accent: AccentColor;
  onToggleTheme: () => void;
  onSelectAccent: (c: AccentColor) => void;
  onAuthenticated: (user: AuthUser) => void;
}

const WORK_TYPES = [
  { value: "GARBAGE_TAKER", label: "Garbage" },
  { value: "PLUMBER_REPAIR", label: "Plumbing" },
  { value: "CLEANING_SANITATION", label: "Cleaning" },
  { value: "CAMPUS_MAINTENANCE", label: "Maintenance" },
];

const STAFF_OCCUPATIONS = [
  { value: "FACULTY_STAFF", label: "Faculty" },
  { value: "LAB_COORDINATOR", label: "Lab" },
  { value: "HOD_COORDINATOR", label: "HOD" },
  { value: "EXAM_CELL_STAFF", label: "Exam" },
];

export const PortalLandingView: React.FC<PortalLandingViewProps> = ({
  theme,
  accent,
  onToggleTheme,
  onSelectAccent,
  onAuthenticated,
}) => {
  const [portal, setPortal] = useState<"STAFF" | "WORKER" | "STUDENT">("STAFF");
  const [mode, setMode] = useState<"LOGIN" | "REGISTER">("LOGIN");

  const [loginEmail, setLoginEmail] = useState("staff@svce.edu.in");
  const [loginPassword, setLoginPassword] = useState("staff123");

  const [fullName, setFullName] = useState("");
  const [department, setDepartment] = useState("CSE");
  const [workType, setWorkType] = useState("GARBAGE_TAKER");
  const [staffOccupation, setStaffOccupation] = useState("FACULTY_STAFF");
  const [regMobile, setRegMobile] = useState("+91");
  const [regEmail, setRegEmail] = useState("");
  const [regPassword, setRegPassword] = useState("");

  const [emailOtp, setEmailOtp] = useState("");
  const [emailNote, setEmailNote] = useState<string | null>(null);
  const [emailDemoOtp, setEmailDemoOtp] = useState<string | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [emailSentReal, setEmailSentReal] = useState(false);

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSelectPortal = (next: "STAFF" | "WORKER" | "STUDENT") => {
    setPortal(next);
    setErrorMsg(null);
    if (next === "STAFF") {
      setLoginEmail("staff@svce.edu.in");
      setLoginPassword("staff123");
    } else if (next === "WORKER") {
      setLoginEmail("garbage.worker@svce.edu.in");
      setLoginPassword("worker123");
    } else {
      setLoginEmail("student@svce.edu.in");
      setLoginPassword("student123");
    }
  };

  const handleSendEmailOtp = async () => {
    setErrorMsg(null);
    const target = regEmail.trim();
    if (!target || !target.includes("@")) {
      setErrorMsg("Enter email");
      return;
    }
    setBusy(true);
    try {
      const res = await api.sendOtp(target, "EMAIL", "REGISTER");
      setEmailVerified(false);
      setEmailSentReal(Boolean(res.sent_externally));
      setEmailNote(res.sent_externally ? `Sent to ${target}` : "Offline OTP");
      setEmailDemoOtp(res.demo_otp_preview || null);
    } catch (err: any) {
      setErrorMsg(err.message || "Error");
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyEmailOtp = async () => {
    setErrorMsg(null);
    const target = regEmail.trim();
    const code = emailOtp.trim();
    if (!code) return;
    setBusy(true);
    try {
      await api.verifyOtp(target, "EMAIL", code);
      setEmailVerified(true);
    } catch (err: any) {
      setErrorMsg(err.message || "Invalid OTP");
    } finally {
      setBusy(false);
    }
  };

  const mapUserPayload = (res: { access_token: string; user: Record<string, any> }): AuthUser => ({
    email: res.user.email,
    role: res.user.role,
    work_type: res.user.work_type,
    occupation_type: res.user.occupation_type,
    name: res.user.name,
    mobile_number: res.user.mobile_number,
    department: res.user.department,
    email_verified: res.user.email_verified,
    mobile_verified: res.user.mobile_verified,
    access_token: res.access_token,
  });

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBusy(true);
    try {
      const res = await api.login(loginEmail, loginPassword, "CAMPUS_PORTAL");
      if (res.user.role === "ADMIN") {
        setErrorMsg("Unauthorized");
        return;
      }
      onAuthenticated(mapUserPayload(res));
    } catch (err: any) {
      setErrorMsg(err.message || "Invalid login");
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBusy(true);
    try {
      const res =
        portal === "WORKER"
          ? await api.registerWorker({
              full_name: fullName,
              work_type: workType,
              mobile_number: regMobile,
              email: regEmail,
              password: regPassword,
              department: "Operations",
              email_otp: emailOtp,
            })
          : portal === "STAFF"
          ? await api.registerStaff({
              full_name: fullName,
              department,
              occupation_type: staffOccupation,
              mobile_number: regMobile,
              email: regEmail,
              password: regPassword,
              email_otp: emailOtp,
            })
          : await api.registerStudent({
              full_name: fullName,
              department,
              mobile_number: regMobile,
              email: regEmail,
              password: regPassword,
              email_otp: emailOtp,
            });
      onAuthenticated(mapUserPayload(res));
    } catch (err: any) {
      setErrorMsg(err.message || "Signup failed");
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

      <div className="w-full max-w-3xl space-y-5">
        <div className="text-center">
          <div className="theme-active mx-auto inline-flex items-center gap-2 rounded-full border px-3.5 py-1 text-xs font-semibold">
            <Droplets className="h-3.5 w-3.5" />
            AQUACITY · SVCE
          </div>
          <h1 className="mt-2 font-display text-3xl font-bold text-white">Portal</h1>
        </div>

        <div className="glass-panel grid grid-cols-1 gap-6 rounded-3xl p-6 md:grid-cols-12">
          <div className="space-y-2.5 md:col-span-4">
            {[
              { key: "STAFF" as const, title: "Staff", icon: Briefcase },
              { key: "WORKER" as const, title: "Worker", icon: HardHat },
              { key: "STUDENT" as const, title: "Student", icon: GraduationCap },
            ].map((item) => {
              const Icon = item.icon;
              const selected = portal === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => handleSelectPortal(item.key)}
                  className={`flex w-full items-center gap-3 rounded-2xl border p-4 text-left transition ${
                    selected
                      ? "theme-active"
                      : "border-slate-800 bg-slate-900/50 text-slate-300 hover:border-slate-700"
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  <span className="font-display text-sm font-bold">{item.title}</span>
                </button>
              );
            })}
          </div>

          <div className="md:col-span-8">
            <div className="flex gap-2 rounded-xl border border-slate-800 bg-slate-950/60 p-1 text-xs">
              <button
                type="button"
                onClick={() => { setMode("LOGIN"); setErrorMsg(null); }}
                className={`flex-1 rounded-lg py-2 font-semibold ${
                  mode === "LOGIN" ? "theme-active border" : "text-slate-400"
                }`}
              >
                Login
              </button>
              <button
                type="button"
                onClick={() => { setMode("REGISTER"); setErrorMsg(null); }}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 font-semibold ${
                  mode === "REGISTER" ? "theme-active border" : "text-slate-400"
                }`}
              >
                <UserPlus className="h-3.5 w-3.5" />
                Signup
              </button>
            </div>

            {errorMsg && (
              <div className="mt-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                {errorMsg}
              </div>
            )}

            {mode === "LOGIN" ? (
              <form onSubmit={handleLogin} className="mt-4 space-y-3 text-xs">
                <div className="flex flex-wrap gap-1.5">
                  {portal === "STAFF" && (
                    <>
                      <button type="button" onClick={() => { setLoginEmail("staff@svce.edu.in"); setLoginPassword("staff123"); }} className="theme-active rounded-lg border px-2.5 py-1">CSE</button>
                      <button type="button" onClick={() => { setLoginEmail("labstaff@svce.edu.in"); setLoginPassword("staff123"); }} className="theme-active rounded-lg border px-2.5 py-1">ECE</button>
                    </>
                  )}
                  {portal === "WORKER" && (
                    <>
                      <button type="button" onClick={() => { setLoginEmail("garbage.worker@svce.edu.in"); setLoginPassword("worker123"); }} className="theme-active rounded-lg border px-2.5 py-1">Garbage</button>
                      <button type="button" onClick={() => { setLoginEmail("repair.worker@svce.edu.in"); setLoginPassword("worker123"); }} className="theme-active rounded-lg border px-2.5 py-1">Plumbing</button>
                    </>
                  )}
                  {portal === "STUDENT" && (
                    <button type="button" onClick={() => { setLoginEmail("student@svce.edu.in"); setLoginPassword("student123"); }} className="theme-active rounded-lg border px-2.5 py-1">Demo</button>
                  )}
                </div>

                <div>
                  <label className="mb-1 block text-slate-400">Email</label>
                  <input type="email" required value={loginEmail} onChange={(e) => setLoginEmail(e.target.value)} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white" />
                </div>
                <div>
                  <label className="mb-1 block text-slate-400">Password</label>
                  <input type="password" required value={loginPassword} onChange={(e) => setLoginPassword(e.target.value)} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white" />
                </div>
                <button type="submit" disabled={busy} className="theme-btn w-full rounded-xl py-2.5 text-sm font-bold disabled:opacity-50">
                  {busy ? "..." : "Login"}
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegister} className="mt-4 space-y-3 text-xs">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <input required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Name" className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white" />
                  {portal === "WORKER" ? (
                    <select value={workType} onChange={(e) => setWorkType(e.target.value)} className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white">
                      {WORK_TYPES.map((w) => <option key={w.value} value={w.value}>{w.label}</option>)}
                    </select>
                  ) : portal === "STAFF" ? (
                    <div className="grid grid-cols-2 gap-1.5">
                      <select value={staffOccupation} onChange={(e) => setStaffOccupation(e.target.value)} className="rounded-xl border border-slate-700 bg-slate-950 px-2 py-2 text-white">
                        {STAFF_OCCUPATIONS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                      </select>
                      <select value={department} onChange={(e) => setDepartment(e.target.value)} className="rounded-xl border border-slate-700 bg-slate-950 px-2 py-2 text-white">
                        <option value="CSE">CSE</option><option value="ECE">ECE</option><option value="ISE">ISE</option><option value="Civil">Civil</option>
                      </select>
                    </div>
                  ) : (
                    <select value={department} onChange={(e) => setDepartment(e.target.value)} className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white">
                      <option value="CSE">CSE</option><option value="ECE">ECE</option><option value="ISE">ISE</option><option value="Civil">Civil</option>
                    </select>
                  )}
                </div>

                <div className="flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2">
                  <Phone className="h-3.5 w-3.5 text-slate-400" />
                  <input required value={regMobile} onChange={(e) => setRegMobile(e.target.value)} placeholder="Mobile" className="w-full bg-transparent text-white outline-none" />
                </div>

                <div className="space-y-2 rounded-xl border border-slate-700/70 bg-slate-900/50 p-3">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 font-semibold"><Mail className="h-3.5 w-3.5" /> Email OTP</span>
                    {emailVerified && <span className="flex items-center gap-1 text-[10px] text-emerald-300"><CheckCircle2 className="h-3.5 w-3.5" /> Verified</span>}
                  </div>
                  <div className="flex gap-2">
                    <input type="email" required value={regEmail} onChange={(e) => setRegEmail(e.target.value)} placeholder="Email" className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white" />
                    <button type="button" disabled={busy} onClick={handleSendEmailOtp} className="theme-active rounded-xl border px-3 py-2 font-semibold">Send</button>
                  </div>
                  {emailNote && (
                    <div className="text-[11px] text-slate-300">
                      <span>{emailNote}</span>
                      {!emailSentReal && emailDemoOtp && <span className="ml-2 font-mono font-bold text-amber-300">[{emailDemoOtp}]</span>}
                    </div>
                  )}
                  <div className="flex gap-2">
                    <input value={emailOtp} onChange={(e) => setEmailOtp(e.target.value)} placeholder="OTP" className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 font-mono text-white" />
                    <button type="button" disabled={busy} onClick={handleVerifyEmailOtp} className="rounded-xl bg-emerald-500/20 px-3 py-1.5 font-semibold text-emerald-300">Verify</button>
                  </div>
                </div>

                <input type="password" required minLength={4} value={regPassword} onChange={(e) => setRegPassword(e.target.value)} placeholder="Password" className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white" />
                <button type="submit" disabled={busy} className="theme-btn w-full rounded-xl py-2.5 text-sm font-bold">
                  {busy ? "..." : "Signup"}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
