import * as THREE from "three";
import type { WasteBin, WaterTank } from "../../types/aquacity";
import {
  createClockTexture,
  createSolarPanelTexture,
  createTiledCladdingTexture,
  createWaterGaugeTexture,
} from "./campusTextures";

export interface TankVisualHandle {
  water: THREE.Mesh;
  surface: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  ring: THREE.Mesh;
  leakParticles: THREE.Mesh[];
  baseY: number;
  maxWaterH: number;
  radius: number;
}

export interface BinVisualHandle {
  fillMesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  beacon: THREE.Mesh;
  lid: THREE.Mesh;
  maxFillH: number;
  baseLidY: number;
}

export interface PipeParticle {
  mesh: THREE.Mesh;
  points: THREE.Vector3[];
  tankId: string;
  offset: number;
}

export interface CampusBuildResult {
  clickableMeshes: THREE.Object3D[];
  tankVisuals: Record<string, TankVisualHandle>;
  binVisuals: Record<string, BinVisualHandle>;
  pipelineGroup: THREE.Group;
  pipeParticles: PipeParticle[];
  truckGroup: THREE.Group;
  trucks: Array<{ mesh: THREE.Group; speed: number; phase: number }>;
  sunLight: THREE.DirectionalLight;
  ambientLight: THREE.AmbientLight;
  groundMesh: THREE.Mesh;
  gridHelper: THREE.GridHelper;
  disposables: Array<{ dispose: () => void }>;
}

const TANK_CAMPUS_COORDS: Record<string, { x: number; y: number; z: number; scale: number; label: string }> = {
  "TANK-01": { x: -11.5, y: 4.9, z: -14.0, scale: 0.92, label: "Left Wing Rooftop Tank" },
  "TANK-02": { x: 10.8, y: 4.2, z: -3.2, scale: 0.95, label: "Pyramid Terrace Tank" },
  "TANK-03": { x: 25.5, y: 0.0, z: 11.5, scale: 1.05, label: "East Solar Rainwater Tank" },
  "TANK-04": { x: -22.5, y: 0.0, z: 6.0, scale: 1.05, label: "South Courtyard Booster Tank" },
};

const BIN_CAMPUS_COORDS: Record<string, { x: number; y: number; z: number }> = {
  "BIN-01": { x: 0.2, y: 0, z: 4.2 },
  "BIN-02": { x: -13.0, y: 0, z: -9.5 },
  "BIN-03": { x: -12.0, y: 0, z: 9.8 },
  "BIN-04": { x: 18.5, y: 0, z: 15.2 },
  "BIN-05": { x: -4.2, y: 0, z: -4.5 },
  "BIN-06": { x: -24.5, y: 0, z: -2.0 },
};

function makeBox(
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  shadow = true
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = shadow;
  mesh.receiveShadow = shadow;
  return mesh;
}

function addPalmTree(parent: THREE.Group, x: number, z: number, height = 5.4, leanX = 0.2): void {
  const grp = new THREE.Group();
  grp.position.set(x, 0, z);

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7c5c44, roughness: 0.9 });
  const segments = 5;
  const segH = height / segments;
  for (let i = 0; i < segments; i++) {
    const rBot = 0.22 - i * 0.024;
    const rTop = 0.2 - i * 0.024;
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, segH + 0.05, 8), trunkMat);
    seg.position.set((i / segments) * leanX, i * segH + segH / 2, 0);
    seg.rotation.z = -leanX * 0.06;
    seg.castShadow = true;
    grp.add(seg);
  }

  const crownMat = new THREE.MeshStandardMaterial({
    color: 0x3f8f29,
    roughness: 0.7,
    side: THREE.DoubleSide,
  });
  const topX = leanX;
  const topY = height;
  const frondCount = 9;
  for (let i = 0; i < frondCount; i++) {
    const angle = (i / frondCount) * Math.PI * 2;
    const frondPivot = new THREE.Group();
    frondPivot.position.set(topX, topY, 0);
    frondPivot.rotation.y = angle;

    const blade = new THREE.Mesh(new THREE.ConeGeometry(0.45, 2.3, 5), crownMat);
    blade.rotation.z = -Math.PI / 2.6;
    blade.position.set(1.0, -0.15, 0);
    blade.scale.set(0.35, 1.0, 1.15);
    blade.castShadow = true;
    frondPivot.add(blade);
    grp.add(frondPivot);
  }

  parent.add(grp);
}

