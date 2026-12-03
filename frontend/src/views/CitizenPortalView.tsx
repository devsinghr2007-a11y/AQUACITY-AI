import React, { useState } from "react";
import { Bot, CheckCircle2, FileImage, MapPin, Search, ShieldCheck, Upload } from "lucide-react";
import { ProvenanceBadge } from "../components/ProvenanceBadge";
import type { CitizenComplaint } from "../types/aquacity";

interface CitizenPortalViewProps {
  complaints: CitizenComplaint[];
  onSubmitComplaint: (formData: FormData) => Promise<CitizenComplaint>;
  onVerifyComplaint: (id: number, status: string, notes: string) => Promise<void>;
}

const SVCE_ZONES = [
  "Main Pyramid & Auditorium Block",
  "North Academic Block",
  "Amphitheatre & Central Courtyard",
  "East Labs & Canteen Zone",
  "West Campus Entrance & Parking",
];

export const CitizenPortalView: React.FC<CitizenPortalViewProps> = ({
  complaints,
  onSubmitComplaint,
  onVerifyComplaint,
}) => {
  const [tab, setTab] = useState<"citizen" | "admin">("citizen");
  const [citizenName, setCitizenName] = useState("");
  const [contactInfo, setContactInfo] = useState("");
  const [category, setCategory] = useState<CitizenComplaint["category"]>("WATER_LEAKAGE");
  const [priority, setPriority] = useState<"LOW" | "MEDIUM" | "HIGH" | "CRITICAL">("HIGH");
  const [zone, setZone] = useState(SVCE_ZONES[0]);
  const [locationText, setLocationText] = useState("");
  const [description, setDescription] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittedCode, setSubmittedCode] = useState<string | null>(null);
  const [searchCode, setSearchCode] = useState("");
  const [adminNotes, setAdminNotes] = useState<Record<number, string>>({});

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append("citizen_name", citizenName);
      fd.append("contact_info", contactInfo);
      fd.append("category", category);
      fd.append("priority", priority);
      fd.append("zone", zone);
      fd.append("location_text", locationText);
      fd.append("description", description);
      if (photo) fd.append("photo", photo);
      const created = await onSubmitComplaint(fd);
      setSubmittedCode(created.tracking_code);
      setCitizenName("");
      setContactInfo("");
      setLocationText("");
      setDescription("");
      setPhoto(null);
    } finally {
      setSubmitting(false);
    }
  };

  const filtered = searchCode.trim()
    ? complaints.filter((c) => c.tracking_code.toLowerCase().includes(searchCode.trim().toLowerCase()))
    : complaints;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">SVCE Campus Citizen Complaint Portal</h2>
          <p className="text-sm text-slate-400">
            Students &amp; staff report water leaks, wastage, empty tanks, overflowing bins, uncollected waste, or sanitation issues — connected directly to AI triage agents and admin verification.
          </p>
        </div>
        <div className="flex rounded-xl border border-white/10 bg-black/40 p-1 text-xs">
          <button
            onClick={() => setTab("citizen")}
            className={`rounded-lg px-3.5 py-1.5 font-semibold transition ${
              tab === "citizen" ? "bg-cyan-500/25 text-cyan-200" : "text-slate-400 hover:text-white"
            }`}
          >
            Student &amp; Staff Reporting
          </button>
          <button
            onClick={() => setTab("admin")}
            className={`rounded-lg px-3.5 py-1.5 font-semibold transition ${
              tab === "admin" ? "bg-purple-500/25 text-purple-200" : "text-slate-400 hover:text-white"
            }`}
          >
            Admin Verification ({complaints.filter((c) => c.status === "SUBMITTED").length})
          </button>
        </div>
      </div>

      {tab === "citizen" ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <form onSubmit={handleSubmit} className="glass-panel space-y-3.5 rounded-2xl p-5 lg:col-span-6">
            <h3 className="font-display text-base font-semibold text-white">Submit SVCE Campus Sanitation / Water Report</h3>

            {submittedCode && (
              <div className="rounded-xl border border-emerald-400/40 bg-emerald-500/15 p-3 text-xs text-emerald-200">
                Report submitted &amp; triaged by AI agents! Tracking code:{" "}
                <span className="font-mono font-bold">{submittedCode}</span>.
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                required
                placeholder="Student / Staff Name"
                value={citizenName}
                onChange={(e) => setCitizenName(e.target.value)}
                className="rounded-xl border border-white/15 bg-slate-950/80 px-3 py-2 text-xs text-white outline-none focus:border-cyan-400"
              />
              <input
                required
                placeholder="SVCE Email or Phone"
                value={contactInfo}
                onChange={(e) => setContactInfo(e.target.value)}
                className="rounded-xl border border-white/15 bg-slate-950/80 px-3 py-2 text-xs text-white outline-none focus:border-cyan-400"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as CitizenComplaint["category"])}
                className="rounded-xl border border-white/15 bg-slate-950/80 px-3 py-2 text-xs text-white outline-none focus:border-cyan-400"
              >
                <option value="WATER_LEAKAGE">Water Leakage</option>
                <option value="WATER_WASTAGE">Water Wastage</option>
                <option value="WATER_SHORTAGE">Empty Water Tank / Shortage</option>
                <option value="OVERFLOWING_BIN">Overflowing Dustbin</option>
                <option value="UNCOLLECTED_WASTE">Uncollected Waste</option>
                <option value="SANITATION_OTHER">Other Campus Sanitation</option>
              </select>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as any)}
                className="rounded-xl border border-white/15 bg-slate-950/80 px-3 py-2 text-xs text-white outline-none focus:border-cyan-400"
              >
                <option value="LOW">Priority: LOW</option>
                <option value="MEDIUM">Priority: MEDIUM</option>
                <option value="HIGH">Priority: HIGH</option>
                <option value="CRITICAL">Priority: CRITICAL</option>
              </select>
              <select
                value={zone}
                onChange={(e) => setZone(e.target.value)}
                className="rounded-xl border border-white/15 bg-slate-950/80 px-3 py-2 text-xs text-white outline-none focus:border-cyan-400"
              >
                {SVCE_ZONES.map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </select>
            </div>

            <input
              required
              placeholder="Campus Building / Floor / Landmark (e.g., Pyramid Block 2nd Floor)"
              value={locationText}
              onChange={(e) => setLocationText(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-slate-950/80 px-3 py-2 text-xs text-white outline-none focus:border-cyan-400"
            />

            <textarea
              required
              rows={3}
              placeholder="Describe the water or waste issue observed..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-slate-950/80 px-3 py-2 text-xs text-white outline-none focus:border-cyan-400"
            />

            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-dashed border-cyan-400/35 bg-cyan-500/5 px-3.5 py-2.5 text-xs text-cyan-200 hover:bg-cyan-500/10">
              <span className="flex items-center gap-2">
                <Upload className="h-4 w-4" />
                {photo ? photo.name : "Upload Evidence Photograph (PNG/JPG/WEBP)"}
              </span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => setPhoto(e.target.files?.[0] || null)}
              />
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 py-2.5 text-xs font-bold text-slate-950 transition hover:brightness-110 disabled:opacity-50"
            >
              {submitting ? "Submitting & Running AI Triage..." : "Submit Campus Report"}
            </button>
          </form>

          <div className="glass-panel rounded-2xl p-5 lg:col-span-6">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-base font-semibold text-white">Complaint Status &amp; AI Triage</h3>
              <div className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-slate-950/80 px-2.5 py-1">
                <Search className="h-3.5 w-3.5 text-slate-400" />
                <input
                  placeholder="Search tracking code..."
                  value={searchCode}
                  onChange={(e) => setSearchCode(e.target.value)}
                  className="w-36 bg-transparent text-xs text-white outline-none"
                />
              </div>
            </div>

            <div className="max-h-[460px] space-y-2.5 overflow-y-auto pr-1">
              {filtered.map((c) => (
                <div key={c.id} className="rounded-xl border border-white/10 bg-black/30 p-3.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-cyan-300">{c.tracking_code}</span>
                      <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[10px] text-amber-200">
                        {c.priority || "MEDIUM"}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <ProvenanceBadge source={c.data_source} compact />
                      <span className="rounded bg-white/10 px-2 py-0.5 font-mono text-[10px] text-white">
                        {c.status}
                      </span>
                    </div>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between">
                    <p className="font-semibold text-white">{c.category.replace(/_/g, " ")}</p>
                    <span className="font-mono text-[10px] text-slate-400">
                      {new Date(c.created_at).toLocaleDateString()}
                    </span>
                  </div>
                  <p className="mt-0.5 flex items-center gap-1 text-slate-400">
                    <MapPin className="h-3 w-3 text-cyan-400" />
                    {c.location_text} ({c.zone})
                  </p>
                  <p className="mt-1 text-slate-300">{c.description}</p>
                  {c.ai_recommendation && (
                    <div className="mt-2 flex items-start gap-1.5 rounded-lg border border-purple-400/25 bg-purple-500/10 px-2.5 py-1.5 text-[11px] text-purple-100">
                      <Bot className="mt-0.5 h-3.5 w-3.5 shrink-0 text-purple-300" />
                      <span>{c.ai_recommendation}</span>
                    </div>
                  )}
                  {c.photo_url && (
                    <a
                      href={c.photo_url}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-2 inline-flex items-center gap-1 text-cyan-300 hover:underline"
                    >
                      <FileImage className="h-3.5 w-3.5" />
                      View Uploaded Photo
                    </a>
                  )}
                  {c.admin_notes && (
                    <p className="mt-1.5 rounded-lg bg-emerald-500/10 px-2.5 py-1 text-[11px] text-emerald-200">
                      Admin Note: {c.admin_notes}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="glass-panel rounded-2xl p-5">
          <div className="mb-4 flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-purple-300" />
            <h3 className="font-display text-base font-semibold text-white">Administrator Complaint Verification Queue</h3>
          </div>
          <div className="space-y-3">
            {complaints.map((c) => (
              <div key={c.id} className="rounded-xl border border-white/10 bg-black/30 p-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono font-bold text-cyan-300">{c.tracking_code}</span>
                    <span className="mx-2 text-slate-500">·</span>
                    <span className="font-semibold text-white">{c.citizen_name}</span>
                    <span className="mx-2 text-slate-500">·</span>
                    <span className="text-slate-400">{new Date(c.created_at).toLocaleString()}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-amber-500/20 px-2 py-0.5 font-mono text-[10px] text-amber-200">
                      {c.priority || "MEDIUM"}
                    </span>
                    <ProvenanceBadge source={c.data_source} compact />
                    <span className="rounded bg-white/10 px-2 py-0.5 font-mono text-[10px] text-white">{c.status}</span>
                  </div>
                </div>
                <p className="mt-2 text-slate-200">
                  <strong>{c.category.replace(/_/g, " ")}</strong> at {c.location_text} ({c.zone}): {c.description}
                </p>
                {c.ai_recommendation && (
                  <p className="mt-1.5 rounded-lg border border-purple-400/25 bg-purple-500/10 px-2.5 py-1.5 text-[11px] text-purple-100">
                    <strong>AI Triage:</strong> {c.ai_recommendation}
                  </p>
                )}
                {c.photo_url && (
                  <img
                    src={c.photo_url}
                    alt="Citizen evidence"
                    className="mt-2 max-h-36 rounded-xl border border-white/10 object-cover"
                  />
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  <input
                    placeholder="Verification notes or dispatch team ID..."
                    value={adminNotes[c.id] || ""}
                    onChange={(e) => setAdminNotes((prev) => ({ ...prev, [c.id]: e.target.value }))}
                    className="min-w-64 flex-1 rounded-lg border border-white/15 bg-slate-950/80 px-3 py-1.5 text-xs text-white outline-none focus:border-cyan-400"
                  />
                  <button
                    onClick={() => onVerifyComplaint(c.id, "VERIFIED", adminNotes[c.id] || "Verified by campus inspector")}
                    className="flex items-center gap-1 rounded-lg bg-emerald-500/20 px-3 py-1.5 font-semibold text-emerald-200 ring-1 ring-emerald-400/40 hover:bg-emerald-500/30"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Verify Report
                  </button>
                  <button
                    onClick={() => onVerifyComplaint(c.id, "RESOLVED", adminNotes[c.id] || "Resolved & closed")}
                    className="rounded-lg bg-cyan-500/20 px-3 py-1.5 font-semibold text-cyan-200 ring-1 ring-cyan-400/40 hover:bg-cyan-500/30"
                  >
                    Mark Resolved
                  </button>
                  <button
                    onClick={() => onVerifyComplaint(c.id, "REJECTED", adminNotes[c.id] || "Unable to substantiate")}
                    className="rounded-lg bg-rose-500/20 px-3 py-1.5 font-semibold text-rose-200 ring-1 ring-rose-400/40 hover:bg-rose-500/30"
                  >
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
