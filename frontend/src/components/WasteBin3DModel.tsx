import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { WasteBin } from "../types/aquacity";
import { createSolarPanelTexture } from "./campus3d/campusTextures";

interface WasteBin3DModelProps {
  bin: WasteBin;
  height?: number;
}

export const WasteBin3DModel: React.FC<WasteBin3DModelProps> = ({ bin, height = 340 }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const binRef = useRef<WasteBin>(bin);
  binRef.current = bin;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x050916);

    const width = container.clientWidth || 500;
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(4.3, 3.3, 4.6);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.target.set(0, 1.3, 0);

    scene.add(new THREE.AmbientLight(0x94a3b8, 1.4));
    const dir = new THREE.DirectionalLight(0x10b981, 2.2);
    dir.position.set(4, 8, 5);
    scene.add(dir);

    const grid = new THREE.GridHelper(10, 14, 0x10b981, 0x0f172a);
    scene.add(grid);

    // Concrete Campus Mounting Pad
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.25, 0.16, 8),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.75, roughness: 0.35 })
    );
    base.position.y = 0.08;
    scene.add(base);

    // Smart Bin Outer Transparent Shell (octagonal campus compactor pod)
    const binHeight = 2.6;
    const shell = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 0.94, binHeight, 8, 1, true),
      new THREE.MeshPhysicalMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0.22,
        roughness: 0.12,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    shell.position.y = binHeight / 2 + 0.16;
    scene.add(shell);

    // Structural metallic ribs on outer housing
    [0.2, 1.4, 2.7].forEach((ry) => {
      const hoop = new THREE.Mesh(
        new THREE.TorusGeometry(ry < 1 ? 0.98 : 1.1, 0.035, 8, 8),
        new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.8 })
      );
      hoop.rotation.x = Math.PI / 2;
      hoop.rotation.z = Math.PI / 8;
      hoop.position.y = ry;
      scene.add(hoop);
    });

    // Lid with Solar Compactor Panel + Ultrasonic Beacon
    const lidGroup = new THREE.Group();
    const lid = new THREE.Mesh(
      new THREE.CylinderGeometry(1.0, 1.15, 0.24, 8),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.75, roughness: 0.3 })
    );
    lidGroup.add(lid);

    const solarTex = createSolarPanelTexture();
    const solarTop = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.05, 0.85),
      new THREE.MeshStandardMaterial({ map: solarTex, roughness: 0.25, metalness: 0.45 })
    );
    solarTop.position.set(0, 0.14, 0);
    solarTop.rotation.x = 0.15;
    lidGroup.add(solarTop);

    const beaconMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 12), beaconMat);
    beacon.position.set(0, 0.32, 0.52);
    lidGroup.add(beacon);

    lidGroup.position.y = binHeight + 0.24;
    scene.add(lidGroup);

    const statusRingMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });
    const statusRing = new THREE.Mesh(new THREE.TorusGeometry(1.14, 0.045, 10, 32), statusRingMat);
    statusRing.rotation.x = Math.PI / 2;
    statusRing.position.y = binHeight + 0.14;
    scene.add(statusRing);

    // Dynamic waste fill volume
    const fillMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x059669,
      emissiveIntensity: 0.35,
      roughness: 0.6,
    });
    const fillGeo = new THREE.CylinderGeometry(0.98, 0.84, 1, 8);
    fillGeo.translate(0, 0.5, 0);
    const fillMesh = new THREE.Mesh(fillGeo, fillMat);
    fillMesh.position.y = 0.18;
    scene.add(fillMesh);

    let displayedRatio = Math.max(0.02, binRef.current.fill_percentage / 100);
    let animId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      animId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();
      const b = binRef.current;
      const target = Math.max(0.02, Math.min(1.02, b.fill_percentage / 100));
      displayedRatio += (target - displayedRatio) * 0.08;
      fillMesh.scale.y = displayedRatio * (binHeight - 0.14);

      if (b.is_overflowing || b.fill_percentage >= 95) {
        fillMat.color.setHex(0xf43f5e);
        fillMat.emissive.setHex(0xe11d48);
        const pulse = Math.sin(t * 8) > 0 ? 0xf43f5e : 0xfb7185;
        statusRingMat.color.setHex(pulse);
        beaconMat.color.setHex(pulse);
        lidGroup.position.y = binHeight + 0.28 + Math.abs(Math.sin(t * 4)) * 0.09;
      } else if (b.fill_percentage >= 75) {
        fillMat.color.setHex(0xf59e0b);
        fillMat.emissive.setHex(0xd97706);
        statusRingMat.color.setHex(0xf59e0b);
        beaconMat.color.setHex(0xf59e0b);
        lidGroup.position.y = binHeight + 0.24;
      } else {
        fillMat.color.setHex(0x10b981);
        fillMat.emissive.setHex(0x059669);
        statusRingMat.color.setHex(0x10b981);
        beaconMat.color.setHex(0x10b981);
        lidGroup.position.y = binHeight + 0.24;
      }

      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 500;
      camera.aspect = w / height;
      camera.updateProjectionMatrix();
      renderer.setSize(w, height);
    };
    window.addEventListener("resize", handleResize);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", handleResize);
      solarTex.dispose();
      controls.dispose();
      renderer.dispose();
    };
  }, [height, bin.id]);

  return <div ref={mountRef} className="w-full overflow-hidden rounded-2xl border border-emerald-500/20" style={{ height }} />;
};