function addShadeTree(parent: THREE.Group, x: number, z: number, scale = 1.0): void {
  const grp = new THREE.Group();
  grp.position.set(x, 0, z);

  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22 * scale, 0.34 * scale, 1.8 * scale, 8),
    new THREE.MeshStandardMaterial({ color: 0x6b4f3a, roughness: 0.9 })
  );
  trunk.position.y = 0.9 * scale;
  trunk.castShadow = true;
  grp.add(trunk);

  const foliageColors = [0x4ade80, 0x22c55e, 0x16a34a];
  const offsets: Array<[number, number, number, number]> = [
    [0, 2.7, 0, 1.55],
    [-0.9, 2.2, 0.6, 1.15],
    [0.85, 2.3, -0.5, 1.2],
    [0.3, 2.9, 0.75, 1.05],
  ];
  offsets.forEach(([ox, oy, oz, r], idx) => {
    const blob = new THREE.Mesh(
      new THREE.DodecahedronGeometry(r * scale, 1),
      new THREE.MeshStandardMaterial({
        color: foliageColors[idx % foliageColors.length],
        roughness: 0.8,
      })
    );
    blob.position.set(ox * scale, oy * scale, oz * scale);
    blob.castShadow = true;
    blob.receiveShadow = true;
    grp.add(blob);
  });

  parent.add(grp);
}

function addSolarArrayRow(
  parent: THREE.Group,
  solarTex: THREE.CanvasTexture,
  x: number,
  y: number,
  z: number,
  length: number,
  width: number,
  tiltX = 0.32
): void {
  const panelMat = new THREE.MeshStandardMaterial({
    map: solarTex,
    roughness: 0.25,
    metalness: 0.45,
  });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.6, roughness: 0.3 });

  const panelGroup = new THREE.Group();
  panelGroup.position.set(x, y, z);

  const standLeft = makeBox(0.14, 0.45, width * 0.6, frameMat, -length * 0.35, 0.2, 0, false);
  const standRight = makeBox(0.14, 0.45, width * 0.6, frameMat, length * 0.35, 0.2, 0, false);
  panelGroup.add(standLeft, standRight);

  const panel = new THREE.Mesh(new THREE.BoxGeometry(length, 0.08, width), panelMat);
  panel.position.y = 0.44;
  panel.rotation.x = tiltX;
  panel.castShadow = true;
  panelGroup.add(panel);

  parent.add(panelGroup);
}

function addCurvedMintRoof(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  length: number,
  radius: number
): void {
  const archGeo = new THREE.CylinderGeometry(radius, radius, length, 24, 1, false, 0, Math.PI);
  archGeo.rotateZ(Math.PI / 2);
  archGeo.rotateX(-Math.PI / 2);
  const archMat = new THREE.MeshStandardMaterial({
    color: 0x7be0c3,
    roughness: 0.45,
    metalness: 0.15,
    side: THREE.DoubleSide,
  });
  const arch = new THREE.Mesh(archGeo, archMat);
  arch.position.set(x, y, z);
  arch.scale.set(1, 0.45, 1);
  arch.castShadow = true;
  arch.receiveShadow = true;
  parent.add(arch);
}

function addRooftopSintexTank(parent: THREE.Group, x: number, y: number, z: number, colorHex: number): void {
  const tank = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.42, 0.95, 16),
    new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.5, metalness: 0.15 })
  );
  tank.position.set(x, y + 0.48, z);
  tank.castShadow = true;
  parent.add(tank);
}

/**
 * Builds the complete 3D Campus matching the aerial photograph, integrated with
 * interactive water tanks, pressurized pipelines, smart waste pods, and EV trucks.
 */
