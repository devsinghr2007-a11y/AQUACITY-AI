import React, { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import {
  Box,
  Building2,
  Camera,
  Droplets,
  Eye,
  Moon,
  Recycle,
  Sun,
  Truck,
  Waves,
} from "lucide-react";
import type { ViewKey, WasteBin, WaterTank } from "../types/aquacity";
import { ProvenanceBadge } from "../components/ProvenanceBadge";
import {
  buildCampusDigitalTwinScene,
  sampleCampusRoadLoop,
  samplePolyline,
  type CampusBuildResult,
} from "../components/campus3d/campusSceneBuilder";

interface DigitalTwinViewProps {
  tanks: WaterTank[];
  bins: WasteBin[];
  onNavigate: (view: ViewKey) => void;
  onCollectBin: (binId: string) => Promise<void>;
  onSelectTankForSim: (tankId: string) => void;
}

type SelectedAsset =
  | { kind: "tank"; data: WaterTank }
  | { kind: "bin"; data: WasteBin }
  | { kind: "plant" }
  | { kind: "pyramid" }
  | null;

type CameraPreset = "photo" | "water" | "waste" | "top";

const CAMERA_PRESETS: Record<CameraPreset, { pos: [number, number, number]; target: [number, number, number]; label: string }> = {
  photo: { pos: [-29, 21, 30], target: [1, 3.2, -1.5], label: "Campus Photo View" },
  water: { pos: [-6, 24, -36], target: [0, 2.5, -10], label: "Water & Rooftop Tanks" },
  waste: { pos: [34, 24, 28], target: [2, 1.5, 0], label: "Waste & EV Fleet" },
  top: { pos: [0, 56, 8], target: [0, 0, -2], label: "Top-Down Map" },
};

export const DigitalTwinView: React.FC<DigitalTwinViewProps> = ({
  tanks,
  bins,
  onNavigate,
  onCollectBin,
  onSelectTankForSim,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const tanksRef = useRef<WaterTank[]>(tanks);
  const binsRef = useRef<WasteBin[]>(bins);
  tanksRef.current = tanks;
  binsRef.current = bins;

  const [selected, setSelected] = useState<SelectedAsset>(null);
  const [layerPipelines, setLayerPipelines] = useState(true);
  const [layerTrucks, setLayerTrucks] = useState(true);
  const [daylightMode, setDaylightMode] = useState(true);
  const [activePreset, setActivePreset] = useState<CameraPreset>("photo");

  const layerPipelinesRef = useRef(layerPipelines);
  const layerTrucksRef = useRef(layerTrucks);
  const daylightRef = useRef(daylightMode);
  layerPipelinesRef.current = layerPipelines;
  layerTrucksRef.current = layerTrucks;
  daylightRef.current = daylightMode;

  const cameraCtrlRef = useRef<{
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    applyAtmosphere: (isDay: boolean) => void;
  } | null>(null);

  const assetSignature = useMemo(
    () => `${tanks.map((t) => t.id).join(",")}|${bins.map((b) => b.id).join(",")}`,
    [tanks, bins]
  );

  // Keep selected asset synced with live telemetry
  const syncedSelected: SelectedAsset = useMemo(() => {
    if (!selected) return null;
    if (selected.kind === "tank") {
      const updated = tanks.find((t) => t.id === selected.data.id);
      return updated ? { kind: "tank", data: updated } : selected;
    }
    if (selected.kind === "bin") {
      const updated = bins.find((b) => b.id === selected.data.id);
      return updated ? { kind: "bin", data: updated } : selected;
    }
    return selected;
  }, [selected, tanks, bins]);

  const handlePresetClick = (preset: CameraPreset) => {
    setActivePreset(preset);
    const ref = cameraCtrlRef.current;
    if (!ref) return;
    const cfg = CAMERA_PRESETS[preset];
    ref.camera.position.set(...cfg.pos);
    ref.controls.target.set(...cfg.target);
    ref.controls.update();
  };

  useEffect(() => {
    cameraCtrlRef.current?.applyAtmosphere(daylightMode);
  }, [daylightMode]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 960;
    const height = 620;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(44, width / height, 0.2, 260);
    const initCam = CAMERA_PRESETS.photo;
    camera.position.set(...initCam.pos);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI / 2.08;
    controls.minDistance = 12;
    controls.maxDistance = 95;
    controls.target.set(...initCam.target);
    controls.update();

    const built: CampusBuildResult = buildCampusDigitalTwinScene(
      scene,
      tanksRef.current,
      binsRef.current
    );

    const applyAtmosphere = (isDay: boolean) => {
      if (isDay) {
        scene.background = new THREE.Color(0x93c5fd);
        scene.fog = new THREE.FogExp2(0xbae6fd, 0.0042);
        built.sunLight.intensity = 2.25;
        built.ambientLight.intensity = 1.35;
        (built.groundMesh.material as THREE.MeshStandardMaterial).color.setHex(0x5c913b);
        built.gridHelper.visible = false;
      } else {
        scene.background = new THREE.Color(0x030712);
        scene.fog = new THREE.FogExp2(0x030712, 0.0085);
        built.sunLight.intensity = 0.55;
        built.ambientLight.intensity = 0.7;
        (built.groundMesh.material as THREE.MeshStandardMaterial).color.setHex(0x0b1220);
        built.gridHelper.visible = true;
      }
    };

    applyAtmosphere(daylightRef.current);
    cameraCtrlRef.current = { camera, controls, applyAtmosphere };

    // Click Raycaster
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      const moved = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (moved > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(built.clickableMeshes, false);
      if (hits.length > 0) {
        const meta = hits[0].object.userData;
        if (meta.kind === "tank") {
          const found = tanksRef.current.find((t) => t.id === meta.id);
          if (found) setSelected({ kind: "tank", data: found });
        } else if (meta.kind === "bin") {
          const found = binsRef.current.find((b) => b.id === meta.id);
          if (found) setSelected({ kind: "bin", data: found });
        } else if (meta.kind === "plant") {
          setSelected({ kind: "plant" });
        } else if (meta.kind === "pyramid") {
          setSelected({ kind: "pyramid" });
        }
      }
    };

    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointerup", onPointerUp);

    let animId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      animId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();

      built.pipelineGroup.visible = layerPipelinesRef.current;
      built.truckGroup.visible = layerTrucksRef.current;

      // Sync campus water tanks
      tanksRef.current.forEach((tank) => {
        const vis = built.tankVisuals[tank.id];
        if (!vis) return;
        const targetH = Math.max(0.15, (tank.fill_percentage / 100) * vis.maxWaterH);
        vis.water.scale.y += (targetH - vis.water.scale.y) * 0.1;
        vis.surface.position.y = vis.baseY + vis.water.scale.y + Math.sin(t * 3.0) * 0.025;

        const ringMat = vis.ring.material as THREE.MeshBasicMaterial;
        if (tank.is_overflowing) {
          vis.mat.color.setHex(0xa855f7);
          vis.mat.emissive.setHex(0x9333ea);
          ringMat.color.setHex(0xc084fc);
        } else if (tank.fill_percentage <= 22 || !tank.supply_active) {
          vis.mat.color.setHex(0xf43f5e);
          vis.mat.emissive.setHex(0xe11d48);
          ringMat.color.setHex(0xf43f5e);
        } else if (tank.is_leaking) {
          vis.mat.color.setHex(0xf59e0b);
          vis.mat.emissive.setHex(0xd97706);
          ringMat.color.setHex(0xfbbf24);
        } else {
          vis.mat.color.setHex(0x06b6d4);
          vis.mat.emissive.setHex(0x0284c7);
          ringMat.color.setHex(0x22d3ee);
        }

        // Leak or overflow droplet spray
        vis.leakParticles.forEach((drop, idx) => {
          drop.visible = tank.is_leaking || tank.is_overflowing;
          if (!drop.visible) return;
          const phase = (t * 1.8 + idx / vis.leakParticles.length) % 1;
          if (tank.is_overflowing) {
            const ang = (idx / vis.leakParticles.length) * Math.PI * 2 + t;
            drop.position.set(
              Math.cos(ang) * (vis.radius + phase * 0.45),
              vis.baseY + vis.maxWaterH - phase * 2.1,
              Math.sin(ang) * (vis.radius + phase * 0.45)
            );
          } else {
            drop.position.set(
              vis.radius + phase * 0.75,
              vis.baseY + 0.85 - phase * phase * 0.85,
              0.25 * Math.sin(idx)
            );
          }
        });
      });

      // Animate pipeline water droplets along polyline routes
      built.pipeParticles.forEach((p) => {
        const tank = tanksRef.current.find((tk) => tk.id === p.tankId);
        p.mesh.visible = Boolean(tank?.supply_active);
        if (!p.mesh.visible) return;
        const progress = (t * 0.22 + p.offset) % 1;
        p.mesh.position.copy(samplePolyline(p.points, progress));
      });

      // Sync smart waste bins
      binsRef.current.forEach((bin) => {
        const vis = built.binVisuals[bin.id];
        if (!vis) return;
        const targetH = Math.max(0.08, (Math.min(102, bin.fill_percentage) / 100) * vis.maxFillH);
        vis.fillMesh.scale.y += (targetH - vis.fillMesh.scale.y) * 0.1;

        const beaconMat = vis.beacon.material as THREE.MeshBasicMaterial;
        if (bin.is_overflowing || bin.fill_percentage >= 95) {
          vis.mat.color.setHex(0xf43f5e);
          vis.mat.emissive.setHex(0xe11d48);
          vis.beacon.scale.setScalar(1.0 + Math.sin(t * 7) * 0.32);
          beaconMat.color.setHex(0xf43f5e);
          vis.lid.position.y = vis.baseLidY + 0.08 + Math.abs(Math.sin(t * 4.5)) * 0.1;
        } else if (bin.fill_percentage >= 75) {
          vis.mat.color.setHex(0xf59e0b);
          vis.mat.emissive.setHex(0xd97706);
          vis.beacon.scale.setScalar(1.0);
          beaconMat.color.setHex(0xf59e0b);
          vis.lid.position.y = vis.baseLidY;
        } else {
          vis.mat.color.setHex(0x10b981);
          vis.mat.emissive.setHex(0x059669);
          vis.beacon.scale.setScalar(1.0);
          beaconMat.color.setHex(0x34d399);
          vis.lid.position.y = vis.baseLidY;
        }
      });

      // Move EV garbage collection vehicles smoothly around campus perimeter loop
      built.trucks.forEach((trk) => {
        const u = (t * trk.speed * 0.14 + trk.phase) % 1;
        const nextU = (u + 0.01) % 1;
        const pos = sampleCampusRoadLoop(u);
        const nxt = sampleCampusRoadLoop(nextU);
        trk.mesh.position.copy(pos);
        trk.mesh.lookAt(nxt);
        trk.mesh.rotateY(-Math.PI / 2);
      });

      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 960;
      camera.aspect = w / height;
      camera.updateProjectionMatrix();
      renderer.setSize(w, height);
    };
    window.addEventListener("resize", handleResize);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", handleResize);
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      built.disposables.forEach((d) => d.dispose());
      controls.dispose();
      renderer.dispose();
      cameraCtrlRef.current = null;
    };
  }, [assetSignature]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">
            3D Campus Water &amp; Waste Digital Twin
          </h2>
          <p className="text-sm text-slate-400">
            Interactive 3D campus replica featuring the Pyramid Clock-Tower, solar wings, stepped amphitheater, rooftop &amp; ground water reservoirs, and smart waste pods.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setDaylightMode((v) => !v)}
            className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
              daylightMode
                ? "border-amber-400/40 bg-amber-500/15 text-amber-200"
                : "border-indigo-400/40 bg-indigo-500/15 text-indigo-200"
            }`}
          >
            {daylightMode ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            {daylightMode ? "Daylight Campus" : "Night Telemetry"}
          </button>
          <button
            onClick={() => setLayerPipelines((v) => !v)}
            className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
              layerPipelines
                ? "border-cyan-400/40 bg-cyan-500/15 text-cyan-200"
                : "border-white/10 bg-white/5 text-slate-400"
            }`}
          >
            <Waves className="h-3.5 w-3.5" />
            Pipelines {layerPipelines ? "ON" : "OFF"}
          </button>
          <button
            onClick={() => setLayerTrucks((v) => !v)}
            className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
              layerTrucks
                ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-200"
                : "border-white/10 bg-white/5 text-slate-400"
            }`}
          >
            <Truck className="h-3.5 w-3.5" />
            EV Fleet {layerTrucks ? "ON" : "OFF"}
          </button>
        </div>
      </div>

      {/* Camera View Presets */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex items-center gap-1 text-xs font-medium text-slate-400">
          <Camera className="h-3.5 w-3.5 text-cyan-400" />
          Camera Views:
        </span>
        {(Object.keys(CAMERA_PRESETS) as CameraPreset[]).map((key) => (
          <button
            key={key}
            onClick={() => handlePresetClick(key)}
            className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
              activePreset === key
                ? "border-cyan-400/50 bg-cyan-500/20 text-cyan-100"
                : "border-white/10 bg-white/5 text-slate-300 hover:border-cyan-400/30"
            }`}
          >
            {CAMERA_PRESETS[key].label}
          </button>
        ))}
      </div>

      <div className="relative overflow-hidden rounded-2xl border border-cyan-500/25 shadow-2xl">
        <div ref={mountRef} className="w-full cursor-grab active:cursor-grabbing" style={{ height: 620 }} />

        {/* Legend overlay */}
        <div className="glass-panel pointer-events-none absolute left-4 top-4 rounded-xl px-3.5 py-2.5 text-xs">
          <p className="font-semibold text-cyan-300">Campus Twin Legend (Click Assets to Inspect)</p>
          <div className="mt-1.5 grid grid-cols-2 gap-x-4 gap-y-1 text-[11px] text-slate-300">
            <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-cyan-400" /> Nominal Water Tank</span>
            <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-rose-500" /> Critical / Overflow</span>
            <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-amber-400" /> Leak / High Fill</span>
            <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-emerald-400" /> Smart Bin / EV Fleet</span>
          </div>
        </div>

        {/* Click-to-Inspect HUD Drawer */}
        {syncedSelected && (
          <div className="glass-panel absolute right-4 top-4 w-80 rounded-2xl p-4 shadow-2xl">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                {syncedSelected.kind === "tank" ? (
                  <Droplets className="h-5 w-5 text-cyan-300" />
                ) : syncedSelected.kind === "bin" ? (
                  <Recycle className="h-5 w-5 text-emerald-300" />
                ) : syncedSelected.kind === "pyramid" ? (
                  <Building2 className="h-5 w-5 text-sky-300" />
                ) : (
                  <Box className="h-5 w-5 text-purple-300" />
                )}
                <h3 className="font-display text-sm font-bold text-white">
                  {syncedSelected.kind === "tank"
                    ? syncedSelected.data.name
                    : syncedSelected.kind === "bin"
                    ? syncedSelected.data.name
                    : syncedSelected.kind === "pyramid"
                    ? "Pyramid Clock-Tower Block"
                    : "Campus Water Filtration Hub"}
                </h3>
              </div>
              <button
                onClick={() => setSelected(null)}
                className="rounded-lg px-2 py-0.5 text-xs text-slate-400 hover:bg-white/10 hover:text-white"
              >
                Close
              </button>
            </div>

            {syncedSelected.kind === "tank" && (
              <div className="mt-3 space-y-2.5 text-xs">
                <ProvenanceBadge source={syncedSelected.data.data_source} compact />
                <div className="grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-black/30 p-2.5">
                  <div>
                    <p className="text-slate-400">Fill Level</p>
                    <p className="font-mono text-base font-bold text-cyan-300">{syncedSelected.data.fill_percentage}%</p>
                  </div>
                  <div>
                    <p className="text-slate-400">Volume</p>
                    <p className="font-mono text-sm font-semibold text-white">
                      {syncedSelected.data.current_volume_liters.toLocaleString()} L
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-400">Inlet / Outflow</p>
                    <p className="font-mono text-slate-200">
                      {syncedSelected.data.supply_active ? syncedSelected.data.inlet_rate_lpm : 0} /{" "}
                      {syncedSelected.data.consumption_rate_lpm} L/m
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-400">Pressure / pH</p>
                    <p className="font-mono text-slate-200">
                      {syncedSelected.data.pressure_bar} bar · pH {syncedSelected.data.quality_ph}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => {
                    onSelectTankForSim(syncedSelected.data.id);
                    onNavigate("tank-simulator");
                  }}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-cyan-500/20 px-3 py-2 font-medium text-cyan-200 ring-1 ring-cyan-400/40 transition hover:bg-cyan-500/30"
                >
                  <Eye className="h-3.5 w-3.5" />
                  Open in 3D Tank Simulator
                </button>
              </div>
            )}

            {syncedSelected.kind === "bin" && (
              <div className="mt-3 space-y-2.5 text-xs">
                <ProvenanceBadge source={syncedSelected.data.data_source} compact />
                <p className="text-slate-300">{syncedSelected.data.location_label}</p>
                <div className="grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-black/30 p-2.5">
                  <div>
                    <p className="text-slate-400">Fill</p>
                    <p className="font-mono text-base font-bold text-emerald-300">{syncedSelected.data.fill_percentage}%</p>
                  </div>
                  <div>
                    <p className="text-slate-400">Weight</p>
                    <p className="font-mono text-sm font-semibold text-white">
                      {syncedSelected.data.current_fill_kg.toFixed(0)} / {syncedSelected.data.capacity_kg} kg
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-400">Status</p>
                    <p className="font-mono text-amber-300">{syncedSelected.data.collection_status}</p>
                  </div>
                  <div>
                    <p className="text-slate-400">Type</p>
                    <p className="font-mono text-slate-200">{syncedSelected.data.waste_type}</p>
                  </div>
                </div>
                <button
                  onClick={() => onCollectBin(syncedSelected.data.id)}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-500/20 px-3 py-2 font-medium text-emerald-200 ring-1 ring-emerald-400/40 transition hover:bg-emerald-500/30"
                >
                  <Truck className="h-3.5 w-3.5" />
                  Dispatch Collection Vehicle
                </button>
              </div>
            )}

            {syncedSelected.kind === "plant" && (
              <div className="mt-3 space-y-2 text-xs text-slate-300">
                <ProvenanceBadge source="VIRTUAL_IOT_SIMULATOR" compact />
                <p>Central campus filtration &amp; rainwater recovery hub supplying 4 monitored rooftop and ground reservoirs.</p>
                <p className="font-mono text-cyan-300">
                  Active Outflow: {tanks.reduce((acc, t) => acc + (t.supply_active ? t.inlet_rate_lpm : 0), 0).toFixed(0)} L/min
                </p>
              </div>
            )}

            {syncedSelected.kind === "pyramid" && (
              <div className="mt-3 space-y-2 text-xs text-slate-300">
                <ProvenanceBadge source="VIRTUAL_IOT_SIMULATOR" compact />
                <p>
                  Central landmark building with solar-powered academic wings, amphitheater rainwater catchment, and terrace tank monitoring.
                </p>
                <div className="grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-black/30 p-2.5">
                  <div>
                    <p className="text-slate-400">Campus Reserve</p>
                    <p className="font-mono text-sm font-bold text-cyan-300">
                      {tanks.length > 0
                        ? `${(
                            (tanks.reduce((a, t) => a + t.current_volume_liters, 0) /
                              Math.max(1, tanks.reduce((a, t) => a + t.capacity_liters, 0))) *
                            100
                          ).toFixed(1)}%`
                        : "—"}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-400">Avg Bin Fill</p>
                    <p className="font-mono text-sm font-bold text-emerald-300">
                      {bins.length > 0
                        ? `${(bins.reduce((a, b) => a + b.fill_percentage, 0) / bins.length).toFixed(1)}%`
                        : "—"}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
