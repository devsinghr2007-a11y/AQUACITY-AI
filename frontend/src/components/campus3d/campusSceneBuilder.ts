import * as THREE from "three";
import type { WasteBin, WaterTank } from "../../types/aquacity";
import {
  createAcademicFacadeTexture,
  createBasketballCourtTexture,
  createClockTexture,
  createPlazaPaverTexture,
  createSolarPanelTexture,
  createTiledCladdingTexture,
  createWaterGaugeTexture,
} from "./campusTextures";

export interface CampusBuildingMeta {
  kind: "building";
  id: string;
  name: string;
  category: string;
  verification: "PHOTO_VERIFIED" | "ILLUSTRATIVE_ELEMENT";
  description: string;
  waterZone: string;
  focusCenter: [number, number, number];
}

export interface TankVisualHandle {
  water: THREE.Mesh;
  surface: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  ring: THREE.Mesh;
  alertBeacon: THREE.Mesh;
  leakParticles: THREE.Mesh[];
  pipes: THREE.Mesh[];
  pipeMat: THREE.MeshPhysicalMaterial;
  pipeLeakDrops: THREE.Mesh[];
  pipeLeakPos: THREE.Vector3;
  baseY: number;
  maxWaterH: number;
  radius: number;
}

export interface BinVisualHandle {
  fillMesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  beacon: THREE.Mesh;
  alertHalo: THREE.Mesh;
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
  buildingsGroup: THREE.Group;
  waterGroup: THREE.Group;
  pipelineGroup: THREE.Group;
  wasteGroup: THREE.Group;
  alertsGroup: THREE.Group;
  rainGroup: THREE.Group;
  rainDrops: Array<{ mesh: THREE.Mesh; speed: number; x: number; z: number }>;
  sustainabilityGroup: THREE.Group;
  pipeParticles: PipeParticle[];
  routeGroup: THREE.Group;
  truckGroup: THREE.Group;
  trucks: Array<{ mesh: THREE.Group; speed: number; phase: number }>;
  sunLight: THREE.DirectionalLight;
  ambientLight: THREE.AmbientLight;
  groundMesh: THREE.Mesh;
  gridHelper: THREE.GridHelper;
  disposables: Array<{ dispose: () => void }>;
}

const TANK_CAMPUS_COORDS: Record<
  string,
  { x: number; y: number; z: number; scale: number; underground?: boolean }
> = {
  "TANK-01": { x: -11.5, y: 4.9, z: -14.0, scale: 0.92 },
  "TANK-02": { x: 10.8, y: 4.2, z: -3.2, scale: 0.95 },
  "TANK-03": { x: 25.5, y: 0.0, z: 11.5, scale: 1.05 },
  "TANK-04": { x: -22.5, y: 0.0, z: 6.0, scale: 1.08, underground: true },
};

const BIN_CAMPUS_COORDS: Record<string, { x: number; y: number; z: number }> = {
  "BIN-01": { x: 0.2, y: 0, z: 4.2 },
  "BIN-02": { x: -13.0, y: 0, z: -9.5 },
  "BIN-03": { x: -12.0, y: 0, z: 9.8 },
  "BIN-04": { x: 18.5, y: 0, z: 15.2 },
  "BIN-05": { x: -4.2, y: 0, z: -4.5 },
  "BIN-06": { x: -24.5, y: 0, z: -2.0 },
};

