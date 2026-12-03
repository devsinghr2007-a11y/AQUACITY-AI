import React, { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import {
  AlertTriangle,
  ArrowDown,
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpFromLine,
  Box,
  Building2,
  Camera,
  Compass,
  Droplets,
  Eye,
  Footprints,
  Moon,
  Power,
  PowerOff,
  Recycle,
  RotateCcw,
  Route,
  Sun,
  Truck,
  Waves,
  X,
} from "lucide-react";
import type { TankSimAction, ViewKey, WasteBin, WaterTank } from "../types/aquacity";
import { ProvenanceBadge } from "./ProvenanceBadge";
import { Tank3DModel } from "./Tank3DModel";
import {
  buildCampusDigitalTwinScene,
  sampleCampusRoadLoop,
  samplePolyline,
  type CampusBuildResult,
  type CampusBuildingMeta,
} from "./campus3d/campusSceneBuilder";

interface SVCECampusCanvasProps {
  tanks: WaterTank[];
  bins: WasteBin[];
  height?: number;
  onNavigate: (view: ViewKey) => void;
  onCollectBin: (binId: string) => Promise<void>;
  onSelectTankForSim: (tankId: string) => void;
  onSimulateTank?: (tankId: string, action: TankSimAction) => Promise<void>;
  busyAction?: string | null;
}

type SelectedAsset =
  | { kind: "tank"; data: WaterTank }
  | { kind: "bin"; data: WasteBin }
  | { kind: "plant" }
  | { kind: "building"; data: CampusBuildingMeta }
  | null;

type HoverInfo = {
  x: number;
  y: number;
  title: string;
  subtitle: string;
  badge: "PHOTO-VERIFIED" | "ILLUSTRATIVE" | "SIMULATED IOT";
};

type CameraPreset = "photo" | "water" | "waste" | "top";

const CAMERA_PRESETS: Record<
  CameraPreset,
  { pos: [number, number, number]; target: [number, number, number]; label: string }
> = {
  photo: { pos: [-29, 21, 30], target: [1, 3.2, -1.5], label: "SVCE Photo View" },
  water: { pos: [-6, 24, -36], target: [0, 2.5, -10], label: "Water & Tanks" },
  waste: { pos: [34, 24, 28], target: [2, 1.5, 0], label: "Waste & EV Fleet" },
  top: { pos: [0, 58, 8], target: [0, 0, -2], label: "Top-View Campus Map" },
};

const QUICK_SIM_CONTROLS: Array<{
  action: TankSimAction;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  cls: string;
}> = [
  { action: "fill", label: "Increase Level", icon: ArrowUpFromLine, cls: "border-cyan-400/40 bg-cyan-500/15 text-cyan-200" },
  { action: "drain", label: "Decrease Level", icon: ArrowDownToLine, cls: "border-blue-400/40 bg-blue-500/15 text-blue-200" },
  { action: "leak", label: "Simulate Leak", icon: AlertTriangle, cls: "border-amber-400/40 bg-amber-500/15 text-amber-200" },
  { action: "overflow", label: "Simulate Overflow", icon: Waves, cls: "border-purple-400/40 bg-purple-500/15 text-purple-200" },
  { action: "stop_supply", label: "Stop Supply", icon: PowerOff, cls: "border-rose-400/40 bg-rose-500/15 text-rose-200" },
  { action: "restore_supply", label: "Restore Supply", icon: Power, cls: "border-emerald-400/40 bg-emerald-500/15 text-emerald-200" },
  { action: "reset", label: "Reset Tank", icon: RotateCcw, cls: "border-slate-500/40 bg-slate-700/40 text-slate-200 col-span-2" },
];

export const SVCECampusCanvas: React.FC<SVCECampusCanvasProps> = ({
  tanks,
  bins,
  height = 580,
  onNavigate,
  onCollectBin,
  onSelectTankForSim,
  onSimulateTank,
  busyAction = null,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const tanksRef = useRef<WaterTank[]>(tanks);
  const binsRef = useRef<WasteBin[]>(bins);
  tanksRef.current = tanks;
  binsRef.current = bins;

  const [selected, setSelected] = useState<SelectedAsset>(null);
  const [tankModalId, setTankModalId] = useState<string | null>(null);
  const [hoverInfo, setHoverInfo] = useState<HoverInfo | null>(null);
  const [layerPipelines, setLayerPipelines] = useState(true);
  const [layerRoute, setLayerRoute] = useState(true);
  const [layerTrucks, setLayerTrucks] = useState(true);
  const [daylightMode, setDaylightMode] = useState(true);
  const [firstPersonMode, setFirstPersonMode] = useState(false);
  const [activePreset, setActivePreset] = useState<CameraPreset>("photo");
  const [tourMode, setTourMode] = useState<"3d" | "360" | "split">("3d");
  const compassRef = useRef<HTMLDivElement | null>(null);

  const layerPipelinesRef = useRef(layerPipelines);
  const layerRouteRef = useRef(layerRoute);
  const layerTrucksRef = useRef(layerTrucks);
  const daylightRef = useRef(daylightMode);
  const fpRef = useRef(firstPersonMode);
  layerPipelinesRef.current = layerPipelines;
  layerRouteRef.current = layerRoute;
  layerTrucksRef.current = layerTrucks;
  daylightRef.current = daylightMode;
  fpRef.current = firstPersonMode;

  const keysRef = useRef<Record<string, boolean>>({});
  const fpPoseRef = useRef({ yaw: -0.75, pitch: -0.04 });

  const cameraCtrlRef = useRef<{
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    applyAtmosphere: (isDay: boolean) => void;
  } | null>(null);

  const assetSignature = useMemo(
    () => `${tanks.map((t) => t.id).join(",")}|${bins.map((b) => b.id).join(",")}`,
    [tanks, bins]
  );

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

  const modalTank = useMemo(
    () => (tankModalId ? tanks.find((t) => t.id === tankModalId) || null : null),
    [tankModalId, tanks]
  );

  const handlePresetClick = (preset: CameraPreset) => {
    setFirstPersonMode(false);
    setActivePreset(preset);
    const ref = cameraCtrlRef.current;
    if (!ref) return;
    const cfg = CAMERA_PRESETS[preset];
    ref.controls.enabled = true;
    ref.camera.position.set(...cfg.pos);
    ref.controls.target.set(...cfg.target);
    ref.controls.update();
  };

  const toggleFirstPerson = () => {
    const next = !firstPersonMode;
    setFirstPersonMode(next);
    const ref = cameraCtrlRef.current;
    if (!ref) return;
    if (next) {
      ref.controls.enabled = false;
      ref.camera.position.set(-14, 1.85, 16);
      fpPoseRef.current = { yaw: -0.68, pitch: 0.02 };
    } else {
      ref.controls.enabled = true;
      const cfg = CAMERA_PRESETS[activePreset];
      ref.camera.position.set(...cfg.pos);
      ref.controls.target.set(...cfg.target);
      ref.controls.update();
    }
  };

  const stepMove = (forward: number, strafe: number) => {
    const ref = cameraCtrlRef.current;
    if (!ref) return;
    const dir = new THREE.Vector3();
    ref.camera.getWorldDirection(dir);
    dir.y = 0;
    dir.normalize();
    const right = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize();
    const delta = new THREE.Vector3()
      .addScaledVector(dir, forward * 1.4)
      .addScaledVector(right, strafe * 1.4);
    ref.camera.position.add(delta);
    if (!fpRef.current) {
      ref.controls.target.add(delta);
      ref.controls.update();
    }
  };

  useEffect(() => {
    cameraCtrlRef.current?.applyAtmosphere(daylightMode);
  }, [daylightMode]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      keysRef.current[e.key.toLowerCase()] = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current[e.key.toLowerCase()] = false;
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, []);

  useEffect(() => {
    if (tourMode === "360") return;
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 960;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.2, 260);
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
    controls.minDistance = 8;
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
        scene.fog = new THREE.FogExp2(0xbae6fd, 0.004);
        built.sunLight.intensity = 2.25;
        built.ambientLight.intensity = 1.35;
        (built.groundMesh.material as THREE.MeshStandardMaterial).color.setHex(0x5c913b);
        built.gridHelper.visible = false;
      } else {
        scene.background = new THREE.Color(0x030712);
        scene.fog = new THREE.FogExp2(0x030712, 0.0082);
        built.sunLight.intensity = 0.55;
        built.ambientLight.intensity = 0.72;
        (built.groundMesh.material as THREE.MeshStandardMaterial).color.setHex(0x0b1220);
        built.gridHelper.visible = true;
      }
    };

    applyAtmosphere(daylightRef.current);
    cameraCtrlRef.current = { camera, controls, applyAtmosphere };

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };
    let isDragging = false;
    let lastMouse = { x: 0, y: 0 };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
      lastMouse = { x: e.clientX, y: e.clientY };
      isDragging = true;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (fpRef.current && isDragging) {
        const dx = e.clientX - lastMouse.x;
        const dy = e.clientY - lastMouse.y;
        lastMouse = { x: e.clientX, y: e.clientY };
        fpPoseRef.current.yaw -= dx * 0.0045;
        fpPoseRef.current.pitch = Math.max(-0.55, Math.min(0.65, fpPoseRef.current.pitch - dy * 0.004));
        return;
      }

      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(built.clickableMeshes, false);

      if (hits.length > 0) {
        renderer.domElement.style.cursor = "pointer";
        const meta = hits[0].object.userData;
        const localX = e.clientX - rect.left;
        const localY = e.clientY - rect.top;

        if (meta.kind === "tank") {
          const tk = tanksRef.current.find((t) => t.id === meta.id);
          if (tk) {
            setHoverInfo({
              x: localX,
              y: localY,
              title: `${tk.name} (${tk.id})`,
              subtitle: `${tk.fill_percentage}% · ${tk.current_volume_liters.toLocaleString()} L · Click to simulate`,
              badge: "SIMULATED IOT",
            });
            return;
          }
        } else if (meta.kind === "bin") {
          const bn = binsRef.current.find((b) => b.id === meta.id);
          if (bn) {
            setHoverInfo({
              x: localX,
              y: localY,
              title: `${bn.name} (${bn.id})`,
              subtitle: `${bn.waste_type} · ${bn.fill_percentage}% · ${bn.suggested_priority || bn.collection_status}`,
              badge: "SIMULATED IOT",
            });
            return;
          }
        } else if (meta.kind === "building") {
          const bMeta = meta as CampusBuildingMeta;
          setHoverInfo({
            x: localX,
            y: localY,
            title: bMeta.name,
            subtitle: bMeta.category,
            badge: bMeta.verification === "PHOTO_VERIFIED" ? "PHOTO-VERIFIED" : "ILLUSTRATIVE",
          });
          return;
        } else if (meta.kind === "plant") {
          setHoverInfo({
            x: localX,
            y: localY,
            title: "SVCE Water Filtration & Recovery Hub",
            subtitle: "Supplies 4 campus overhead & underground reservoirs",
            badge: "ILLUSTRATIVE",
          });
          return;
        }
      }
      renderer.domElement.style.cursor = fpRef.current ? "crosshair" : "grab";
      setHoverInfo(null);
    };

    const onPointerUp = (e: PointerEvent) => {
      isDragging = false;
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
        } else if (meta.kind === "building") {
          setSelected({ kind: "building", data: meta as CampusBuildingMeta });
        }
      }
    };

    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointermove", onPointerMove);
    renderer.domElement.addEventListener("pointerup", onPointerUp);

    let animId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      animId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();

      built.pipelineGroup.visible = layerPipelinesRef.current;
      built.routeGroup.visible = layerRouteRef.current;
      built.truckGroup.visible = layerTrucksRef.current;

      // Keyboard movement (WASD / Arrow keys) in both First-Person and Orbit modes
      const keys = keysRef.current;
      const moveForward = (keys["w"] || keys["arrowup"] ? 1 : 0) - (keys["s"] || keys["arrowdown"] ? 1 : 0);
      const moveStrafe = (keys["d"] || keys["arrowright"] ? 1 : 0) - (keys["a"] || keys["arrowleft"] ? 1 : 0);

      if (fpRef.current) {
        const { yaw, pitch } = fpPoseRef.current;
        const lookTarget = new THREE.Vector3(
          camera.position.x + Math.sin(yaw) * Math.cos(pitch),
          camera.position.y + Math.sin(pitch),
          camera.position.z - Math.cos(yaw) * Math.cos(pitch)
        );
        camera.lookAt(lookTarget);

        if (moveForward !== 0 || moveStrafe !== 0) {
          const forwardVec = new THREE.Vector3(Math.sin(yaw), 0, -Math.cos(yaw));
          const rightVec = new THREE.Vector3(Math.cos(yaw), 0, Math.sin(yaw));
          camera.position.addScaledVector(forwardVec, moveForward * 0.24);
          camera.position.addScaledVector(rightVec, moveStrafe * 0.24);
          camera.position.x = Math.max(-34, Math.min(34, camera.position.x));
          camera.position.z = Math.max(-26, Math.min(26, camera.position.z));
          camera.position.y = 1.85;
        }
      } else {
        if (moveForward !== 0 || moveStrafe !== 0) {
          const dir = new THREE.Vector3();
          camera.getWorldDirection(dir);
          dir.y = 0;
          dir.normalize();
          const right = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize();
          const delta = new THREE.Vector3()
            .addScaledVector(dir, moveForward * 0.35)
            .addScaledVector(right, moveStrafe * 0.35);
          camera.position.add(delta);
          controls.target.add(delta);
        }
        controls.update();
      }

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

      built.pipeParticles.forEach((p) => {
        const tank = tanksRef.current.find((tk) => tk.id === p.tankId);
        p.mesh.visible = Boolean(tank?.supply_active);
        if (!p.mesh.visible) return;
        const progress = (t * 0.22 + p.offset) % 1;
        p.mesh.position.copy(samplePolyline(p.points, progress));
      });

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

      built.trucks.forEach((trk) => {
        const u = (t * trk.speed * 0.14 + trk.phase) % 1;
        const nextU = (u + 0.01) % 1;
        const pos = sampleCampusRoadLoop(u);
        const nxt = sampleCampusRoadLoop(nextU);
        trk.mesh.position.copy(pos);
        trk.mesh.lookAt(nxt);
        trk.mesh.rotateY(-Math.PI / 2);
      });

      // Update live campus compass rose orientation from camera forward vector
      if (compassRef.current) {
        const fwd = new THREE.Vector3();
        camera.getWorldDirection(fwd);
        const deg = Math.round((Math.atan2(fwd.x, -fwd.z) * 180) / Math.PI);
        compassRef.current.style.transform = `rotate(${-deg}deg)`;
      }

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
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      built.disposables.forEach((d) => d.dispose());
      controls.dispose();
      renderer.dispose();
      cameraCtrlRef.current = null;
    };
  }, [assetSignature, height, tourMode]);

  return (
    <div className="space-y-3">
      {/* Experience Switcher: Interactive 3D Digital Twin vs Official SVCE 360 Virtual Tour */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-cyan-500/20 bg-black/30 px-3 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => setTourMode("3d")}
            className={`rounded-lg border px-3 py-1 text-xs font-semibold transition ${
              tourMode === "3d"
                ? "border-cyan-400/50 bg-cyan-500/25 text-cyan-100"
                : "border-white/10 bg-white/5 text-slate-300 hover:border-cyan-400/30"
            }`}
          >
            3D Digital Twin (Water &amp; Waste)
          </button>
          <button
            onClick={() => setTourMode("360")}
            className={`rounded-lg border px-3 py-1 text-xs font-semibold transition ${
              tourMode === "360"
                ? "border-sky-400/50 bg-sky-500/25 text-sky-100"
                : "border-white/10 bg-white/5 text-slate-300 hover:border-sky-400/30"
            }`}
          >
            Official SVCE 360° Virtual Tour
          </button>
          <button
            onClick={() => setTourMode("split")}
            className={`rounded-lg border px-3 py-1 text-xs font-semibold transition ${
              tourMode === "split"
                ? "border-purple-400/50 bg-purple-500/25 text-purple-100"
                : "border-white/10 bg-white/5 text-slate-300 hover:border-purple-400/30"
            }`}
          >
            Split View (3D + 360°)
          </button>
        </div>
        <a
          href="https://svcengg.edu.in/virtual-tour"
          target="_blank"
          rel="noreferrer"
          className="text-[11px] font-medium text-cyan-300 hover:underline"
        >
          Source: svcengg.edu.in/virtual-tour ↗
        </a>
      </div>

      {/* Interactive Toolbar */}
      {tourMode !== "360" && (
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="flex items-center gap-1 text-xs font-medium text-slate-400">
            <Camera className="h-3.5 w-3.5 text-cyan-400" />
            Views:
          </span>
          {(Object.keys(CAMERA_PRESETS) as CameraPreset[]).map((key) => (
            <button
              key={key}
              onClick={() => handlePresetClick(key)}
              className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                !firstPersonMode && activePreset === key
                  ? "border-cyan-400/50 bg-cyan-500/20 text-cyan-100"
                  : "border-white/10 bg-white/5 text-slate-300 hover:border-cyan-400/30"
              }`}
            >
              {CAMERA_PRESETS[key].label}
            </button>
          ))}
          <button
            onClick={toggleFirstPerson}
            className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
              firstPersonMode
                ? "border-purple-400/50 bg-purple-500/25 text-purple-100"
                : "border-white/10 bg-white/5 text-slate-300 hover:border-purple-400/35"
            }`}
          >
            <Footprints className="h-3.5 w-3.5" />
            {firstPersonMode ? "First-Person Walk ON" : "First-Person Walk"}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => setDaylightMode((v) => !v)}
            className={`flex items-center gap-1.5 rounded-xl border px-3 py-1 text-xs font-medium transition ${
              daylightMode
                ? "border-amber-400/40 bg-amber-500/15 text-amber-200"
                : "border-indigo-400/40 bg-indigo-500/15 text-indigo-200"
            }`}
          >
            {daylightMode ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            {daylightMode ? "Day Mode" : "Night Mode"}
          </button>
          <button
            onClick={() => setLayerPipelines((v) => !v)}
            className={`flex items-center gap-1.5 rounded-xl border px-3 py-1 text-xs font-medium transition ${
              layerPipelines
                ? "border-cyan-400/40 bg-cyan-500/15 text-cyan-200"
                : "border-white/10 bg-white/5 text-slate-400"
            }`}
          >
            <Waves className="h-3.5 w-3.5" />
            Pipelines {layerPipelines ? "ON" : "OFF"}
          </button>
          <button
            onClick={() => setLayerRoute((v) => !v)}
            className={`flex items-center gap-1.5 rounded-xl border px-3 py-1 text-xs font-medium transition ${
              layerRoute
                ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-200"
                : "border-white/10 bg-white/5 text-slate-400"
            }`}
          >
            <Route className="h-3.5 w-3.5" />
            Collection Route {layerRoute ? "ON" : "OFF"}
          </button>
          <button
            onClick={() => setLayerTrucks((v) => !v)}
            className={`flex items-center gap-1.5 rounded-xl border px-3 py-1 text-xs font-medium transition ${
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
      )}

      <div className={tourMode === "split" ? "grid grid-cols-1 gap-3 lg:grid-cols-2" : ""}>
      {tourMode !== "360" && (
      <div className="relative overflow-hidden rounded-2xl border border-cyan-500/25 shadow-2xl">
        <div ref={mountRef} className="w-full" style={{ height }} />

        {/* Hover Building / Sensor Label */}
        {hoverInfo && (
          <div
            className="glass-panel pointer-events-none absolute z-20 max-w-xs rounded-xl px-3 py-2 text-xs shadow-xl"
            style={{
              left: Math.min(hoverInfo.x + 14, 720),
              top: Math.max(12, hoverInfo.y - 54),
            }}
          >
            <div className="flex items-center gap-2">
              <span
                className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-bold ${
                  hoverInfo.badge === "PHOTO-VERIFIED"
                    ? "bg-sky-500/25 text-sky-200"
                    : hoverInfo.badge === "ILLUSTRATIVE"
                    ? "bg-purple-500/25 text-purple-200"
                    : "bg-cyan-500/25 text-cyan-200"
                }`}
              >
                {hoverInfo.badge}
              </span>
              <span className="font-semibold text-white">{hoverInfo.title}</span>
            </div>
            <p className="mt-0.5 text-[11px] text-slate-300">{hoverInfo.subtitle}</p>
          </div>
        )}

        {/* Legend overlay */}
        <div className="glass-panel pointer-events-none absolute left-4 top-4 rounded-xl px-3.5 py-2.5 text-xs">
          <p className="font-semibold text-cyan-300">SVCE Bengaluru Digital Twin (Simulated IoT)</p>
          <div className="mt-1.5 grid grid-cols-2 gap-x-4 gap-y-1 text-[11px] text-slate-300">
            <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-cyan-400" /> Overhead / Sump Tank</span>
            <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-rose-500" /> Critical / Overflow</span>
            <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-amber-400" /> Leak / Recyclable</span>
            <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-emerald-400" /> Wet Bin / Route / EV</span>
          </div>
          <p className="mt-1 text-[10px] text-slate-400">
            Drag to rotate · Scroll to zoom · WASD/Arrows to move · Hover &amp; click buildings, tanks, or bins
          </p>
        </div>

        {/* First-Person Walk / Move Pad */}
        <div className="glass-panel absolute bottom-4 left-4 flex items-center gap-1 rounded-xl p-1.5 text-xs">
          <button onClick={() => stepMove(0, -1)} title="Move Left (A)" className="rounded-lg p-1.5 text-slate-200 hover:bg-white/10">
            <ArrowLeft className="h-3.5 w-3.5" />
          </button>
          <div className="flex flex-col gap-1">
            <button onClick={() => stepMove(1, 0)} title="Move Forward (W)" className="rounded-lg p-1.5 text-slate-200 hover:bg-white/10">
              <ArrowUp className="h-3.5 w-3.5" />
            </button>
            <button onClick={() => stepMove(-1, 0)} title="Move Backward (S)" className="rounded-lg p-1.5 text-slate-200 hover:bg-white/10">
              <ArrowDown className="h-3.5 w-3.5" />
            </button>
          </div>
          <button onClick={() => stepMove(0, 1)} title="Move Right (D)" className="rounded-lg p-1.5 text-slate-200 hover:bg-white/10">
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
          {firstPersonMode && (
            <span className="px-2 font-mono text-[10px] text-purple-200">Drag screen to look around</span>
          )}
        </div>

        {/* Live Campus Compass Rose HUD */}
        <button
          onClick={() => handlePresetClick("top")}
          title="Live SVCE Campus Compass — Click for North-Up Top View"
          className="glass-panel absolute bottom-4 right-4 flex flex-col items-center gap-1 rounded-2xl px-3 py-2 text-[10px] text-slate-200 transition hover:border-cyan-400/50"
        >
          <div className="relative flex h-11 w-11 items-center justify-center rounded-full border border-cyan-400/35 bg-slate-950/75">
            <span className="absolute top-0.5 font-mono text-[8px] font-bold text-rose-400">N</span>
            <span className="absolute bottom-0.5 font-mono text-[8px] text-slate-400">S</span>
            <span className="absolute left-1 font-mono text-[8px] text-slate-400">W</span>
            <span className="absolute right-1 font-mono text-[8px] text-slate-400">E</span>
            <div ref={compassRef} className="transition-transform duration-75">
              <Compass className="h-5 w-5 text-cyan-300" />
            </div>
          </div>
          <span className="font-mono text-[9px] text-cyan-300">COMPASS</span>
        </button>

        {/* Click-to-Inspect HUD Drawer */}
        {syncedSelected && (
          <div className="glass-panel absolute right-4 top-4 z-10 w-80 rounded-2xl p-4 shadow-2xl">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                {syncedSelected.kind === "tank" ? (
                  <Droplets className="h-5 w-5 text-cyan-300" />
                ) : syncedSelected.kind === "bin" ? (
                  <Recycle className="h-5 w-5 text-emerald-300" />
                ) : syncedSelected.kind === "building" ? (
                  <Building2 className="h-5 w-5 text-sky-300" />
                ) : (
                  <Box className="h-5 w-5 text-purple-300" />
                )}
                <h3 className="font-display text-sm font-bold text-white">
                  {syncedSelected.kind === "tank"
                    ? syncedSelected.data.name
                    : syncedSelected.kind === "bin"
                    ? syncedSelected.data.name
                    : syncedSelected.kind === "building"
                    ? syncedSelected.data.name
                    : "SVCE Water Filtration & Recovery Hub"}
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
                    <p className="text-slate-400">Inlet / Usage</p>
                    <p className="font-mono text-slate-200">
                      {syncedSelected.data.supply_active ? syncedSelected.data.inlet_rate_lpm : 0} /{" "}
                      {syncedSelected.data.consumption_rate_lpm} L/m
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-400">Leakage</p>
                    <p className={`font-mono ${syncedSelected.data.is_leaking ? "text-rose-400" : "text-emerald-300"}`}>
                      {syncedSelected.data.is_leaking ? `${syncedSelected.data.leakage_rate_lpm} L/m` : "Sealed"}
                    </p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => setTankModalId(syncedSelected.data.id)}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-cyan-500/25 px-3 py-2 font-semibold text-cyan-100 ring-1 ring-cyan-400/50 transition hover:bg-cyan-500/35"
                  >
                    <Droplets className="h-3.5 w-3.5" />
                    Interactive 3D Tank Sim
                  </button>
                  <button
                    onClick={() => {
                      onSelectTankForSim(syncedSelected.data.id);
                      onNavigate("tank-simulator");
                    }}
                    title="Open Full Simulator View"
                    className="rounded-xl border border-white/15 bg-white/5 px-2.5 py-2 text-slate-200 hover:bg-white/10"
                  >
                    <Eye className="h-3.5 w-3.5" />
                  </button>
                </div>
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
                    <p className="text-slate-400">Category</p>
                    <p className="font-mono text-sm font-semibold text-cyan-200">{syncedSelected.data.waste_type}</p>
                  </div>
                  <div>
                    <p className="text-slate-400">Status</p>
                    <p className="font-mono text-amber-300">{syncedSelected.data.collection_status}</p>
                  </div>
                  <div>
                    <p className="text-slate-400">Priority</p>
                    <p className="font-mono text-rose-300">{syncedSelected.data.suggested_priority || "P3 - MEDIUM"}</p>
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

            {syncedSelected.kind === "building" && (
              <div className="mt-3 space-y-2 text-xs text-slate-300">
                <span
                  className={`inline-block rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold ${
                    syncedSelected.data.verification === "PHOTO_VERIFIED"
                      ? "border border-sky-400/40 bg-sky-500/20 text-sky-200"
                      : "border border-purple-400/40 bg-purple-500/20 text-purple-200"
                  }`}
                >
                  {syncedSelected.data.verification === "PHOTO_VERIFIED"
                    ? "VERIFIED FROM SVCE REFERENCE PHOTO"
                    : "ILLUSTRATIVE CAMPUS ELEMENT"}
                </span>
                <p className="font-semibold text-cyan-300">{syncedSelected.data.category}</p>
                <p className="leading-relaxed">{syncedSelected.data.description}</p>
                <p className="font-mono text-[11px] text-slate-400">Water Zone: {syncedSelected.data.waterZone}</p>
              </div>
            )}

            {syncedSelected.kind === "plant" && (
              <div className="mt-3 space-y-2 text-xs text-slate-300">
                <span className="inline-block rounded-full border border-purple-400/40 bg-purple-500/20 px-2.5 py-0.5 font-mono text-[10px] text-purple-200">
                  ILLUSTRATIVE INFRASTRUCTURE HUB
                </span>
                <p>Campus filtration &amp; rainwater recovery hub feeding 4 pressurized SVCE distribution lines.</p>
                <p className="font-mono text-cyan-300">
                  Active Outflow:{" "}
                  {tanks.reduce((acc, t) => acc + (t.supply_active ? t.inlet_rate_lpm : 0), 0).toFixed(0)} L/min (Simulated)
                </p>
              </div>
            )}
          </div>
        )}
      </div>
      )}

      {(tourMode === "360" || tourMode === "split") && (
        <div className="relative overflow-hidden rounded-2xl border border-sky-500/30 bg-slate-950 shadow-2xl" style={{ height }}>
          <div className="flex items-center justify-between border-b border-white/10 bg-slate-900/90 px-3.5 py-2 text-xs">
            <span className="font-semibold text-sky-200">
              Official SVCE Bengaluru 360° Campus Tour (EasyTourz)
            </span>
            <a
              href="https://www.easytourz.com/BT-EmabedTour/DEMO/5d111f3d2f317eb1"
              target="_blank"
              rel="noreferrer"
              className="text-[11px] text-cyan-300 hover:underline"
            >
              Open Full Tour ↗
            </a>
          </div>
          <iframe
            title="SVCE Bengaluru Official 360 Virtual Tour"
            src="https://www.easytourz.com/BT-EmabedTour/DEMO/5d111f3d2f317eb1"
            className="h-[calc(100%-36px)] w-full border-0"
            allowFullScreen
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
          />
        </div>
      )}
      </div>

      {/* Inline Interactive 3D Tank Simulator Modal when clicking a tank */}
      {modalTank && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="glass-panel w-full max-w-4xl rounded-2xl p-5 shadow-2xl">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <Droplets className="h-5 w-5 text-cyan-300" />
                <div>
                  <h3 className="font-display text-lg font-bold text-white">
                    {modalTank.name} ({modalTank.id})
                  </h3>
                  <p className="text-xs text-slate-400">{modalTank.zone} · Interactive 3D Tank Simulator</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <ProvenanceBadge source={modalTank.data_source} compact />
                <button
                  onClick={() => setTankModalId(null)}
                  className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-slate-300 hover:bg-white/15 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <Tank3DModel tank={modalTank} height={330} />
              </div>
              <div className="space-y-3 lg:col-span-5">
                <div className="grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-black/35 p-3 text-xs">
                  <div>
                    <p className="text-slate-400">Tank Capacity (Sim)</p>
                    <p className="font-mono text-sm font-bold text-white">{modalTank.capacity_liters.toLocaleString()} L</p>
                  </div>
                  <div>
                    <p className="text-slate-400">Water Level (Sim)</p>
                    <p className="font-mono text-sm font-bold text-cyan-300">
                      {modalTank.fill_percentage}% ({modalTank.current_volume_liters.toLocaleString()} L)
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-400">Est. Consumption</p>
                    <p className="font-mono text-sm font-semibold text-emerald-300">{modalTank.consumption_rate_lpm} L/min</p>
                  </div>
                  <div>
                    <p className="text-slate-400">Leakage Sensor</p>
                    <p className={`font-mono text-sm font-semibold ${modalTank.is_leaking ? "text-rose-400" : "text-slate-300"}`}>
                      {modalTank.is_leaking ? `${modalTank.leakage_rate_lpm} L/min` : "0.0 L/min"}
                    </p>
                  </div>
                </div>

                {onSimulateTank && (
                  <div className="grid grid-cols-2 gap-2">
                    {QUICK_SIM_CONTROLS.map((ctrl) => {
                      const Icon = ctrl.icon;
                      const isBusy = busyAction === `${modalTank.id}:${ctrl.action}`;
                      return (
                        <button
                          key={ctrl.action}
                          disabled={Boolean(busyAction)}
                          onClick={() => onSimulateTank(modalTank.id, ctrl.action)}
                          className={`flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-semibold transition hover:brightness-110 disabled:opacity-50 ${ctrl.cls}`}
                        >
                          <Icon className="h-3.5 w-3.5" />
                          {isBusy ? "Updating..." : ctrl.label}
                        </button>
                      );
                    })}
                  </div>
                )}

                <button
                  onClick={() => {
                    onSelectTankForSim(modalTank.id);
                    setTankModalId(null);
                    onNavigate("tank-simulator");
                  }}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-white/10 py-2 text-xs font-medium text-cyan-200 hover:bg-white/15"
                >
                  <Eye className="h-3.5 w-3.5" />
                  Open Full Tank Simulator Page
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
