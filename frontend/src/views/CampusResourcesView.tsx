import React, { useCallback, useEffect, useState } from "react";
import {
  Building2,
  CalendarClock,
  CheckCircle2,
  Cpu,
  FlaskConical,
  GraduationCap,
  MapPin,
  ShieldAlert,
  Sparkles,
  Trash2,
} from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "../api/client";
import type { AuthUser, CampusResourceItem, FocusTarget3D, ResourceBookingItem } from "../types/aquacity";

interface CampusResourcesViewProps {
  currentUser: AuthUser | null;
  onLocateIn3D: (target: FocusTarget3D) => void;
  onNotify: (title: string, message: string, severity: "info" | "success" | "warning" | "critical") => void;
}

export const CampusResourcesView: React.FC<CampusResourcesViewProps> = ({
  currentUser,
  onLocateIn3D,
  onNotify,
}) => {
  const [filterType, setFilterType] = useState<string>("ALL");
  const [selectedDate, setSelectedDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [resources, setResources] = useState<CampusResourceItem[]>([]);
  const [summary, setSummary] = useState<Record<string, any> | null>(null);
  const [recommendations, setRecommendations] = useState<string[]>([]);
  const [bookings, setBookings] = useState<ResourceBookingItem[]>([]);

  // Booking form state
  const [selectedResourceId, setSelectedResourceId] = useState<string>("RES-CLS-N204");
  const [purpose, setPurpose] = useState("");
  const [department, setDepartment] = useState(currentUser?.department || "CSE");
  const [startTime, setStartTime] = useState("11:00");
  const [endTime, setEndTime] = useState("12:30");
  const [attendeesCount, setAttendeesCount] = useState(40);
  const [bookingMsg, setBookingMsg] = useState<{ text: string; error: boolean } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    const [resData, bData] = await Promise.all([
      api.getCampusResources(filterType === "ALL" ? undefined : filterType, selectedDate),
      api.getResourceBookings({ booking_date: selectedDate }),
    ]);
    setResources(resData.resources || []);
    setSummary(resData.summary || null);
    setRecommendations(resData.optimization_recommendations || []);
    setBookings(bData || []);
  }, [filterType, selectedDate]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    setBookingMsg(null);
    setSubmitting(true);
    try {
      const res = await api.createResourceBooking({
        resource_id: selectedResourceId,
        booked_by_email: currentUser?.email || "student@svce.edu.in",
        booked_by_name: currentUser?.name || "SVCE Student",
        booked_by_role: currentUser?.role || "STUDENT",
        department,
        purpose,
        booking_date: selectedDate,
        start_time: startTime,
        end_time: endTime,
        attendees_count: Number(attendeesCount),
      });
      setBookingMsg({
        text: `Confirmed ${res.booking_code}: ${res.resource_name} on ${res.booking_date} (${res.start_time}–${res.end_time}).`,
        error: false,
      });
      onNotify("Class/Lab Booked", `${res.resource_name} (${res.start_time}–${res.end_time})`, "success");
      setPurpose("");
      await loadData();
    } catch (err: any) {
      setBookingMsg({ text: err.message || "Booking conflict detected", error: true });
      onNotify("Conflict Prevented", err.message || "Time slot conflict", "warning");
      await loadData();
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = async (id: number) => {
    await api.cancelResourceBooking(id);
    onNotify("Booking Cancelled", "Slot released back into SVCE real-time availability pool.", "info");
    await loadData();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-400/40 bg-rose-500/15 px-3 py-0.5 font-mono text-[10px] font-bold text-rose-200">
            HYPERION 2026 · PS 3.2 INDUSTRY CONTEXT
          </span>
          <h2 className="mt-1 font-display text-2xl font-bold text-white">
            SVCE Campus Resource Intelligence &amp; Classroom/Lab Booking
          </h2>
          <p className="max-w-3xl text-sm text-slate-400">
            Solves educational institution underutilization, scheduling conflicts, and lack of real-time visibility across classrooms, AI/Civil/ECE labs, equipment rigs, and auditoriums.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="text-slate-400">Timetable Date:</span>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="rounded-xl border border-white/15 bg-slate-950 px-3 py-1.5 font-mono text-white"
          />
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div className="glass-panel rounded-2xl p-4">
          <p className="text-[11px] uppercase tracking-wider text-slate-400">Campus Resources</p>
          <p className="mt-1 font-mono text-2xl font-bold text-white">{summary?.total_resources ?? resources.length}</p>
          <p className="text-[11px] text-cyan-300">Classrooms, Labs &amp; Gear</p>
        </div>
        <div className="glass-panel rounded-2xl p-4">
          <p className="text-[11px] uppercase tracking-wider text-slate-400">Available Right Now</p>
          <p className="mt-1 font-mono text-2xl font-bold text-emerald-300">{summary?.available_now ?? "-"}</p>
          <p className="text-[11px] text-slate-400">{summary?.occupied_now ?? 0} currently in session</p>
        </div>
        <div className="glass-panel rounded-2xl p-4">
          <p className="text-[11px] uppercase tracking-wider text-slate-400">Weekly Utilization</p>
          <p className="mt-1 font-mono text-2xl font-bold text-cyan-300">{summary?.avg_utilization_pct ?? 0}%</p>
          <p className="text-[11px] text-slate-400">Live room telemetry</p>
        </div>
        <div className="glass-panel rounded-2xl p-4">
          <p className="text-[11px] uppercase tracking-wider text-slate-400">Underutilized (&lt;38%)</p>
          <p className="mt-1 font-mono text-2xl font-bold text-amber-300">{summary?.underutilized_count ?? 0}</p>
          <p className="text-[11px] text-amber-200/80">Ready for reallocation</p>
        </div>
        <div className="glass-panel rounded-2xl p-4">
          <p className="text-[11px] uppercase tracking-wider text-slate-400">Conflicts Blocked</p>
          <p className="mt-1 font-mono text-2xl font-bold text-purple-300">{summary?.conflicts_prevented ?? 0}</p>
          <p className="text-[11px] text-purple-200/80">Zero double-booking</p>
        </div>
      </div>

      {/* Analytics + Booking Form */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="glass-panel space-y-4 rounded-2xl p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 font-display text-base font-bold text-white">
              <Sparkles className="h-4 w-4 text-cyan-300" />
              Real-Time Resource Utilization &amp; Underutilization Map
            </h3>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={resources}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
                <XAxis dataKey="id" tick={{ fill: "#94a3b8", fontSize: 10 }} />
                <YAxis unit="%" domain={[0, 100]} tick={{ fill: "#94a3b8", fontSize: 10 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0f172a",
                    borderColor: "rgba(56,189,248,0.35)",
                    borderRadius: "12px",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="utilization_pct" name="Weekly Utilization %" fill="#22d3ee" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="space-y-1.5 rounded-xl border border-amber-400/25 bg-amber-500/10 p-3 text-xs">
            <p className="font-semibold text-amber-200">AI Resource Optimization Insights</p>
            {recommendations.map((rec, idx) => (
              <p key={idx} className="text-slate-200">
                • {rec}
              </p>
            ))}
          </div>
        </div>

        {/* Conflict-Free Slot Booking Form */}
        <form onSubmit={handleBook} className="glass-panel space-y-3 rounded-2xl p-5 text-xs lg:col-span-5">
          <div className="flex items-center gap-2">
            <CalendarClock className="h-5 w-5 text-emerald-300" />
            <h3 className="font-display text-base font-bold text-white">Book Classroom, Lab or Equipment</h3>
          </div>
          <p className="text-slate-400">
            Overlap conflict protection checks real-time schedule &amp; recommends underutilized SVCE rooms if a slot is occupied.
          </p>

          <div>
            <label className="mb-1 block text-slate-400">Select Campus Resource</label>
            <select
              value={selectedResourceId}
              onChange={(e) => setSelectedResourceId(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-white"
            >
              {resources.map((r) => (
                <option key={r.id} value={r.id}>
                  [{r.resource_type}] {r.name} (Cap {r.capacity} · {r.utilization_pct}% load)
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block text-slate-400">Start Time</label>
              <input
                type="time"
                required
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-slate-400">End Time</label>
              <input
                type="time"
                required
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block text-slate-400">Department / Club</label>
              <input
                required
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-slate-400">Expected Attendees</label>
              <input
                type="number"
                min={1}
                max={350}
                value={attendeesCount}
                onChange={(e) => setAttendeesCount(Number(e.target.value))}
                className="w-full rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-white"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-slate-400">Class / Lab Session / Equipment Purpose</label>
            <input
              required
              minLength={3}
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              placeholder="e.g., AI Mini-Project Sprint, Fluid Mechanics Lab Demo"
              className="w-full rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-white"
            />
          </div>

          {bookingMsg && (
            <div
              className={`flex items-start gap-2 rounded-xl border p-2.5 ${
                bookingMsg.error
                  ? "border-rose-500/40 bg-rose-500/15 text-rose-200"
                  : "border-emerald-500/40 bg-emerald-500/15 text-emerald-200"
              }`}
            >
              {bookingMsg.error ? <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" /> : <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />}
              <span>{bookingMsg.text}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 py-2.5 font-bold text-slate-950"
          >
            {submitting ? "Checking Conflicts & Reserving..." : "Check Conflicts & Confirm Booking"}
          </button>
        </form>
      </div>

      {/* Resource Directory + Today's Timetable */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="glass-panel space-y-3 rounded-2xl p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-base font-bold text-white">SVCE Classrooms, Labs &amp; Equipment Directory</h3>
            <div className="flex gap-1 text-[11px]">
              {["ALL", "CLASSROOM", "LAB", "EQUIPMENT", "AUDITORIUM"].map((t) => (
                <button
                  key={t}
                  onClick={() => setFilterType(t)}
                  className={`rounded-lg px-2.5 py-1 font-mono transition ${
                    filterType === t ? "bg-cyan-500/25 text-cyan-200" : "bg-white/5 text-slate-400 hover:text-white"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {resources.map((r) => (
              <div key={r.id} className="rounded-xl border border-white/10 bg-black/30 p-3.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {r.resource_type === "CLASSROOM" ? (
                      <GraduationCap className="h-4 w-4 text-cyan-300" />
                    ) : r.resource_type === "LAB" ? (
                      <FlaskConical className="h-4 w-4 text-purple-300" />
                    ) : r.resource_type === "EQUIPMENT" ? (
                      <Cpu className="h-4 w-4 text-amber-300" />
                    ) : (
                      <Building2 className="h-4 w-4 text-emerald-300" />
                    )}
                    <span className="font-mono text-[10px] font-bold text-slate-300">{r.id}</span>
                  </div>
                  <span
                    className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${
                      r.live_status === "AVAILABLE"
                        ? "bg-emerald-500/20 text-emerald-300"
                        : "bg-rose-500/20 text-rose-300"
                    }`}
                  >
                    {r.live_status}
                  </span>
                </div>

                <h4 className="mt-1.5 font-display text-sm font-semibold text-white">{r.name}</h4>
                <p className="text-[11px] text-slate-400">{r.building_block} · Capacity: {r.capacity}</p>
                <p className="mt-1 text-[11px] text-slate-300">{r.equipment_specs}</p>

                <div className="mt-2.5 flex items-center justify-between">
                  <span className={`font-mono text-[11px] ${r.utilization_pct < 38 ? "text-amber-300" : "text-cyan-300"}`}>
                    Load: {r.utilization_pct}% {r.utilization_pct < 38 ? "(Underutilized)" : ""}
                  </span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        onLocateIn3D({
                          x: r.focus_coords.x,
                          y: r.focus_coords.y,
                          z: r.focus_coords.z,
                          label: `${r.name} (${r.building_block})`,
                          kind: "RESOURCE",
                        })
                      }
                      className="flex items-center gap-1 rounded-lg border border-sky-400/35 bg-sky-500/15 px-2 py-1 text-[10px] font-semibold text-sky-200"
                    >
                      <MapPin className="h-3 w-3" />
                      3D Block
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedResourceId(r.id)}
                      className="rounded-lg border border-cyan-400/35 bg-cyan-500/15 px-2 py-1 text-[10px] font-semibold text-cyan-100"
                    >
                      Select
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Confirmed Timetable Slots */}
        <div className="glass-panel space-y-3 rounded-2xl p-5 text-xs lg:col-span-5">
          <h3 className="font-display text-base font-bold text-white">Active Bookings ({selectedDate})</h3>
          <div className="space-y-2.5">
            {bookings.length === 0 ? (
              <p className="rounded-xl border border-white/10 bg-black/25 p-4 text-slate-400">
                No slots reserved on {selectedDate} yet. All SVCE rooms are free!
              </p>
            ) : (
              bookings.map((b) => (
                <div key={b.id} className="rounded-xl border border-white/10 bg-black/30 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-bold text-cyan-300">
                      {b.start_time} – {b.end_time} · {b.booking_code}
                    </span>
                    <span
                      className={`rounded px-2 py-0.5 font-mono text-[10px] ${
                        b.status === "CONFIRMED" ? "bg-emerald-500/20 text-emerald-300" : "bg-slate-700 text-slate-400"
                      }`}
                    >
                      {b.status}
                    </span>
                  </div>
                  <p className="mt-1 font-semibold text-white">{b.resource_name}</p>
                  <p className="text-slate-300">{b.purpose}</p>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400">
                    <span>
                      {b.booked_by_name} ({b.department}) · {b.attendees_count} seats
                    </span>
                    {b.status === "CONFIRMED" &&
                      (currentUser?.role === "ADMIN" || currentUser?.email === b.booked_by_email) && (
                        <button
                          onClick={() => handleCancel(b.id)}
                          className="flex items-center gap-1 rounded border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-rose-200 hover:bg-rose-500/20"
                        >
                          <Trash2 className="h-3 w-3" /> Cancel
                        </button>
                      )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
