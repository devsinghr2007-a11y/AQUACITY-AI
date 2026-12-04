import React, { useCallback, useEffect, useState } from "react";
import { Briefcase, Database, RefreshCw, ShieldCheck, UserCheck, Users } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "../api/client";
import type { SystemHealth } from "../types/aquacity";

interface LoginStatsViewProps {
  health: SystemHealth | null;
}

export const LoginStatsView: React.FC<LoginStatsViewProps> = ({ health }) => {
  const [stats, setStats] = useState<Record<string, any> | null>(null);
  const [loading, setLoading] = useState(true);

  const loadStats = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getAdminLoginStats();
      setStats(data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  const mongoInfo = (health?.database as Record<string, any> | undefined)?.mongodb;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">
            User Logins, Occupation Directory &amp; Database Telemetry
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Tracks how many Staff, Workers (by exact trade occupation), Students, and Admins have logged in, plus live MongoDB Compass synchronization.
          </p>
        </div>
        <button
          onClick={loadStats}
          className="flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800/80 px-4 py-2 text-xs font-semibold text-slate-200 hover:border-cyan-400/40"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh Sessions
        </button>
      </div>

      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="glass-panel rounded-2xl p-5">
          <p className="text-xs font-medium text-slate-400">Total Login Sessions</p>
          <p className="mt-2 font-mono text-3xl font-bold text-white">{stats?.total_logins ?? 0}</p>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-cyan-300">
            <Users className="h-3.5 w-3.5" /> Across all campus portals
          </p>
        </div>
        <div className="glass-panel rounded-2xl p-5">
          <p className="text-xs font-medium text-slate-400">Unique Users Logged In</p>
          <p className="mt-2 font-mono text-3xl font-bold text-emerald-300">{stats?.unique_users_logged_in ?? 0}</p>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-400">
            <UserCheck className="h-3.5 w-3.5 text-emerald-400" /> Distinct verified emails
          </p>
        </div>
        <div className="glass-panel rounded-2xl p-5">
          <p className="text-xs font-medium text-slate-400">Registered Accounts</p>
          <p className="mt-2 font-mono text-3xl font-bold text-sky-300">{stats?.total_registered_accounts ?? 0}</p>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-400">
            <Briefcase className="h-3.5 w-3.5 text-sky-400" />
            {(stats?.occupation_breakdown || []).length} occupation categories
          </p>
        </div>
        <div className="glass-panel rounded-2xl p-5">
          <p className="text-xs font-medium text-slate-400">MongoDB Compass Sync</p>
          <p className="mt-2 font-mono text-xl font-bold text-emerald-300">
            {mongoInfo?.connected ? "CONNECTED" : "STANDBY"}
          </p>
          <p className="mt-1 flex items-center gap-1.5 font-mono text-[11px] text-slate-300">
            <Database className="h-3.5 w-3.5 text-emerald-400" />
            {mongoInfo?.compass_connection_string || "mongodb://localhost:27017/"}
          </p>
        </div>
      </div>

      {/* Occupation Breakdown + Registered Accounts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="glass-panel rounded-2xl p-6 lg:col-span-7">
          <h3 className="font-display text-base font-bold text-white">Logins by Occupation Type</h3>
          <p className="text-xs text-slate-400">
            Live login count grouped by Staff, Garbage Taker, Plumbing Repair, Cleaning Staff, Student &amp; Admin
          </p>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats?.occupation_breakdown || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="label" tick={{ fill: "#94a3b8", fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fill: "#94a3b8", fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0f172a",
                    borderColor: "rgba(148,163,184,0.25)",
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="login_count" name="Logins" fill="#38bdf8" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-panel space-y-3 rounded-2xl p-6 lg:col-span-5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-emerald-400" />
            <h3 className="font-display text-base font-bold text-white">Occupation Summary</h3>
          </div>
          <div className="space-y-2.5">
            {(stats?.occupation_breakdown || []).map((o: any) => (
              <div
                key={o.occupation}
                className="flex items-center justify-between rounded-xl border border-slate-700/60 bg-slate-900/60 px-4 py-3 text-xs"
              >
                <div>
                  <p className="font-semibold text-white">{o.label}</p>
                  <p className="font-mono text-[10px] text-slate-400">{o.occupation}</p>
                </div>
                <span className="rounded-full bg-cyan-500/15 px-3 py-1 font-mono text-xs font-bold text-cyan-300">
                  {o.login_count} logins
                </span>
              </div>
            ))}
          </div>
          {mongoInfo?.note && (
            <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3 text-[11px] text-emerald-200">
              <strong>MongoDB Compass ({mongoInfo.database}):</strong> {mongoInfo.note} ({mongoInfo.total_documents ?? 0} synced docs)
            </div>
          )}
        </div>
      </div>

      {/* Detailed Login Audit Table */}
      <div className="glass-panel rounded-2xl p-6">
        <h3 className="font-display text-base font-bold text-white">Recent Campus Login Activity</h3>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-700/60 text-slate-400">
                <th className="pb-3 font-medium">User Name</th>
                <th className="pb-3 font-medium">Role</th>
                <th className="pb-3 font-medium">Occupation Type</th>
                <th className="pb-3 font-medium">Department</th>
                <th className="pb-3 font-medium">Email / Contact</th>
                <th className="pb-3 font-medium">Portal</th>
                <th className="pb-3 font-medium">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {(stats?.recent_sessions || []).map((s: any) => (
                <tr key={s.id} className="hover:bg-slate-800/35">
                  <td className="py-3 font-medium text-white">{s.full_name}</td>
                  <td className="py-3">
                    <span className="rounded-md bg-slate-800 px-2 py-0.5 font-mono text-[10px] font-semibold text-cyan-300">
                      {s.role}
                    </span>
                  </td>
                  <td className="py-3 font-semibold text-emerald-300">{s.occupation_label}</td>
                  <td className="py-3 text-slate-300">{s.department}</td>
                  <td className="py-3 font-mono text-[11px] text-slate-300">
                    {s.user_email} {s.mobile_number ? `· ${s.mobile_number}` : ""}
                  </td>
                  <td className="py-3 font-mono text-[10px] text-slate-400">{s.portal_origin}</td>
                  <td className="py-3 font-mono text-[11px] text-slate-400">
                    {new Date(s.logged_in_at).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
