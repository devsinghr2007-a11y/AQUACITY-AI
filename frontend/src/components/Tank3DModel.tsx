import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { WaterTank } from "../types/aquacity";
import { createWaterGaugeTexture } from "./campus3d/campusTextures";

interface Tank3DModelProps {
  tank: WaterTank;
  height?: number;
}

export const Tank3DModel: React.FC<Tank3DModelProps> = ({ tank, height = 380 }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const tankRef = useRef<WaterTank>(tank);
  tankRef.current = tank;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x050916);

    const width = container.clientWidth || 600;
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(5.4, 4.0, 5.8);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minDistance = 4;
    controls.maxDistance = 12;
    controls.target.set(0, 1.65, 0);

    // Lighting
    scene.add(new THREE.AmbientLight(0x94a3b8, 1.4));
    const keyLight = new THREE.DirectionalLight(0x38bdf8, 2.3);
    keyLight.position.set(6, 10, 5);
    scene.add(keyLight);
    const rimLight = new THREE.PointLight(0xa855f7, 2.0, 20);
    rimLight.position.set(-5, 4, -4);
    scene.add(rimLight);

    // Base grid & concrete campus pad
    const grid = new THREE.GridHelper(12, 16, 0x22d3ee, 0x0f172a);
    grid.position.y = -0.02;
    scene.add(grid);

    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(1.85, 2.0, 0.28, 36),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.7, roughness: 0.3 })
    );
    pedestal.position.y = 0.14;
    scene.add(pedestal);

    // 4 steel support legs raising tank above pad
    const legMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.85, roughness: 0.25 });
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2 + Math.PI / 4;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.6, 12), legMat);
      leg.position.set(Math.cos(ang) * 1.25, 0.55, Math.sin(ang) * 1.25);
      scene.add(leg);
    }

    // Transparent cutaway tank shell
    const tankBaseY = 0.82;
    const tankHeight = 3.0;
    const tankRadius = 1.42;
    const shell = new THREE.Mesh(
      new THREE.CylinderGeometry(tankRadius, tankRadius, tankHeight, 40, 1, true),
      new THREE.MeshPhysicalMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.18,
        roughness: 0.08,
        metalness: 0.1,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    shell.position.y = tankBaseY + tankHeight / 2;
    scene.add(shell);

    // Structural reinforcement rings
    [tankBaseY, tankBaseY + 1.0, tankBaseY + 2.0, tankBaseY + tankHeight].forEach((yPos) => {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(tankRadius + 0.03, 0.045, 12, 48),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, emissive: 0x0ea5e9, emissiveIntensity: 0.25, metalness: 0.8 })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = yPos;
      scene.add(ring);
    });

    // Vertical water-level graduation gauge strip
    const gaugeTex = createWaterGaugeTexture();
    const gauge = new THREE.Mesh(
      new THREE.PlaneGeometry(0.32, tankHeight * 0.86),
      new THREE.MeshBasicMaterial({ map: gaugeTex })
    );
    gauge.position.set(0, tankBaseY + tankHeight / 2, tankRadius + 0.06);
    scene.add(gauge);

    // Top cap + IoT ultrasonic level sensor dome
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(tankRadius * 0.94, tankRadius + 0.05, 0.18, 40),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.8, roughness: 0.25 })
    );
    cap.position.y = tankBaseY + tankHeight + 0.09;
    scene.add(cap);

    const sensorPod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.28, 0.22, 16),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, emissive: 0x0ea5e9, emissiveIntensity: 0.45 })
    );
    sensorPod.position.y = tankBaseY + tankHeight + 0.28;
    scene.add(sensorPod);

    // Dynamic Water Column
    const waterMat = new THREE.MeshPhysicalMaterial({
      color: 0x06b6d4,
      emissive: 0x0284c7,
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.78,
      roughness: 0.15,
    });
    const waterGeom = new THREE.CylinderGeometry(tankRadius - 0.07, tankRadius - 0.07, 1, 36);
    waterGeom.translate(0, 0.5, 0);
    const waterMesh = new THREE.Mesh(waterGeom, waterMat);
    waterMesh.position.y = tankBaseY + 0.02;
    scene.add(waterMesh);

    // Animated Water Surface Wave Disc
    const surfaceGeo = new THREE.CircleGeometry(tankRadius - 0.07, 36, 0, Math.PI * 2);
    surfaceGeo.rotateX(-Math.PI / 2);
    const surfaceMat = new THREE.MeshStandardMaterial({
      color: 0x67e8f9,
      emissive: 0x22d3ee,
      emissiveIntensity: 0.6,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
    });
    const surfaceMesh = new THREE.Mesh(surfaceGeo, surfaceMat);
    scene.add(surfaceMesh);

    // Inlet Pipe (top-left) + Motorized Valve Flange
    const pipeMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.8, roughness: 0.25 });
    const inletPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.8, 16), pipeMat);
    inletPipe.rotation.z = Math.PI / 2;
    inletPipe.position.set(-2.25, tankBaseY + tankHeight - 0.35, 0);
    scene.add(inletPipe);

    const inletValveMat = new THREE.MeshStandardMaterial({ color: 0x10b981, metalness: 0.5 });
    const inletValve = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.16, 16), inletValveMat);
    inletValve.rotation.z = Math.PI / 2;
    inletValve.position.set(-1.75, tankBaseY + tankHeight - 0.35, 0);
    scene.add(inletValve);

    // Outlet Pipe (bottom-right)
    const outletPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.8, 16), pipeMat);
    outletPipe.rotation.z = Math.PI / 2;
    outletPipe.position.set(2.25, tankBaseY + 0.28, 0);
    scene.add(outletPipe);

    // Flow particles (inlet, outlet, leakage, overflow)
    const inletDots: THREE.Mesh[] = [];
    const outletDots: THREE.Mesh[] = [];
    const leakDots: THREE.Mesh[] = [];
    const dotGeo = new THREE.SphereGeometry(0.08, 10, 10);

    for (let i = 0; i < 6; i++) {
      const inDot = new THREE.Mesh(dotGeo, new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
      scene.add(inDot);
      inletDots.push(inDot);

      const outDot = new THREE.Mesh(dotGeo, new THREE.MeshBasicMaterial({ color: 0x34d399 }));
      scene.add(outDot);
      outletDots.push(outDot);

      const leakDot = new THREE.Mesh(
        new THREE.SphereGeometry(0.06, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xf43f5e })
      );
      scene.add(leakDot);
      leakDots.push(leakDot);
    }

    let displayedRatio = Math.max(0.02, tankRef.current.fill_percentage / 100);
    let animId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      animId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();
      const current = tankRef.current;
      const targetRatio = Math.max(0.02, Math.min(1.0, current.fill_percentage / 100));
      displayedRatio += (targetRatio - displayedRatio) * 0.08;

      const waterH = displayedRatio * (tankHeight - 0.12);
      waterMesh.scale.y = waterH;
      surfaceMesh.position.y = tankBaseY + 0.02 + waterH + Math.sin(t * 3.5) * 0.025;
      surfaceMesh.rotation.z = Math.sin(t * 2.1) * 0.025;
      surfaceMesh.rotation.x = Math.cos(t * 2.4) * 0.025;

      inletValveMat.color.setHex(current.supply_active ? 0x10b981 : 0xf43f5e);

      // Dynamic water color based on health
      if (current.is_overflowing) {
        waterMat.color.setHex(0xa855f7);
        waterMat.emissive.setHex(0x9333ea);
      } else if (current.fill_percentage <= 20 || !current.supply_active) {
        waterMat.color.setHex(0xf43f5e);
        waterMat.emissive.setHex(0xe11d48);
      } else if (current.is_leaking) {
        waterMat.color.setHex(0xf59e0b);
        waterMat.emissive.setHex(0xd97706);
      } else {
        waterMat.color.setHex(0x06b6d4);
        waterMat.emissive.setHex(0x0284c7);
      }

      // Inlet flow animation
      inletDots.forEach((dot, idx) => {
        dot.visible = current.supply_active;
        const phase = (t * 1.4 + idx / inletDots.length) % 1;
        dot.position.set(-3.1 + phase * 1.75, tankBaseY + tankHeight - 0.35, 0);
      });

      // Outlet consumption animation
      outletDots.forEach((dot, idx) => {
        dot.visible = current.current_volume_liters > 10;
        const phase = (t * 1.2 + idx / outletDots.length) % 1;
        dot.position.set(1.4 + phase * 1.75, tankBaseY + 0.28, 0);
      });

      // Leakage spray animation
      leakDots.forEach((dot, idx) => {
        dot.visible = current.is_leaking || current.is_overflowing;
        const phase = (t * 2.0 + idx / leakDots.length) % 1;
        if (current.is_overflowing) {
          const angle = idx * ((Math.PI * 2) / leakDots.length) + t;
          dot.position.set(
            Math.cos(angle) * (tankRadius + phase * 0.45),
            tankBaseY + tankHeight - phase * 2.2,
            Math.sin(angle) * (tankRadius + phase * 0.45)
          );
        } else {
          dot.position.set(tankRadius + phase * 0.7, tankBaseY + 1.0 - phase * phase * 0.9, 0.25 * Math.sin(idx));
        }
      });

      controls.update();
      renderer.render(scene, camera);
    };

    animate();

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 600;
      camera.aspect = w / height;
      camera.updateProjectionMatrix();
      renderer.setSize(w, height);
    };
    window.addEventListener("resize", handleResize);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", handleResize);
      gaugeTex.dispose();
      controls.dispose();
      renderer.dispose();
    };
  }, [height, tank.id]);

  return <div ref={mountRef} className="w-full overflow-hidden rounded-2xl border border-cyan-500/20" style={{ height }} />;
};
