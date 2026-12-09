import * as THREE from 'three';
import { CONFIG } from './config.js';
import { i18n } from './i18n.js';

/**
 * Procedural PBR Texture, Normal/Roughness Map, High-Res Bevelled Geometry & Material Library
 * - Strict PBR calibration: metalness = 0 on all non-metals, realistic roughness, controlled envMapIntensity
 * - Procedural normal & roughness maps (wood grain, felt fibers, brushed metal, leather stitching, marble, pebbles)
 * - Rounded bevelled box & high-segment lathe geometry helpers (no sharp-cornered primitives)
 * - Live reflections scaling hook for Graphics Settings
 */

export const FONT_STACK = '"Noto Sans SC", "Microsoft YaHei", "PingFang SC", "Inter", sans-serif';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function wrapTexture(canvas, repeatX = 1, repeatY = 1, isColor = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Converts a grayscale height canvas into a tangent-space RGB normal map texture.
 */
function heightCanvasToNormalTexture(heightCanvas, strength = 2.0, repeatX = 1, repeatY = 1) {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d');
  const src = srcCtx.getImageData(0, 0, w, h).data;

  const outCanvas = makeCanvas(w, h);
  const outCtx = outCanvas.getContext('2d');
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const sample = (x, y) => {
    const cx = (x + w) % w;
    const cy = (y + h) % h;
    return src[(cy * w + cx) * 4] / 255.0;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const hL = sample(x - 1, y);
      const hR = sample(x + 1, y);
      const hD = sample(x, y - 1);
      const hU = sample(x, y + 1);
      const dx = (hL - hR) * strength;
      const dy = (hD - hU) * strength;
      const dz = 1.0;
      const invLen = 1.0 / Math.hypot(dx, dy, dz);
      const idx = (y * w + x) * 4;
      dst[idx]     = Math.round((dx * invLen * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((dy * invLen * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  outCtx.putImageData(outImg, 0, 0);
  return wrapTexture(outCanvas, repeatX, repeatY, false);
}

/**
 * High-detail rounded bevelled box geometry using ExtrudeGeometry.
 * Eliminates sharp-cornered boxes across cabinets, frames, keypads, and props.
 */
export function createRoundedBoxGeometry(w, h, d, radius = 0.04, bevelSegments = 4) {
  const r = Math.min(radius, w * 0.24, h * 0.24, d * 0.24);
  const innerW = Math.max(0.002, w - r * 2);
  const innerH = Math.max(0.002, h - r * 2);
  const hw = innerW / 2;
  const hh = innerH / 2;

  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, hh);
  shape.lineTo(-hw, hh);
  shape.closePath();

  const extrudeDepth = Math.max(0.002, d - r * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: extrudeDepth,
    bevelEnabled: true,
    bevelSegments,
    steps: 1,
    bevelSize: r,
    bevelThickness: r,
    curveSegments: 12,
  });
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

/**
 * High-segment smooth lathe geometry helper (default 56 radial segments).
 */
export function createHighResLathe(points2D, segments = 56) {
  const pts = points2D.map(([x, y]) => new THREE.Vector2(Math.max(0.0005, x), y));
  const geo = new THREE.LatheGeometry(pts, segments);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Woven casino felt albedo + procedural fiber normal map.
 */
export function createFeltTexture(baseColor = '#0f6a3b', repeat = 3) {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 5200; i++) {
    const x = (i * 73) % 256;
    const y = (i * 137) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.065)';
    ctx.fillRect(x, y, 2, 1);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.02)';
  ctx.lineWidth = 1;
  for (let i = -256; i < 512; i += 6) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 256, 256);
    ctx.stroke();
  }
  return wrapTexture(c, repeat, repeat, true);
}

export function createFeltNormalMap(repeat = 3) {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 3600; i++) {
    const x = (i * 47) % 128;
    const y = (i * 89) % 128;
    const v = 96 + ((i * 29) % 64);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(x, y, 2, 1);
  }
  return heightCanvasToNormalTexture(c, 1.4, repeat, repeat);
}

/**
 * Wood grain albedo + procedural grain normal map + roughness variation map.
 */
export function createWoodTexture(base = '#5c2d16', dark = '#361708', repeatX = 2, repeatY = 2) {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) {
    const wave = Math.sin(y * 0.14) * 0.5 + Math.sin(y * 0.043) * 0.5;
    ctx.fillStyle = wave > 0.1 ? 'rgba(255,210,160,0.05)' : 'rgba(0,0,0,0.12)';
    ctx.fillRect(0, y, 256, 1);
  }
  ctx.strokeStyle = dark;
  ctx.globalAlpha = 0.30;
  for (let i = 0; i < 32; i++) {
    ctx.lineWidth = 1 + (i % 3);
    ctx.beginPath();
    const y0 = (i * 8.1) % 256;
    ctx.moveTo(0, y0);
    ctx.bezierCurveTo(85, y0 + Math.sin(i) * 14, 170, y0 - Math.cos(i) * 14, 256, y0);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  return wrapTexture(c, repeatX, repeatY, true);
}

export function createWoodMaps(repeatX = 2, repeatY = 2) {
  const hCanvas = makeCanvas(128, 128);
  const ctx = hCanvas.getContext('2d');
  ctx.fillStyle = '#888888';
  ctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y++) {
    const g = Math.round(120 + Math.sin(y * 0.32) * 26 + Math.sin(y * 0.11) * 14);
    ctx.fillStyle = `rgb(${g},${g},${g})`;
    ctx.fillRect(0, y, 128, 1);
  }
  ctx.strokeStyle = '#505050';
  for (let i = 0; i < 20; i++) {
    ctx.lineWidth = 1;
    const y0 = (i * 6.5) % 128;
    ctx.beginPath();
    ctx.moveTo(0, y0);
    ctx.bezierCurveTo(42, y0 + Math.sin(i) * 7, 86, y0 - Math.cos(i) * 7, 128, y0);
    ctx.stroke();
  }
  const normalMap = heightCanvasToNormalTexture(hCanvas, 1.35, repeatX, repeatY);

  // Subtle roughness map (centered near 0.85-1.0 so roughness scalar controls exact target)
  const rCanvas = makeCanvas(128, 128);
  const rCtx = rCanvas.getContext('2d');
  rCtx.fillStyle = '#dcdcdc';
  rCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y++) {
    const v = Math.round(212 + Math.sin(y * 0.25) * 24);
    rCtx.fillStyle = `rgb(${v},${v},${v})`;
    rCtx.fillRect(0, y, 128, 1);
  }
  const roughnessMap = wrapTexture(rCanvas, repeatX, repeatY, false);
  return { normalMap, roughnessMap };
}

