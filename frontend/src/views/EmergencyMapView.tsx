import React, { useEffect, useState } from "react";
import { AlertTriangle, Clock, MapPin, ShieldAlert, Users } from "lucide-react";
import { api } from "../api/client";
import { ProvenanceBadge } from "../components/ProvenanceBadge";

export const EmergencyMapView: React.FC = () => {
  const [data, setData] = useState<Record<string, any> | null>(null);
  const [selectedMarker, setSelectedMarker] = useState<Record<string, any> | null>(null);

  useEffect(() => {
    api.getEmergencyIncidents().then((res) => {
      setData(res);
      const firstCrit = res.markers?.find((m: any) => m.status_color === "red") || res.markers?.[0];
      if (firstCrit) setSelectedMarker(firstCrit);
    });
  }, []);

  const mapToPercent = (x: number, z: number) => ({
    left: `${Math.max(8, Math.min(92, ((x + 32) / 68) * 100))}%`,
    top: `${Math.max(10, Math.min(90, ((z + 28) / 54) * 100))}%`,
  });

  const colorClasses: Record<string, string> = {
    red: "bg-rose-500 ring-rose-300 shadow-[0_0_16px_#f43f5e]",
    orange: "bg-amber-400 ring-amber-200 shadow-[0_0_14px_#f59e0b]",
    blue: "bg-cyan-400 ring-cyan-200 shadow-[0_0_12px_#22d3ee]",
    green: "bg-emerald-400 ring-emerald-200 shadow-[0_0_12px_#34d399]",
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">AI Emergency Campus Map &amp; Incident Timeline</h2>
          <p className="text-sm text-slate-400">
            Real-time SVCE campus emergency overlay highlighting critical leaks, bin overflows, affected buildings, and maintenance team dispatches.
          </p>
        </div>
        <ProvenanceBadge source="VIRTUAL_IOT_SIMULATOR" />
      </div>

      {data && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Interactive Spatial SVCE Map */}
          <div className="glass-panel rounded-2xl p-4 lg:col-span-7">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-cyan-300">SVCE Bengaluru Spatial Incident Overlay</span>
              <div className="flex flex-wrap gap-3 text-[11px] text-slate-300">
                <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-rose-500" /> Critical ({data.summary.critical_nodes})</span>
                <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-amber-400" /> Warning ({data.summary.warning_nodes})</span>
                <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-cyan-400" /> Water Infra</span>
                <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-emerald-400" /> Normal</span>
              </div>
            </div>

            <div className="relative h-96 w-full overflow-hidden rounded-2xl border border-cyan-500/25 bg-[#061124]">
              {/* Schematic SVCE Building Footprints matching real photo layout */}
              <div className="absolute left-[22%] top-[24%] h-[14%] w-[42%] rounded border border-sky-400/35 bg-sky-500/15 px-2 py-1 text-[10px] text-sky-200">
                North Academic Wing
              </div>
              <div className="absolute left-[50%] top-[44%] h-[18%] w-[16%] rounded border border-cyan-400/50 bg-cyan-500/20 p-1.5 text-[10px] font-semibold text-cyan-100">
                Pyramid Block &amp; Auditorium
              </div>
              <div className="absolute left-[14%] top-[46%] h-[22%] w-[20%] rounded-full border border-emerald-400/40 bg-emerald-500/15 flex items-center justify-center text-[10px] text-emerald-200">
                Amphitheatre
              </div>
              <div className="absolute left-[68%] top-[34%] h-[22%] w-[20%] rounded border border-slate-400/30 bg-slate-500/15 p-1.5 text-[10px] text-slate-200">
                Library Hall
              </div>
              <div className="absolute left-[58%] top-[66%] h-[13%] w-[28%] rounded border border-sky-400/35 bg-sky-500/15 p-1.5 text-[10px] text-sky-200">
                East Solar Wing &amp; Canteen
              </div>

              {data.markers?.map((m: any) => {
                const pos = mapToPercent(m.x, m.z);
                const active = selectedMarker?.id === m.id;
                return (
                  <button
                    key={m.id}
                    onClick={() => setSelectedMarker(m)}
                    style={pos}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full px-2 py-1 font-mono text-[10px] font-bold text-slate-950 ring-2 transition ${
                      colorClasses[m.status_color] || colorClasses.blue
                    } ${active ? "scale-110 ring-white" : ""}`}
                  >
                    {m.id}
                  </button>
                );
              })}
            </div>

            {selectedMarker && (
              <div className="mt-3 rounded-xl border border-white/10 bg-black/35 p-3.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-display text-sm font-bold text-white">
                    {selectedMarker.name} ({selectedMarker.id})
                  </span>
                  <span className="flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 font-mono text-[10px] text-cyan-200">
                    <Users className="h-3 w-3" />
                    {selectedMarker.team}
                  </span>
                </div>
                <p className="mt-1 text-slate-200">{selectedMarker.summary}</p>
                <p className="mt-1 flex items-center gap-1 text-[11px] text-slate-400">
                  <MapPin className="h-3 w-3 text-cyan-400" />
                  Nearby: {selectedMarker.nearby_buildings.join(", ")}
                </p>
              </div>
            )}
          </div>

          {/* Chronological Incident Timeline */}
          <div className="glass-panel rounded-2xl p-5 lg:col-span-5">
            <div className="mb-3 flex items-center gap-2">
              <Clock className="h-5 w-5 text-amber-300" />
              <h3 className="font-display text-base font-bold text-white">Campus Incident History Timeline</h3>
            </div>
            <div className="max-h-[470px] space-y-2.5 overflow-y-auto pr-1">
              {data.timeline?.map((ev: any) => (
                <div key={ev.id} className="rounded-xl border border-white/10 bg-black/30 p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-mono text-[10px] font-bold ${
                        ev.severity === "CRITICAL"
                          ? "bg-rose-500/25 text-rose-200"
                          : ev.severity === "WARNING"
                          ? "bg-amber-500/25 text-amber-200"
                          : "bg-emerald-500/20 text-emerald-200"
                      }`}
                    >
                      {ev.severity === "CRITICAL" ? <ShieldAlert className="h-3 w-3" /> : <AlertTriangle className="h-3 w-3" />}
                      {ev.severity}
                    </span>
                    <span className="font-mono text-[10px] text-slate-400">
                      {new Date(ev.timestamp).toLocaleString()}
                    </span>
                  </div>
                  <p className="mt-1.5 font-semibold text-white">{ev.title}</p>
                  <p className="mt-0.5 text-slate-300">{ev.description}</p>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-400">
                    <span>Team: {ev.team}</span>
                    <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-cyan-200">{ev.status}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