const WASTE_TYPE_RING_COLOR: Record<string, number> = {
  GENERAL: 0x94a3b8,
  DRY: 0x38bdf8,
  WET: 0x10b981,
  RECYCLABLE: 0xf59e0b,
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

function tagBuilding(meshes: THREE.Object3D[], meta: CampusBuildingMeta, clickables: THREE.Object3D[]): void {
  meshes.forEach((m) => {
    m.userData = meta;
    clickables.push(m);
  });
}

function addExteriorStaircase(parent: THREE.Group, x: number, z: number, height: number, wallMat: THREE.Material): void {
  const tower = makeBox(1.8, height + 0.5, 2.2, wallMat, x, (height + 0.5) / 2, z);
  parent.add(tower);
  const stepMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.7 });
  const steps = 6;
  for (let i = 0; i < steps; i++) {
    const sy = 0.25 + (i / steps) * (height - 0.5);
    parent.add(makeBox(1.5, 0.14, 0.35, stepMat, x, sy, z + 1.15 - (i % 2) * 0.12, false));
  }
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
  for (let i = 0; i < 9; i++) {
    const angle = (i / 9) * Math.PI * 2;
    const frondPivot = new THREE.Group();
    frondPivot.position.set(leanX, height, 0);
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

  panelGroup.add(makeBox(0.14, 0.45, width * 0.6, frameMat, -length * 0.35, 0.2, 0, false));
  panelGroup.add(makeBox(0.14, 0.45, width * 0.6, frameMat, length * 0.35, 0.2, 0, false));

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
): THREE.Mesh {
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
  return arch;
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

function addSignCanvas(text: string, bgHex: string, fgHex: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 96);
  ctx.strokeStyle = "#38bdf8";
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 504, 88);
  ctx.fillStyle = fgHex;
  ctx.font = "bold 28px Inter, Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 256, 48);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds the detailed 3D SVCE Bengaluru Campus Digital Twin with separate toggleable
 * infrastructure layers (Buildings, Water, Pipelines, Waste, Emergency Alerts, Rain, Sustainability).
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
  const academicFacadeTex = createAcademicFacadeTexture(6);
  const shortFacadeTex = createAcademicFacadeTexture(3);
  const plazaTex = createPlazaPaverTexture();
  const courtTex = createBasketballCourtTexture();
  const gaugeTex = createWaterGaugeTexture();
  const gateSignTex = addSignCanvas("SVCE BENGALURU · VIDYANAGAR", "#0c4a6e", "#f8fafc");
  const porticoCrestTex = addSignCanvas("SRI VENKATESHWARA COLLEGE OF ENG.", "#7dc4ee", "#0c4a6e");
  disposables.push(
    clockTex,
    solarTex,
    pyramidLowerTex,
    pyramidUpperTex,
    hallRoofTex,
    academicFacadeTex,
    shortFacadeTex,
    plazaTex,
    courtTex,
    gaugeTex,
    gateSignTex,
    porticoCrestTex
  );

  // Lighting
  const ambientLight = new THREE.AmbientLight(0xffffff, 1.35);
  scene.add(ambientLight);

  const sunLight = new THREE.DirectionalLight(0xfffbeb, 2.2);
  sunLight.position.set(-22, 38, 24);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.width = 2048;
  sunLight.shadow.mapSize.height = 2048;
  sunLight.shadow.camera.near = 5;
  sunLight.shadow.camera.far = 125;
  sunLight.shadow.camera.left = -46;
  sunLight.shadow.camera.right = 46;
  sunLight.shadow.camera.top = 42;
  sunLight.shadow.camera.bottom = -42;
  scene.add(sunLight);

  const fillLight = new THREE.DirectionalLight(0x93c5fd, 0.75);
  fillLight.position.set(28, 18, -24);
  scene.add(fillLight);

  // Ground & Grid
  const groundMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(145, 145),
    new THREE.MeshStandardMaterial({ color: 0x5c913b, roughness: 0.92, metalness: 0.05 })
  );
  groundMesh.rotation.x = -Math.PI / 2;
  groundMesh.position.y = -0.05;
  groundMesh.receiveShadow = true;
  scene.add(groundMesh);

  const gridHelper = new THREE.GridHelper(96, 48, 0x0ea5e9, 0x1e293b);
  gridHelper.position.y = -0.02;
  gridHelper.visible = false;
  scene.add(gridHelper);

  // Organized Layer Groups
  const buildingsGroup = new THREE.Group();
  const waterGroup = new THREE.Group();
  const pipelineGroup = new THREE.Group();
  const wasteGroup = new THREE.Group();
  const alertsGroup = new THREE.Group();
  const rainGroup = new THREE.Group();
  const sustainabilityGroup = new THREE.Group();
  scene.add(
    buildingsGroup,
    waterGroup,
    pipelineGroup,
    wasteGroup,
    alertsGroup,
    rainGroup,
    sustainabilityGroup
  );

  // Paved Courtyard Plaza & Lawns
  const plazaMat = new THREE.MeshStandardMaterial({ map: plazaTex, roughness: 0.88 });
  buildingsGroup.add(makeBox(32, 0.12, 24, plazaMat, -9, 0.02, 2.5, false));

  const lawnMat = new THREE.MeshStandardMaterial({ color: 0x65a30d, roughness: 0.9 });
  buildingsGroup.add(makeBox(12, 0.16, 13, lawnMat, -10.5, 0.05, -2.5, false));
  buildingsGroup.add(makeBox(14, 0.16, 6, lawnMat, -3, 0.05, 12.5, false));

  // Internal Campus Road Loop
  const roadMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 });
  const roadStripeMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.55 });
  const addRoadSegment = (x: number, z: number, w: number, d: number, horiz: boolean) => {
    buildingsGroup.add(makeBox(w, 0.08, d, roadMat, x, 0.01, z, false));
    const s = new THREE.Mesh(
      new THREE.BoxGeometry(horiz ? w - 1.5 : 0.16, 0.09, horiz ? 0.16 : d - 1.5),
      roadStripeMat
    );
    s.position.set(x, 0.02, z);
    buildingsGroup.add(s);
  };
  addRoadSegment(1, -22, 62, 2.8, true);
  addRoadSegment(1, 20.5, 62, 2.8, true);
  addRoadSegment(-29, -0.75, 2.8, 45.3, false);
  addRoadSegment(31, -0.75, 2.8, 45.3, false);

  // =========================================================================
  // 1. PHOTO-VERIFIED: SEMI-CIRCULAR STEPPED AMPHITHEATRE
  // =========================================================================
  const amphiGroup = new THREE.Group();
  amphiGroup.position.set(-20.5, 0.04, 3.0);
  const concreteStepMat = new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.82 });
  const turfStepMat = new THREE.MeshStandardMaterial({ color: 0x65a30d, roughness: 0.88 });

  const stage = new THREE.Mesh(
    new THREE.CylinderGeometry(3.2, 3.2, 0.12, 32, 1, false, -Math.PI * 0.48, Math.PI * 0.96),
    concreteStepMat
  );
  stage.receiveShadow = true;
  amphiGroup.add(stage);

  const amphiMeshes: THREE.Object3D[] = [stage];
  for (let i = 0; i < 10; i++) {
    const rIn = 3.2 + i * 0.85;
    const rOut = rIn + 0.82;
    const stepY = 0.12 + i * 0.14;
    const shape = new THREE.Shape();
    shape.absarc(0, 0, rOut, -Math.PI * 0.45, Math.PI * 0.45, false);
    shape.absarc(0, 0, rIn, Math.PI * 0.45, -Math.PI * 0.45, true);
    shape.closePath();

    const extrudeGeo = new THREE.ExtrudeGeometry(shape, { depth: stepY, bevelEnabled: false, curveSegments: 28 });
    extrudeGeo.rotateX(Math.PI / 2);
    const tierMesh = new THREE.Mesh(extrudeGeo, i % 2 === 0 ? turfStepMat : concreteStepMat);
    tierMesh.position.y = stepY;
    tierMesh.receiveShadow = true;
    tierMesh.castShadow = true;
    amphiGroup.add(tierMesh);
    amphiMeshes.push(tierMesh);
  }
  tagBuilding(
    amphiMeshes,
    {
      kind: "building",
      id: "svce-amphitheatre",
      name: "SVCE Open-Air Amphitheatre & Activity Plaza",
      category: "Student Activity Area",
      verification: "PHOTO_VERIFIED",
      description:
        "Stepped semi-circular turf-and-concrete amphitheatre seen on the left courtyard of the SVCE aerial photo. Served by TANK-04 underground sump and BIN-03 wet waste hub.",
      waterZone: "Amphitheatre & Central Courtyard",
      focusCenter: [-15, 2, 3],
    },
    clickableMeshes
  );
  buildingsGroup.add(amphiGroup);

  // =========================================================================
  // 2. PHOTO-VERIFIED: SVCE PYRAMID CLOCK-TOWER & MAIN AUDITORIUM BLOCK
  // =========================================================================
  const pyramidBuilding = new THREE.Group();
  pyramidBuilding.position.set(6.5, 0, 0);

  const facadeBlueMat = new THREE.MeshStandardMaterial({ color: 0x7dc4ee, roughness: 0.65 });
  const facadeWindowMat = new THREE.MeshStandardMaterial({ map: shortFacadeTex, roughness: 0.6 });
  const academicWallMat = new THREE.MeshStandardMaterial({ map: academicFacadeTex, roughness: 0.6 });
  const facadeTrimMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.55 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.5 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.15, metalness: 0.8 });
  const canopyRedMat = new THREE.MeshStandardMaterial({ color: 0x9f3a38, roughness: 0.65 });

  // Multi-part core with textured side walls, entrance plinth, doors, columns, cornice
  const coreBlock = makeBox(9.2, 5.2, 9.2, facadeWindowMat, 0, 2.6, 0);
  const plinth = makeBox(11.4, 0.32, 9.8, concreteStepMat, -0.8, 0.16, 0);
  const leftPilaster = makeBox(1.3, 5.7, 1.3, facadeBlueMat, -4.7, 2.85, -3.5);
  const rightPilaster = makeBox(1.3, 5.7, 1.3, facadeBlueMat, -4.7, 2.85, 3.5);
  const centerClockWall = makeBox(0.9, 6.2, 5.6, facadeBlueMat, -4.55, 3.1, 0);
  const porticoGlass = makeBox(0.35, 3.4, 4.8, glassMat, -4.45, 1.7, 0);
  const doubleDoors = makeBox(0.45, 2.1, 1.9, new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.5 }), -4.48, 1.05, 0);
  const porticoCanopy = makeBox(1.6, 0.25, 5.4, canopyRedMat, -5.2, 2.2, 0);
  const topCornice = makeBox(1.2, 0.35, 6.1, facadeTrimMat, -4.65, 6.15, 0);
  const sideCorniceL = makeBox(1.5, 0.35, 1.7, facadeTrimMat, -4.7, 5.7, -3.5);
  const sideCorniceR = makeBox(1.5, 0.35, 1.7, facadeTrimMat, -4.7, 5.7, 3.5);

  pyramidBuilding.add(
    coreBlock,
    plinth,
    leftPilaster,
    rightPilaster,
    centerClockWall,
    porticoGlass,
    doubleDoors,
    porticoCanopy,
    topCornice,
    sideCorniceL,
    sideCorniceR
  );

  const clockMesh = new THREE.Mesh(
    new THREE.CircleGeometry(0.88, 32),
    new THREE.MeshBasicMaterial({ map: clockTex })
  );
  clockMesh.rotation.y = -Math.PI / 2;
  clockMesh.position.set(-5.03, 4.15, 0);
  pyramidBuilding.add(clockMesh);

  const porticoCrest = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 0.55),
    new THREE.MeshBasicMaterial({ map: porticoCrestTex })
  );
  porticoCrest.rotation.y = -Math.PI / 2;
  porticoCrest.position.set(-5.03, 5.45, 0);
  pyramidBuilding.add(porticoCrest);

  // Connecting L-wing corridor + staircase
  const connectorWing = makeBox(6.5, 4.4, 7.2, facadeWindowMat, -3.5, 2.2, -9.2);
  const connectorTrim = makeBox(6.6, 0.32, 7.4, facadeTrimMat, -3.5, 4.5, -9.2);
  buildingsGroup.add(connectorWing, connectorTrim);
  addSolarArrayRow(buildingsGroup, solarTex, -3.5, 4.7, -9.2, 5.4, 3.2, 0.28);

  const drum = makeBox(7.8, 1.1, 7.8, whiteMat, 0, 5.75, 0);
  pyramidBuilding.add(drum);

  const pyrLower = new THREE.Mesh(
    new THREE.CylinderGeometry(3.25, 6.15, 2.35, 4),
    new THREE.MeshStandardMaterial({ map: pyramidLowerTex, roughness: 0.45, metalness: 0.15 })
  );
  pyrLower.rotation.y = Math.PI / 4;
  pyrLower.position.set(0, 7.45, 0);
  pyrLower.castShadow = true;
  pyramidBuilding.add(pyrLower);

  const pyrUpper = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 3.25, 3.2, 4),
    new THREE.MeshStandardMaterial({ map: pyramidUpperTex, roughness: 0.25, metalness: 0.45 })
  );
  pyrUpper.rotation.y = Math.PI / 4;
  pyrUpper.position.set(0, 10.22, 0);
  pyrUpper.castShadow = true;
  pyramidBuilding.add(pyrUpper);

  tagBuilding(
    [coreBlock, centerClockWall, pyrLower, pyrUpper],
    {
      kind: "building",
      id: "svce-pyramid",
      name: "SVCE Pyramid Block (Reception, Foundation Office & Auditorium)",
      category: "Main Block & Auditorium",
      verification: "PHOTO_VERIFIED",
      description:
        "Iconic SVCE Bengaluru Pyramid Clock-Tower housing Main Entrance Portico, Reception Area, Foundation Office, and Auditorium. Supplied by rooftop TANK-02.",
      waterZone: "Main Pyramid & Auditorium Block",
      focusCenter: [6.5, 4, 0],
    },
    clickableMeshes
  );
  buildingsGroup.add(pyramidBuilding);

  // =========================================================================
  // 3. PHOTO-VERIFIED: LEFT 2-STORY ACADEMIC WING (BALCONIES, STAIRS & SOLAR)
  // =========================================================================
  const leftWing = new THREE.Group();
  leftWing.position.set(-12.5, 0, -14.0);
  const leftMain = makeBox(27, 4.8, 5.2, academicWallMat, 0, 2.4, 0);
  const leftBalconyGround = makeBox(27, 0.18, 1.35, whiteMat, 0, 0.12, 2.95, false);
  const leftBalcony1 = makeBox(27, 0.25, 1.35, whiteMat, 0, 2.4, 2.95);
  const leftRail1 = makeBox(27, 0.35, 0.1, whiteMat, 0, 2.85, 3.55, false);
  const leftTrim = makeBox(27, 0.35, 1.5, facadeTrimMat, 0, 4.75, 2.9);
  leftWing.add(leftMain, leftBalconyGround, leftBalcony1, leftRail1, leftTrim);
  for (let px = -12; px <= 12; px += 3) {
    leftWing.add(makeBox(0.32, 4.8, 0.32, whiteMat, px, 2.4, 3.4));
  }
  addExteriorStaircase(leftWing, -14.3, 0.5, 4.8, facadeBlueMat);
  addSolarArrayRow(leftWing, solarTex, -7.2, 4.85, -0.5, 11.5, 2.4, 0.28);
  addSolarArrayRow(leftWing, solarTex, 7.6, 4.85, -0.5, 9.2, 2.4, 0.28);

  tagBuilding(
    [leftMain],
    {
      kind: "building",
      id: "svce-left-wing",
      name: "North Academic Wing (CSE, ISE, ECE & Basic Science Labs)",
      category: "Academic Departments & Labs",
      verification: "PHOTO_VERIFIED",
      description:
        "Two-story open-corridor academic wing with balcony walkways, exterior staircase core, solar arrays, and overhead tank TANK-01.",
      waterZone: "North Academic Block",
      focusCenter: [-12.5, 3, -14],
    },
    clickableMeshes
  );
  buildingsGroup.add(leftWing);

  // =========================================================================
  // 4. CENTER-REAR BLOCK & RIGHT-REAR LIBRARY / RESOURCE HALL
  // =========================================================================
  const rearBlock = makeBox(15, 4.0, 5.5, facadeWindowMat, 4.5, 2.0, -17.5);
  buildingsGroup.add(rearBlock);
  const rearArch = addCurvedMintRoof(buildingsGroup, 4.5, 4.0, -17.5, 12.5, 2.3);
  addSolarArrayRow(buildingsGroup, solarTex, 4.5, 4.05, -14.2, 11.5, 1.8, 0.26);
  addRooftopSintexTank(buildingsGroup, 1.5, 4.0, -19.2, 0x1e293b);
  addRooftopSintexTank(buildingsGroup, 2.6, 4.0, -19.2, 0x1e293b);
  tagBuilding(
    [rearBlock, rearArch],
    {
      kind: "building",
      id: "svce-rear-block",
      name: "Center-Rear Engineering & Research Block",
      category: "Classrooms & Laboratories",
      verification: "PHOTO_VERIFIED",
      description:
        "Curved mint-green barrel-vault academic building with rooftop Sintex tanks and solar arrays visible behind the main block.",
      waterZone: "North Academic Block",
      focusCenter: [4.5, 3, -17.5],
    },
    clickableMeshes
  );

  const rearHallRoofMat = new THREE.MeshStandardMaterial({ map: hallRoofTex, roughness: 0.65 });
  const libraryBody = makeBox(13.5, 3.8, 11.5, facadeWindowMat, 18.0, 1.9, -5.0);
  const libraryRoof = makeBox(13.6, 0.22, 11.6, rearHallRoofMat, 18.0, 3.9, -5.0, false);
  buildingsGroup.add(libraryBody, libraryRoof);
  addRooftopSintexTank(buildingsGroup, 13.8, 4.0, -9.2, 0xeab308);
  tagBuilding(
    [libraryBody, libraryRoof],
    {
      kind: "building",
      id: "svce-library",
      name: "Central Library & Resource Hall (Photo Wing)",
      category: "Library & Study Hall",
      verification: "ILLUSTRATIVE_ELEMENT",
      description:
        "Large gridded-roof hall verified in the rear-right of the SVCE aerial photo; designated illustratively as the Central Library & Digital Resource Hall.",
      waterZone: "Main Pyramid & Auditorium Block",
      focusCenter: [18, 3, -5],
    },
    clickableMeshes
  );

  // =========================================================================
  // 5. RIGHT SOLAR WING & HVAC TERRACE
  // =========================================================================
  buildingsGroup.add(makeBox(7.2, 3.2, 5.2, whiteMat, 14.5, 1.6, 3.8));
  const hvacMat = new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.6 });
  for (let i = 0; i < 6; i++) {
    buildingsGroup.add(makeBox(0.75, 0.85, 0.55, hvacMat, 11.8 + i * 1.0, 3.65, 2.6));
    if (i < 4) {
      buildingsGroup.add(makeBox(0.75, 0.85, 0.55, hvacMat, 12.3 + i * 1.0, 3.65, 4.6));
    }
  }

  const rightWing = new THREE.Group();
  rightWing.position.set(19.5, 0, 10.5);
  const rightMain = makeBox(17.5, 4.0, 5.8, shortFacadeTex ? new THREE.MeshStandardMaterial({ map: shortFacadeTex, roughness: 0.6 }) : facadeBlueMat, 0, 2.0, 0);
  const rightTrim = makeBox(17.7, 0.35, 6.2, facadeTrimMat, 0, 4.15, 0);
  rightWing.add(rightMain, rightTrim);
  addExteriorStaircase(rightWing, 9.6, 0, 4.0, facadeBlueMat);
  addSolarArrayRow(rightWing, solarTex, -0.5, 4.3, -1.3, 15.0, 1.8, 0.32);
  addSolarArrayRow(rightWing, solarTex, -0.5, 4.3, 1.3, 15.0, 1.8, 0.32);
  buildingsGroup.add(rightWing);

  const rightRearBlock = makeBox(9.5, 3.4, 4.4, facadeWindowMat, 22.8, 1.7, 4.2);
  buildingsGroup.add(rightRearBlock);
  addCurvedMintRoof(buildingsGroup, 22.8, 3.4, 4.2, 9.0, 2.0);
  tagBuilding(
    [rightMain, rightRearBlock],
    {
      kind: "building",
      id: "svce-right-wing",
      name: "East Academic Wing (CSE-AI, CSE-DS, Civil Labs & Seminar Hall)",
      category: "Departments, Labs & Seminar Hall",
      verification: "PHOTO_VERIFIED",
      description:
        "East campus wing featuring CSE(AI), CSE(DS), Civil Labs, Smart Classrooms & Seminar Hall, lined with solar arrays and rainwater tank TANK-03.",
      waterZone: "East Labs & Canteen Zone",
      focusCenter: [19.5, 3, 10.5],
    },
    clickableMeshes
  );

  // =========================================================================
  // 6. ILLUSTRATIVE PERIMETER FACILITIES (GATE, CAFETERIA, PARKING, HOSTELS, SPORTS)
  // =========================================================================
  const gateGroup = new THREE.Group();
  gateGroup.position.set(-10.0, 0, 21.0);
  const gatePillarL = makeBox(0.95, 3.8, 0.95, facadeBlueMat, -3.4, 1.9, 0);
  const gatePillarR = makeBox(0.95, 3.8, 0.95, facadeBlueMat, 3.4, 1.9, 0);
  const gateArch = makeBox(8.2, 1.0, 1.1, facadeTrimMat, 0, 4.0, 0);
  const gateSign = new THREE.Mesh(new THREE.PlaneGeometry(6.6, 0.85), new THREE.MeshBasicMaterial({ map: gateSignTex }));
  gateSign.position.set(0, 4.0, 0.57);
  const securityBooth = makeBox(1.8, 2.2, 1.8, whiteMat, -5.0, 1.1, 0);
  gateGroup.add(gatePillarL, gatePillarR, gateArch, gateSign, securityBooth);
  tagBuilding(
    [gatePillarL, gatePillarR, gateArch, securityBooth],
    {
      kind: "building",
      id: "svce-entrance-gate",
      name: "SVCE Main Gate & Entrance (Virtual Tour)",
      category: "Main Gate & Reception",
      verification: "ILLUSTRATIVE_ELEMENT",
      description: "SVCE Main Gate & security entry from the official SVCE Virtual Tour (illustrative placement on southern avenue).",
      waterZone: "West Campus Entrance & Parking",
      focusCenter: [-10, 2, 21],
    },
    clickableMeshes
  );
  buildingsGroup.add(gateGroup);

  const canteenGroup = new THREE.Group();
  canteenGroup.position.set(14.5, 0, 16.5);
  const canteenBase = makeBox(6.8, 2.5, 4.0, whiteMat, 0, 1.25, 0);
  const canteenRoof = makeBox(7.6, 0.26, 4.8, canopyRedMat, 0, 2.65, 0);
  const canteenWindow = makeBox(5.6, 1.1, 0.15, glassMat, 0, 1.35, 2.02, false);
  canteenGroup.add(canteenBase, canteenRoof, canteenWindow);
  tagBuilding(
    [canteenBase, canteenRoof],
    {
      kind: "building",
      id: "svce-canteen",
      name: "SVCE Cafeteria & Student Dining (Virtual Tour)",
      category: "Cafeteria & Canteen",
      verification: "ILLUSTRATIVE_ELEMENT",
      description: "Student Cafeteria featured in the SVCE Virtual Tour Facilities menu (illustrative placement beside east solar wing).",
      waterZone: "East Labs & Canteen Zone",
      focusCenter: [14.5, 2, 16.5],
    },
    clickableMeshes
  );
  buildingsGroup.add(canteenGroup);

  const parkingGroup = new THREE.Group();
  parkingGroup.position.set(-22.5, 0.03, 17.5);
  const parkingPad = makeBox(11.0, 0.1, 4.2, roadMat, 0, 0.04, 0, false);
  parkingGroup.add(parkingPad);
  for (let i = -4; i <= 4; i += 2) {
    parkingGroup.add(makeBox(0.12, 0.11, 2.8, whiteMat, i, 0.05, 0, false));
  }
  [0x38bdf8, 0xe2e8f0, 0x34d399].forEach((carCol, ci) => {
    parkingGroup.add(
      makeBox(1.3, 0.65, 2.2, new THREE.MeshStandardMaterial({ color: carCol, roughness: 0.4 }), -3 + ci * 2.4, 0.42, 0.2)
    );
  });
  tagBuilding(
    [parkingPad],
    {
      kind: "building",
      id: "svce-parking",
      name: "SVCE Campus Parking Bay (Illustrative)",
      category: "Parking Area",
      verification: "ILLUSTRATIVE_ELEMENT",
      description: "Illustrative student and faculty EV/vehicle parking bay beside the main access avenue.",
      waterZone: "West Campus Entrance & Parking",
      focusCenter: [-22.5, 1, 17.5],
    },
    clickableMeshes
  );
  buildingsGroup.add(parkingGroup);

  // Boys Hostel & Girls Hostel
  const hostelWallMat = new THREE.MeshStandardMaterial({ map: shortFacadeTex, roughness: 0.65 });
  const boysHostel = makeBox(11.5, 6.2, 5.4, hostelWallMat, 22.0, 3.1, -27.5);
  const boysHostelRoof = makeBox(11.8, 0.3, 5.7, facadeTrimMat, 22.0, 6.3, -27.5);
  buildingsGroup.add(boysHostel, boysHostelRoof);
  addExteriorStaircase(buildingsGroup, 28.6, -27.5, 6.2, facadeBlueMat);
  addRooftopSintexTank(buildingsGroup, 19.0, 6.45, -27.5, 0x0f172a);
  addRooftopSintexTank(buildingsGroup, 20.5, 6.45, -27.5, 0x0f172a);
  tagBuilding(
    [boysHostel, boysHostelRoof],
    {
      kind: "building",
      id: "svce-boys-hostel",
      name: "SVCE Boys Hostel Block (Virtual Tour)",
      category: "Student Residential Hostel",
      verification: "ILLUSTRATIVE_ELEMENT",
      description: "Boys Hostel facility from the SVCE Virtual Tour (illustrative placement on north-east perimeter with rooftop water storage).",
      waterZone: "North Academic Block",
      focusCenter: [22, 4, -27.5],
    },
    clickableMeshes
  );

  const girlsHostel = makeBox(11.5, 6.2, 5.4, hostelWallMat, -18.0, 3.1, -27.5);
  const girlsHostelRoof = makeBox(11.8, 0.3, 5.7, facadeTrimMat, -18.0, 6.3, -27.5);
  buildingsGroup.add(girlsHostel, girlsHostelRoof);
  addExteriorStaircase(buildingsGroup, -24.6, -27.5, 6.2, facadeBlueMat);
  addRooftopSintexTank(buildingsGroup, -21.0, 6.45, -27.5, 0x0f172a);
  addRooftopSintexTank(buildingsGroup, -19.5, 6.45, -27.5, 0x0f172a);
  tagBuilding(
    [girlsHostel, girlsHostelRoof],
    {
      kind: "building",
      id: "svce-girls-hostel",
      name: "SVCE Girls Hostel Block (Virtual Tour)",
      category: "Student Residential Hostel",
      verification: "ILLUSTRATIVE_ELEMENT",
      description: "Girls Hostel facility from the SVCE Virtual Tour (illustrative placement on north-west perimeter with rooftop water storage).",
      waterZone: "North Academic Block",
      focusCenter: [-18, 4, -27.5],
    },
    clickableMeshes
  );

  // Sports Complex (Cricket + Painted Basketball Court with Hoops)
  const sportsTurf = makeBox(16.0, 0.08, 18.0, new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.9 }), 42.0, 0.01, -4.0, false);
  const pitchStrip = makeBox(2.2, 0.09, 6.5, plazaMat, 42.0, 0.02, -4.0, false);
  const courtBorder = makeBox(11.4, 0.07, 7.4, whiteMat, 41.0, 0.01, 11.5, false);
  const basketballCourt = makeBox(11.0, 0.09, 7.0, new THREE.MeshStandardMaterial({ map: courtTex, roughness: 0.75 }), 41.0, 0.02, 11.5, false);
  // Basketball hoop poles
  [35.8, 46.2].forEach((hx) => {
    buildingsGroup.add(makeBox(0.16, 2.2, 0.16, whiteMat, hx, 1.1, 11.5));
    buildingsGroup.add(makeBox(0.1, 0.8, 1.2, whiteMat, hx + (hx < 40 ? 0.25 : -0.25), 2.1, 11.5));
  });
  buildingsGroup.add(sportsTurf, pitchStrip, courtBorder, basketballCourt);
  tagBuilding(
    [sportsTurf, basketballCourt],
    {
      kind: "building",
      id: "svce-sports",
      name: "SVCE Sports Complex (Cricket, Football & Basketball)",
      category: "Sports & Athletics",
      verification: "ILLUSTRATIVE_ELEMENT",
      description: "Outdoor Cricket, Football & Basketball complex featured in the SVCE Virtual Tour Sports section (illustrative east grounds).",
      waterZone: "East Labs & Canteen Zone",
      focusCenter: [41, 2, 4],
    },
    clickableMeshes
  );

  // =========================================================================
  // 7. PALM TREES & SHADE CANOPY TREES
  // =========================================================================
  [
    [-8.5, -1.2, 5.6],
    [-8.2, 1.4, 5.8],
    [-7.8, 4.0, 5.4],
    [-7.4, 6.6, 5.5],
  ].forEach(([px, pz, h]) => addPalmTree(buildingsGroup, px, pz, h, -0.25));

  addPalmTree(buildingsGroup, 0.4, 5.5, 5.5, 0.15);
  addPalmTree(buildingsGroup, 1.4, 7.2, 5.1, -0.15);

  [-21, -16, -11, -6, -1].forEach((px, idx) => {
    addPalmTree(buildingsGroup, px, -10.2, 4.9 + (idx % 2) * 0.5, 0.15);
  });

  addPalmTree(buildingsGroup, -4.5, 11.5, 4.8, 0.2);
  addPalmTree(buildingsGroup, 1.0, 12.2, 4.9, -0.2);
  addPalmTree(buildingsGroup, 8.5, 11.2, 5.0, 0.2);
  addPalmTree(buildingsGroup, 12.2, 12.4, 4.6, -0.15);

  [
    [-25.5, 11.5, 1.25],
    [-23.5, 14.5, 1.35],
    [-20.0, 15.8, 1.2],
    [-16.8, 14.8, 1.15],
    [-26.2, 7.5, 1.1],
    [-25.5, -8.0, 1.1],
    [25.5, -10.0, 1.05],
    [13.0, -18.5, 1.15],
  ].forEach(([tx, tz, sc]) => addShadeTree(buildingsGroup, tx, tz, sc));

  // =========================================================================
  // 8. SUSTAINABILITY LAYER OVERLAY (SOLAR & RAINWATER HALOS)
  // =========================================================================
  [
    [-12.5, 5.3, -14.0, 6.5],
    [19.5, 4.7, 10.5, 5.5],
    [25.5, 0.25, 11.5, 2.8],
  ].forEach(([sx, sy, sz, rad]) => {
    const ecoRing = new THREE.Mesh(
      new THREE.TorusGeometry(rad, 0.11, 8, 48),
      new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.6 })
    );
    ecoRing.rotation.x = Math.PI / 2;
    ecoRing.position.set(sx, sy, sz);
    sustainabilityGroup.add(ecoRing);
  });
  sustainabilityGroup.visible = false; // Enabled when user toggles Sustainability Info layer

  // =========================================================================
  // 9. WATER INFRASTRUCTURE LAYER (FILTRATION HUB, TANKS & DYNAMIC PIPELINES)
  // =========================================================================
  const plantGroup = new THREE.Group();
  plantGroup.position.set(1.5, 0, -24.8);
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
  waterGroup.add(plantGroup);

  const tankVisuals: Record<string, TankVisualHandle> = {};
  const pipeParticles: PipeParticle[] = [];

  tanks.forEach((tank) => {
    const slot = TANK_CAMPUS_COORDS[tank.id] ?? { x: tank.x, y: 0, z: tank.z, scale: 1.0 };
    const s = slot.scale;
    const grp = new THREE.Group();
    grp.position.set(slot.x, slot.y, slot.z);

    let tankBaseY = 0.85;
    let tankH = 3.4 * s;
    let tankR = 1.52 * s;

    if (slot.underground) {
      tankBaseY = 0.06;
      tankH = 2.0 * s;
      tankR = 1.85 * s;

      const vaultRim = new THREE.Mesh(
        new THREE.TorusGeometry(tankR + 0.35, 0.18, 10, 32),
        new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.35 })
      );
      vaultRim.rotation.x = Math.PI / 2;
      vaultRim.position.y = 0.14;
      vaultRim.userData = { kind: "tank", id: tank.id };
      grp.add(vaultRim);
      clickableMeshes.push(vaultRim);

      const booster = makeBox(1.1, 0.9, 0.9, new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8 }), tankR + 0.75, 0.45, 0);
      booster.userData = { kind: "tank", id: tank.id };
      grp.add(booster);
      clickableMeshes.push(booster);
    } else {
      const pad = new THREE.Mesh(
        new THREE.CylinderGeometry(1.95 * s, 2.1 * s, 0.32, 28),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8, roughness: 0.3 })
      );
      pad.position.y = 0.16;
      pad.castShadow = true;
      pad.userData = { kind: "tank", id: tank.id };
      grp.add(pad);
      clickableMeshes.push(pad);

      const legMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.85, roughness: 0.25 });
      for (let li = 0; li < 4; li++) {
        const ang = (li * Math.PI) / 2 + Math.PI / 4;
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.11 * s, 0.13 * s, 0.65, 10), legMat);
        leg.position.set(Math.cos(ang) * 1.4 * s, 0.55, Math.sin(ang) * 1.4 * s);
        grp.add(leg);
      }
    }

    const shell = new THREE.Mesh(
      new THREE.CylinderGeometry(tankR, tankR, tankH, 32, 1, true),
      new THREE.MeshPhysicalMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.26,
        roughness: 0.1,
        metalness: 0.1,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    shell.position.y = tankBaseY + tankH / 2;
    shell.userData = { kind: "tank", id: tank.id };
    grp.add(shell);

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
      new THREE.CylinderGeometry(tankR * 0.92, tankR + 0.06, 0.22, 32),
      slot.underground
        ? new THREE.MeshPhysicalMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.35, roughness: 0.1 })
        : new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.75, roughness: 0.3 })
    );
    topCap.position.y = tankBaseY + tankH + 0.11;
    topCap.castShadow = !slot.underground;
    topCap.userData = { kind: "tank", id: tank.id };
    grp.add(topCap);

    const gauge = new THREE.Mesh(
      new THREE.PlaneGeometry(0.32 * s, tankH * 0.85),
      new THREE.MeshBasicMaterial({ map: gaugeTex })
    );
    gauge.position.set(0, tankBaseY + tankH / 2, tankR + 0.06);
    grp.add(gauge);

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

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(slot.underground ? tankR + 0.45 : 2.15 * s, 0.08, 10, 36),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = slot.underground ? 0.22 : 0.34;
    grp.add(ring);

    // Floating Emergency Beacon in alertsGroup above tank
    const alertBeacon = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.42, 0),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    alertBeacon.position.set(slot.x, slot.y + tankBaseY + tankH + 1.15, slot.z);
    alertsGroup.add(alertBeacon);

    const leakParticles: THREE.Mesh[] = [];
    for (let i = 0; i < 6; i++) {
      const drop = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), new THREE.MeshBasicMaterial({ color: 0xf43f5e }));
      drop.visible = false;
      grp.add(drop);
      leakParticles.push(drop);
    }

    clickableMeshes.push(shell, water, topCap);
    waterGroup.add(grp);

    // Dedicated per-tank pipe material so suspected leak highlights pipeline in glowing RED
    const tankPipeMat = new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.25,
      transparent: true,
      opacity: 0.72,
      roughness: 0.15,
      metalness: 0.2,
    });
    const tankPipes: THREE.Mesh[] = [];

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
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, len, 10), tankPipeMat);
      pipe.position.copy(a).lerp(b, 0.5);
      pipe.lookAt(b);
      pipe.rotateX(Math.PI / 2);
      pipelineGroup.add(pipe);
      tankPipes.push(pipe);
    }

    // Mid-pipeline leak spray point for Water Leak Detective 3D visualization
    const pipeLeakPos = mid1.clone().lerp(mid2, 0.55);
    const pipeLeakDrops: THREE.Mesh[] = [];
    for (let li = 0; li < 7; li++) {
      const drop = new THREE.Mesh(
        new THREE.SphereGeometry(0.13, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xf43f5e })
      );
      drop.visible = false;
      pipelineGroup.add(drop);
      pipeLeakDrops.push(drop);
    }

    for (let p = 0; p < 5; p++) {
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
      pipelineGroup.add(dot);
      pipeParticles.push({ mesh: dot, points: waypoints, tankId: tank.id, offset: p / 5 });
    }

    tankVisuals[tank.id] = {
      water,
      surface,
      mat: waterMat,
      ring,
      alertBeacon,
      leakParticles,
      pipes: tankPipes,
      pipeMat: tankPipeMat,
      pipeLeakDrops,
      pipeLeakPos,
      baseY: tankBaseY + 0.04,
      maxWaterH,
      radius: tankR,
    };
  });

  // Branch building distribution pipes (also turn red if source tank leaks)
  const buildingBranches: Array<{ tankId: string; points: THREE.Vector3[] }> = [
    { tankId: "TANK-01", points: [new THREE.Vector3(-11.5, 4.9, -14.0), new THREE.Vector3(-18.0, 2.6, -14.0)] },
    { tankId: "TANK-01", points: [new THREE.Vector3(-11.5, 4.9, -14.0), new THREE.Vector3(-18.0, 4.0, -27.5)] },
    { tankId: "TANK-02", points: [new THREE.Vector3(10.8, 4.2, -3.2), new THREE.Vector3(6.5, 2.2, 0.0)] },
    { tankId: "TANK-02", points: [new THREE.Vector3(10.8, 4.2, -3.2), new THREE.Vector3(16.0, 2.0, -5.0)] },
    { tankId: "TANK-03", points: [new THREE.Vector3(25.5, 0.45, 11.5), new THREE.Vector3(14.5, 0.45, 16.5)] },
    { tankId: "TANK-04", points: [new THREE.Vector3(-22.5, 0.45, 6.0), new THREE.Vector3(-15.5, 0.45, 3.0)] },
  ];
  buildingBranches.forEach((br) => {
    const vis = tankVisuals[br.tankId];
    const mat = vis ? vis.pipeMat : new THREE.MeshStandardMaterial({ color: 0x38bdf8 });
    const a = br.points[0];
    const b = br.points[1];
    const len = a.distanceTo(b);
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, len, 8), mat);
    pipe.position.copy(a).lerp(b, 0.5);
    pipe.lookAt(b);
    pipe.rotateX(Math.PI / 2);
    pipelineGroup.add(pipe);
    for (let p = 0; p < 3; p++) {
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), new THREE.MeshBasicMaterial({ color: 0x67e8f9 }));
      pipelineGroup.add(dot);
      pipeParticles.push({ mesh: dot, points: br.points, tankId: br.tankId, offset: p / 3 });
    }
  });

  // =========================================================================
  // 10. WASTE MANAGEMENT LAYER (MRF YARD, DUSTBINS, ROUTE & EV FLEET)
  // =========================================================================
  const mrfGroup = new THREE.Group();
  mrfGroup.position.set(27.0, 0, -14.5);
  mrfGroup.add(makeBox(5.5, 0.25, 6.2, new THREE.MeshStandardMaterial({ color: 0x1e293b }), 0, 0.12, 0));
  [0x10b981, 0x38bdf8, 0xf59e0b].forEach((col, bi) => {
    mrfGroup.add(
      makeBox(1.5, 1.8, 3.6, new THREE.MeshStandardMaterial({ color: col, roughness: 0.5 }), -1.7 + bi * 1.7, 1.0, 0)
    );
  });
  mrfGroup.add(makeBox(5.8, 0.18, 4.4, new THREE.MeshStandardMaterial({ color: 0x065f46 }), 0, 2.35, 0));
  wasteGroup.add(mrfGroup);

  const binVisuals: Record<string, BinVisualHandle> = {};
  bins.forEach((bin) => {
    const pos = BIN_CAMPUS_COORDS[bin.id] ?? { x: bin.x, y: 0, z: bin.z };
    const grp = new THREE.Group();
    grp.position.set(pos.x, pos.y, pos.z);

    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(1.05, 1.15, 0.16, 8),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7 })
    );
    pad.position.y = 0.08;
    pad.userData = { kind: "bin", id: bin.id };
    grp.add(pad);

    const catCol = WASTE_TYPE_RING_COLOR[bin.waste_type] ?? 0x10b981;
    const catRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.06, 8, 24),
      new THREE.MeshBasicMaterial({ color: catCol })
    );
    catRing.rotation.x = Math.PI / 2;
    catRing.position.y = 0.22;
    grp.add(catRing);

    const binH = 2.0;
    const outerShell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.84, 0.74, binH, 8, 1, true),
      new THREE.MeshPhysicalMaterial({
        color: catCol,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    outerShell.position.y = 0.16 + binH / 2;
    outerShell.userData = { kind: "bin", id: bin.id };
    grp.add(outerShell);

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

    const baseLidY = 0.16 + binH + 0.12;
    const lid = new THREE.Mesh(
      new THREE.CylinderGeometry(0.78, 0.9, 0.22, 8),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.7, roughness: 0.3 })
    );
    lid.position.y = baseLidY;
    lid.castShadow = true;
    lid.userData = { kind: "bin", id: bin.id };
    grp.add(lid);

    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 12), new THREE.MeshBasicMaterial({ color: 0x34d399 }));
    beacon.position.y = baseLidY + 0.45;
    beacon.userData = { kind: "bin", id: bin.id };
    grp.add(beacon);

    const alertHalo = new THREE.Mesh(
      new THREE.TorusGeometry(1.35, 0.09, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0x10b981 })
    );
    alertHalo.rotation.x = Math.PI / 2;
    alertHalo.position.set(pos.x, 0.24, pos.z);
    alertsGroup.add(alertHalo);

    clickableMeshes.push(pad, outerShell, fillMesh, lid, beacon);
    wasteGroup.add(grp);
    binVisuals[bin.id] = { fillMesh, mat: fillMat, beacon, alertHalo, lid, maxFillH, baseLidY };
  });

  // Suggested Collection Route Tube
  const routeGroup = new THREE.Group();
  const priorityBins = [...bins]
    .filter((b) => b.fill_percentage >= 65 || b.is_overflowing)
    .sort((a, b) => b.fill_percentage - a.fill_percentage);
  const routeStops = priorityBins.length > 0 ? priorityBins : bins.slice(0, 3);
  if (routeStops.length > 0) {
    const curvePts: THREE.Vector3[] = [new THREE.Vector3(27.0, 0.65, -14.5)];
    routeStops.forEach((b) => {
      const p = BIN_CAMPUS_COORDS[b.id] ?? { x: b.x, y: 0, z: b.z };
      curvePts.push(new THREE.Vector3(p.x, 0.65, p.z));
    });
    curvePts.push(new THREE.Vector3(27.0, 0.65, -14.5));
    const curve = new THREE.CatmullRomCurve3(curvePts, false, "catmullrom", 0.2);
    const routeGeo = new THREE.TubeGeometry(curve, 64, 0.14, 8, false);
    const routeMat = new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.78 });
    routeGroup.add(new THREE.Mesh(routeGeo, routeMat));
    disposables.push(routeGeo, routeMat);
  }
  wasteGroup.add(routeGroup);

  // EV Waste Collection Vehicles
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
  wasteGroup.add(truckGroup);

  // =========================================================================
  // 11. 3D WEATHER / RAINFALL ANIMATION LAYER
  // =========================================================================
  const rainDrops: Array<{ mesh: THREE.Mesh; speed: number; x: number; z: number }> = [];
  const rainMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.7 });
  const rainGeo = new THREE.CylinderGeometry(0.03, 0.03, 1.15, 4);
  for (let i = 0; i < 140; i++) {
    const rx = (Math.random() - 0.5) * 76;
    const rz = (Math.random() - 0.5) * 60;
    const drop = new THREE.Mesh(rainGeo, rainMat);
    drop.position.set(rx, Math.random() * 26 + 2, rz);
    rainGroup.add(drop);
    rainDrops.push({ mesh: drop, speed: 18 + Math.random() * 10, x: rx, z: rz });
  }
  rainGroup.visible = false;
  disposables.push(rainGeo, rainMat);

  return {
    clickableMeshes,
    tankVisuals,
    binVisuals,
    buildingsGroup,
    waterGroup,
    pipelineGroup,
    wasteGroup,
    alertsGroup,
    rainGroup,
    rainDrops,
    sustainabilityGroup,
    pipeParticles,
    routeGroup,
    truckGroup,
    trucks,
    sunLight,
    ambientLight,
    groundMesh,
    gridHelper,
    disposables,
  };
}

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

export function sampleCampusRoadLoop(uNorm: number): THREE.Vector3 {
  const corners = [
    new THREE.Vector3(-29, 0.06, 20.5),
    new THREE.Vector3(31, 0.06, 20.5),
    new THREE.Vector3(31, 0.06, -22),
    new THREE.Vector3(-29, 0.06, -22),
    new THREE.Vector3(-29, 0.06, 20.5),
  ];
  return samplePolyline(corners, uNorm);
}