/**
 * Brushed metal & fine scratch normal/roughness maps.
 */
export function createBrushedMetalMaps(repeat = 2) {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y++) {
    const v = 112 + ((y * 37) % 34);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(0, y, 128, 1);
  }
  // Fine micro-scratches
  ctx.strokeStyle = 'rgba(200,200,200,0.28)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 22; i++) {
    const x = (i * 29) % 128;
    const y = (i * 53) % 128;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo((x + 18 + (i % 15)) % 128, (y + (i % 3) - 1 + 128) % 128);
    ctx.stroke();
  }
  const normalMap = heightCanvasToNormalTexture(c, 0.85, repeat, repeat);
  const roughnessMap = wrapTexture(c, repeat, repeat, false);
  return { normalMap, roughnessMap };
}

/**
 * Stitched leather armrest texture + normal map.
 */
export function createLeatherMaps(baseColor = '#2b1610', repeatX = 4, repeatY = 1) {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 1800; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect((i * 31) % 128, (i * 67) % 128, 2, 2);
  }
  // Decorative seam stitching
  ctx.strokeStyle = '#d4a373';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  ctx.moveTo(0, 18); ctx.lineTo(128, 18);
  ctx.moveTo(0, 110); ctx.lineTo(128, 110);
  ctx.stroke();
  ctx.setLineDash([]);
  const map = wrapTexture(c, repeatX, repeatY, true);

  const hc = makeCanvas(128, 128);
  const hctx = hc.getContext('2d');
  hctx.fillStyle = '#808080';
  hctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 1600; i++) {
    const v = 110 + ((i * 19) % 36);
    hctx.fillStyle = `rgb(${v},${v},${v})`;
    hctx.fillRect((i * 31) % 128, (i * 67) % 128, 2, 2);
  }
  hctx.strokeStyle = '#ffffff';
  hctx.lineWidth = 2;
  hctx.setLineDash([6, 5]);
  hctx.beginPath();
  hctx.moveTo(0, 18); hctx.lineTo(128, 18);
  hctx.moveTo(0, 110); hctx.lineTo(128, 110);
  hctx.stroke();
  const normalMap = heightCanvasToNormalTexture(hc, 1.5, repeatX, repeatY);
  return { map, normalMap };
}

