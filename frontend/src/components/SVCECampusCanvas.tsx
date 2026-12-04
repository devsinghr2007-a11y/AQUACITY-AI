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
  Clock,
  CloudRain,
  Compass,
  Droplets,
  Eye,
  Footprints,
  Layers,
  Leaf,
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
  ZoomIn,
} from "lucide-react";
import type { FocusTarget3D, TankSimAction, ViewKey, WasteBin, WaterTank } from "../types/aquacity";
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
  focusTarget?: FocusTarget3D | null;
  onClearFocusTarget?: () => void;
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
  badge: "PHOTO-VERIFIED" | "APPROXIMATION" | "SIMULATED IOT";
};

type CameraPreset = "aerial" | "photo" | "iso" | "ground" | "top";
type TwinTimelineMode = "LIVE" | "HISTORICAL" | "FUTURE";
type WeatherMode = "sunny" | "rain" | "overcast";

const CAMERA_PRESETS: Record<
  CameraPreset,
  { pos: [number, number, number]; target: [number, number, number]; label: string }
> = {
  aerial: { pos: [-35, 31, 38], target: [2, 2.5, -2], label: "Aerial Drone" },
  photo: { pos: [-29, 21, 30], target: [1, 3.2, -1.5], label: "SVCE Photo" },
  iso: { pos: [38, 28, 34], target: [2, 2.5, -2], label: "Isometric" },
  ground: { pos: [-14, 3.2, 16], target: [4, 3.5, 0], label: "Ground Level" },
  top: { pos: [0, 64, 6], target: [0, 0, -2], label: "Top Map" },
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
  focusTarget = null,
  onClearFocusTarget,
  onNavigate,
  onCollectBin,
  onSelectTankForSim,
  onSimulateTank,
  busyAction = null,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const focusTargetRef = useRef<FocusTarget3D | null>(focusTarget);
  focusTargetRef.current = focusTarget;

  const [selected, setSelected] = useState<SelectedAsset>(null);
  const [tankModalId, setTankModalId] = useState<string | null>(null);
  const [hoverInfo, setHoverInfo] = useState<HoverInfo | null>(null);

  // Layer toggles
  const [showLayerPanel, setShowLayerPanel] = useState(false);
  const [layerBuildings, setLayerBuildings] = useState(true);
  const [layerWater, setLayerWater] = useState(true);
  const [layerWaste, setLayerWaste] = useState(true);
  const [layerAlerts, setLayerAlerts] = useState(true);
  const [layerPipelines, setLayerPipelines] = useState(true);
  const [layerSustainability, setLayerSustainability] = useState(false);
  const [layerRoute, setLayerRoute] = useState(true);
  const [layerTrucks, setLayerTrucks] = useState(true);

  // Environment & Modes
  const [daylightMode, setDaylightMode] = useState(true);
  const [weatherMode, setWeatherMode] = useState<WeatherMode>("sunny");
  const [firstPersonMode, setFirstPersonMode] = useState(false);
  const [activePreset, setActivePreset] = useState<CameraPreset>("aerial");
  const [tourMode, setTourMode] = useState<"3d" | "360" | "split">("3d");
  const [timelineMode, setTimelineMode] = useState<TwinTimelineMode>("LIVE");
  const [timelineOffsetHrs, setTimelineOffsetHrs] = useState<number>(0);

  // Adjust displayed tanks/bins when in HISTORICAL or FUTURE Digital Twin modes
  const effectiveTanks = useMemo(() => {
    if (timelineMode === "LIVE") return tanks;
    const hrs = timelineMode === "HISTORICAL" ? -Math.abs(timelineOffsetHrs || 6) : Math.abs(timelineOffsetHrs || 4);
    return tanks.map((t) => {
      const netLpm = (t.supply_active ? t.inlet_rate_lpm : 0) - t.consumption_rate_lpm - (t.is_leaking ? t.leakage_rate_lpm : 0);
      const deltaLiters = netLpm * 60 * hrs;
      const newVol = Math.max(0, Math.min(t.capacity_liters, t.current_volume_liters + deltaLiters));
      const newPct = Math.round((newVol / Math.max(1, t.capacity_liters)) * 1000) / 10;
      return {
        ...t,
        current_volume_liters: Math.round(newVol),
        fill_percentage: newPct,
        is_overflowing: newVol >= t.capacity_liters && netLpm > 5,
      };
    });
  }, [tanks, timelineMode, timelineOffsetHrs]);

  const effectiveBins = useMemo(() => {
    if (timelineMode === "LIVE") return bins;
    const hrs = timelineMode === "HISTORICAL" ? -Math.abs(timelineOffsetHrs || 6) : Math.abs(timelineOffsetHrs || 4);
    return bins.map((b) => {
      const deltaKg = b.accumulation_rate_kg_hr * hrs;
      const newKg = Math.max(12, Math.min(b.capacity_kg * 1.02, b.current_fill_kg + deltaKg));
      const newPct = Math.round(Math.min(100, (newKg / Math.max(1, b.capacity_kg)) * 100) * 10) / 10;
      return {
        ...b,
        current_fill_kg: Math.round(newKg),
        fill_percentage: newPct,
        is_overflowing: newPct >= 95,
      };
    });
  }, [bins, timelineMode, timelineOffsetHrs]);

  const tanksRef = useRef<WaterTank[]>(effectiveTanks);
  const binsRef = useRef<WasteBin[]>(effectiveBins);
  tanksRef.current = effectiveTanks;
  binsRef.current = effectiveBins;

  const layersRef = useRef({
    buildings: layerBuildings,
    water: layerWater,
    waste: layerWaste,
    alerts: layerAlerts,
    pipelines: layerPipelines,
    sustainability: layerSustainability,
    route: layerRoute,
    trucks: layerTrucks,
  });
  layersRef.current = {
    buildings: layerBuildings,
    water: layerWater,
    waste: layerWaste,
    alerts: layerAlerts,
    pipelines: layerPipelines,
    sustainability: layerSustainability,
    route: layerRoute,
    trucks: layerTrucks,
  };

  const daylightRef = useRef(daylightMode);
  const weatherRef = useRef(weatherMode);
  const fpRef = useRef(firstPersonMode);
  daylightRef.current = daylightMode;
  weatherRef.current = weatherMode;
  fpRef.current = firstPersonMode;

  const compassRef = useRef<HTMLDivElement | null>(null);
  const keysRef = useRef<Record<string, boolean>>({});
  const fpPoseRef = useRef({ yaw: -0.75, pitch: -0.04 });

  const cameraCtrlRef = useRef<{
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    applyAtmosphere: (isDay: boolean, weather: WeatherMode) => void;
  } | null>(null);

  const assetSignature = useMemo(
    () => `${tanks.map((t) => t.id).join(",")}|${bins.map((b) => b.id).join(",")}`,
    [tanks, bins]
  );

  const syncedSelected: SelectedAsset = useMemo(() => {
    if (!selected) return null;
    if (selected.kind === "tank") {
      const updated = effectiveTanks.find((t) => t.id === selected.data.id);
      return updated ? { kind: "tank", data: updated } : selected;
    }
    if (selected.kind === "bin") {
      const updated = effectiveBins.find((b) => b.id === selected.data.id);
      return updated ? { kind: "bin", data: updated } : selected;
    }
    return selected;
  }, [selected, effectiveTanks, effectiveBins]);

  const modalTank = useMemo(
    () => (tankModalId ? effectiveTanks.find((t) => t.id === tankModalId) || null : null),
    [tankModalId, effectiveTanks]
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

  const zoomToFocus = (center: [number, number, number]) => {
    setFirstPersonMode(false);
    const ref = cameraCtrlRef.current;
    if (!ref) return;
    ref.controls.enabled = true;
    ref.controls.target.set(...center);
    ref.camera.position.set(center[0] - 14, center[1] + 11, center[2] + 15);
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
    cameraCtrlRef.current?.applyAtmosphere(daylightMode, weatherMode);
  }, [daylightMode, weatherMode]);

  useEffect(() => {
    if (!focusTarget) return;
    setTourMode((prev) => (prev === "360" ? "3d" : prev));
    zoomToFocus([focusTarget.x, focusTarget.y, focusTarget.z]);
  }, [focusTarget]);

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
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.2, 280);
    const initCam = CAMERA_PRESETS.aerial;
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
    controls.maxDistance = 105;
    controls.target.set(...initCam.target);
    controls.update();

    const built: CampusBuildResult = buildCampusDigitalTwinScene(
      scene,
      tanksRef.current,
      binsRef.current
    );

    // Pulsing 3D Focus Locator Pin (for Repair Leakage, Garbage Bin Pickup, or Resource Block Pinpoint)
    const targetPinGroup = new THREE.Group();
    const ringGeo = new THREE.TorusGeometry(2.4, 0.16, 12, 36);
    ringGeo.rotateX(Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.92 });
    const pinRing = new THREE.Mesh(ringGeo, ringMat);
    const beamGeo = new THREE.CylinderGeometry(0.14, 0.45, 9.5, 16);
    const beamMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.42 });
    const pinBeam = new THREE.Mesh(beamGeo, beamMat);
    pinBeam.position.y = 4.75;
    targetPinGroup.add(pinRing, pinBeam);
    targetPinGroup.visible = false;
    scene.add(targetPinGroup);
    built.disposables.push(ringGeo, ringMat, beamGeo, beamMat);

    const applyAtmosphere = (isDay: boolean, weather: WeatherMode) => {
      built.rainGroup.visible = weather === "rain";
      if (isDay) {
        const sky = weather === "rain" ? 0x64748b : weather === "overcast" ? 0x94a3b8 : 0x93c5fd;
        scene.background = new THREE.Color(sky);
        scene.fog = new THREE.FogExp2(sky, weather === "rain" ? 0.0085 : 0.004);
        built.sunLight.intensity = weather === "sunny" ? 2.25 : 1.15;
        built.ambientLight.intensity = weather === "sunny" ? 1.35 : 1.05;
        (built.groundMesh.material as THREE.MeshStandardMaterial).color.setHex(0x5c913b);
        built.gridHelper.visible = false;
      } else {
        scene.background = new THREE.Color(0x030712);
        scene.fog = new THREE.FogExp2(0x030712, weather === "rain" ? 0.012 : 0.008);
        built.sunLight.intensity = 0.52;
        built.ambientLight.intensity = 0.72;
        (built.groundMesh.material as THREE.MeshStandardMaterial).color.setHex(0x0b1220);
        built.gridHelper.visible = true;
      }
    };

    applyAtmosphere(daylightRef.current, weatherRef.current);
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
              subtitle: `${tk.fill_percentage}% · ${tk.current_volume_liters.toLocaleString()} L${tk.is_leaking ? " · SUSPECTED LEAK" : ""}`,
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
            badge: bMeta.verification === "PHOTO_VERIFIED" ? "PHOTO-VERIFIED" : "APPROXIMATION",
          });
          return;
        } else if (meta.kind === "plant") {
          setHoverInfo({
            x: localX,
            y: localY,
            title: "SVCE Water Filtration & Recovery Hub",
            subtitle: "Supplies 4 campus overhead & underground reservoirs",
            badge: "APPROXIMATION",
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
      const dt = Math.min(0.05, clock.getDelta());
      const t = clock.elapsedTime;

      const lyr = layersRef.current;
      built.buildingsGroup.visible = lyr.buildings;
      built.waterGroup.visible = lyr.water;
      built.wasteGroup.visible = lyr.waste;
      built.alertsGroup.visible = lyr.alerts;
      built.pipelineGroup.visible = lyr.pipelines;
      built.sustainabilityGroup.visible = lyr.sustainability;
      built.routeGroup.visible = lyr.route;
      built.truckGroup.visible = lyr.trucks;

      // Animate 3D rain particles when weather === rain
      if (weatherRef.current === "rain") {
        built.rainDrops.forEach((rd) => {
          rd.mesh.position.y -= rd.speed * dt;
          if (rd.mesh.position.y < 0.2) {
            rd.mesh.position.y = 26;
          }
        });
      }

      // Keyboard movement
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
          camera.position.x = Math.max(-36, Math.min(46, camera.position.x));
          camera.position.z = Math.max(-32, Math.min(28, camera.position.z));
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

      // Sync tanks & highlight suspected leaking pipelines in RED
      tanksRef.current.forEach((tank) => {
        const vis = built.tankVisuals[tank.id];
        if (!vis) return;
        const targetH = Math.max(0.15, (tank.fill_percentage / 100) * vis.maxWaterH);
        vis.water.scale.y += (targetH - vis.water.scale.y) * 0.1;
        vis.surface.position.y = vis.baseY + vis.water.scale.y + Math.sin(t * 3.0) * 0.025;

        const ringMat = vis.ring.material as THREE.MeshBasicMaterial;
        const beaconMat = vis.alertBeacon.material as THREE.MeshBasicMaterial;
        vis.alertBeacon.rotation.y = t * 1.8;

        if (tank.is_leaking) {
          vis.pipeMat.color.setHex(0xf43f5e);
          vis.pipeMat.emissive.setHex(0xe11d48);
          vis.pipeMat.emissiveIntensity = 0.65 + Math.sin(t * 6) * 0.25;
        } else {
          vis.pipeMat.color.setHex(0x38bdf8);
          vis.pipeMat.emissive.setHex(0x0284c7);
          vis.pipeMat.emissiveIntensity = 0.25;
        }

        vis.pipeLeakDrops.forEach((drop, idx) => {
          drop.visible = tank.is_leaking;
          if (!tank.is_leaking) return;
          const phase = (t * 2.1 + idx / vis.pipeLeakDrops.length) % 1;
          const ang = idx * 0.9;
          drop.position.set(
            vis.pipeLeakPos.x + Math.cos(ang) * phase * 1.1,
            vis.pipeLeakPos.y + Math.sin(phase * Math.PI) * 1.15 - phase * 0.4,
            vis.pipeLeakPos.z + Math.sin(ang) * phase * 1.1
          );
        });

        if (tank.is_overflowing) {
          vis.mat.color.setHex(0xa855f7);
          vis.mat.emissive.setHex(0x9333ea);
          ringMat.color.setHex(0xc084fc);
          beaconMat.color.setHex(0xf43f5e);
          vis.alertBeacon.scale.setScalar(1.25 + Math.sin(t * 6) * 0.25);
        } else if (tank.fill_percentage <= 22 || !tank.supply_active) {
          vis.mat.color.setHex(0xf43f5e);
          vis.mat.emissive.setHex(0xe11d48);
          ringMat.color.setHex(0xf43f5e);
          beaconMat.color.setHex(0xf43f5e);
          vis.alertBeacon.scale.setScalar(1.2 + Math.sin(t * 6) * 0.2);
        } else if (tank.is_leaking) {
          vis.mat.color.setHex(0xf59e0b);
          vis.mat.emissive.setHex(0xd97706);
          ringMat.color.setHex(0xfbbf24);
          beaconMat.color.setHex(0xf59e0b);
          vis.alertBeacon.scale.setScalar(1.15);
        } else {
          vis.mat.color.setHex(0x06b6d4);
          vis.mat.emissive.setHex(0x0284c7);
          ringMat.color.setHex(0x22d3ee);
          beaconMat.color.setHex(0x38bdf8);
          vis.alertBeacon.scale.setScalar(0.85);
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
            drop.position.set(vis.radius + phase * 0.75, vis.baseY + 0.85 - phase * phase * 0.85, 0.25 * Math.sin(idx));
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
        const haloMat = vis.alertHalo.material as THREE.MeshBasicMaterial;
        if (bin.is_overflowing || bin.fill_percentage >= 95) {
          vis.mat.color.setHex(0xf43f5e);
          vis.mat.emissive.setHex(0xe11d48);
          vis.beacon.scale.setScalar(1.0 + Math.sin(t * 7) * 0.32);
          beaconMat.color.setHex(0xf43f5e);
          haloMat.color.setHex(0xf43f5e);
          vis.lid.position.y = vis.baseLidY + 0.08 + Math.abs(Math.sin(t * 4.5)) * 0.1;
        } else if (bin.fill_percentage >= 75) {
          vis.mat.color.setHex(0xf59e0b);
          vis.mat.emissive.setHex(0xd97706);
          vis.beacon.scale.setScalar(1.0);
          beaconMat.color.setHex(0xf59e0b);
          haloMat.color.setHex(0xf59e0b);
          vis.lid.position.y = vis.baseLidY;
        } else {
          vis.mat.color.setHex(0x10b981);
          vis.mat.emissive.setHex(0x059669);
          vis.beacon.scale.setScalar(1.0);
          beaconMat.color.setHex(0x34d399);
          haloMat.color.setHex(0x10b981);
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

      if (compassRef.current) {
        const fwd = new THREE.Vector3();
        camera.getWorldDirection(fwd);
        const deg = Math.round((Math.atan2(fwd.x, -fwd.z) * 180) / Math.PI);
        compassRef.current.style.transform = `rotate(${-deg}deg)`;
      }

      const ft = focusTargetRef.current;
      if (ft) {
        targetPinGroup.visible = true;
        targetPinGroup.position.set(ft.x, Math.max(0.2, ft.y - 0.5), ft.z);
        const pulse = 1 + Math.sin(t * 5.2) * 0.18;
        pinRing.scale.set(pulse, pulse, pulse);
        const hexColor =
          ft.kind === "WATER_LEAK" ? 0xf43f5e : ft.kind === "BIN_FULL" ? 0xf59e0b : 0x38bdf8;
        ringMat.color.setHex(hexColor);
        beamMat.color.setHex(hexColor);
      } else {
        targetPinGroup.visible = false;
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
      {/* Mode & Digital Twin Timeline Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-cyan-500/20 bg-black/35 px-3 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => setTourMode("3d")}
            className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
              tourMode === "3d" ? "border-cyan-400/50 bg-cyan-500/25 text-cyan-100" : "border-white/10 bg-white/5 text-slate-300"
            }`}
          >
            3D Digital Twin
          </button>
          <button
            onClick={() => setTourMode("360")}
            className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
              tourMode === "360" ? "border-sky-400/50 bg-sky-500/25 text-sky-100" : "border-white/10 bg-white/5 text-slate-300"
            }`}
          >
            Official SVCE 360° Tour
          </button>
          <button
            onClick={() => setTourMode("split")}
            className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
              tourMode === "split" ? "border-purple-400/50 bg-purple-500/25 text-purple-100" : "border-white/10 bg-white/5 text-slate-300"
            }`}
          >
            Split View
          </button>
        </div>

        {/* Module 14: Live / Historical / Future Mode */}
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <Clock className="h-3.5 w-3.5 text-cyan-300" />
          {(["LIVE", "HISTORICAL", "FUTURE"] as TwinTimelineMode[]).map((m) => (
            <button
              key={m}
              onClick={() => {
                setTimelineMode(m);
                if (m === "LIVE") setTimelineOffsetHrs(0);
                else if (timelineOffsetHrs === 0) setTimelineOffsetHrs(4);
              }}
              className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold transition ${
                timelineMode === m
                  ? m === "LIVE"
                    ? "border-emerald-400/50 bg-emerald-500/20 text-emerald-200"
                    : m === "HISTORICAL"
                    ? "border-amber-400/50 bg-amber-500/20 text-amber-200"
                    : "border-purple-400/50 bg-purple-500/20 text-purple-200"
                  : "border-white/10 bg-white/5 text-slate-400"
              }`}
            >
              {m === "LIVE" ? "LIVE SIMULATION" : m === "HISTORICAL" ? "HISTORICAL MODE" : "FUTURE MODE"}
            </button>
          ))}
          {timelineMode !== "LIVE" && (
            <div className="flex items-center gap-1.5 pl-1">
              <input
                type="range"
                min={1}
                max={12}
                value={timelineOffsetHrs || 4}
                onChange={(e) => setTimelineOffsetHrs(Number(e.target.value))}
                className="w-20 accent-cyan-400"
              />
              <span className="font-mono text-[10px] text-cyan-200">
                {timelineMode === "HISTORICAL" ? `-${timelineOffsetHrs || 4}h` : `+${timelineOffsetHrs || 4}h`}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Camera, Weather & Layer Controls */}
      {tourMode !== "360" && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="flex items-center gap-1 text-xs font-medium text-slate-400">
              <Camera className="h-3.5 w-3.5 text-cyan-400" />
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
              {firstPersonMode ? "FP Walk ON" : "First-Person"}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={() => setDaylightMode((v) => !v)}
              className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-medium transition ${
                daylightMode ? "border-amber-400/40 bg-amber-500/15 text-amber-200" : "border-indigo-400/40 bg-indigo-500/15 text-indigo-200"
              }`}
            >
              {daylightMode ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              {daylightMode ? "Day" : "Night"}
            </button>

            <button
              onClick={() =>
                setWeatherMode((w) => (w === "sunny" ? "rain" : w === "rain" ? "overcast" : "sunny"))
              }
              className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-medium transition ${
                weatherMode === "rain"
                  ? "border-sky-400/50 bg-sky-500/20 text-sky-100"
                  : "border-white/10 bg-white/5 text-slate-300"
              }`}
            >
              <CloudRain className="h-3.5 w-3.5" />
              Weather: {weatherMode.toUpperCase()}
            </button>

            <button
              onClick={() => setShowLayerPanel((v) => !v)}
              className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-medium transition ${
                showLayerPanel ? "border-cyan-400/50 bg-cyan-500/20 text-cyan-100" : "border-white/10 bg-white/5 text-slate-200"
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              Layers
            </button>
          </div>
        </div>
      )}

      {/* Expandable Layer Control Panel */}
      {tourMode !== "360" && showLayerPanel && (
        <div className="glass-panel flex flex-wrap items-center gap-2 rounded-xl p-3 text-xs">
          <span className="font-semibold text-cyan-300">Infrastructure Layers:</span>
          {[
            { label: "Buildings", state: layerBuildings, set: setLayerBuildings, icon: Building2 },
            { label: "Water Tanks", state: layerWater, set: setLayerWater, icon: Droplets },
            { label: "Pipelines", state: layerPipelines, set: setLayerPipelines, icon: Waves },
            { label: "Waste Bins", state: layerWaste, set: setLayerWaste, icon: Recycle },
            { label: "Collection Route", state: layerRoute, set: setLayerRoute, icon: Route },
            { label: "EV Fleet", state: layerTrucks, set: setLayerTrucks, icon: Truck },
            { label: "Emergency Alerts", state: layerAlerts, set: setLayerAlerts, icon: AlertTriangle },
            { label: "Sustainability", state: layerSustainability, set: setLayerSustainability, icon: Leaf },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.label}
                onClick={() => item.set((v) => !v)}
                className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-medium transition ${
                  item.state
                    ? "border-cyan-400/45 bg-cyan-500/15 text-cyan-100"
                    : "border-white/10 bg-white/5 text-slate-400"
                }`}
              >
                <Icon className="h-3 w-3" />
                {item.label}
              </button>
            );
          })}
        </div>
      )}

      <div className={tourMode === "split" ? "grid grid-cols-1 gap-3 lg:grid-cols-2" : ""}>
        {tourMode !== "360" && (
          <div className="relative overflow-hidden rounded-2xl border border-cyan-500/25 shadow-2xl">
            <div ref={mountRef} className="w-full" style={{ height }} />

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
                        : hoverInfo.badge === "APPROXIMATION"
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

            <div className="glass-panel pointer-events-none absolute left-4 top-4 rounded-xl px-3.5 py-2.5 text-xs">
              <p className="font-semibold text-cyan-300">
                SVCE Bengaluru Twin · {timelineMode === "LIVE" ? "Live Simulation" : timelineMode === "HISTORICAL" ? `Historical (-${timelineOffsetHrs || 4}h)` : `Future Forecast (+${timelineOffsetHrs || 4}h)`}
              </p>
              <div className="mt-1.5 grid grid-cols-2 gap-x-4 gap-y-1 text-[11px] text-slate-300">
                <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-cyan-400" /> Water Tank / Pipe</span>
                <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-rose-500" /> Leak / Critical Pipe</span>
                <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-amber-400" /> Warning / Recyclable</span>
                <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-emerald-400" /> Route / Wet / Eco</span>
              </div>
            </div>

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
                <span className="px-2 font-mono text-[10px] text-purple-200">Drag to look</span>
              )}
            </div>

            <button
              onClick={() => handlePresetClick("top")}
              title="Live SVCE Campus Compass — Click for Top Map"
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

            {focusTarget && (
              <div className="glass-panel absolute left-1/2 top-4 z-10 flex -translate-x-1/2 items-center gap-2 rounded-full border border-rose-400/50 bg-slate-950/90 px-4 py-1.5 text-xs text-white shadow-xl">
                <span className="h-2.5 w-2.5 animate-ping rounded-full bg-rose-400" />
                <span className="font-semibold">3D Pinpoint: {focusTarget.label}</span>
                {onClearFocusTarget && (
                  <button
                    onClick={onClearFocusTarget}
                    className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] text-slate-300 hover:bg-white/20"
                  >
                    Clear
                  </button>
                )}
              </div>
            )}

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
                    <ProvenanceBadge
                      source={timelineMode === "FUTURE" ? "AI_SIMULATION_FORECAST" : syncedSelected.data.data_source}
                      compact
                    />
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
                        <p className="text-slate-400">Time to Empty</p>
                        <p className={`font-mono font-semibold ${
                          syncedSelected.data.depletion_minutes != null && syncedSelected.data.depletion_minutes <= 180
                            ? "text-rose-300"
                            : "text-emerald-300"
                        }`}>
                          {syncedSelected.data.depletion_minutes != null
                            ? `${Math.floor(syncedSelected.data.depletion_minutes / 60)}h ${Math.round(syncedSelected.data.depletion_minutes % 60)}m`
                            : "Stable"}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-400">Suspected Leak</p>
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
                        Open 3D Tank Sim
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
                        : "APPROXIMATION (PERIMETER / TOUR)"}
                    </span>
                    <p className="font-semibold text-cyan-300">{syncedSelected.data.category}</p>
                    <p className="leading-relaxed">{syncedSelected.data.description}</p>
                    <p className="font-mono text-[11px] text-slate-400">Water Zone: {syncedSelected.data.waterZone}</p>
                    <button
                      onClick={() => zoomToFocus(syncedSelected.data.focusCenter)}
                      className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-500/15 py-1.5 font-medium text-cyan-100 hover:bg-cyan-500/25"
                    >
                      <ZoomIn className="h-3.5 w-3.5" />
                      Building-Level Zoom
                    </button>
                  </div>
                )}

                {syncedSelected.kind === "plant" && (
                  <div className="mt-3 space-y-2 text-xs text-slate-300">
                    <span className="inline-block rounded-full border border-purple-400/40 bg-purple-500/20 px-2.5 py-0.5 font-mono text-[10px] text-purple-200">
                      APPROXIMATE INFRASTRUCTURE HUB
                    </span>
                    <p>Campus filtration &amp; rainwater recovery hub feeding 4 pressurized SVCE distribution lines.</p>
                    <p className="font-mono text-cyan-300">
                      Active Outflow:{" "}
                      {effectiveTanks.reduce((acc, t) => acc + (t.supply_active ? t.inlet_rate_lpm : 0), 0).toFixed(0)} L/min (Simulated)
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
              <span className="font-semibold text-sky-200">Official SVCE Bengaluru 360° Campus Tour (EasyTourz)</span>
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
                      {modalTank.is_leaking ? `${modalTank.leakage_rate_lpm} L/m SUSPECTED` : "0.0 L/min"}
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
