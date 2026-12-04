import React, { useEffect, useState } from "react";
import { Award, Building2, Calculator, IndianRupee, Leaf, Plus, ShieldCheck, Trophy } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "../api/client";
import { ProvenanceBadge } from "../components/ProvenanceBadge";

export const SustainabilityView: React.FC = () => {
  const [tab, setTab] = useState<"score" | "finance" | "champions" | "campuses">("score");
  const [sust, setSust] = useState<Record<string, any> | null>(null);
  const [finance, setFinance] = useState<Record<string, any> | null>(null);
  const [champions, setChampions] = useState<Record<string, any> | null>(null);
  const [campuses, setCampuses] = useState<Array<Record<string, any>>>([]);

  // Finance inputs
  const [waterCost, setWaterCost] = useState(68);
  const [tripCost, setTripCost] = useState(420);
  const [tripsWeek, setTripsWeek] = useState(14);
  const [upgradeCost, setUpgradeCost] = useState(185000);

  // Champion award form
  const [awardUsn, setAwardUsn] = useState("1VE23CS004");
  const [awardName, setAwardName] = useState("Aarav Mehta");
  const [awardDept, setAwardDept] = useState("CSE");
  const [awardType, setAwardType] = useState("WATER_SAVING");
  const [awardMsg, setAwardMsg] = useState<string | null>(null);

  // Multi-campus register form
  const [campusId, setCampusId] = useState("");
  const [campusName, setCampusName] = useState("");
  const [campusCity, setCampusCity] = useState("");

  const loadAll = async () => {
    const [s, c, ca] = await Promise.all([api.getSustainabilityBreakdown(), api.getChampions(), api.getCampuses()]);
    setSust(s);
    setChampions(c);
    setCampuses(ca);
  };

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    api
      .calculateFinancials({
        water_cost_per_1000l_inr: waterCost,
        collection_cost_per_trip_inr: tripCost,
        trips_per_week: tripsWeek,
        proposed_upgrade_cost_inr: upgradeCost,
      })
      .then(setFinance)
      .catch(() => {});
  }, [waterCost, tripCost, tripsWeek, upgradeCost]);

  const handleAward = async (e: React.FormEvent) => {
    e.preventDefault();
    setAwardMsg(null);
    try {
      const res = await api.awardChampion({
        usn: awardUsn,
        student_name: awardName,
        department: awardDept,
        activity_type: awardType,
        points: 25,
      });
      setAwardMsg(res.message);
      setChampions(await api.getChampions());
    } catch (err: any) {
      setAwardMsg(err.message);
    }
  };

  const handleRegisterCampus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!campusId || !campusName || !campusCity) return;
    await api.registerCampus({
      id: campusId,
      name: campusName,
      city: campusCity,
      students_count: 2400,
      roof_area_m2: 3800,
      water_capacity_liters: 140000,
    });
    setCampusId("");
    setCampusName("");
    setCampusCity("");
    setCampuses(await api.getCampuses());
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">
            Sustainability Score, Finance, Green Champions &amp; Multi-Campus
          </h2>
          <p className="text-sm text-slate-400">
            Transparent formula-driven SVCE sustainability scoring, ROI analytics, student engagement leaderboards, and multi-college scaling.
          </p>
        </div>
        <div className="flex flex-wrap rounded-xl border border-white/10 bg-black/40 p-1 text-xs">
          {[
            { k: "score", label: "Sustainability Score", icon: Leaf },
            { k: "finance", label: "Financial ROI", icon: Calculator },
            { k: "champions", label: "Green Champions", icon: Trophy },
            { k: "campuses", label: "Multi-Campus", icon: Building2 },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.k}
                onClick={() => setTab(t.k as any)}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition ${
                  tab === t.k ? "bg-cyan-500/25 text-cyan-200" : "text-slate-400 hover:text-white"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {tab === "score" && sust && (
        <div className="space-y-5">
          <div className="glass-panel flex flex-wrap items-center justify-between gap-4 rounded-2xl p-5">
            <div>
              <p className="font-mono text-xs text-emerald-300">SVCE BENGALURU OVERALL SUSTAINABILITY INDEX</p>
              <p className="mt-1 font-display text-4xl font-bold text-white">
                {sust.overall_score} <span className="text-lg text-slate-400">/ 100</span>
              </p>
            </div>
            <ProvenanceBadge source="VIRTUAL_IOT_SIMULATOR" />
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {sust.categories.map((c: any) => (
              <div key={c.name} className="glass-panel rounded-2xl p-4 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-display text-sm font-bold text-white">{c.name}</span>
                  <span className="font-mono text-base font-bold text-cyan-300">{c.score}/100</span>
                </div>
                <p className="mt-1 font-mono text-[10px] text-slate-400">Weight: {c.weight_pct}% · {c.formula}</p>
                <p className="mt-2 text-slate-300">{c.detail}</p>
                <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div className="h-full bg-gradient-to-r from-cyan-400 to-emerald-400" style={{ width: `${c.score}%` }} />
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <div className="glass-panel rounded-2xl p-5">
              <h3 className="mb-3 font-display text-base font-semibold text-white">Historical Sustainability Trend</h3>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={sust.history}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                    <XAxis dataKey="period" stroke="#94a3b8" fontSize={11} />
                    <YAxis stroke="#94a3b8" fontSize={11} domain={[40, 100]} />
                    <Tooltip contentStyle={{ backgroundColor: "#090f20", borderColor: "rgba(34,211,238,0.3)", borderRadius: 12, fontSize: 12 }} />
                    <Line type="monotone" dataKey="score" stroke="#10b981" strokeWidth={2.5} dot={{ r: 4 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="glass-panel rounded-2xl p-5">
              <h3 className="mb-3 font-display text-base font-semibold text-white">Department-Wise Comparison</h3>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={sust.departments}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                    <XAxis dataKey="department" stroke="#94a3b8" fontSize={11} />
                    <YAxis stroke="#94a3b8" fontSize={11} domain={[0, 100]} />
                    <Tooltip contentStyle={{ backgroundColor: "#090f20", borderColor: "rgba(34,211,238,0.3)", borderRadius: 12, fontSize: 12 }} />
                    <Bar dataKey="score" name="Dept Score" fill="#38bdf8" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === "finance" && finance && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="glass-panel space-y-3 rounded-2xl p-5 text-xs lg:col-span-5">
            <h3 className="font-display text-base font-semibold text-white">Cost &amp; ROI Assumptions (Editable)</h3>
            <label className="block space-y-1 text-slate-300">
              <span>Water Cost per 1,000 Litres (INR)</span>
              <input type="number" value={waterCost} onChange={(e) => setWaterCost(Number(e.target.value))} className="w-full rounded-xl border border-white/15 bg-slate-950 px-3 py-2 font-mono text-white" />
            </label>
            <label className="block space-y-1 text-slate-300">
              <span>Waste Truck Trip Cost (INR)</span>
              <input type="number" value={tripCost} onChange={(e) => setTripCost(Number(e.target.value))} className="w-full rounded-xl border border-white/15 bg-slate-950 px-3 py-2 font-mono text-white" />
            </label>
            <label className="block space-y-1 text-slate-300">
              <span>Collection Trips per Week</span>
              <input type="number" value={tripsWeek} onChange={(e) => setTripsWeek(Number(e.target.value))} className="w-full rounded-xl border border-white/15 bg-slate-950 px-3 py-2 font-mono text-white" />
            </label>
            <label className="block space-y-1 text-slate-300">
              <span>Proposed Smart Sensor &amp; Valve Upgrade Cost (INR)</span>
              <input type="number" step={5000} value={upgradeCost} onChange={(e) => setUpgradeCost(Number(e.target.value))} className="w-full rounded-xl border border-white/15 bg-slate-950 px-3 py-2 font-mono text-white" />
            </label>
            <p className="text-[11px] text-amber-200/90">{finance.disclaimer}</p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:col-span-7">
            {[
              { label: "Est. Monthly Water Wastage Cost", val: `₹${finance.monthly_water_wastage_cost_inr.toLocaleString()}`, sub: `${finance.daily_suspected_leak_liters.toLocaleString()} L/day suspected leak` },
              { label: "Est. Monthly Waste Collection Cost", val: `₹${finance.monthly_waste_collection_cost_inr.toLocaleString()}`, sub: `OR-Tools saves ₹${finance.monthly_route_optimization_savings_inr.toLocaleString()}/mo` },
              { label: "Rainwater Harvesting Monthly Savings", val: `₹${finance.monthly_rainwater_savings_inr.toLocaleString()}`, sub: "Based on SVCE 5,400 m² catchment" },
              { label: "Estimated Annual Savings", val: `₹${finance.estimated_annual_savings_inr.toLocaleString()}`, sub: `Potential ₹${finance.potential_monthly_savings_inr.toLocaleString()}/month` },
              { label: "Estimated Annual ROI", val: `${finance.roi_pct}%`, sub: `Against ₹${upgradeCost.toLocaleString()} CAPEX` },
              { label: "Estimated Payback Period", val: `${finance.payback_months} Months`, sub: "Combined leak + route + rainwater ROI" },
            ].map((card) => (
              <div key={card.label} className="glass-panel rounded-2xl p-4 text-xs">
                <div className="flex items-center justify-between text-slate-400">
                  <span>{card.label}</span>
                  <IndianRupee className="h-4 w-4 text-cyan-300" />
                </div>
                <p className="mt-2 font-display text-2xl font-bold text-white">{card.val}</p>
                <p className="mt-1 text-slate-400">{card.sub}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "champions" && champions && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="glass-panel space-y-3 rounded-2xl p-5 lg:col-span-7">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-white">SVCE Student Green Champions Leaderboard</h3>
              <span className="flex items-center gap-1 text-[11px] text-emerald-300">
                <ShieldCheck className="h-3.5 w-3.5" />
                Anti-Spam Guard Active
              </span>
            </div>
            <div className="space-y-2.5">
              {champions.profiles.map((p: any, idx: number) => (
                <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/30 p-3 text-xs">
                  <div>
                    <span className="mr-2 font-mono font-bold text-amber-300">#{idx + 1}</span>
                    <span className="font-semibold text-white">{p.student_name}</span>
                    <span className="ml-2 font-mono text-cyan-300">{p.usn}</span>
                    <span className="ml-2 text-slate-400">({p.department})</span>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {p.badges.map((b: string) => (
                        <span key={b} className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] text-emerald-200">
                          <Award className="h-2.5 w-2.5" />
                          {b}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="text-right font-mono">
                    <p className="text-base font-bold text-emerald-300">{p.green_points} pts</p>
                    <p className="text-[10px] text-slate-400">{p.water_saved_liters}L saved · {p.waste_sorted_kg}kg sorted</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-4 lg:col-span-5">
            <form onSubmit={handleAward} className="glass-panel space-y-3 rounded-2xl p-5 text-xs">
              <h3 className="font-display text-sm font-bold text-white">Record Verified Eco-Action / Anti-Spam Penalty</h3>
              {awardMsg && <p className="rounded-lg bg-cyan-500/15 p-2 text-cyan-200">{awardMsg}</p>}
              <div className="grid grid-cols-2 gap-2">
                <input value={awardUsn} onChange={(e) => setAwardUsn(e.target.value)} placeholder="USN" className="rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-white" />
                <input value={awardName} onChange={(e) => setAwardName(e.target.value)} placeholder="Student Name" className="rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-white" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select value={awardDept} onChange={(e) => setAwardDept(e.target.value)} className="rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-white">
                  {["CSE", "ECE", "Civil", "CSE (AI)", "ISE"].map((d) => <option key={d} value={d}>{d}</option>)}
                </select>
                <select value={awardType} onChange={(e) => setAwardType(e.target.value)} className="rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-white">
                  <option value="WATER_SAVING">Water Saving (+25)</option>
                  <option value="WASTE_SEGREGATION">Waste Segregation (+25)</option>
                  <option value="VERIFIED_REPORT">Verified QR Report (+25)</option>
                  <option value="RAINWATER_DRIVE">Rainwater Drive (+25)</option>
                  <option value="FALSE_REPORT_PENALTY">False Complaint Penalty (-30)</option>
                </select>
              </div>
              <button type="submit" className="w-full rounded-xl bg-emerald-500/25 py-2 font-semibold text-emerald-100 ring-1 ring-emerald-400/40 hover:bg-emerald-500/35">
                Update Champion Points
              </button>
            </form>

            <div className="glass-panel rounded-2xl p-5 text-xs">
              <h4 className="mb-2 font-display text-sm font-bold text-white">Active Monthly Campus Challenges</h4>
              <div className="space-y-2">
                {champions.monthly_challenges.map((ch: any) => (
                  <div key={ch.title} className="rounded-xl border border-white/10 bg-black/30 p-2.5">
                    <div className="flex justify-between font-semibold text-cyan-200">
                      <span>{ch.title}</span>
                      <span>+{ch.reward_pts} pts</span>
                    </div>
                    <p className="mt-0.5 text-slate-400">{ch.target}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === "campuses" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="glass-panel rounded-2xl p-5 lg:col-span-7">
            <h3 className="mb-3 font-display text-base font-bold text-white">Multi-Campus Expansion Registry</h3>
            <div className="space-y-2.5 text-xs">
              {campuses.map((c) => (
                <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/30 p-3.5">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-cyan-300">{c.id}</span>
                      {c.is_default && <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] text-emerald-200">DEFAULT CAMPUS</span>}
                    </div>
                    <p className="mt-1 font-semibold text-white">{c.name}</p>
                    <p className="text-slate-400">{c.city} · {c.students_count.toLocaleString()} students · {c.roof_area_m2.toLocaleString()} m² roof</p>
                  </div>
                  <div className="text-right font-mono">
                    <p className="text-lg font-bold text-emerald-300">{c.sustainability_score}/100</p>
                    <p className="text-[10px] text-slate-400">{(c.water_capacity_liters / 1000).toFixed(0)}k L cap</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <form onSubmit={handleRegisterCampus} className="glass-panel space-y-3 rounded-2xl p-5 text-xs lg:col-span-5">
            <h3 className="font-display text-base font-bold text-white">Register New Partner College Campus</h3>
            <input required value={campusId} onChange={(e) => setCampusId(e.target.value)} placeholder="Campus Code (e.g., BMS-BLR)" className="w-full rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-white" />
            <input required value={campusName} onChange={(e) => setCampusName(e.target.value)} placeholder="College / University Name" className="w-full rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-white" />
            <input required value={campusCity} onChange={(e) => setCampusCity(e.target.value)} placeholder="City & State" className="w-full rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-white" />
            <button type="submit" className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-cyan-500/25 py-2.5 font-semibold text-cyan-100 ring-1 ring-cyan-400/40 hover:bg-cyan-500/35">
              <Plus className="h-4 w-4" />
              Register Campus Profile
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
