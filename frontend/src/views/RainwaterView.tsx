import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { CloudRain, Droplets, Leaf } from "lucide-react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "../api/client";
import { ProvenanceBadge } from "../components/ProvenanceBadge";

const Rainwater3DScene: React.FC<{ rainfallMm: number; fillPct: number }> = ({ rainfallMm, fillPct }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef({ rainfallMm, fillPct });
  stateRef.current = { rainfallMm, fillPct };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 520;
    const height = 340;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x06101f);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(6.5, 4.8, 7.2);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.target.set(0, 1.8, 0);

    scene.add(new THREE.AmbientLight(0x94a3b8, 1.4));
    const sun = new THREE.DirectionalLight(0x38bdf8, 2.2);
    sun.position.set(5, 10, 6);
    scene.add(sun);

    const grid = new THREE.GridHelper(14, 14, 0x0ea5e9, 0x0f172a);
    scene.add(grid);

    // SVCE Catchment Roof Slab
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(4.2, 0.35, 3.0),
      new THREE.MeshStandardMaterial({ color: 0x7dc4ee, roughness: 0.55 })
    );
    roof.position.set(-2.2, 3.4, 0);
    roof.rotation.z = -0.18;
    scene.add(roof);

    // Building support beneath roof
    const bldg = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 3.1, 2.6),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 })
    );
    bldg.position.set(-2.3, 1.55, 0);
    scene.add(bldg);

    // Filtration Box & Downspout Pipe
    const filterBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 0.9, 0.9),
      new THREE.MeshStandardMaterial({ color: 0x10b981, metalness: 0.4 })
    );
    filterBox.position.set(0.2, 2.2, 0);
    scene.add(filterBox);

    const pipeMat = new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.65 });
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 2.5, 12), pipeMat);
    pipe.rotation.z = Math.PI / 2.4;
    pipe.position.set(1.1, 2.35, 0);
    scene.add(pipe);

    // Rainwater Storage Tank
    const tankH = 2.6;
    const shell = new THREE.Mesh(
      new THREE.CylinderGeometry(1.25, 1.25, tankH, 32, 1, true),
      new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false })
    );
    shell.position.set(2.4, tankH / 2 + 0.15, 0);
    scene.add(shell);

    const waterGeo = new THREE.CylinderGeometry(1.16, 1.16, 1, 28);
    waterGeo.translate(0, 0.5, 0);
    const water = new THREE.Mesh(
      waterGeo,
      new THREE.MeshStandardMaterial({ color: 0x06b6d4, emissive: 0x0284c7, emissiveIntensity: 0.45, transparent: true, opacity: 0.85 })
    );
    water.position.set(2.4, 0.16, 0);
    scene.add(water);

    // 3D Rain Particles
    const drops: Array<{ mesh: THREE.Mesh; speed: number }> = [];
    const dropGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.55, 4);
    const dropMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.78 });
    for (let i = 0; i < 90; i++) {
      const m = new THREE.Mesh(dropGeo, dropMat);
      m.position.set((Math.random() - 0.5) * 9, Math.random() * 6 + 1, (Math.random() - 0.5) * 6);
      scene.add(m);
      drops.push({ mesh: m, speed: 6 + Math.random() * 4 });
    }

    let displayed = 0.2;
    let animId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      animId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, clock.getDelta());
      const { rainfallMm: rain, fillPct: targetPct } = stateRef.current;

      const targetScale = Math.max(0.06, Math.min(1.0, targetPct / 100)) * (tankH - 0.1);
      displayed += (targetScale - displayed) * 0.08;
      water.scale.y = displayed;

      const activeDrops = Math.round(Math.min(drops.length, (rain / 100) * drops.length));
      drops.forEach((d, idx) => {
        d.mesh.visible = rain > 0 && idx <= activeDrops;
        if (!d.mesh.visible) return;
        d.mesh.position.y -= d.speed * (0.6 + rain / 80) * dt;
        if (d.mesh.position.y < 0.2) d.mesh.position.y = 6.5;
      });

      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 520;
      camera.aspect = w / height;
      camera.updateProjectionMatrix();
      renderer.setSize(w, height);
    };
    window.addEventListener("resize", handleResize);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", handleResize);
      dropGeo.dispose();
      dropMat.dispose();
      controls.dispose();
      renderer.dispose();
    };
  }, []);

  return <div ref={mountRef} className="w-full overflow-hidden rounded-2xl border border-cyan-500/20" style={{ height: 340 }} />;
};

