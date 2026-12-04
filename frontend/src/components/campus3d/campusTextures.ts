import * as THREE from "three";

/**
 * Generates a crisp circular campus clock face texture matching the main SVCE pyramid portico.
 */
export function createClockTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;

  ctx.clearRect(0, 0, 256, 256);

  ctx.beginPath();
  ctx.arc(128, 128, 122, 0, Math.PI * 2);
  ctx.fillStyle = "#1e3a5f";
  ctx.fill();

  ctx.beginPath();
  ctx.arc(128, 128, 108, 0, Math.PI * 2);
  ctx.fillStyle = "#f8fafc";
  ctx.fill();

  ctx.beginPath();
  ctx.arc(128, 128, 96, 0, Math.PI * 2);
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 2;
  ctx.stroke();

  for (let i = 0; i < 12; i++) {
    const angle = (i * Math.PI) / 6 - Math.PI / 2;
    const isQuarter = i % 3 === 0;
    const rOuter = 94;
    const rInner = isQuarter ? 74 : 82;
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(angle) * rInner, 128 + Math.sin(angle) * rInner);
    ctx.lineTo(128 + Math.cos(angle) * rOuter, 128 + Math.sin(angle) * rOuter);
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = isQuarter ? 5 : 3;
    ctx.stroke();
  }

  ctx.beginPath();
  ctx.moveTo(128, 128);
  ctx.lineTo(128 - 44, 128 - 28);
  ctx.strokeStyle = "#0f172a";
  ctx.lineWidth = 7;
  ctx.lineCap = "round";
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(128, 128);
  ctx.lineTo(128 + 56, 128 - 42);
  ctx.strokeStyle = "#1e293b";
  ctx.lineWidth = 5;
  ctx.lineCap = "round";
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(128, 128, 7, 0, Math.PI * 2);
  ctx.fillStyle = "#0369a1";
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates photovoltaic solar panel cell grid texture.
 */
export function createSolarPanelTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;

  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, "#0c4a6e");
  grad.addColorStop(0.5, "#0369a1");
  grad.addColorStop(1, "#1d4ed8");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = "rgba(186, 230, 253, 0.45)";
  ctx.lineWidth = 2;
  for (let x = 0; x <= 256; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }
  for (let y = 0; y <= 256; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates architectural tiled cladding texture for the pyramid roof tiers & hall roofs.
 */
export function createTiledCladdingTexture(
  baseHex: string,
  accentHex: string,
  cols = 10,
  rows = 6
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  const cw = 256 / cols;
  const ch = 256 / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if ((r + c) % 3 === 0) {
        ctx.fillStyle = accentHex;
        ctx.globalAlpha = 0.14;
        ctx.fillRect(c * cw, r * ch, cw, ch);
      }
    }
  }
  ctx.globalAlpha = 1;

  ctx.strokeStyle = "rgba(15, 23, 42, 0.25)";
  ctx.lineWidth = 2;
  for (let c = 0; c <= cols; c++) {
    ctx.beginPath();
    ctx.moveTo(c * cw, 0);
    ctx.lineTo(c * cw, 256);
    ctx.stroke();
  }
  for (let r = 0; r <= rows; r++) {
    ctx.beginPath();
    ctx.moveTo(0, r * ch);
    ctx.lineTo(256, r * ch);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a realistic 2-story SVCE sky-blue & white academic wall with window bays and mullions.
 */
export function createAcademicFacadeTexture(repeatX = 4): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;

  // Powder-blue stucco base matching SVCE buildings
  ctx.fillStyle = "#81c8ef";
  ctx.fillRect(0, 0, 256, 256);

  // Horizontal white floor bands (Ground + 1st Floor + Roof Cornice)
  ctx.fillStyle = "#f1f5f9";
  ctx.fillRect(0, 0, 256, 18);
  ctx.fillRect(0, 122, 256, 16);
  ctx.fillRect(0, 240, 256, 16);

  // Window bays on 2 floors
  for (let col = 0; col < 4; col++) {
    const x = 14 + col * 62;
    // Upper floor window
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(x, 34, 42, 68);
    ctx.fillStyle = "#38bdf8";
    ctx.globalAlpha = 0.28;
    ctx.fillRect(x + 3, 37, 16, 62);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 3;
    ctx.strokeRect(x, 34, 42, 68);

    // Lower floor window/door
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(x, 152, 42, 72);
    ctx.fillStyle = "#38bdf8";
    ctx.globalAlpha = 0.25;
    ctx.fillRect(x + 3, 155, 16, 66);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = "#e2e8f0";
    ctx.strokeRect(x, 152, 42, 72);

    // Vertical pilaster ribs
    ctx.fillStyle = "#bae6fd";
    ctx.fillRect(x - 10, 18, 6, 222);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(repeatX, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates warm sandstone courtyard paver texture.
 */
export function createPlazaPaverTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#d9c6b0";
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = "rgba(120, 98, 76, 0.28)";
  ctx.lineWidth = 2;
  for (let y = 0; y <= 256; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  for (let x = 0; x <= 256; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 5);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates painted blue/white SVCE basketball court texture.
 */
export function createBasketballCourtTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#1d4ed8";
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = "#f8fafc";
  ctx.lineWidth = 5;
  ctx.strokeRect(12, 12, 488, 232);

  // Center line & circle
  ctx.beginPath();
  ctx.moveTo(256, 12);
  ctx.lineTo(256, 244);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(256, 128, 36, 0, Math.PI * 2);
  ctx.stroke();

  // Key & 3pt arcs
  ctx.strokeRect(12, 78, 72, 100);
  ctx.strokeRect(428, 78, 72, 100);
  ctx.beginPath();
  ctx.arc(48, 128, 86, -Math.PI / 2, Math.PI / 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(464, 128, 86, Math.PI / 2, (3 * Math.PI) / 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a vertical water-level graduation gauge strip for cutaway tanks.
 */
export function createWaterGaugeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
  ctx.fillRect(0, 0, 64, 256);

  ctx.strokeStyle = "#38bdf8";
  ctx.fillStyle = "#e0f2fe";
  ctx.font = "bold 14px monospace";

  for (let i = 0; i <= 10; i++) {
    const y = 240 - i * 22;
    const major = i % 2 === 0;
    ctx.beginPath();
    ctx.moveTo(4, y);
    ctx.lineTo(major ? 26 : 16, y);
    ctx.lineWidth = major ? 2.5 : 1.5;
    ctx.stroke();
    if (major && i > 0 && i < 10) {
      ctx.fillText(`${i * 10}%`, 29, y + 5);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
