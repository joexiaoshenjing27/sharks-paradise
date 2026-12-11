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

const _roundedBoxCache = new Map();

/**
 * High-detail rounded bevelled box geometry using ExtrudeGeometry (cached by quantized dims).
 * Eliminates sharp-cornered BoxGeometry primitives across cabinets, frames, keypads, architecture, and props.
 */
export function createRoundedBoxGeometry(w, h, d, radius = 0.04, bevelSegments = 5) {
  const minDim = Math.max(0.004, Math.min(w, h, d));
  const r = Math.max(0.001, Math.min(radius, minDim * 0.34));
  const key = `${w.toFixed(4)}_${h.toFixed(4)}_${d.toFixed(4)}_${r.toFixed(4)}_${bevelSegments}`;
  if (_roundedBoxCache.has(key)) return _roundedBoxCache.get(key);

  const innerW = Math.max(0.001, w - r * 2);
  const innerH = Math.max(0.001, h - r * 2);
  const hw = innerW / 2;
  const hh = innerH / 2;

  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, hh);
  shape.lineTo(-hw, hh);
  shape.closePath();

  const extrudeDepth = Math.max(0.001, d - r * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: extrudeDepth,
    bevelEnabled: true,
    bevelSegments,
    steps: 1,
    bevelSize: r,
    bevelThickness: r,
    curveSegments: 14,
  });
  geo.center();
  geo.computeVertexNormals();

  // Normalize box-projected 0..1 UVs (matching BoxGeometry orientation on all 6 faces)
  // so canvas textures (buttons, felt zones, checkerboards, signs) map cleanly without distortion.
  const posAttr = geo.attributes.position;
  const normAttr = geo.attributes.normal;
  const uvAttr = geo.attributes.uv;
  if (posAttr && normAttr && uvAttr) {
    const invW = 1 / Math.max(0.0001, w);
    const invH = 1 / Math.max(0.0001, h);
    const invD = 1 / Math.max(0.0001, d);
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const y = posAttr.getY(i);
      const z = posAttr.getZ(i);
      const nx = normAttr.getX(i);
      const ny = normAttr.getY(i);
      const nz = normAttr.getZ(i);
      const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
      let u, v;
      if (ay >= ax && ay >= az) {
        u = x * invW + 0.5;
        v = ny > 0 ? (0.5 - z * invD) : (0.5 + z * invD);
      } else if (az >= ax) {
        u = nz > 0 ? (x * invW + 0.5) : (0.5 - x * invW);
        v = y * invH + 0.5;
      } else {
        u = nx > 0 ? (0.5 - z * invD) : (z * invD + 0.5);
        v = y * invH + 0.5;
      }
      uvAttr.setXY(i, u, v);
    }
    uvAttr.needsUpdate = true;
  }

  _roundedBoxCache.set(key, geo);
  return geo;
}

/**
 * Bevelled rounded-corner playing card mesh (replaces sharp BoxGeometry cards).
 * Top (+Y) displays faceMat; bottom (-Y) displays backMat.
 */
export function createRoundedCardMesh(w, d, thickness, faceMat, backMat, edgeMat = null) {
  const card = new THREE.Group();
  const r = Math.min(w, d) * 0.085;
  const core = new THREE.Mesh(
    createRoundedBoxGeometry(w, thickness, d, Math.min(thickness * 0.4, 0.0018), 2),
    edgeMat || MATS.ceramic(0xf8fafc)
  );
  core.castShadow = true;
  card.add(core);

  const faceGeo = new THREE.PlaneGeometry(w - r * 0.35, d - r * 0.35);
  const topFace = new THREE.Mesh(faceGeo, faceMat);
  topFace.rotation.x = -Math.PI / 2;
  topFace.position.y = thickness * 0.5 + 0.0007;
  const botFace = new THREE.Mesh(faceGeo, backMat);
  botFace.rotation.x = Math.PI / 2;
  botFace.position.y = -thickness * 0.5 - 0.0007;
  card.add(topFace, botFace);
  return card;
}

/**
 * Bevelled glossy rounded casino die (replaces sharp BoxGeometry dice).
 * faceMats order matches BoxGeometry: [+X, -X, +Y, -Y, +Z, -Z].
 */