export function buildCampusDigitalTwinScene(
  scene: THREE.Scene,
  tanks: WaterTank[],
  bins: WasteBin[]
): CampusBuildResult {
  const disposables: Array<{ dispose: () => void }> = [];
  const clickableMeshes: THREE.Object3D[] = [];

  // Textures
  const clockTex = createClockTexture();
  const solarTex = createSolarPanelTexture();
  const pyramidLowerTex = createTiledCladdingTexture("#e2e8f0", "#94a3b8", 10, 5);
  const pyramidUpperTex = createTiledCladdingTexture("#0369a1", "#0c4a6e", 8, 5);
  const hallRoofTex = createTiledCladdingTexture("#cbd5e1", "#64748b", 12, 10);
  const gaugeTex = createWaterGaugeTexture();
  disposables.push(clockTex, solarTex, pyramidLowerTex, pyramidUpperTex, hallRoofTex, gaugeTex);

  // Lighting
  const ambientLight = new THREE.AmbientLight(0xffffff, 1.35);
  scene.add(ambientLight);

  const sunLight = new THREE.DirectionalLight(0xfffbeb, 2.2);
  sunLight.position.set(-22, 38, 24);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.width = 2048;
  sunLight.shadow.mapSize.height = 2048;
  sunLight.shadow.camera.near = 5;
  sunLight.shadow.camera.far = 110;
  sunLight.shadow.camera.left = -40;
  sunLight.shadow.camera.right = 40;
  sunLight.shadow.camera.top = 35;
  sunLight.shadow.camera.bottom = -35;
  scene.add(sunLight);

  const fillLight = new THREE.DirectionalLight(0x93c5fd, 0.75);
  fillLight.position.set(28, 18, -24);
  scene.add(fillLight);

  // Campus Ground & Lawn
  const groundMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(120, 120),
    new THREE.MeshStandardMaterial({ color: 0x5c913b, roughness: 0.92, metalness: 0.05 })
  );
  groundMesh.rotation.x = -Math.PI / 2;
  groundMesh.position.y = -0.05;
  groundMesh.receiveShadow = true;
  scene.add(groundMesh);

  const gridHelper = new THREE.GridHelper(84, 42, 0x0ea5e9, 0x1e293b);
  gridHelper.position.y = -0.02;
  gridHelper.visible = false; // toggled in Night Telemetry mode
  scene.add(gridHelper);

  const campusGroup = new THREE.Group();
  scene.add(campusGroup);

  // Paved Courtyard Plaza (sandstone pavers between amphitheater and pyramid)
  const plazaMat = new THREE.MeshStandardMaterial({ color: 0xd8c7b2, roughness: 0.88 });
  const mainPlaza = makeBox(32, 0.12, 24, plazaMat, -9, 0.02, 2.5, false);
  campusGroup.add(mainPlaza);

  // Green central courtyard lawn strip in front of left wing & amphitheater palm row
  const lawnMat = new THREE.MeshStandardMaterial({ color: 0x65a30d, roughness: 0.9 });
  const centerLawn = makeBox(12, 0.16, 13, lawnMat, -10.5, 0.05, -2.5, false);
  campusGroup.add(centerLawn);
  const frontLawn = makeBox(14, 0.16, 6, lawnMat, -3, 0.05, 12.5, false);
  campusGroup.add(frontLawn);

  // Perimeter Campus Service Road Loop (EV trucks follow this rectangle)
  const roadMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 });
  const roadStripeMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.55 });
  const addRoadSegment = (x: number, z: number, w: number, d: number, horiz: boolean) => {
    const r = makeBox(w, 0.08, d, roadMat, x, 0.01, z, false);
    campusGroup.add(r);
    const s = new THREE.Mesh(
      new THREE.BoxGeometry(horiz ? w - 1.5 : 0.16, 0.09, horiz ? 0.16 : d - 1.5),
      roadStripeMat
    );
    s.position.set(x, 0.02, z);
    campusGroup.add(s);
  };
  addRoadSegment(1, -22, 62, 2.8, true); // North service road
  addRoadSegment(1, 19, 62, 2.8, true); // South avenue
  addRoadSegment(-29, -1.5, 2.8, 43.8, false); // West road
  addRoadSegment(31, -1.5, 2.8, 43.8, false); // East road

  // =========================================================================
  // 1. SEMI-CIRCULAR STEPPED AMPHITHEATER (Front-Left Courtyard)
  // =========================================================================
  const amphiGroup = new THREE.Group();
  amphiGroup.position.set(-20.5, 0.04, 3.0);
  const concreteStepMat = new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.82 });
  const turfStepMat = new THREE.MeshStandardMaterial({ color: 0x65a30d, roughness: 0.88 });

  // Sunken semi-circular stage
  const stage = new THREE.Mesh(
    new THREE.CylinderGeometry(3.2, 3.2, 0.12, 32, 1, false, -Math.PI * 0.48, Math.PI * 0.96),
    concreteStepMat
  );
  stage.receiveShadow = true;
  amphiGroup.add(stage);

  // 10 concentric stepped seating tiers radiating outward toward +X
  const tierCount = 10;
  for (let i = 0; i < tierCount; i++) {
    const rIn = 3.2 + i * 0.85;
    const rOut = rIn + 0.82;
    const stepY = 0.12 + i * 0.14;
    const shape = new THREE.Shape();
    const aStart = -Math.PI * 0.45;
    const aEnd = Math.PI * 0.45;
    shape.absarc(0, 0, rOut, aStart, aEnd, false);
    shape.absarc(0, 0, rIn, aEnd, aStart, true);
    shape.closePath();

    const extrudeGeo = new THREE.ExtrudeGeometry(shape, { depth: stepY, bevelEnabled: false, curveSegments: 28 });
    extrudeGeo.rotateX(Math.PI / 2);
    const tierMesh = new THREE.Mesh(extrudeGeo, i % 2 === 0 ? turfStepMat : concreteStepMat);
    tierMesh.position.y = stepY;
    tierMesh.receiveShadow = true;
    tierMesh.castShadow = true;
    amphiGroup.add(tierMesh);
  }
  campusGroup.add(amphiGroup);

  // =========================================================================
  // 2. SIGNATURE PYRAMID CLOCK-TOWER BUILDING (Center-Right)
  // =========================================================================
  const pyramidBuilding = new THREE.Group();
  pyramidBuilding.position.set(6.5, 0, 0);
  pyramidBuilding.userData = { kind: "pyramid" };

  const facadeBlueMat = new THREE.MeshStandardMaterial({ color: 0x7dc4ee, roughness: 0.65 });
  const facadeTrimMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.55 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.5 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.15, metalness: 0.8 });
  const canopyRedMat = new THREE.MeshStandardMaterial({ color: 0x9f3a38, roughness: 0.65 });

  // Main blue cube core
  const coreBlock = makeBox(9.2, 5.2, 9.2, facadeBlueMat, 0, 2.6, 0);
  coreBlock.userData = { kind: "pyramid" };
  pyramidBuilding.add(coreBlock);
  clickableMeshes.push(coreBlock);

  // Front Portico facing -X (toward courtyard/amphitheater)
  const leftPilaster = makeBox(1.3, 5.7, 1.3, facadeBlueMat, -4.7, 2.85, -3.5);
  const rightPilaster = makeBox(1.3, 5.7, 1.3, facadeBlueMat, -4.7, 2.85, 3.5);
  const centerClockWall = makeBox(0.9, 6.2, 5.6, facadeBlueMat, -4.55, 3.1, 0);
  const porticoGlass = makeBox(0.35, 3.4, 4.8, glassMat, -4.45, 1.7, 0);
  const porticoCanopy = makeBox(1.6, 0.25, 5.4, canopyRedMat, -5.2, 2.2, 0);
  const topCornice = makeBox(1.2, 0.35, 6.1, facadeTrimMat, -4.65, 6.15, 0);
  const sideCorniceL = makeBox(1.5, 0.35, 1.7, facadeTrimMat, -4.7, 5.7, -3.5);
  const sideCorniceR = makeBox(1.5, 0.35, 1.7, facadeTrimMat, -4.7, 5.7, 3.5);
  pyramidBuilding.add(
    leftPilaster,
    rightPilaster,
    centerClockWall,
    porticoGlass,
    porticoCanopy,
    topCornice,
    sideCorniceL,
    sideCorniceR
  );

  // Circular Campus Clock mounted on the -X front portico
  const clockMesh = new THREE.Mesh(
    new THREE.CircleGeometry(0.88, 32),
    new THREE.MeshBasicMaterial({ map: clockTex })
  );
  clockMesh.rotation.y = -Math.PI / 2;
  clockMesh.position.set(-5.03, 4.15, 0);
  pyramidBuilding.add(clockMesh);

  // White clerestory drum beneath pyramid
  const drum = makeBox(7.8, 1.1, 7.8, whiteMat, 0, 5.75, 0);
  pyramidBuilding.add(drum);

  // Two-tone 4-sided Pyramid Roof (lower white/grey grid + upper deep teal-blue apex)
  const pyrLower = new THREE.Mesh(
    new THREE.CylinderGeometry(3.25, 6.15, 2.35, 4),
    new THREE.MeshStandardMaterial({ map: pyramidLowerTex, roughness: 0.45, metalness: 0.15 })
  );
  pyrLower.rotation.y = Math.PI / 4;
  pyrLower.position.set(0, 7.45, 0);
  pyrLower.castShadow = true;
  pyrLower.userData = { kind: "pyramid" };
  pyramidBuilding.add(pyrLower);
  clickableMeshes.push(pyrLower);

  const pyrUpper = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 3.25, 3.2, 4),
    new THREE.MeshStandardMaterial({ map: pyramidUpperTex, roughness: 0.25, metalness: 0.45 })
  );
  pyrUpper.rotation.y = Math.PI / 4;
  pyrUpper.position.set(0, 10.22, 0);
  pyrUpper.castShadow = true;
  pyrUpper.userData = { kind: "pyramid" };
  pyramidBuilding.add(pyrUpper);
  clickableMeshes.push(pyrUpper);

  campusGroup.add(pyramidBuilding);

  // =========================================================================
  // 3. LEFT 2-STORY ACADEMIC WING WITH ROOFTOP SOLAR PANELS
  // =========================================================================
  const leftWing = new THREE.Group();
  leftWing.position.set(-12.5, 0, -14.0);
  leftWing.add(makeBox(27, 4.8, 5.2, facadeBlueMat, 0, 2.4, 0));
  // Corridor balconies & white colonnade pillars along front (+Z)
  leftWing.add(makeBox(27, 0.25, 1.2, whiteMat, 0, 2.4, 2.8));
  leftWing.add(makeBox(27, 0.35, 1.4, facadeTrimMat, 0, 4.75, 2.8));
  for (let px = -12; px <= 12; px += 3) {
    leftWing.add(makeBox(0.32, 4.8, 0.32, whiteMat, px, 2.4, 3.2));
  }
  // Recessed dark window bays
  leftWing.add(makeBox(25.6, 1.3, 0.2, glassMat, 0, 1.3, 2.55, false));
  leftWing.add(makeBox(25.6, 1.3, 0.2, glassMat, 0, 3.6, 2.55, false));

  // Solar panel arrays on Left Wing roof (leaving space at X = 1.0 for TANK-01)
  addSolarArrayRow(leftWing, solarTex, -7.2, 4.85, -0.5, 11.5, 2.4, 0.28);
  addSolarArrayRow(leftWing, solarTex, 7.6, 4.85, -0.5, 9.2, 2.4, 0.28);
  campusGroup.add(leftWing);

  // =========================================================================
  // 4. CENTER-REAR & RIGHT-REAR ACADEMIC COMPLEX (Green Barrel Roof + Hall)
  // =========================================================================
  // Center-Rear building behind left wing & pyramid
  campusGroup.add(makeBox(15, 4.0, 5.5, whiteMat, 4.5, 2.0, -17.5));
  addCurvedMintRoof(campusGroup, 4.5, 4.0, -17.5, 12.5, 2.3);
  addSolarArrayRow(campusGroup, solarTex, 4.5, 4.05, -14.2, 11.5, 1.8, 0.26);
  // Rooftop Sintex-style auxiliary black water tanks visible in the photo
  addRooftopSintexTank(campusGroup, 1.5, 4.0, -19.2, 0x1e293b);
  addRooftopSintexTank(campusGroup, 2.6, 4.0, -19.2, 0x1e293b);

  // Right-Rear gridded flat hall behind pyramid
  const rearHallRoofMat = new THREE.MeshStandardMaterial({ map: hallRoofTex, roughness: 0.65 });
  campusGroup.add(makeBox(13.5, 3.8, 11.5, whiteMat, 18.0, 1.9, -5.0));
  campusGroup.add(makeBox(13.6, 0.22, 11.6, rearHallRoofMat, 18.0, 3.9, -5.0, false));
  // Yellow rooftop tank on rear-right hall corner (from the photo!)
  addRooftopSintexTank(campusGroup, 13.8, 4.0, -9.2, 0xeab308);

  // =========================================================================
  // 5. RIGHT SOLAR WING & HVAC TERRACE
  // =========================================================================
  // Terrace beside pyramid with neatly arranged beige AC condenser units
  campusGroup.add(makeBox(7.2, 3.2, 5.2, whiteMat, 14.5, 1.6, 3.8));
  const hvacMat = new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.6 });
  for (let i = 0; i < 6; i++) {
    campusGroup.add(makeBox(0.75, 0.85, 0.55, hvacMat, 11.8 + i * 1.0, 3.65, 2.6));
    if (i < 4) {
      campusGroup.add(makeBox(0.75, 0.85, 0.55, hvacMat, 12.3 + i * 1.0, 3.65, 4.6));
    }
  }

  // Right Solar Wing extending toward +X
  const rightWing = new THREE.Group();
  rightWing.position.set(19.5, 0, 10.5);
  rightWing.add(makeBox(17.5, 4.0, 5.8, facadeBlueMat, 0, 2.0, 0));
  rightWing.add(makeBox(17.7, 0.35, 6.2, facadeTrimMat, 0, 4.15, 0));
  addSolarArrayRow(rightWing, solarTex, -0.5, 4.3, -1.3, 15.0, 1.8, 0.32);
  addSolarArrayRow(rightWing, solarTex, -0.5, 4.3, 1.3, 15.0, 1.8, 0.32);
  campusGroup.add(rightWing);

  // Secondary curved mint-green barrel roof behind right solar wing
  campusGroup.add(makeBox(9.5, 3.4, 4.4, whiteMat, 22.8, 1.7, 4.2));
  addCurvedMintRoof(campusGroup, 22.8, 3.4, 4.2, 9.0, 2.0);

  // =========================================================================
  // 6. PALM TREES & SHADE CANOPY TREES (Matching the Photo)
  // =========================================================================
  // Row of tall palms along the amphitheater-to-plaza edge
  [
    [-8.5, -1.2, 5.6],
    [-8.2, 1.4, 5.8],
    [-7.8, 4.0, 5.4],
    [-7.4, 6.6, 5.5],
  ].forEach(([px, pz, h]) => addPalmTree(campusGroup, px, pz, h, -0.25));

  // Palms flanking the Pyramid entrance
  addPalmTree(campusGroup, 0.4, 5.5, 5.5, 0.15);
  addPalmTree(campusGroup, 1.4, 7.2, 5.1, -0.15);

  // Palms along the Left Wing corridor
  [-21, -16, -11, -6, -1].forEach((px, idx) => {
    addPalmTree(campusGroup, px, -10.2, 4.9 + (idx % 2) * 0.5, 0.15);
  });

  // Palms in front courtyard & right promenade
  addPalmTree(campusGroup, -4.5, 11.5, 4.8, 0.2);
  addPalmTree(campusGroup, 1.0, 12.2, 4.9, -0.2);
  addPalmTree(campusGroup, 8.5, 11.2, 5.0, 0.2);
  addPalmTree(campusGroup, 12.2, 12.4, 4.6, -0.15);

  // Dense lush leafy shade trees in front-left corner (just like the photo!)
  [
    [-25.5, 11.5, 1.25],
    [-23.5, 14.5, 1.35],
    [-20.0, 15.8, 1.2],
    [-16.8, 14.8, 1.15],
    [-26.2, 7.5, 1.1],
    [-25.5, -8.0, 1.1],
    [25.5, -10.0, 1.05],
    [13.0, -18.5, 1.15],
  ].forEach(([tx, tz, sc]) => addShadeTree(campusGroup, tx, tz, sc));

  // =========================================================================
  // 7. CENTRAL CAMPUS WATER FILTRATION & RAINWATER RECOVERY HUB
  // =========================================================================
  const plantGroup = new THREE.Group();
  plantGroup.position.set(1.5, 0, -24.8);
  plantGroup.userData = { kind: "plant" };

  const plantPad = makeBox(8.2, 0.35, 5.2, new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.6 }), 0, 0.175, 0);
  plantPad.userData = { kind: "plant" };
  plantGroup.add(plantPad);
  clickableMeshes.push(plantPad);

  [-2.2, 0].forEach((bx) => {
    const basin = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.1, 0.95, 24),
      new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0369a1, emissiveIntensity: 0.4, metalness: 0.35 })
    );
    basin.position.set(bx, 0.72, -0.4);
    basin.castShadow = true;
    basin.userData = { kind: "plant" };
    plantGroup.add(basin);
    clickableMeshes.push(basin);
  });

  const filterHouse = makeBox(2.4, 2.4, 2.4, new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6 }), 2.2, 1.4, 0.2);
  filterHouse.userData = { kind: "plant" };
  plantGroup.add(filterHouse);
  clickableMeshes.push(filterHouse);

  const plantBeacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 16, 16),
    new THREE.MeshBasicMaterial({ color: 0x22d3ee })
  );
  plantBeacon.position.set(2.2, 2.95, 0.2);
  plantGroup.add(plantBeacon);
  scene.add(plantGroup);

  // =========================================================================
  // 8. INTERACTIVE CAMPUS WATER TANKS & PRESSURIZED PIPELINE NETWORK
  // =========================================================================
  const tankVisuals: Record<string, TankVisualHandle> = {};
  const pipelineGroup = new THREE.Group();
  const pipeParticles: PipeParticle[] = [];
  const pipeMat = new THREE.MeshStandardMaterial({
    color: 0x0284c7,
    emissive: 0x0369a1,
    emissiveIntensity: 0.3,
    metalness: 0.7,
    roughness: 0.25,
  });

  tanks.forEach((tank) => {
    const slot = TANK_CAMPUS_COORDS[tank.id] ?? { x: tank.x, y: 0, z: tank.z, scale: 1.0, label: tank.zone };
    const s = slot.scale;
    const grp = new THREE.Group();
    grp.position.set(slot.x, slot.y, slot.z);

    // Steel cradle / elevated pedestal
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(1.95 * s, 2.1 * s, 0.32, 28),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8, roughness: 0.3 })
    );
    pad.position.y = 0.16;
    pad.castShadow = true;
    pad.userData = { kind: "tank", id: tank.id };
    grp.add(pad);

    // 4 steel support legs raising tank slightly for valve clearance
    const legMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.85, roughness: 0.25 });
    for (let li = 0; li < 4; li++) {
      const ang = (li * Math.PI) / 2 + Math.PI / 4;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.11 * s, 0.13 * s, 0.65, 10), legMat);
      leg.position.set(Math.cos(ang) * 1.4 * s, 0.55, Math.sin(ang) * 1.4 * s);
      grp.add(leg);
    }

    const tankBaseY = 0.85;
    const tankH = 3.5 * s;
    const tankR = 1.55 * s;

    // Transparent cutaway acrylic tank shell
    const shell = new THREE.Mesh(
      new THREE.CylinderGeometry(tankR, tankR, tankH, 32, 1, true),
      new THREE.MeshPhysicalMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.24,
        roughness: 0.1,
        metalness: 0.1,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    shell.position.y = tankBaseY + tankH / 2;
    shell.userData = { kind: "tank", id: tank.id };
    grp.add(shell);

    // Structural reinforcement rings + top dome cap
    [tankBaseY, tankBaseY + tankH * 0.5, tankBaseY + tankH].forEach((ry) => {
      const hoop = new THREE.Mesh(
        new THREE.TorusGeometry(tankR + 0.04, 0.055, 10, 36),
        new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.8, roughness: 0.25 })
      );
      hoop.rotation.x = Math.PI / 2;
      hoop.position.y = ry;
      grp.add(hoop);
    });

    const topCap = new THREE.Mesh(
      new THREE.CylinderGeometry(tankR * 0.92, tankR + 0.06, 0.26, 32),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.75, roughness: 0.3 })
    );
    topCap.position.y = tankBaseY + tankH + 0.13;
    topCap.castShadow = true;
    topCap.userData = { kind: "tank", id: tank.id };
    grp.add(topCap);

    // Vertical water level gauge strip on front
    const gauge = new THREE.Mesh(
      new THREE.PlaneGeometry(0.32 * s, tankH * 0.88),
      new THREE.MeshBasicMaterial({ map: gaugeTex })
    );
    gauge.position.set(0, tankBaseY + tankH / 2, tankR + 0.06);
    grp.add(gauge);

    // Dynamic Water Column
    const maxWaterH = tankH - 0.12;
    const waterGeo = new THREE.CylinderGeometry(tankR - 0.09, tankR - 0.09, 1, 28);
    waterGeo.translate(0, 0.5, 0);
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x0284c7,
      emissiveIntensity: 0.42,
      transparent: true,
      opacity: 0.86,
    });
    const water = new THREE.Mesh(waterGeo, waterMat);
    water.position.y = tankBaseY + 0.04;
    water.scale.y = Math.max(0.15, (tank.fill_percentage / 100) * maxWaterH);
    water.userData = { kind: "tank", id: tank.id };
    grp.add(water);

    const surfaceGeo = new THREE.CircleGeometry(tankR - 0.09, 28);
    surfaceGeo.rotateX(-Math.PI / 2);
    const surface = new THREE.Mesh(
      surfaceGeo,
      new THREE.MeshStandardMaterial({
        color: 0x67e8f9,
        emissive: 0x22d3ee,
        emissiveIntensity: 0.55,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
      })
    );
    surface.position.y = tankBaseY + 0.04 + water.scale.y;
    grp.add(surface);

    // Glowing telemetry halo ring on base
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(2.15 * s, 0.08, 10, 36),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.34;
    grp.add(ring);

    // Leak / Overflow particle droplets
    const leakParticles: THREE.Mesh[] = [];
    for (let i = 0; i < 6; i++) {
      const drop = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xf43f5e })
      );
      drop.visible = false;
      grp.add(drop);
      leakParticles.push(drop);
    }

    clickableMeshes.push(pad, shell, water, topCap);
    scene.add(grp);
    tankVisuals[tank.id] = {
      water,
      surface,
      mat: waterMat,
      ring,
      leakParticles,
      baseY: tankBaseY + 0.04,
      maxWaterH,
      radius: tankR,
    };

    // Orthogonal pipeline path from Water Filtration Hub (1.5, 0.45, -24.8) to this tank
    const start = new THREE.Vector3(1.5, 0.45, -24.8);
    const mid1 = new THREE.Vector3(slot.x, 0.45, -24.8);
    const mid2 = new THREE.Vector3(slot.x, 0.45, slot.z);
    const end = new THREE.Vector3(slot.x, slot.y + 0.6, slot.z);
    const waypoints = [start, mid1, mid2];
    if (slot.y > 0.2) waypoints.push(end);

    for (let wi = 0; wi < waypoints.length - 1; wi++) {
      const a = waypoints[wi];
      const b = waypoints[wi + 1];
      const len = a.distanceTo(b);
      if (len < 0.05) continue;
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, len, 10), pipeMat);
      pipe.position.copy(a).lerp(b, 0.5);
      pipe.lookAt(b);
      pipe.rotateX(Math.PI / 2);
      pipelineGroup.add(pipe);
    }

    for (let p = 0; p < 5; p++) {
      const dot = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 10, 10),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
      );
      pipelineGroup.add(dot);
      pipeParticles.push({ mesh: dot, points: waypoints, tankId: tank.id, offset: p / 5 });
    }
  });
  scene.add(pipelineGroup);

  // =========================================================================
  // 9. SMART WASTE MANAGEMENT YARD, PODS (BIN-01..BIN-06) & EV FLEET
  // =========================================================================
  // Material Recovery & Composting Station (East Service Bay)
  const mrfGroup = new THREE.Group();
  mrfGroup.position.set(27.0, 0, -14.5);
  mrfGroup.add(makeBox(5.5, 0.25, 6.2, new THREE.MeshStandardMaterial({ color: 0x1e293b }), 0, 0.12, 0));
  const bayColors = [0x10b981, 0x38bdf8, 0xf59e0b];
  bayColors.forEach((col, bi) => {
    mrfGroup.add(
      makeBox(1.5, 1.8, 3.6, new THREE.MeshStandardMaterial({ color: col, roughness: 0.5 }), -1.7 + bi * 1.7, 1.0, 0)
    );
  });
  mrfGroup.add(makeBox(5.8, 0.18, 4.4, new THREE.MeshStandardMaterial({ color: 0x065f46 }), 0, 2.35, 0));
  scene.add(mrfGroup);

  // 6 Interactive Smart Waste Bins placed across the campus
  const binVisuals: Record<string, BinVisualHandle> = {};
  bins.forEach((bin) => {
    const pos = BIN_CAMPUS_COORDS[bin.id] ?? { x: bin.x, y: 0, z: bin.z };
    const grp = new THREE.Group();
    grp.position.set(pos.x, pos.y, pos.z);

    // Concrete mounting pad
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(1.05, 1.15, 0.16, 8),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7 })
    );
    pad.position.y = 0.08;
    pad.userData = { kind: "bin", id: bin.id };
    grp.add(pad);

    // Outer translucent octagonal smart container housing
    const binH = 2.0;
    const outerShell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.84, 0.74, binH, 8, 1, true),
      new THREE.MeshPhysicalMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    outerShell.position.y = 0.16 + binH / 2;
    outerShell.userData = { kind: "bin", id: bin.id };
    grp.add(outerShell);

    // Dynamic fill core
    const maxFillH = binH - 0.14;
    const fillGeo = new THREE.CylinderGeometry(0.74, 0.65, 1, 8);
    fillGeo.translate(0, 0.5, 0);
    const fillMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x059669,
      emissiveIntensity: 0.4,
      roughness: 0.55,
    });
    const fillMesh = new THREE.Mesh(fillGeo, fillMat);
    fillMesh.position.y = 0.18;
    fillMesh.scale.y = Math.max(0.1, (bin.fill_percentage / 100) * maxFillH);
    fillMesh.userData = { kind: "bin", id: bin.id };
    grp.add(fillMesh);

    // Smart solar lid
    const baseLidY = 0.16 + binH + 0.12;
    const lid = new THREE.Mesh(
      new THREE.CylinderGeometry(0.78, 0.9, 0.22, 8),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.7, roughness: 0.3 })
    );
    lid.position.y = baseLidY;
    lid.castShadow = true;
    lid.userData = { kind: "bin", id: bin.id };
    grp.add(lid);

    // Ultrasonic IoT status beacon above lid
    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0x34d399 })
    );
    beacon.position.y = baseLidY + 0.45;
    beacon.userData = { kind: "bin", id: bin.id };
    grp.add(beacon);

    clickableMeshes.push(pad, outerShell, fillMesh, lid, beacon);
    scene.add(grp);
    binVisuals[bin.id] = { fillMesh, mat: fillMat, beacon, lid, maxFillH, baseLidY };
  });

  // Animated EV Waste Collection Vehicles patrolling the campus perimeter road
  const truckGroup = new THREE.Group();
  const trucks: Array<{ mesh: THREE.Group; speed: number; phase: number }> = [];
  [
    { speed: 0.18, phase: 0, bodyColor: 0x10b981 },
    { speed: 0.18, phase: 0.5, bodyColor: 0x0ea5e9 },
  ].forEach((cfg) => {
    const truck = new THREE.Group();
    const chassis = makeBox(
      1.9,
      0.95,
      1.05,
      new THREE.MeshStandardMaterial({ color: cfg.bodyColor, emissive: cfg.bodyColor, emissiveIntensity: 0.28 }),
      0,
      0.62,
      0
    );
    const cab = makeBox(0.75, 0.8, 0.98, new THREE.MeshStandardMaterial({ color: 0xf8fafc }), 1.25, 0.54, 0);
    const windshield = makeBox(0.1, 0.42, 0.86, glassMat, 1.62, 0.65, 0, false);
    truck.add(chassis, cab, windshield);

    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.8 });
    [
      [-0.65, 0.52],
      [-0.65, -0.52],
      [1.1, 0.52],
      [1.1, -0.52],
    ].forEach(([wx, wz]) => {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.18, 12), wheelMat);
      wheel.rotation.x = Math.PI / 2;
      wheel.position.set(wx, 0.24, wz);
      truck.add(wheel);
    });

    truckGroup.add(truck);
    trucks.push({ mesh: truck, speed: cfg.speed, phase: cfg.phase });
  });
  scene.add(truckGroup);

  return {
    clickableMeshes,
    tankVisuals,
    binVisuals,
    pipelineGroup,
    pipeParticles,
    truckGroup,
    trucks,
    sunLight,
    ambientLight,
    groundMesh,
    gridHelper,
    disposables,
  };
}

