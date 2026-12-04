import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRightLeft,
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
  Zap,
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
  const [activeTab, setActiveTab] = useState<"book" | "waste" | "reallocate">("book");
  const [filterType, setFilterType] = useState<string>("ALL");
  const [selectedDate, setSelectedDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [resources, setResources] = useState<CampusResourceItem[]>([]);
  const [summary, setSummary] = useState<Record<string, any> | null>(null);
  const [wasteDetections, setWasteDetections] = useState<Array<Record<string, any>>>([]);
  const [reallocations, setReallocations] = useState<Array<Record<string, any>>>([]);
  const [bookings, setBookings] = useState<ResourceBookingItem[]>([]);

  // Booking form state (Staff & Admin only)
  const [selectedResourceId, setSelectedResourceId] = useState<string>("RES-CLS-N204");
  const [purpose, setPurpose] = useState("");
  const [department, setDepartment] = useState(currentUser?.department || "CSE");
  const [startTime, setStartTime] = useState("11:00");
  const [endTime, setEndTime] = useState("12:30");
  const [attendeesCount, setAttendeesCount] = useState(40);
  const [bookingSuccess, setBookingSuccess] = useState<string | null>(null);
  const [conflictAlert, setConflictAlert] = useState<{
    message: string;
    department?: string;
    alternatives?: Array<Record<string, any>>;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Demand spike planner
  const [spikeDept, setSpikeDept] = useState("ECE");
  const [spikeSeats, setSpikeSeats] = useState(42);
  const [spikeType, setSpikeType] = useState("LAB");
  const [spikeResult, setSpikeResult] = useState<Record<string, any> | null>(null);

  // Admin seat capacity editor
  const [seatEdits, setSeatEdits] = useState<Record<string, number>>({});
  const [savingSeatsId, setSavingSeatsId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    const [resData, bData] = await Promise.all([
      api.getCampusResources(filterType === "ALL" ? undefined : filterType, selectedDate),
      api.getResourceBookings({ booking_date: selectedDate }),
    ]);
    setResources(resData.resources || []);
    setSummary(resData.summary || null);
    setWasteDetections(resData.waste_detections || []);
    setReallocations(resData.reallocation_suggestions || []);
    setBookings(bData || []);
  }, [filterType, selectedDate]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Guard: Students cannot access Staff Classroom/Lab Booking
  if (currentUser?.role === "STUDENT") {
    return (
      <div className="glass-panel rounded-2xl border border-rose-500/35 p-8 text-center">
        <ShieldAlert className="mx-auto h-10 w-10 text-rose-400" />
        <h3 className="mt-3 font-display text-xl font-bold text-white">Staff-Only Resource Booking</h3>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
          Classroom, lab, and equipment booking is restricted strictly to verified SVCE Staff and Administrators. Students may report garbage or dust issues in the Complaints section.
        </p>
      </div>
    );
  }

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    setBookingSuccess(null);
    setConflictAlert(null);
    setSubmitting(true);
    try {
      const res = await api.createResourceBooking({
        resource_id: selectedResourceId,
        booked_by_email: currentUser?.email || "staff@svce.edu.in",
        booked_by_name: currentUser?.name || "SVCE Staff Member",
        booked_by_role: currentUser?.role || "STAFF",
        department,
        purpose,
        booking_date: selectedDate,
        start_time: startTime,
        end_time: endTime,
        attendees_count: Number(attendeesCount),
      });
      setBookingSuccess(
        `Confirmed ${res.booking_code}: ${res.resource_name} allocated to ${res.department} Department (${res.start_time}–${res.end_time}).`
      );
      onNotify("Room Allocated", `${res.resource_name} reserved for ${res.department} Dept.`, "success");
      setPurpose("");
      await loadData();
    } catch (err: any) {
      const cdata = err.conflictData || {};
      setConflictAlert({
        message: err.message || "Booking conflict detected",
        department: cdata.booked_by_department,
        alternatives: cdata.alternatives || [],
      });
      onNotify("Department Booking Conflict", err.message || "Room already booked", "warning");
      await loadData();
    } finally {
      setSubmitting(false);
    }
  };

  const handleOccupancyUpdate = async (bookingId: number, state: "ACTIVE_IN_USE" | "UNUSED_NO_SHOW") => {
    await api.updateBookingOccupancy(bookingId, state);
    onNotify("Occupancy Updated", `Booking marked ${state.replace(/_/g, " ")}.`, "info");
    await loadData();
  };

  const handleCancel = async (id: number) => {
    const res = await api.cancelResourceBooking(id);
    onNotify("Slot Cancelled & Freed", `${res.booking_code} released for reallocation.`, "info");
    await loadData();
  };

  const handleRunSpike = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await api.planDemandSpike({
      department: spikeDept,
      resource_type: spikeType,
      required_seats: Number(spikeSeats),
      booking_date: selectedDate,
      start_time: startTime,
      end_time: endTime,
      reason: "Extra batch / lab session",
    });
    setSpikeResult(res);
  };

  const handleSaveSeats = async (resourceId: string, currentCap: number) => {
    const nextCap = Number(seatEdits[resourceId] ?? currentCap);
    if (!Number.isFinite(nextCap) || nextCap < 1) return;
    setSavingSeatsId(resourceId);
    try {
      const updated = await api.updateResourceCapacity(resourceId, nextCap, currentUser?.role || "ADMIN");
      onNotify("Seats Updated", `${updated.name} now has ${updated.capacity} seats.`, "success");
      await loadData();
    } catch (err: any) {
      onNotify("Update Failed", err.message || "Could not update seats", "critical");
    } finally {
      setSavingSeatsId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Clean Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">
            Classrooms, Labs &amp; Equipment
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Book rooms, spot unused slots, and swap rooms easily.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 font-mono text-xs text-white"
          />
          <div className="flex rounded-xl border border-slate-700/80 bg-slate-900/70 p-1 text-xs">
            {[
              { id: "book" as const, label: "Book & Timetable" },
              { id: "waste" as const, label: `Waste Detection (${wasteDetections.length})` },
              { id: "reallocate" as const, label: "Intelligent Reallocation" },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setActiveTab(t.id)}
                className={`rounded-lg px-3.5 py-1.5 font-semibold transition ${
                  activeTab === t.id ? "bg-sky-500 text-slate-950" : "text-slate-400 hover:text-white"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Uncongested KPI Row */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <div className="glass-panel rounded-2xl p-4">
          <p className="text-xs text-slate-400">Total Rooms &amp; Gear</p>
          <p className="mt-1 font-mono text-2xl font-bold text-white">{summary?.total_resources ?? resources.length}</p>
        </div>
        <div className="glass-panel rounded-2xl p-4">
          <p className="text-xs text-slate-400">Available Now</p>
          <p className="mt-1 font-mono text-2xl font-bold text-emerald-300">{summary?.available_now ?? 0}</p>
        </div>
        <div className="glass-panel rounded-2xl p-4">
          <p className="text-xs text-slate-400">Avg Utilization</p>
          <p className="mt-1 font-mono text-2xl font-bold text-sky-300">{summary?.avg_utilization_pct ?? 0}%</p>
        </div>
        <div className="glass-panel rounded-2xl p-4">
          <p className="text-xs text-slate-400">Waste Signals Found</p>
          <p className="mt-1 font-mono text-2xl font-bold text-amber-300">{summary?.waste_issues_count ?? wasteDetections.length}</p>
        </div>
        <div className="glass-panel rounded-2xl p-4">
          <p className="text-xs text-slate-400">Conflicts Blocked</p>
          <p className="mt-1 font-mono text-2xl font-bold text-indigo-300">{summary?.conflicts_prevented ?? 0}</p>
        </div>
      </div>

      {activeTab === "book" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Staff Booking Form */}
            <form onSubmit={handleBook} className="glass-panel space-y-4 rounded-2xl p-6 text-xs lg:col-span-5">
              <div className="flex items-center gap-2">
                <CalendarClock className="h-5 w-5 text-sky-300" />
                <h3 className="font-display text-base font-bold text-white">Staff Room &amp; Lab Reservation</h3>
              </div>

              <div>
                <label className="mb-1.5 block text-slate-400">Resource (Classroom / Lab / Equipment)</label>
                <select
                  value={selectedResourceId}
                  onChange={(e) => setSelectedResourceId(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-white"
                >
                  {resources.map((r) => (
                    <option key={r.id} value={r.id}>
                      [{r.resource_type}] {r.name} (Cap {r.capacity} · {r.utilization_pct}% used)
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1.5 block text-slate-400">Department</label>
                  <select
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  >
                    <option value="CSE">CSE Department</option>
                    <option value="ECE">ECE Department</option>
                    <option value="ISE">ISE Department</option>
                    <option value="CSE (AI)">CSE (AI &amp; ML) Dept</option>
                    <option value="Civil">Civil Engineering Dept</option>
                    <option value="Mechanical">Mechanical Engineering Dept</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1.5 block text-slate-400">Attendees</label>
                  <input
                    type="number"
                    min={1}
                    max={300}
                    value={attendeesCount}
                    onChange={(e) => setAttendeesCount(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1.5 block text-slate-400">Start Time</label>
                  <input
                    type="time"
                    required
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-slate-400">End Time</label>
                  <input
                    type="time"
                    required
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-slate-400">Lecture / Lab / Activity Purpose</label>
                <input
                  required
                  minLength={3}
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                  placeholder="e.g., Data Structures Lab Batch-2"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-white"
                />
              </div>

              {bookingSuccess && (
                <div className="flex items-start gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-emerald-200">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{bookingSuccess}</span>
                </div>
              )}

              {/* Exact Department Conflict Banner (#6) + 1-Click Alternative Reallocation (#3) */}
              {conflictAlert && (
                <div className="space-y-2.5 rounded-xl border border-rose-500/45 bg-rose-500/10 p-3.5 text-rose-100">
                  <div className="flex items-start gap-2">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                    <div>
                      <p className="font-bold">
                        {conflictAlert.department
                          ? `Booked by ${conflictAlert.department} Department`
                          : "Room Conflict"}
                      </p>
                      <p className="mt-0.5 leading-relaxed">{conflictAlert.message}</p>
                    </div>
                  </div>
                  {conflictAlert.alternatives && conflictAlert.alternatives.length > 0 && (
                    <div className="border-t border-rose-500/25 pt-2">
                      <p className="mb-1.5 text-[11px] font-semibold text-amber-200">
                        Intelligent Reallocation Alternatives Available Right Now:
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {conflictAlert.alternatives.map((alt: any) => (
                          <button
                            key={alt.id}
                            type="button"
                            onClick={() => {
                              setSelectedResourceId(alt.id);
                              setConflictAlert(null);
                            }}
                            className="rounded-lg border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-100 hover:bg-amber-500/25"
                          >
                            Switch to {alt.name} (Cap {alt.capacity})
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-xl bg-sky-500 py-2.5 text-sm font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
              >
                {submitting ? "Checking Department Schedule..." : "Book Classroom / Lab"}
              </button>
            </form>

            {/* Clean Department Schedule Board */}
            <div className="glass-panel space-y-4 rounded-2xl p-6 text-xs lg:col-span-7">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-white">
                  Confirmed Schedule &amp; Room Check-In Status ({selectedDate})
                </h3>
                <span className="font-mono text-[11px] text-slate-400">{bookings.length} reservations</span>
              </div>

              <div className="space-y-3">
                {bookings.map((b) => {
                  const occ = b.occupancy_state || "SCHEDULED";
                  return (
                    <div
                      key={b.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-700/60 bg-slate-900/50 p-4"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-sky-300">
                            {b.start_time} – {b.end_time}
                          </span>
                          <span className="rounded-md bg-indigo-500/20 px-2 py-0.5 font-mono text-[10px] font-bold text-indigo-200">
                            {b.department} DEPT
                          </span>
                          <span
                            className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold ${
                              occ === "UNUSED_NO_SHOW"
                                ? "bg-rose-500/20 text-rose-200"
                                : occ === "UNNECESSARILY_OCCUPIED"
                                ? "bg-amber-500/20 text-amber-200"
                                : "bg-emerald-500/20 text-emerald-200"
                            }`}
                          >
                            {occ.replace(/_/g, " ")}
                          </span>
                        </div>
                        <p className="text-sm font-semibold text-white">{b.resource_name}</p>
                        <p className="text-slate-400">
                          {b.booked_by_name} · {b.purpose} ({b.attendees_count} attendees)
                        </p>
                      </div>

                      {b.status === "CONFIRMED" && (
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            onClick={() => handleOccupancyUpdate(b.id, "ACTIVE_IN_USE")}
                            className="rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-200"
                          >
                            Check In
                          </button>
                          <button
                            onClick={() => handleOccupancyUpdate(b.id, "UNUSED_NO_SHOW")}
                            className="rounded-lg border border-amber-500/35 bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-200"
                          >
                            Flag Unused
                          </button>
                          <button
                            onClick={() => handleCancel(b.id)}
                            className="flex items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 py-1 text-[11px] text-rose-200"
                          >
                            <Trash2 className="h-3 w-3" /> Release
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Clean Resource Directory */}
          <div className="glass-panel space-y-4 rounded-2xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-display text-base font-bold text-white">SVCE Facilities &amp; Equipment</h3>
              <div className="flex gap-1.5 text-xs">
                {["ALL", "CLASSROOM", "LAB", "EQUIPMENT", "AUDITORIUM"].map((t) => (
                  <button
                    key={t}
                    onClick={() => setFilterType(t)}
                    className={`rounded-lg px-3 py-1 font-mono transition ${
                      filterType === t ? "bg-sky-500 text-slate-950 font-bold" : "bg-slate-800/80 text-slate-400 hover:text-white"
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {resources.map((r) => (
                <div key={r.id} className="rounded-2xl border border-slate-700/60 bg-slate-900/50 p-4 text-xs">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-slate-300">
                      {r.resource_type === "CLASSROOM" ? (
                        <GraduationCap className="h-4 w-4 text-sky-400" />
                      ) : r.resource_type === "LAB" ? (
                        <FlaskConical className="h-4 w-4 text-indigo-400" />
                      ) : r.resource_type === "EQUIPMENT" ? (
                        <Cpu className="h-4 w-4 text-amber-400" />
                      ) : (
                        <Building2 className="h-4 w-4 text-emerald-400" />
                      )}
                      <span className="font-mono text-[11px]">{r.id}</span>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold ${
                        r.live_status === "AVAILABLE" ? "bg-emerald-500/15 text-emerald-300" : "bg-rose-500/15 text-rose-300"
                      }`}
                    >
                      {r.live_status}
                    </span>
                  </div>
                  <h4 className="mt-2 font-display text-sm font-bold text-white">{r.name}</h4>
                  <p className="mt-0.5 text-slate-400">{r.building_block} · {r.capacity} seats</p>
                  <p className="mt-1.5 text-slate-300">{r.equipment_specs}</p>
                  {currentUser?.role === "ADMIN" && (
                    <div className="mt-2.5 flex items-center gap-2 rounded-xl border border-slate-700/70 bg-slate-950/60 p-2">
                      <span className="text-[11px] font-medium text-slate-400">Total Seats:</span>
                      <input
                        type="number"
                        min={1}
                        max={2000}
                        value={seatEdits[r.id] ?? r.capacity}
                        onChange={(e) =>
                          setSeatEdits((prev) => ({ ...prev, [r.id]: Number(e.target.value) }))
                        }
                        className="w-20 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-xs text-white"
                      />
                      <button
                        type="button"
                        disabled={savingSeatsId === r.id}
                        onClick={() => handleSaveSeats(r.id, r.capacity)}
                        className="ml-auto rounded-lg bg-emerald-500/20 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/30"
                      >
                        {savingSeatsId === r.id ? "Saving..." : "Save Seats"}
                      </button>
                    </div>
                  )}
                  <div className="mt-3 flex items-center justify-between border-t border-slate-800 pt-2.5">
                    <span className={`font-mono ${r.utilization_pct < 38 ? "text-amber-300" : "text-sky-300"}`}>
                      {r.utilization_pct}% Load
                    </span>
                    <div className="flex gap-2">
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
                        className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] text-slate-200 hover:border-sky-400/50"
                      >
                        <MapPin className="h-3 w-3 text-sky-400" /> 3D Block
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedResourceId(r.id)}
                        className="rounded-lg bg-sky-500/20 px-2.5 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/30"
                      >
                        Reserve
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: RESOURCE WASTE DETECTION (#2) */}
      {activeTab === "waste" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="glass-panel rounded-2xl p-6 lg:col-span-6">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-300" />
              <h3 className="font-display text-base font-bold text-white">
                Detected Resource Waste (Booked &amp; Unused / Unnecessarily Occupied / Underutilized)
              </h3>
            </div>
            <div className="mt-4 space-y-3">
              {wasteDetections.map((w, idx) => (
                <div
                  key={idx}
                  className={`rounded-xl border p-4 text-xs ${
                    w.waste_type === "BOOKED_AND_UNUSED"
                      ? "border-rose-500/35 bg-rose-500/10"
                      : w.waste_type === "UNNECESSARILY_OCCUPIED"
                      ? "border-amber-500/35 bg-amber-500/10"
                      : "border-slate-700 bg-slate-900/50"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] font-bold uppercase text-white">
                      {w.waste_type.replace(/_/g, " ")} · {w.department}
                    </span>
                    <span className="rounded bg-black/30 px-2 py-0.5 font-mono text-[10px] text-amber-200">
                      {w.severity}
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm font-semibold text-white">{w.resource_name}</p>
                  <p className="mt-1 text-slate-300">{w.detail}</p>
                  <p className="mt-1.5 font-medium text-emerald-300">Action: {w.recommended_action}</p>
                  {w.booking_id && (
                    <button
                      onClick={() => handleCancel(w.booking_id)}
                      className="mt-2 rounded-lg bg-rose-500/20 px-3 py-1 font-semibold text-rose-200 hover:bg-rose-500/30"
                    >
                      Reclaim Unused Slot
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="glass-panel rounded-2xl p-6 lg:col-span-6">
            <h3 className="flex items-center gap-2 font-display text-base font-bold text-white">
              <Sparkles className="h-4 w-4 text-sky-300" />
              Weekly Campus Utilization Spread (%)
            </h3>
            <div className="mt-4 h-80">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={resources}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                  <XAxis dataKey="id" tick={{ fill: "#94a3b8", fontSize: 10 }} />
                  <YAxis unit="%" domain={[0, 100]} tick={{ fill: "#94a3b8", fontSize: 10 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0f172a",
                      borderColor: "rgba(148,163,184,0.25)",
                      borderRadius: "12px",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="utilization_pct" name="Utilization %" fill="#38bdf8" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: INTELLIGENT REALLOCATION (#3) */}
      {activeTab === "reallocate" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="glass-panel space-y-4 rounded-2xl p-6 lg:col-span-7">
            <div className="flex items-center gap-2">
              <ArrowRightLeft className="h-5 w-5 text-emerald-300" />
              <h3 className="font-display text-base font-bold text-white">
                Automatic Conflict, Cancellation &amp; Waste Reallocations
              </h3>
            </div>
            <div className="space-y-3">
              {reallocations.map((rel, i) => (
                <div key={i} className="rounded-xl border border-slate-700/70 bg-slate-900/60 p-4 text-xs">
                  <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
                    {rel.trigger}
                  </span>
                  <h4 className="mt-1.5 text-sm font-bold text-white">{rel.title}</h4>
                  <p className="mt-1 text-slate-300">{rel.reason}</p>
                  {rel.recommended_targets?.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      {rel.recommended_targets.map((tgt: any) => (
                        <button
                          key={tgt.id}
                          onClick={() => {
                            setSelectedResourceId(tgt.id);
                            setActiveTab("book");
                          }}
                          className="rounded-lg border border-sky-400/35 bg-sky-500/15 px-3 py-1 font-semibold text-sky-200 hover:bg-sky-500/25"
                        >
                          Use {tgt.name} ({tgt.utilization_pct}% load)
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          <form onSubmit={handleRunSpike} className="glass-panel space-y-4 rounded-2xl p-6 text-xs lg:col-span-5">
            <div className="flex items-center gap-2">
              <Zap className="h-5 w-5 text-amber-300" />
              <h3 className="font-display text-base font-bold text-white">Unexpected Demand Spike Planner</h3>
            </div>
            <p className="text-slate-400">
              Need an emergency room or lab for unexpected overflow attendance? Find highest-fit free alternatives instantly.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <select
                value={spikeDept}
                onChange={(e) => setSpikeDept(e.target.value)}
                className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
              >
                <option value="CSE">CSE Dept</option>
                <option value="ECE">ECE Dept</option>
                <option value="ISE">ISE Dept</option>
              </select>
              <select
                value={spikeType}
                onChange={(e) => setSpikeType(e.target.value)}
                className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
              >
                <option value="LAB">LAB</option>
                <option value="CLASSROOM">CLASSROOM</option>
                <option value="AUDITORIUM">AUDITORIUM</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-slate-400">Unexpected Seats Required</label>
              <input
                type="number"
                min={5}
                max={300}
                value={spikeSeats}
                onChange={(e) => setSpikeSeats(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
              />
            </div>
            <button type="submit" className="w-full rounded-xl bg-amber-500 py-2.5 font-bold text-slate-950 hover:bg-amber-400">
              Compute Intelligent Alternatives
            </button>

            {spikeResult && (
              <div className="space-y-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3">
                <p className="font-semibold text-emerald-200">{spikeResult.scenario}</p>
                {(spikeResult.recommended_alternatives || []).map((a: any) => (
                  <div key={a.id} className="flex items-center justify-between rounded-lg bg-black/30 px-3 py-2">
                    <div>
                      <p className="font-semibold text-white">{a.name}</p>
                      <p className="text-[11px] text-slate-400">Cap {a.capacity} · {a.utilization_pct}% load</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedResourceId(a.id);
                        setAttendeesCount(spikeSeats);
                        setActiveTab("book");
                      }}
                      className="rounded-lg bg-sky-500 px-2.5 py-1 font-bold text-slate-950"
                    >
                      Book
                    </button>
                  </div>
                ))}
              </div>
            )}
          </form>
        </div>
      )}
    </div>
  );
};