export function createRoundedDieMesh(size, faceMats, bodyMat = null) {
  const die = new THREE.Group();
  const body = new THREE.Mesh(
    createRoundedBoxGeometry(size, size, size, size * 0.18, 4),
    bodyMat || MATS.glossyPlastic(0xb91c1c)
  );
  body.castShadow = true;
  die.add(body);

  const faceSize = size * 0.74;
  const half = size * 0.5 + 0.0008;
  const planeGeo = new THREE.PlaneGeometry(faceSize, faceSize);
  const placements = [
    { pos: [half, 0, 0],  rot: [0, Math.PI / 2, 0] },  // +X
    { pos: [-half, 0, 0], rot: [0, -Math.PI / 2, 0] }, // -X
    { pos: [0, half, 0],  rot: [-Math.PI / 2, 0, 0] }, // +Y
    { pos: [0, -half, 0], rot: [Math.PI / 2, 0, 0] },  // -Y
    { pos: [0, 0, half],  rot: [0, 0, 0] },            // +Z
    { pos: [0, 0, -half], rot: [0, Math.PI, 0] },      // -Z
  ];
  placements.forEach((p, i) => {
    const fm = faceMats[i];
    if (!fm) return;
    const f = new THREE.Mesh(planeGeo, fm);
    f.position.set(...p.pos);
    f.rotation.set(...p.rot);
    die.add(f);
  });
  return die;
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
 * Procedural fine grain normal map for matte/satin painted surfaces, stucco, concrete, and turf.
 */
export function createMicroGrainNormalMap(strength = 1.1, repeatX = 4, repeatY = 4) {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 4200; i++) {
    const x = (i * 59) % 128;
    const y = (i * 101) % 128;
    const v = 92 + ((i * 37) % 72);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(x, y, 2, 2);
  }
  return heightCanvasToNormalTexture(c, strength, repeatX, repeatY);
}

/**
 * Procedural lush outdoor grass lawn albedo + turf normal map.
 */
export function createGrassMaps(repeat = 26) {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#2d8a4e';
  ctx.fillRect(0, 0, 256, 256);
  const shades = ['#349e58', '#257540', '#38a85c', '#206c39', '#42b665'];
  let seed = 1337;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 6500; i++) {
    const x = Math.floor(rand() * 256);
    const y = Math.floor(rand() * 256);
    ctx.fillStyle = shades[i % shades.length];
    ctx.fillRect(x, y, 2, 3 + (i % 3));
  }
  const map = wrapTexture(c, repeat, repeat, true);
  const normalMap = createMicroGrainNormalMap(1.3, repeat, repeat);
  return { map, normalMap };
}

/**
 * Procedural asphalt road surface albedo + aggregate normal map.
 */
export function createAsphaltMaps(repeatX = 18, repeatY = 3) {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#2a3342';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 7200; i++) {
    const x = (i * 61) % 256;
    const y = (i * 127) % 256;
    const v = 32 + ((i * 23) % 34);
    ctx.fillStyle = `rgb(${v},${v + 4},${v + 10})`;
    ctx.fillRect(x, y, 2, 2);
  }
  const map = wrapTexture(c, repeatX, repeatY, true);
  const normalMap = createMicroGrainNormalMap(2.1, repeatX, repeatY);
  return { map, normalMap };
}

/**
 * Procedural corrugated cardboard albedo + fluted ridge normal map.
 */
export function createCardboardMaps(repeat = 2) {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#b9834e';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) {
    const ridge = Math.sin(y * 0.65) * 0.5 + 0.5;
    ctx.fillStyle = ridge > 0.5 ? 'rgba(255,225,180,0.08)' : 'rgba(65,35,10,0.12)';
    ctx.fillRect(0, y, 256, 1);
  }
  for (let i = 0; i < 2200; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,240,210,0.05)' : 'rgba(55,30,10,0.06)';
    ctx.fillRect((i * 43) % 256, (i * 97) % 256, 3, 1);
  }
  // Packing tape strip along middle
  ctx.fillStyle = 'rgba(217, 179, 120, 0.42)';
  ctx.fillRect(0, 114, 256, 28);
  const map = wrapTexture(c, repeat, repeat, true);

  const hc = makeCanvas(128, 128);
  const hctx = hc.getContext('2d');
  for (let y = 0; y < 128; y++) {
    const v = Math.round(128 + Math.sin(y * 0.9) * 32);
    hctx.fillStyle = `rgb(${v},${v},${v})`;
    hctx.fillRect(0, y, 128, 1);
  }
  const normalMap = heightCanvasToNormalTexture(hc, 1.4, repeat, repeat);
  return { map, normalMap };
}