export const RainwaterView: React.FC = () => {
  const [rainfallMm, setRainfallMm] = useState(38);
  const [durationHrs, setDurationHrs] = useState(2.5);
  const [roofAreaM2, setRoofAreaM2] = useState(5400);
  const [runoffCoeff, setRunoffCoeff] = useState(0.82);
  const [tankCapL, setTankCapL] = useState(170000);
  const [result, setResult] = useState<Record<string, any> | null>(null);

  useEffect(() => {
    api
      .simulateRainwater({
        rainfall_mm: rainfallMm,
        duration_hours: durationHrs,
        roof_area_m2: roofAreaM2,
        runoff_coefficient: runoffCoeff,
        tank_capacity_liters: tankCapL,
      })
      .then(setResult)
      .catch(() => {});
  }, [rainfallMm, durationHrs, roofAreaM2, runoffCoeff, tankCapL]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">SVCE Rainwater Harvesting Simulator</h2>
          <p className="text-sm text-slate-400">
            Interactive 3D rainfall, rooftop catchment, filtration box, and storage filling modeled on SVCE Bengaluru roof area.
          </p>
        </div>
        <ProvenanceBadge source="VIRTUAL_IOT_SIMULATOR" />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="glass-panel rounded-2xl p-4 lg:col-span-6">
          <div className="mb-3 flex items-center justify-between">
            <span className="flex items-center gap-2 text-sm font-semibold text-white">
              <CloudRain className="h-4 w-4 text-cyan-300" />
              3D Rooftop Catchment &amp; Filtration Flow
            </span>
            <span className="font-mono text-xs text-cyan-300">{result?.storage_fill_pct ?? 0}% Storage Fill</span>
          </div>
          <Rainwater3DScene rainfallMm={rainfallMm} fillPct={result?.storage_fill_pct ?? 40} />
          <div className="mt-3 rounded-xl border border-cyan-500/20 bg-black/30 p-3 font-mono text-xs text-cyan-200">
            Harvested Water (L) = {rainfallMm} mm × {roofAreaM2.toLocaleString()} m² × {runoffCoeff} ={" "}
            <strong className="text-white">{(result?.total_harvested_liters ?? 0).toLocaleString()} L</strong>
          </div>
        </div>

        <div className="space-y-4 lg:col-span-6">
          <div className="glass-panel space-y-3 rounded-2xl p-5 text-xs">
            <h3 className="font-display text-sm font-semibold text-white">Catchment &amp; Rainfall Parameters</h3>
            <div>
              <div className="flex justify-between text-slate-300">
                <span>Rainfall Intensity (mm)</span>
                <span className="font-mono text-cyan-300">{rainfallMm} mm</span>
              </div>
              <input type="range" min={0} max={150} value={rainfallMm} onChange={(e) => setRainfallMm(Number(e.target.value))} className="w-full accent-cyan-400" />
            </div>
            <div>
              <div className="flex justify-between text-slate-300">
                <span>Rainfall Duration (hours)</span>
                <span className="font-mono text-cyan-300">{durationHrs} h</span>
              </div>
              <input type="range" min={0.5} max={12} step={0.5} value={durationHrs} onChange={(e) => setDurationHrs(Number(e.target.value))} className="w-full accent-cyan-400" />
            </div>
            <div>
              <div className="flex justify-between text-slate-300">
                <span>SVCE Roof Collection Area (m²)</span>
                <span className="font-mono text-cyan-300">{roofAreaM2.toLocaleString()} m²</span>
              </div>
              <input type="range" min={500} max={12000} step={100} value={roofAreaM2} onChange={(e) => setRoofAreaM2(Number(e.target.value))} className="w-full accent-cyan-400" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1 text-slate-300">
                <span>Runoff Coefficient</span>
                <input
                  type="number"
                  step={0.02}
                  min={0.1}
                  max={0.98}
                  value={runoffCoeff}
                  onChange={(e) => setRunoffCoeff(Number(e.target.value))}
                  className="w-full rounded-xl border border-white/15 bg-slate-950 px-3 py-2 font-mono text-white"
                />
              </label>
              <label className="space-y-1 text-slate-300">
                <span>Storage Tank Capacity (L)</span>
                <input
                  type="number"
                  step={5000}
                  min={10000}
                  max={500000}
                  value={tankCapL}
                  onChange={(e) => setTankCapL(Number(e.target.value))}
                  className="w-full rounded-xl border border-white/15 bg-slate-950 px-3 py-2 font-mono text-white"
                />
              </label>
            </div>
          </div>

          {result && (
            <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
              <div className="glass-panel rounded-xl p-3">
                <p className="text-slate-400">Harvested</p>
                <p className="mt-1 font-mono text-base font-bold text-cyan-300">{result.total_harvested_liters.toLocaleString()} L</p>
              </div>
              <div className="glass-panel rounded-xl p-3">
                <p className="text-slate-400">Captured</p>
                <p className="mt-1 font-mono text-base font-bold text-emerald-300">{result.captured_storage_liters.toLocaleString()} L</p>
              </div>
              <div className="glass-panel rounded-xl p-3">
                <p className="text-slate-400">Demand Offset</p>
                <p className="mt-1 font-mono text-base font-bold text-white">{result.demand_offset_pct}%</p>
              </div>
              <div className="glass-panel rounded-xl p-3">
                <p className="text-slate-400">Est. Savings</p>
                <p className="mt-1 font-mono text-base font-bold text-amber-300">₹{result.estimated_savings_inr.toLocaleString()}</p>
              </div>
            </div>
          )}
        </div>
      </div>

      {result?.hourly_series && (
        <div className="glass-panel rounded-2xl p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-white">Cumulative Storage Tank Filling Curve</h3>
            <span className="flex items-center gap-1 text-xs text-emerald-300">
              <Leaf className="h-3.5 w-3.5" />
              Overflow Bypass: {result.overflow_bypass_liters.toLocaleString()} L
            </span>
          </div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={result.hourly_series}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="hour" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} />
                <Tooltip contentStyle={{ backgroundColor: "#090f20", borderColor: "rgba(34,211,238,0.3)", borderRadius: 12, fontSize: 12 }} />
                <Area type="monotone" dataKey="stored_liters" name="Stored Water (L)" stroke="#22d3ee" fill="#22d3ee33" strokeWidth={2} />
                <Area type="monotone" dataKey="cumulative_runoff" name="Total Roof Runoff (L)" stroke="#10b981" fill="#10b98122" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  );
};