/**
 * Computes a point along a piecewise-linear polyline given normalized t in [0, 1].
 */
export function samplePolyline(points: THREE.Vector3[], tNorm: number): THREE.Vector3 {
  if (points.length === 0) return new THREE.Vector3();
  if (points.length === 1) return points[0].clone();

  let totalLen = 0;
  const segLens: number[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const l = points[i].distanceTo(points[i + 1]);
    segLens.push(l);
    totalLen += l;
  }
  if (totalLen <= 0.0001) return points[0].clone();

  let target = (tNorm % 1) * totalLen;
  for (let i = 0; i < segLens.length; i++) {
    if (target <= segLens[i] || i === segLens.length - 1) {
      const localT = segLens[i] > 0 ? target / segLens[i] : 0;
      return points[i].clone().lerp(points[i + 1], localT);
    }
    target -= segLens[i];
  }
  return points[points.length - 1].clone();
}

/**
 * Computes position along the campus perimeter road loop (X: -29..31, Z: -22..19).
 */
export function sampleCampusRoadLoop(uNorm: number): THREE.Vector3 {
  const corners = [
    new THREE.Vector3(-29, 0.06, 19),
    new THREE.Vector3(31, 0.06, 19),
    new THREE.Vector3(31, 0.06, -22),
    new THREE.Vector3(-29, 0.06, -22),
    new THREE.Vector3(-29, 0.06, 19),
  ];
  return samplePolyline(corners, uNorm);
}
