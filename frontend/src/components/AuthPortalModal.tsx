import React, { useState } from "react";
import {
  CheckCircle2,
  HardHat,
  KeyRound,
  Mail,
  Phone,
  ShieldCheck,
  UserCheck,
  UserPlus,
  X,
} from "lucide-react";
import { api } from "../api/client";
import type { AuthUser } from "../types/aquacity";

interface AuthPortalModalProps {
  open: boolean;
  onClose: () => void;
  onAuthenticated: (user: AuthUser) => void;
  initialPortal?: "ADMIN" | "STUDENT" | "WORKER";
}

const WORK_TYPES = [
  { value: "GARBAGE_TAKER", label: "Garbage Taker & EV Bin Collector" },
  { value: "PLUMBER_REPAIR", label: "Plumbing & Water Leakage Repair Technician" },
  { value: "CLEANING_SANITATION", label: "Dust & Campus Sanitation Crew" },
  { value: "CAMPUS_MAINTENANCE", label: "Classrooms, Labs & Equipment Maintenance" },
];

export const AuthPortalModal: React.FC<AuthPortalModalProps> = ({
  open,
  onClose,
  onAuthenticated,
  initialPortal = "WORKER",
}) => {
  const [portal, setPortal] = useState<"ADMIN" | "STUDENT" | "WORKER">(initialPortal);
  const [mode, setMode] = useState<"LOGIN" | "REGISTER">("LOGIN");

  // Login fields
  const [loginEmail, setLoginEmail] = useState("admin@svce.edu.in");
  const [loginPassword, setLoginPassword] = useState("admin123");

  // Shared Signup + Worker detail fields
  const [fullName, setFullName] = useState("");
  const [workType, setWorkType] = useState("GARBAGE_TAKER");
  const [department, setDepartment] = useState("CSE");
  const [regMobile, setRegMobile] = useState("+91");
  const [regEmail, setRegEmail] = useState("");
  const [regPassword, setRegPassword] = useState("");

  // OTP states
  const [emailOtp, setEmailOtp] = useState("");
  const [mobileOtp, setMobileOtp] = useState("");
  const [emailOtpSentNote, setEmailOtpSentNote] = useState<string | null>(null);
  const [mobileOtpSentNote, setMobileOtpSentNote] = useState<string | null>(null);
  const [emailDemoOtp, setEmailDemoOtp] = useState<string | null>(null);
  const [mobileDemoOtp, setMobileDemoOtp] = useState<string | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [mobileVerified, setMobileVerified] = useState(false);

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!open) return null;

  const selectPortal = (next: "ADMIN" | "STUDENT" | "WORKER") => {
    setPortal(next);
    setErrorMsg(null);
    if (next === "ADMIN") {
      setMode("LOGIN");
      setLoginEmail("admin@svce.edu.in");
      setLoginPassword("admin123");
    } else if (next === "STUDENT") {
      setLoginEmail("student@svce.edu.in");
      setLoginPassword("student123");
    } else {
      setLoginEmail("garbage.worker@svce.edu.in");
      setLoginPassword("worker123");
    }
  };

  const handleSendOtp = async (channel: "EMAIL" | "MOBILE") => {
    setErrorMsg(null);
    const target = channel === "EMAIL" ? regEmail.trim() : regMobile.trim();
    if (!target || target.length < 5) {
      setErrorMsg(`Please enter a valid ${channel === "EMAIL" ? "email address" : "mobile number"} first.`);
      return;
    }
    setBusy(true);
    try {
      const res = await api.sendOtp(target, channel, "REGISTER");
      if (channel === "EMAIL") {
        setEmailVerified(false);
        setEmailOtpSentNote(res.message);
        setEmailDemoOtp(res.demo_otp_preview || null);
      } else {
        setMobileVerified(false);
        setMobileOtpSentNote(res.message);
        setMobileDemoOtp(res.demo_otp_preview || null);
      }
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to send OTP");
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (channel: "EMAIL" | "MOBILE") => {
    setErrorMsg(null);
    const target = channel === "EMAIL" ? regEmail.trim() : regMobile.trim();
    const code = channel === "EMAIL" ? emailOtp.trim() : mobileOtp.trim();
    if (!code) {
      setErrorMsg(`Enter the ${channel.toLowerCase()} OTP code.`);
      return;
    }
    setBusy(true);
    try {
      await api.verifyOtp(target, channel, code);
      if (channel === "EMAIL") setEmailVerified(true);
      else setMobileVerified(true);
    } catch (err: any) {
      setErrorMsg(err.message || "OTP verification failed");
    } finally {
      setBusy(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBusy(true);
    try {
      const res = await api.login(loginEmail, loginPassword);
      onAuthenticated({
        email: res.user.email,
        role: res.user.role,
        work_type: res.user.work_type,
        name: res.user.name,
        mobile_number: res.user.mobile_number,
        department: res.user.department,
        email_verified: res.user.email_verified,
        mobile_verified: res.user.mobile_verified,
        access_token: res.access_token,
      });
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message || "Login failed");
    } finally {
      setBusy(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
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
              department: "SVCE Campus Operations",
              email_otp: emailOtp,
              mobile_otp: mobileOtp,
            })
          : await api.registerStudent({
              full_name: fullName,
              department,
              mobile_number: regMobile,
              email: regEmail,
              password: regPassword,
              email_otp: emailOtp,
              mobile_otp: mobileOtp,
            });
      onAuthenticated({
        email: res.user.email,
        role: res.user.role,
        work_type: res.user.work_type,
        name: res.user.name,
        mobile_number: res.user.mobile_number,
        department: res.user.department,
        email_verified: res.user.email_verified,
        mobile_verified: res.user.mobile_verified,
        access_token: res.access_token,
      });
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message || "Registration failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
      <div className="glass-panel relative max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-cyan-500/35 p-6 shadow-2xl">
        <button
          onClick={onClose}
          className="absolute right-4 top-4 rounded-lg border border-white/10 bg-white/5 p-1.5 text-slate-300 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-400/40 bg-cyan-500/15">
            <KeyRound className="h-5 w-5 text-cyan-300" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold text-white">SVCE Role-Based Access Portal</h2>
            <p className="text-xs text-slate-400">
              Admin/Owner Command · Student Booking &amp; Garbage Complaints · Verified Worker Dispatch
            </p>
          </div>
        </div>

        {/* 3 Role Tabs */}
        <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-white/10 bg-black/40 p-1.5 text-xs font-semibold">
          <button
            type="button"
            onClick={() => selectPortal("ADMIN")}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 transition ${
              portal === "ADMIN" ? "bg-cyan-500/25 text-cyan-100" : "text-slate-400 hover:text-white"
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Admin / Owner
          </button>
          <button
            type="button"
            onClick={() => selectPortal("STUDENT")}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 transition ${
              portal === "STUDENT" ? "bg-purple-500/25 text-purple-100" : "text-slate-400 hover:text-white"
            }`}
          >
            <UserCheck className="h-3.5 w-3.5" />
            Student Portal
          </button>
          <button
            type="button"
            onClick={() => selectPortal("WORKER")}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 transition ${
              portal === "WORKER" ? "bg-amber-500/25 text-amber-100" : "text-slate-400 hover:text-white"
            }`}
          >
            <HardHat className="h-3.5 w-3.5" />
            Worker Portal
          </button>
        </div>

        {/* Role Scope Explanation */}
        <div className="mt-3 rounded-xl border border-white/10 bg-black/30 px-3.5 py-2.5 text-[11px] text-slate-300">
          {portal === "ADMIN" && (
            <span>
              <strong>Admin/Owner Access:</strong> Full SVCE 3D digital twin, water auto-shutoff alerts, approve &amp; dispatch full bins / water leaks to workers, AI control center, and all analytics.
            </span>
          )}
          {portal === "STUDENT" && (
            <span>
              <strong>Student Scoped Access:</strong> Strictly limited to <strong>Garbage &amp; Dust Complaints</strong> and <strong>Classroom / Lab / Equipment Booking</strong> (no admin dashboards).
            </span>
          )}
          {portal === "WORKER" && (
            <span>
              <strong>Worker Scoped Access:</strong> Requires <strong>Work Type + Email OTP + Mobile OTP verification</strong>. Accesses only Admin-approved notifications + <strong>3D Block Pinpoint</strong> to repair leaks or empty full bins.
            </span>
          )}
        </div>

        {portal !== "ADMIN" && (
          <div className="mt-3 flex gap-2 text-xs">
            <button
              type="button"
              onClick={() => {
                setMode("LOGIN");
                setErrorMsg(null);
              }}
              className={`flex-1 rounded-xl border py-2 font-semibold transition ${
                mode === "LOGIN"
                  ? "border-cyan-400/50 bg-cyan-500/15 text-cyan-100"
                  : "border-white/10 bg-white/5 text-slate-400"
              }`}
            >
              Sign In (Existing {portal === "WORKER" ? "Worker" : "Student"})
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("REGISTER");
                setErrorMsg(null);
              }}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl border py-2 font-semibold transition ${
                mode === "REGISTER"
                  ? "border-emerald-400/50 bg-emerald-500/15 text-emerald-100"
                  : "border-white/10 bg-white/5 text-slate-400"
              }`}
            >
              <UserPlus className="h-3.5 w-3.5" />
              New Signup + OTP Verify
            </button>
          </div>
        )}

        {errorMsg && (
          <div className="mt-3 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
            {errorMsg}
          </div>
        )}

        {mode === "LOGIN" || portal === "ADMIN" ? (
          <form onSubmit={handleLoginSubmit} className="mt-4 space-y-3 text-xs">
            <div className="flex flex-wrap gap-1.5">
              {portal === "ADMIN" && (
                <button
                  type="button"
                  onClick={() => {
                    setLoginEmail("admin@svce.edu.in");
                    setLoginPassword("admin123");
                  }}
                  className="rounded-lg border border-cyan-400/35 bg-cyan-500/15 px-2.5 py-1 text-cyan-200"
                >
                  Fill Demo Admin
                </button>
              )}
              {portal === "STUDENT" && (
                <button
                  type="button"
                  onClick={() => {
                    setLoginEmail("student@svce.edu.in");
                    setLoginPassword("student123");
                  }}
                  className="rounded-lg border border-purple-400/35 bg-purple-500/15 px-2.5 py-1 text-purple-200"
                >
                  Fill Demo Student
                </button>
              )}
              {portal === "WORKER" && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setLoginEmail("garbage.worker@svce.edu.in");
                      setLoginPassword("worker123");
                    }}
                    className="rounded-lg border border-amber-400/35 bg-amber-500/15 px-2.5 py-1 text-amber-200"
                  >
                    Demo Garbage Taker
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLoginEmail("repair.worker@svce.edu.in");
                      setLoginPassword("worker123");
                    }}
                    className="rounded-lg border border-rose-400/35 bg-rose-500/15 px-2.5 py-1 text-rose-200"
                  >
                    Demo Leak Repair Tech
                  </button>
                </>
              )}
            </div>

            <div>
              <label className="mb-1 block text-slate-400">Campus / Registered Email</label>
              <input
                type="email"
                required
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-white outline-none focus:border-cyan-400"
              />
            </div>

            <div>
              <label className="mb-1 block text-slate-400">Password</label>
              <input
                type="password"
                required
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-white outline-none focus:border-cyan-400"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 py-2.5 font-bold text-slate-950 disabled:opacity-50"
            >
              {busy ? "Signing In..." : `Sign In to ${portal} Portal`}
            </button>
          </form>
        ) : (
          <form onSubmit={handleRegisterSubmit} className="mt-4 space-y-3 text-xs">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-slate-400">Full Name</label>
                <input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={portal === "WORKER" ? "e.g., Mahesh Naik" : "e.g., Kavya R (1VE24CS042)"}
                  className="w-full rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-white outline-none focus:border-cyan-400"
                />
              </div>

              {portal === "WORKER" ? (
                <div>
                  <label className="mb-1 block text-slate-400">Work Type</label>
                  <select
                    value={workType}
                    onChange={(e) => setWorkType(e.target.value)}
                    className="w-full rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-white outline-none focus:border-amber-400"
                  >
                    {WORK_TYPES.map((w) => (
                      <option key={w.value} value={w.value}>
                        {w.label}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div>
                  <label className="mb-1 block text-slate-400">Department</label>
                  <select
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-white outline-none"
                  >
                    <option value="CSE">CSE</option>
                    <option value="CSE (AI)">CSE (AI &amp; ML)</option>
                    <option value="CSE (DS)">CSE (Data Science)</option>
                    <option value="ISE">ISE</option>
                    <option value="ECE">ECE</option>
                    <option value="Civil">Civil Engineering</option>
                    <option value="Mechanical">Mechanical Engineering</option>
                  </select>
                </div>
              )}
            </div>

            {/* Email + Email OTP Verification */}
            <div className="rounded-xl border border-cyan-400/25 bg-cyan-500/5 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 font-semibold text-cyan-200">
                  <Mail className="h-3.5 w-3.5" />
                  Step 1: Email OTP Verification (sent by our email service)
                </span>
                {emailVerified && (
                  <span className="flex items-center gap-1 font-mono text-[10px] text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5" /> VERIFIED
                  </span>
                )}
              </div>
              <div className="flex gap-2">
                <input
                  type="email"
                  required
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  placeholder="Enter email address"
                  className="flex-1 rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-white outline-none"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleSendOtp("EMAIL")}
                  className="rounded-xl border border-cyan-400/40 bg-cyan-500/20 px-3 py-2 font-semibold text-cyan-100 hover:bg-cyan-500/30"
                >
                  Send Email OTP
                </button>
              </div>
              {emailOtpSentNote && (
                <p className="text-[11px] text-slate-300">
                  {emailOtpSentNote}
                  {emailDemoOtp && (
                    <span className="ml-2 rounded bg-amber-500/20 px-2 py-0.5 font-mono font-bold text-amber-200">
                      [LOCAL OTP PREVIEW: {emailDemoOtp}]
                    </span>
                  )}
                </p>
              )}
              <div className="flex gap-2">
                <input
                  value={emailOtp}
                  onChange={(e) => setEmailOtp(e.target.value)}
                  placeholder="Enter 6-digit Email OTP"
                  className="flex-1 rounded-xl border border-white/15 bg-slate-950 px-3 py-1.5 font-mono text-white outline-none"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleVerifyOtp("EMAIL")}
                  className="rounded-xl border border-emerald-400/40 bg-emerald-500/20 px-3 py-1.5 font-semibold text-emerald-200"
                >
                  Verify Email
                </button>
              </div>
            </div>

            {/* Mobile + Mobile OTP Verification */}
            <div className="rounded-xl border border-amber-400/25 bg-amber-500/5 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 font-semibold text-amber-200">
                  <Phone className="h-3.5 w-3.5" />
                  Step 2: Mobile Number OTP Verification
                </span>
                {mobileVerified && (
                  <span className="flex items-center gap-1 font-mono text-[10px] text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5" /> VERIFIED
                  </span>
                )}
              </div>
              <div className="flex gap-2">
                <input
                  required
                  value={regMobile}
                  onChange={(e) => setRegMobile(e.target.value)}
                  placeholder="+9198XXXXXXXX"
                  className="flex-1 rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-white outline-none"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleSendOtp("MOBILE")}
                  className="rounded-xl border border-amber-400/40 bg-amber-500/20 px-3 py-2 font-semibold text-amber-100 hover:bg-amber-500/30"
                >
                  Send Mobile OTP
                </button>
              </div>
              {mobileOtpSentNote && (
                <p className="text-[11px] text-slate-300">
                  {mobileOtpSentNote}
                  {mobileDemoOtp && (
                    <span className="ml-2 rounded bg-amber-500/20 px-2 py-0.5 font-mono font-bold text-amber-200">
                      [SIMULATED SMS OTP: {mobileDemoOtp}]
                    </span>
                  )}
                </p>
              )}
              <div className="flex gap-2">
                <input
                  value={mobileOtp}
                  onChange={(e) => setMobileOtp(e.target.value)}
                  placeholder="Enter 6-digit Mobile OTP"
                  className="flex-1 rounded-xl border border-white/15 bg-slate-950 px-3 py-1.5 font-mono text-white outline-none"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleVerifyOtp("MOBILE")}
                  className="rounded-xl border border-emerald-400/40 bg-emerald-500/20 px-3 py-1.5 font-semibold text-emerald-200"
                >
                  Verify Mobile
                </button>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-slate-400">Create Account Password</label>
              <input
                type="password"
                required
                minLength={4}
                value={regPassword}
                onChange={(e) => setRegPassword(e.target.value)}
                placeholder="Min 4 characters"
                className="w-full rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-white outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 py-2.5 font-bold text-slate-950 disabled:opacity-50"
            >
              {busy ? "Creating Verified Account..." : `Complete ${portal} Registration`}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