/**
 * Procedural water ripple normal map.
 */
export function createWaterNormalMap(repeat = 3) {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  for (let y = 0; y < 128; y++) {
    for (let x = 0; x < 128; x++) {
      const w1 = Math.sin(x * 0.196 + Math.sin(y * 0.098) * 1.4);
      const w2 = Math.cos(y * 0.245 + Math.cos(x * 0.147) * 1.2);
      const v = Math.round(128 + (w1 + w2) * 38);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return heightCanvasToNormalTexture(c, 1.8, repeat, repeat);
}

/**
 * Procedural brushed hazard-stripe industrial metal albedo + brushed normal map.
 */
export function createHazardMetalMaps(repeat = 2) {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#eab308';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#18181b';
  for (let i = -256; i < 512; i += 48) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 24, 0);
    ctx.lineTo(i - 232, 256);
    ctx.lineTo(i - 256, 256);
    ctx.closePath();
    ctx.fill();
  }
  // Subtle metallic wear scratches
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 40; i++) {
    const x = (i * 47) % 256;
    const y = (i * 83) % 256;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo((x + 28) % 256, y + (i % 5) - 2);
    ctx.stroke();
  }
  const map = wrapTexture(c, repeat, repeat, true);
  const { normalMap, roughnessMap } = createBrushedMetalMaps(repeat);
  return { map, normalMap, roughnessMap };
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
    return this.get(`marble_${base}_${vein}`, () => new THREE.MeshPhysicalMaterial({
      map: createMarbleTexture(base, vein, 2),
      normalMap: createMicroGrainNormalMap(0.45, 2, 2),
      normalScale: new THREE.Vector2(0.18, 0.18),
      roughness: Math.min(0.26, CONFIG.RENDER.ROUGHNESS.marble),
      metalness: 0.0,
      clearcoat: 0.65,
      clearcoatRoughness: 0.18,
    }), false);
  }

  carpet(floorNum = 1) {
    return this.get(`carpet_${floorNum}`, () => new THREE.MeshStandardMaterial({
      map: createCarpetTexture(floorNum, 10),
      normalMap: createFeltNormalMap(10),
      normalScale: new THREE.Vector2(0.48, 0.48),
      roughness: CONFIG.RENDER.ROUGHNESS.carpet,
      metalness: 0.0,
    }), false);
  }

  fabric(hex = 0x14b8a6) {
    return this.get(`fabric_${hex}`, () => new THREE.MeshStandardMaterial({
      color: hex,
      normalMap: createFeltNormalMap(4),
      normalScale: new THREE.Vector2(0.32, 0.32),
      roughness: CONFIG.RENDER.ROUGHNESS.fabric,
      metalness: 0.0,
    }), false);
  }

  painted(hex = 0x1e293b) {
    return this.get(`painted_${hex}`, () => new THREE.MeshStandardMaterial({
      color: hex,
      normalMap: createMicroGrainNormalMap(0.65, 3, 3),
      normalScale: new THREE.Vector2(0.14, 0.14),
      roughness: CONFIG.RENDER.ROUGHNESS.painted,
      metalness: 0.06,
    }), false);
  }

  stucco(hex = 0xf8fafc) {
    return this.get(`stucco_${hex}`, () => new THREE.MeshStandardMaterial({
      color: hex,
      normalMap: createMicroGrainNormalMap(1.35, 5, 5),
      normalScale: new THREE.Vector2(0.32, 0.32),
      roughness: 0.80,
      metalness: 0.0,
    }), false);
  }

  carPaint(hex = 0x0f172a) {
    return this.get(`carPaint_${hex}`, () => new THREE.MeshPhysicalMaterial({
      color: hex,
      roughness: 0.20,
      metalness: 0.28,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    }), true);
  }

  glossyPlastic(hex = 0xef4444) {
    return this.get(`glossyPlastic_${hex}`, () => new THREE.MeshPhysicalMaterial({
      color: hex,
      roughness: 0.26,
      metalness: 0.02,
      clearcoat: 0.72,
      clearcoatRoughness: 0.14,
    }), false);
  }

  satinMetal(hex = 0x475569) {
    return this.get(`satinMetal_${hex}`, () => {
      const maps = createBrushedMetalMaps(2);
      return new THREE.MeshStandardMaterial({
        color: hex,
        metalness: 0.82,
        roughness: 0.30,
        normalMap: maps.normalMap,
        normalScale: new THREE.Vector2(0.28, 0.28),
      });
    }, true);
  }

  ceramic(hex = 0xf8fafc) {
    return this.get(`ceramic_${hex}`, () => new THREE.MeshPhysicalMaterial({
      color: hex,
      roughness: 0.20,
      metalness: 0.0,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
    }), false);
  }

  grass() {
    return this.get('grass_lawn', () => {
      const maps = createGrassMaps(28);
      return new THREE.MeshStandardMaterial({
        map: maps.map,
        normalMap: maps.normalMap,
        normalScale: new THREE.Vector2(0.55, 0.55),
        roughness: 0.88,
        metalness: 0.0,
      });
    }, false);
  }

  asphalt() {
    return this.get('asphalt_road', () => {
      const maps = createAsphaltMaps(20, 3);
      return new THREE.MeshStandardMaterial({
        map: maps.map,
        normalMap: maps.normalMap,
        normalScale: new THREE.Vector2(0.60, 0.60),
        roughness: 0.86,
        metalness: 0.0,
      });
    }, false);
  }

  concrete(hex = 0xd6d3d1) {
    return this.get(`concrete_${hex}`, () => new THREE.MeshStandardMaterial({
      color: hex,
      normalMap: createMicroGrainNormalMap(1.5, 8, 8),
      normalScale: new THREE.Vector2(0.38, 0.38),
      roughness: 0.84,
      metalness: 0.0,
    }), false);
  }

  cardboard() {
    return this.get('cardboard_kraft', () => {
      const maps = createCardboardMaps(2);
      return new THREE.MeshStandardMaterial({
        map: maps.map,
        normalMap: maps.normalMap,
        normalScale: new THREE.Vector2(0.45, 0.45),
        roughness: 0.88,
        metalness: 0.0,
        side: THREE.DoubleSide,
      });
    }, false);
  }

  foliage(hex = 0x16a34a) {
    return this.get(`foliage_${hex}`, () => new THREE.MeshStandardMaterial({
      color: hex,
      normalMap: createMicroGrainNormalMap(1.6, 4, 4),
      normalScale: new THREE.Vector2(0.42, 0.42),
      roughness: 0.74,
      metalness: 0.0,
    }), false);
  }

  water(hex = 0x22d3ee) {
    return this.get(`water_${hex}`, () => new THREE.MeshPhysicalMaterial({
      color: hex,
      normalMap: createWaterNormalMap(3),
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.12,
      metalness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      transparent: true,
      opacity: 0.84,
    }), false);
  }

  hazardMetal() {
    return this.get('hazard_metal', () => {
      const maps = createHazardMetalMaps(2);
      return new THREE.MeshStandardMaterial({
        map: maps.map,
        normalMap: maps.normalMap,
        normalScale: new THREE.Vector2(0.32, 0.32),
        roughnessMap: maps.roughnessMap,
        roughness: 0.40,
        metalness: 0.52,
      });
    }, true);
  }

  glass() {
    return this.get('glass', () => new THREE.MeshPhysicalMaterial({
      color: 0xdbeafe,
      transmission: 0.82,
      opacity: 1,
      transparent: true,
      roughness: 0.10,
      metalness: 0.0,
      ior: 1.48,
      thickness: 0.08,
      clearcoat: 0.8,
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