/**
 * Veined marble texture for pillars, counters, and luxury trims.
 */
export function createMarbleTexture(base = '#e2e8f0', vein = '#94a3b8', repeat = 2) {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 18; i++) {
    ctx.strokeStyle = vein;
    ctx.globalAlpha = 0.14 + (i % 4) * 0.05;
    ctx.lineWidth = 1 + (i % 3) * 0.8;
    ctx.beginPath();
    let x = (i * 37) % 256;
    let y = 0;
    ctx.moveTo(x, y);
    for (let s = 1; s <= 8; s++) {
      x += Math.sin(i * 2.1 + s * 1.3) * 24;
      y = s * 32;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  return wrapTexture(c, repeat, repeat, true);
}

/**
 * Distinct per-floor geometric casino carpet pattern.
 */
export function createCarpetTexture(floorNum = 1, repeat = 8) {
  const palettes = {
    1: { bg: '#2c0b3d', a: '#ec4899', b: '#facc15', c: '#4c1d95' },
    2: { bg: '#082f49', a: '#38bdf8', b: '#e0f2fe', c: '#0c4a6e' },
    3: { bg: '#3b090e', a: '#facc15', b: '#dc2626', c: '#5c1118' },
    4: { bg: '#111116', a: '#f59e0b', b: '#52525b', c: '#1f1f27' },
  };
  const pal = palettes[floorNum] || palettes[1];
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = pal.bg;
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 2400; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.05)';
    ctx.fillRect((i * 53) % 256, (i * 97) % 256, 2, 2);
  }

  ctx.strokeStyle = pal.c;
  ctx.lineWidth = 8;
  ctx.strokeRect(12, 12, 232, 232);

  ctx.strokeStyle = pal.a;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(128, 18); ctx.lineTo(238, 128); ctx.lineTo(128, 238); ctx.lineTo(18, 128); ctx.closePath();
  ctx.stroke();

  ctx.strokeStyle = pal.b;
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(128, 128, 48, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = pal.b;
  ctx.globalAlpha = 0.35;
  for (const [cx, cy] of [[128, 128], [24, 24], [232, 24], [24, 232], [232, 232]]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 10, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  return wrapTexture(c, repeat, repeat, true);
}

/**
 * Crisp playing card face texture (rank + suit).
 */
export function createCardFaceTexture(rank = 'A', suit = '♠') {
  const c = makeCanvas(192, 268);
  const ctx = c.getContext('2d');
  const isRed = suit === '♥' || suit === '♦';
  ctx.fillStyle = '#fffdf7';
  ctx.fillRect(0, 0, 192, 268);
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 6;
  ctx.strokeRect(5, 5, 182, 258);

  ctx.fillStyle = isRed ? '#dc2626' : '#0f172a';
  ctx.font = `900 34px ${FONT_STACK}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(rank, 16, 14);
  ctx.font = `30px ${FONT_STACK}`;
  ctx.fillText(suit, 16, 50);

  ctx.font = `900 84px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(suit, 96, 138);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Striped poker chip edge & top texture.
 */
export function createChipTexture(mainColor = '#ef4444', stripeColor = '#ffffff') {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  ctx.fillStyle = mainColor;
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = stripeColor;
  ctx.lineWidth = 10;
  ctx.setLineDash([14, 14]);
  ctx.beginPath();
  ctx.arc(64, 64, 52, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#fffbeb';
  ctx.beginPath();
  ctx.arc(64, 64, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = mainColor;
  ctx.font = `900 22px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('$', 64, 65);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Live bilingual 3D canvas sign texture helper.
 * Controlled emissive intensity so signs are crisp and readable without blowing out to white.
 */
export function createBilingualSignMaterial(drawFn, width = 512, height = 160, emissiveIntensity = CONFIG.RENDER.EMISSIVE_INTENSITY_SIGN) {
  const canvas = makeCanvas(width, height);
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

  const redraw = () => {
    ctx.clearRect(0, 0, width, height);
    drawFn(ctx, width, height, FONT_STACK);
    tex.needsUpdate = true;
  };
  i18n.registerCanvasSign(redraw);

  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    emissiveMap: tex,
    emissive: new THREE.Color(0xe2e8f0),
    emissiveIntensity,
    roughness: CONFIG.RENDER.ROUGHNESS.plastic,
    metalness: 0.0,
    envMapIntensity: CONFIG.RENDER.ENV_MAP_INTENSITY_DEFAULT,
  });
  MATS.registerMaterial(mat, false);
  return mat;
}

/**
 * Shared PBR material palette with strict roughness, zero metalness on non-metals,
 * procedural normal/roughness maps, and live reflections slider scaling.
 */
class MaterialLibrary {
  constructor() {
    this.cache = new Map();
    this.registered = []; // { mat, baseEnv }
    this.reflectionsScale = 1.0;
  }

  registerMaterial(mat, isMetal = false) {
    const baseEnv = isMetal
      ? CONFIG.RENDER.ENV_MAP_INTENSITY_METAL
      : CONFIG.RENDER.ENV_MAP_INTENSITY_DEFAULT;
    mat.envMapIntensity = baseEnv * this.reflectionsScale;
    this.registered.push({ mat, baseEnv });
    return mat;
  }

  applyReflectionsScale(scale = 1.0) {
    this.reflectionsScale = Math.max(0, Math.min(2.0, scale));
    for (const entry of this.registered) {
      entry.mat.envMapIntensity = entry.baseEnv * this.reflectionsScale;
    }
  }

  get(key, factory, isMetal = false) {
    if (!this.cache.has(key)) {
      const mat = factory();
      this.registerMaterial(mat, isMetal);
      this.cache.set(key, mat);
    }
    return this.cache.get(key);
  }

  chrome() {
    return this.get('chrome', () => {
      const maps = createBrushedMetalMaps(2);
      return new THREE.MeshStandardMaterial({
        color: 0xd8e0ea,
        metalness: 0.92,
        roughness: CONFIG.RENDER.ROUGHNESS.chrome,
        normalMap: maps.normalMap,
        normalScale: new THREE.Vector2(0.18, 0.18),
      });
    }, true);
  }

  brushedSteel() {
    return this.get('brushedSteel', () => {
      const maps = createBrushedMetalMaps(2);
      return new THREE.MeshStandardMaterial({
        color: 0x8b99ab,
        metalness: 0.84,
        roughness: CONFIG.RENDER.ROUGHNESS.brushedSteel,
        normalMap: maps.normalMap,
        normalScale: new THREE.Vector2(0.32, 0.32),
      });
    }, true);
  }

  gold() {
    return this.get('gold', () => {
      const maps = createBrushedMetalMaps(2);
      return new THREE.MeshStandardMaterial({
        color: 0xd9a226,
        metalness: 0.88,
        roughness: CONFIG.RENDER.ROUGHNESS.gold,
        normalMap: maps.normalMap,
        normalScale: new THREE.Vector2(0.22, 0.22),
      });
    }, true);
  }

  lacqueredWood(variant = 'mahogany') {
    return this.get(`wood_${variant}`, () => {
      const cols = variant === 'walnut' ? ['#4a2b18', '#261409'] : ['#6b2217', '#380e08'];
      const maps = createWoodMaps(2, 2);
      return new THREE.MeshStandardMaterial({
        map: createWoodTexture(cols[0], cols[1], 2, 2),
        normalMap: maps.normalMap,
        normalScale: new THREE.Vector2(0.38, 0.38),
        roughnessMap: maps.roughnessMap,
        roughness: CONFIG.RENDER.ROUGHNESS.wood,
        metalness: 0.0,
      });
    }, false);
  }

  leather(color = '#2b1610') {
    return this.get(`leather_${color}`, () => {
      const maps = createLeatherMaps(color, 4, 1);
      return new THREE.MeshStandardMaterial({
        map: maps.map,
        normalMap: maps.normalMap,
        normalScale: new THREE.Vector2(0.45, 0.45),
        roughness: CONFIG.RENDER.ROUGHNESS.leather,
        metalness: 0.0,
      });
    }, false);
  }

  felt(color = '#0f6a3b') {
    return this.get(`felt_${color}`, () => new THREE.MeshStandardMaterial({
      map: createFeltTexture(color, 3),
      normalMap: createFeltNormalMap(3),
      normalScale: new THREE.Vector2(0.35, 0.35),
      roughness: CONFIG.RENDER.ROUGHNESS.felt,
      metalness: 0.0,
    }), false);
  }

  marble(base = '#e2e8f0', vein = '#94a3b8') {
    return this.get(`marble_${base}_${vein}`, () => new THREE.MeshStandardMaterial({
      map: createMarbleTexture(base, vein, 2),
      roughness: CONFIG.RENDER.ROUGHNESS.marble,
      metalness: 0.0,
    }), false);
  }

  carpet(floorNum = 1) {
    return this.get(`carpet_${floorNum}`, () => new THREE.MeshStandardMaterial({
      map: createCarpetTexture(floorNum, 10),
      normalMap: createFeltNormalMap(10),
      normalScale: new THREE.Vector2(0.42, 0.42),
      roughness: CONFIG.RENDER.ROUGHNESS.carpet,
      metalness: 0.0,
    }), false);
  }

  fabric(hex = 0x14b8a6) {
    return this.get(`fabric_${hex}`, () => new THREE.MeshStandardMaterial({
      color: hex,
      normalMap: createFeltNormalMap(4),
      normalScale: new THREE.Vector2(0.28, 0.28),
      roughness: CONFIG.RENDER.ROUGHNESS.fabric,
      metalness: 0.0,
    }), false);
  }

  painted(hex = 0x1e293b) {
    return this.get(`painted_${hex}`, () => new THREE.MeshStandardMaterial({
      color: hex,
      roughness: CONFIG.RENDER.ROUGHNESS.painted,
      metalness: 0.0,
    }), false);
  }

  glass() {
    return this.get('glass', () => new THREE.MeshPhysicalMaterial({
      color: 0xdbeafe,
      transmission: 0.82,
      opacity: 1,
      transparent: true,
      roughness: 0.12,
      metalness: 0.0,
      ior: 1.48,
      thickness: 0.08,
    }), false);
  }

  neon(hex = 0xec4899, intensity = CONFIG.RENDER.EMISSIVE_INTENSITY_NEON) {
    const safeIntensity = Math.min(2.0, Math.max(0.8, intensity));
    return this.get(`neon_${hex}_${safeIntensity.toFixed(2)}`, () => new THREE.MeshStandardMaterial({
      color: hex,
      emissive: hex,
      emissiveIntensity: safeIntensity,
      roughness: CONFIG.RENDER.ROUGHNESS.plastic,
      metalness: 0.0,
    }), false);
  }
}

export const MATS = new MaterialLibrary();
