import React, { useState } from "react";
import {
  Briefcase,
  CheckCircle2,
  Droplets,
  GraduationCap,
  HardHat,
  Mail,
  Phone,
  ShieldCheck,
  UserPlus,
} from "lucide-react";
import { api } from "../api/client";
import type { AuthUser } from "../types/aquacity";

interface PortalLandingViewProps {
  onAuthenticated: (user: AuthUser) => void;
}

const WORK_TYPES = [
  { value: "GARBAGE_TAKER", label: "Garbage Taker & EV Bin Collector" },
  { value: "PLUMBER_REPAIR", label: "Plumbing & Water Leakage Repair Technician" },
  { value: "CLEANING_SANITATION", label: "Dust & Campus Sanitation Crew" },
  { value: "CAMPUS_MAINTENANCE", label: "Classrooms, Labs & Equipment Maintenance" },
];

const STAFF_OCCUPATIONS = [
  { value: "FACULTY_STAFF", label: "Faculty / Lecturer" },
  { value: "LAB_COORDINATOR", label: "Lab Coordinator / Instructor" },
  { value: "HOD_COORDINATOR", label: "Department Timetable Coordinator" },
  { value: "EXAM_CELL_STAFF", label: "Exam & Academic Staff" },
];

export const PortalLandingView: React.FC<PortalLandingViewProps> = ({ onAuthenticated }) => {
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
  const [mobileOtp, setMobileOtp] = useState("");
  const [emailNote, setEmailNote] = useState<string | null>(null);
  const [mobileNote, setMobileNote] = useState<string | null>(null);
  const [emailDemoOtp, setEmailDemoOtp] = useState<string | null>(null);
  const [mobileDemoOtp, setMobileDemoOtp] = useState<string | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [mobileVerified, setMobileVerified] = useState(false);
  const [emailSentReal, setEmailSentReal] = useState(false);
  const [mobileSentReal, setMobileSentReal] = useState(false);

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

  const handleSendOtp = async (channel: "EMAIL" | "MOBILE") => {
    setErrorMsg(null);
    const target = channel === "EMAIL" ? regEmail.trim() : regMobile.trim();
    if (!target || target.length < 5) {
      setErrorMsg(`Please enter a valid ${channel === "EMAIL" ? "email" : "mobile number"} first.`);
      return;
    }
    setBusy(true);
    try {
      const res = await api.sendOtp(target, channel, "REGISTER");
      if (channel === "EMAIL") {
        setEmailVerified(false);
        setEmailSentReal(Boolean(res.sent_externally));
        setEmailNote(res.message);
        setEmailDemoOtp(res.demo_otp_preview || null);
      } else {
        setMobileVerified(false);
        setMobileSentReal(Boolean(res.sent_externally));
        setMobileNote(res.message);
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
    if (!code) return;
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
        setErrorMsg("Administrators must sign in on the dedicated Admin Website (/admin).");
        return;
      }
      onAuthenticated(mapUserPayload(res));
    } catch (err: any) {
      setErrorMsg(err.message || "Invalid credentials");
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
              department: "Campus Operations",
              email_otp: emailOtp,
              mobile_otp: mobileOtp,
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
      onAuthenticated(mapUserPayload(res));
    } catch (err: any) {
      setErrorMsg(err.message || "Registration failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="cyber-grid-bg flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-4xl space-y-6">
        {/* Clean Brand Header */}
        <div className="text-center">
          <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-sky-400/25 bg-sky-500/10 px-3.5 py-1 text-xs font-medium text-sky-300">
            <Droplets className="h-3.5 w-3.5" />
            AQUACITY AI · SVCE BENGALURU SMART CAMPUS
          </div>
          <h1 className="mt-3 font-display text-3xl font-bold tracking-tight text-white md:text-4xl">
            Campus Operations &amp; Resource Portal
          </h1>
          <p className="mx-auto mt-2 max-w-2xl text-sm text-slate-400">
            Sign in to your role-specific workspace — Department Staff Room &amp; Lab Booking, Verified Campus Worker 3D Dispatch, or Student Garbage &amp; Dust Reporting.
          </p>
        </div>

        <div className="glass-panel grid grid-cols-1 gap-6 rounded-3xl p-6 md:grid-cols-12 md:p-8">
          {/* Left Role Picker Cards */}
          <div className="space-y-3 md:col-span-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Select Campus Occupation
            </p>

            {[
              {
                key: "STAFF" as const,
                title: "Faculty / Dept. Staff",
                desc: "Book classrooms, labs & equipment, detect room waste & resolve department conflicts.",
                icon: Briefcase,
                accent: "border-sky-400/50 bg-sky-500/10 text-sky-200",
              },
              {
                key: "WORKER" as const,
                title: "Worker / Service Technician",
                desc: "OTP-verified Garbage Takers & Plumbing Repair crews with Admin-approved 3D tasks.",
                icon: HardHat,
                accent: "border-amber-400/50 bg-amber-500/10 text-amber-200",
              },
              {
                key: "STUDENT" as const,
                title: "Student Portal",
                desc: "Report garbage bins, dust & sanitation issues via QR campus block tags.",
                icon: GraduationCap,
                accent: "border-emerald-400/50 bg-emerald-500/10 text-emerald-200",
              },
            ].map((item) => {
              const Icon = item.icon;
              const selected = portal === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => handleSelectPortal(item.key)}
                  className={`w-full rounded-2xl border p-4 text-left transition ${
                    selected
                      ? item.accent
                      : "border-slate-800 bg-slate-900/50 text-slate-300 hover:border-slate-700"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Icon className="h-5 w-5" />
                    <span className="font-display text-sm font-bold text-white">{item.title}</span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{item.desc}</p>
                </button>
              );
            })}

            <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-3 text-[11px] text-slate-400">
              <div className="flex items-center gap-1.5 font-semibold text-slate-300">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                Separate Admin Website
              </div>
              <p className="mt-1">
                Campus Administrators access command telemetry at{" "}
                <a href="/admin" className="font-mono text-sky-400 hover:underline">
                  /admin
                </a>
                .
              </p>
            </div>
          </div>

          {/* Right Form Panel */}
          <div className="md:col-span-7">
            <div className="flex gap-2 rounded-xl border border-slate-800 bg-slate-950/60 p-1 text-xs">
              <button
                type="button"
                onClick={() => {
                  setMode("LOGIN");
                  setErrorMsg(null);
                }}
                className={`flex-1 rounded-lg py-2 font-semibold transition ${
                  mode === "LOGIN" ? "bg-slate-800 text-white" : "text-slate-400 hover:text-white"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("REGISTER");
                  setErrorMsg(null);
                }}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 font-semibold transition ${
                  mode === "REGISTER" ? "bg-slate-800 text-emerald-300" : "text-slate-400 hover:text-white"
                }`}
              >
                <UserPlus className="h-3.5 w-3.5" />
                New {portal.charAt(0) + portal.slice(1).toLowerCase()} Signup + OTP
              </button>
            </div>

            {errorMsg && (
              <div className="mt-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
                {errorMsg}
              </div>
            )}

            {mode === "LOGIN" ? (
              <form onSubmit={handleLogin} className="mt-5 space-y-4 text-xs">
                <div className="flex flex-wrap gap-2">
                  {portal === "STAFF" && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setLoginEmail("staff@svce.edu.in");
                          setLoginPassword("staff123");
                        }}
                        className="rounded-lg border border-sky-400/30 bg-sky-500/10 px-2.5 py-1 text-sky-200"
                      >
                        CSE Faculty Demo
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setLoginEmail("labstaff@svce.edu.in");
                          setLoginPassword("staff123");
                        }}
                        className="rounded-lg border border-indigo-400/30 bg-indigo-500/10 px-2.5 py-1 text-indigo-200"
                      >
                        ECE Lab Staff Demo
                      </button>
                    </>
                  )}
                  {portal === "WORKER" && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setLoginEmail("garbage.worker@svce.edu.in");
                          setLoginPassword("worker123");
                        }}
                        className="rounded-lg border border-amber-400/30 bg-amber-500/10 px-2.5 py-1 text-amber-200"
                      >
                        Garbage Taker Demo
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setLoginEmail("repair.worker@svce.edu.in");
                          setLoginPassword("worker123");
                        }}
                        className="rounded-lg border border-rose-400/30 bg-rose-500/10 px-2.5 py-1 text-rose-200"
                      >
                        Plumbing Repair Demo
                      </button>
                    </>
                  )}
                  {portal === "STUDENT" && (
                    <button
                      type="button"
                      onClick={() => {
                        setLoginEmail("student@svce.edu.in");
                        setLoginPassword("student123");
                      }}
                      className="rounded-lg border border-emerald-400/30 bg-emerald-500/10 px-2.5 py-1 text-emerald-200"
                    >
                      Student Demo (student@svce.edu.in)
                    </button>
                  )}
                </div>

                <div>
                  <label className="mb-1.5 block font-medium text-slate-300">Email Address</label>
                  <input
                    type="email"
                    required
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950/90 px-3.5 py-2.5 text-sm text-white outline-none focus:border-sky-400"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block font-medium text-slate-300">Password</label>
                  <input
                    type="password"
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950/90 px-3.5 py-2.5 text-sm text-white outline-none focus:border-sky-400"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-xl bg-sky-500 py-3 text-sm font-bold text-slate-950 transition hover:bg-sky-400 disabled:opacity-50"
                >
                  {busy ? "Signing In..." : `Enter ${portal} Workspace`}
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegister} className="mt-4 space-y-3 text-xs">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-slate-400">Full Name</label>
                    <input
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Enter your full name"
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                    />
                  </div>
                  {portal === "WORKER" ? (
                    <div>
                      <label className="mb-1 block text-slate-400">Work Type / Occupation</label>
                      <select
                        value={workType}
                        onChange={(e) => setWorkType(e.target.value)}
                        className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                      >
                        {WORK_TYPES.map((w) => (
                          <option key={w.value} value={w.value}>
                            {w.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : portal === "STAFF" ? (
                    <div>
                      <label className="mb-1 block text-slate-400">Staff Role &amp; Department</label>
                      <div className="grid grid-cols-2 gap-1.5">
                        <select
                          value={staffOccupation}
                          onChange={(e) => setStaffOccupation(e.target.value)}
                          className="rounded-xl border border-slate-700 bg-slate-950 px-2 py-2 text-white"
                        >
                          {STAFF_OCCUPATIONS.map((s) => (
                            <option key={s.value} value={s.value}>
                              {s.label}
                            </option>
                          ))}
                        </select>
                        <select
                          value={department}
                          onChange={(e) => setDepartment(e.target.value)}
                          className="rounded-xl border border-slate-700 bg-slate-950 px-2 py-2 text-white"
                        >
                          <option value="CSE">CSE</option>
                          <option value="ECE">ECE</option>
                          <option value="ISE">ISE</option>
                          <option value="Civil">Civil</option>
                          <option value="Mechanical">Mechanical</option>
                        </select>
                      </div>
                    </div>
                  ) : (
                    <div>
                      <label className="mb-1 block text-slate-400">Department</label>
                      <select
                        value={department}
                        onChange={(e) => setDepartment(e.target.value)}
                        className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                      >
                        <option value="CSE">CSE</option>
                        <option value="ECE">ECE</option>
                        <option value="ISE">ISE</option>
                        <option value="Civil">Civil</option>
                        <option value="Mechanical">Mechanical</option>
                      </select>
                    </div>
                  )}
                </div>

                {/* Email OTP Verification */}
                <div className="space-y-2 rounded-xl border border-slate-700/70 bg-slate-900/50 p-3">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 font-semibold text-sky-200">
                      <Mail className="h-3.5 w-3.5" /> Email Verification (OTP sent via email)
                    </span>
                    {emailVerified && (
                      <span className="flex items-center gap-1 font-mono text-[10px] text-emerald-300">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Verified
                      </span>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="email"
                      required
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      placeholder="Email address"
                      className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleSendOtp("EMAIL")}
                      className="rounded-xl border border-sky-400/40 bg-sky-500/15 px-3 py-2 font-semibold text-sky-200"
                    >
                      Send OTP
                    </button>
                  </div>
                  {emailNote && (
                    <div className={`rounded-lg border p-2 text-[11px] ${
                      emailSentReal
                        ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-200"
                        : "border-amber-500/30 bg-amber-500/10 text-amber-100"
                    }`}>
                      <p>{emailNote}</p>
                      {!emailSentReal && emailDemoOtp && (
                        <details className="mt-1 text-slate-300">
                          <summary className="cursor-pointer font-semibold text-amber-200">
                            Local Offline Testing Code (shown only until Gmail SMTP is configured)
                          </summary>
                          <p className="mt-1 font-mono font-bold text-white">Test OTP: {emailDemoOtp}</p>
                        </details>
                      )}
                    </div>
                  )}
                  <div className="flex gap-2">
                    <input
                      value={emailOtp}
                      onChange={(e) => setEmailOtp(e.target.value)}
                      placeholder="6-digit Email OTP"
                      className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 font-mono text-white"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleVerifyOtp("EMAIL")}
                      className="rounded-xl bg-emerald-500/20 px-3 py-1.5 font-semibold text-emerald-200"
                    >
                      Verify
                    </button>
                  </div>
                </div>

                {/* Mobile OTP Verification */}
                <div className="space-y-2 rounded-xl border border-slate-700/70 bg-slate-900/50 p-3">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 font-semibold text-amber-200">
                      <Phone className="h-3.5 w-3.5" /> Mobile Number OTP Verification
                    </span>
                    {mobileVerified && (
                      <span className="flex items-center gap-1 font-mono text-[10px] text-emerald-300">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Verified
                      </span>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <input
                      required
                      value={regMobile}
                      onChange={(e) => setRegMobile(e.target.value)}
                      placeholder="+9198XXXXXXXX"
                      className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleSendOtp("MOBILE")}
                      className="rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-2 font-semibold text-amber-200"
                    >
                      Send OTP
                    </button>
                  </div>
                  {mobileNote && (
                    <div className={`rounded-lg border p-2 text-[11px] ${
                      mobileSentReal
                        ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-200"
                        : "border-amber-500/30 bg-amber-500/10 text-amber-100"
                    }`}>
                      <p>{mobileNote}</p>
                      {!mobileSentReal && mobileDemoOtp && (
                        <details className="mt-1 text-slate-300">
                          <summary className="cursor-pointer font-semibold text-amber-200">
                            Local Offline Testing Code (shown only until SMS API is configured)
                          </summary>
                          <p className="mt-1 font-mono font-bold text-white">Test OTP: {mobileDemoOtp}</p>
                        </details>
                      )}
                    </div>
                  )}
                  <div className="flex gap-2">
                    <input
                      value={mobileOtp}
                      onChange={(e) => setMobileOtp(e.target.value)}
                      placeholder="6-digit Mobile OTP"
                      className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 font-mono text-white"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleVerifyOtp("MOBILE")}
                      className="rounded-xl bg-emerald-500/20 px-3 py-1.5 font-semibold text-emerald-200"
                    >
                      Verify
                    </button>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-slate-400">Password</label>
                  <input
                    type="password"
                    required
                    minLength={4}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="Create password"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-xl bg-emerald-500 py-2.5 text-sm font-bold text-slate-950 hover:bg-emerald-400"
                >
                  {busy ? "Creating Verified Account..." : `Register & Enter ${portal} Portal`}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
