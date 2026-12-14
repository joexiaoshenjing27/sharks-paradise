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
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/** Fast deterministic tileable 2D value noise + fBm for organic stone/wood/grass/plaster textures. */
function hash2D(ix, iy, seed) {
  let n = (ix * 374761393 + iy * 668265263 + seed * 1442695041) | 0;
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
function smoothNoiseTile(x, y, period, seed) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const x0 = ((xi % period) + period) % period;
  const x1 = (x0 + 1) % period;
  const y0 = ((yi % period) + period) % period;
  const y1 = (y0 + 1) % period;
  const a = hash2D(x0, y0, seed);
  const b = hash2D(x1, y0, seed);
  const c = hash2D(x0, y1, seed);
  const d = hash2D(x1, y1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbmTile(u, v, basePeriod = 6, octaves = 3, seed = 17) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let p = basePeriod;
  for (let o = 0; o < octaves; o++) {
    sum += smoothNoiseTile(u * p, v * p, p, seed + o * 31) * amp;
    norm += amp;
    amp *= 0.5;
    p *= 2;
  }
  return sum / norm;
}

/**
 * Shared luxury Art-Deco architectural plaque renderer (replaces flat blocky signs).
 * Draws a brushed obsidian/mahogany gradient plate, champagne-gold double filigree frame,
 * corner ornaments, crisp drop-shadowed typography, and subtle glass specular sheen.
 */
export function drawLuxuryPlaque(ctx, w, h, mainText, subText = '', {
  bgTop = '#141722',
  bgBottom = '#090b12',
  accent = '#d4af37',
  subColor = '#e2e8f0',
} = {}) {
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, bgTop);
  grad.addColorStop(1, bgBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle vertical brushed metallic sheen
  const sheen = ctx.createLinearGradient(0, 0, w, h);
  sheen.addColorStop(0, 'rgba(255,255,255,0.09)');
  sheen.addColorStop(0.38, 'rgba(255,255,255,0.01)');
  sheen.addColorStop(0.52, 'rgba(255,255,255,0.05)');
  sheen.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, w, h);

  // Outer fine gold border + inner recessed hairline
  ctx.strokeStyle = accent;
  ctx.lineWidth = Math.max(3, Math.round(h * 0.028));
  ctx.strokeRect(8, 8, w - 16, h - 16);

  ctx.save();
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(18, 18, w - 36, h - 36);
  ctx.restore();

  // Art-Deco corner diamonds
  const cr = Math.max(5, Math.round(h * 0.04));
  ctx.fillStyle = accent;
  for (const [cx, cy] of [[18, 18], [w - 18, 18], [18, h - 18], [w - 18, h - 18]]) {
    ctx.beginPath();
    ctx.moveTo(cx, cy - cr);
    ctx.lineTo(cx + cr, cy);
    ctx.lineTo(cx, cy + cr);
    ctx.lineTo(cx - cr, cy);
    ctx.closePath();
    ctx.fill();
  }

  // Crisp metallic typography with subtle drop shadow
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const mainSize = Math.round(h * (mainText.length > 18 ? 0.175 : 0.225));
  ctx.font = `800 ${mainSize}px ${FONT_STACK}`;
  ctx.fillStyle = 'rgba(0,0,0,0.65)';
  ctx.fillText(mainText, w / 2 + 2, (subText ? h * 0.40 : h * 0.51) + 2, w - 56);
  ctx.fillStyle = accent;
  ctx.fillText(mainText, w / 2, subText ? h * 0.40 : h * 0.51, w - 56);

  if (subText) {
    // Thin decorative divider line
    ctx.save();
    ctx.globalAlpha = 0.38;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(w * 0.22, h * 0.59);
    ctx.lineTo(w * 0.78, h * 0.59);
    ctx.stroke();
    ctx.restore();

    const subSize = Math.round(h * 0.125);
    ctx.font = `600 ${subSize}px ${FONT_STACK}`;
    ctx.fillStyle = subColor;
    ctx.fillText(subText, w / 2, h * 0.74, w - 56);
  }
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
 * Procedural natural sun-dappled olive/meadow grass lawn albedo + organic turf normal map.
 */
export function createGrassMaps(repeat = 26) {
  const sz = 256;
  const c = makeCanvas(sz, sz);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(sz, sz);
  const d = img.data;
  const hc = makeCanvas(128, 128);
  const hctx = hc.getContext('2d');
  const himg = hctx.createImageData(128, 128);
  const hd = himg.data;

  for (let y = 0; y < sz; y++) {
    for (let x = 0; x < sz; x++) {
      const u = x / sz, v = y / sz;
      const macro = fbmTile(u, v, 5, 3, 101);
      const blade = fbmTile(u, v, 24, 2, 211);
      const dry = Math.max(0, macro - 0.62) * 1.4;
      const r = Math.round(48 + macro * 26 + blade * 16 + dry * 32);
      const g = Math.round(78 + macro * 34 + blade * 24 + dry * 12);
      const b = Math.round(38 + macro * 14 + blade * 10);
      const idx = (y * sz + x) * 4;
      d[idx] = Math.min(255, r);
      d[idx + 1] = Math.min(255, g);
      d[idx + 2] = Math.min(255, b);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  for (let y = 0; y < 128; y++) {
    for (let x = 0; x < 128; x++) {
      const n = fbmTile(x / 128, y / 128, 22, 3, 307);
      const val = Math.round(70 + n * 130);
      const idx = (y * 128 + x) * 4;
      hd[idx] = hd[idx + 1] = hd[idx + 2] = val;
      hd[idx + 3] = 255;
    }
  }
  hctx.putImageData(himg, 0, 0);
  const map = wrapTexture(c, repeat, repeat, true);
  const normalMap = heightCanvasToNormalTexture(hc, 1.85, repeat, repeat);
  return { map, normalMap };
}

/**
 * Procedural weathered dark tarmac asphalt road surface albedo + aggregate normal map.
 */
export function createAsphaltMaps(repeatX = 18, repeatY = 3) {
  const sz = 256;
  const c = makeCanvas(sz, sz);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(sz, sz);
  const d = img.data;
  for (let y = 0; y < sz; y++) {
    // Subtle wheel wear darkening bands along travel lanes
    const lane = Math.sin((y / sz) * Math.PI * 4) * 5;
    for (let x = 0; x < sz; x++) {
      const u = x / sz, v = y / sz;
      const patch = fbmTile(u, v, 6, 3, 409);
      const grit = hash2D(x, y, 503);
      const base = 36 + patch * 16 + grit * 14 - lane * 0.6;
      const idx = (y * sz + x) * 4;
      d[idx] = Math.max(18, Math.min(92, Math.round(base)));
      d[idx + 1] = Math.max(20, Math.min(95, Math.round(base + 1)));
      d[idx + 2] = Math.max(22, Math.min(100, Math.round(base + 3)));
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const map = wrapTexture(c, repeatX, repeatY, true);
  const normalMap = createMicroGrainNormalMap(2.3, repeatX, repeatY);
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
 * Organic cathedral-grain wood albedo + procedural pore normal & roughness maps.
 */
export function createWoodTexture(base = '#4f2014', dark = '#240c06', repeatX = 2, repeatY = 2) {
  const w = 256, h = 256;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  const bCol = new THREE.Color(base);
  const dCol = new THREE.Color(dark);
  const img = ctx.createImageData(w, h);
  const data = img.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = x / w, v = y / h;
      const warp = fbmTile(u, v, 4, 3, 613) * 1.85;
      const rings = Math.sin((v * 18.0 + warp * 4.5) * Math.PI) * 0.5 + 0.5;
      const fine = fbmTile(u * 2, v * 10, 8, 2, 719);
      const t = Math.min(1, Math.max(0, rings * 0.68 + fine * 0.32));
      const r = dCol.r + (bCol.r - dCol.r) * t;
      const g = dCol.g + (bCol.g - dCol.g) * t;
      const b = dCol.b + (bCol.b - dCol.b) * t;
      const idx = (y * w + x) * 4;
      data[idx] = Math.round(r * 255);
      data[idx + 1] = Math.round(g * 255);
      data[idx + 2] = Math.round(b * 255);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return wrapTexture(c, repeatX, repeatY, true);
}

export function createWoodMaps(repeatX = 2, repeatY = 2) {
  const sz = 128;
  const hCanvas = makeCanvas(sz, sz);
  const ctx = hCanvas.getContext('2d');
  const hImg = ctx.createImageData(sz, sz);
  const hd = hImg.data;
  const rCanvas = makeCanvas(sz, sz);
  const rCtx = rCanvas.getContext('2d');
  const rImg = rCtx.createImageData(sz, sz);
  const rd = rImg.data;

  for (let y = 0; y < sz; y++) {
    for (let x = 0; x < sz; x++) {
      const u = x / sz, v = y / sz;
      const warp = fbmTile(u, v, 4, 3, 613) * 1.85;
      const rings = Math.sin((v * 18.0 + warp * 4.5) * Math.PI) * 0.5 + 0.5;
      const pore = fbmTile(u * 2, v * 12, 8, 2, 719);
      const hVal = Math.round(92 + rings * 52 + pore * 28);
      const rVal = Math.round(185 + (1 - rings) * 48);
      const idx = (y * sz + x) * 4;
      hd[idx] = hd[idx + 1] = hd[idx + 2] = hVal;
      hd[idx + 3] = 255;
      rd[idx] = rd[idx + 1] = rd[idx + 2] = rVal;
      rd[idx + 3] = 255;
    }
  }
  ctx.putImageData(hImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  const normalMap = heightCanvasToNormalTexture(hCanvas, 1.45, repeatX, repeatY);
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
 * Organic fBm-veined Carrara / Nero Marquina luxury marble texture.
 */
export function createMarbleTexture(base = '#e2e8f0', vein = '#94a3b8', repeat = 2) {
  const sz = 256;
  const c = makeCanvas(sz, sz);
  const ctx = c.getContext('2d');
  const bCol = new THREE.Color(base);
  const vCol = new THREE.Color(vein);
  const img = ctx.createImageData(sz, sz);
  const data = img.data;
  for (let y = 0; y < sz; y++) {
    for (let x = 0; x < sz; x++) {
      const u = x / sz, v = y / sz;
      const n1 = fbmTile(u, v, 5, 4, 823);
      const n2 = fbmTile(u + 0.37, v + 0.19, 10, 3, 911);
      const veinRaw = Math.abs(Math.sin((u * 3.0 + v * 2.0 + n1 * 2.8) * Math.PI));
      const veinMask = Math.pow(1.0 - veinRaw, 5.5) * 0.68 + Math.pow(1.0 - Math.abs(Math.sin((u * 6.0 - v * 4.0 + n2 * 2.2) * Math.PI)), 9.0) * 0.35;
      const cloud = (n1 - 0.5) * 0.10;
      const t = Math.min(1, Math.max(0, veinMask));
      const r = Math.min(1, Math.max(0, bCol.r * (1 - t) + vCol.r * t + cloud));
      const g = Math.min(1, Math.max(0, bCol.g * (1 - t) + vCol.g * t + cloud));
      const b = Math.min(1, Math.max(0, bCol.b * (1 - t) + vCol.b * t + cloud));
      const idx = (y * sz + x) * 4;
      data[idx] = Math.round(r * 255);
      data[idx + 1] = Math.round(g * 255);
      data[idx + 2] = Math.round(b * 255);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return wrapTexture(c, repeat, repeat, true);
}

/**
 * Luxury Bellagio / Venetian Art-Deco woven jacquard casino carpet pattern (restrained, high-taste palette).
 */
export function createCarpetTexture(floorNum = 1, repeat = 10) {
  const palettes = {
    1: { bg: '#151929', tile: '#1c2238', gold: '#b8944a', accent: '#6d2e46' },
    2: { bg: '#0c1b2b', tile: '#12273d', gold: '#8db4cf', accent: '#1e3a5f' },
    3: { bg: '#260b10', tile: '#361118', gold: '#c59b3e', accent: '#521822' },
    4: { bg: '#121318', tile: '#1a1c24', gold: '#c9a24b', accent: '#2b2d38' },
  };
  const pal = palettes[floorNum] || palettes[1];
  const sz = 256;
  const c = makeCanvas(sz, sz);
  const ctx = c.getContext('2d');
  ctx.fillStyle = pal.bg;
  ctx.fillRect(0, 0, sz, sz);

  // Subtle woven pile grain
  for (let i = 0; i < 4200; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.05)';
    ctx.fillRect((i * 53) % sz, (i * 97) % sz, 2, 2);
  }

  // Soft recessed diamond medallion
  ctx.fillStyle = pal.tile;
  ctx.beginPath();
  ctx.moveTo(128, 16); ctx.lineTo(240, 128); ctx.lineTo(128, 240); ctx.lineTo(16, 128); ctx.closePath();
  ctx.fill();

  // Inner burgundy/slate damask diamond
  ctx.fillStyle = pal.accent;
  ctx.globalAlpha = 0.55;
  ctx.beginPath();
  ctx.moveTo(128, 52); ctx.lineTo(204, 128); ctx.lineTo(128, 204); ctx.lineTo(52, 128); ctx.closePath();
  ctx.fill();

  // Fine Art-Deco champagne-gold double geometric lattice
  ctx.globalAlpha = 0.52;
  ctx.strokeStyle = pal.gold;
  ctx.lineWidth = 2.0;
  ctx.strokeRect(8, 8, sz - 16, sz - 16);
  ctx.beginPath();
  ctx.moveTo(128, 16); ctx.lineTo(240, 128); ctx.lineTo(128, 240); ctx.lineTo(16, 128); ctx.closePath();
  ctx.stroke();

  ctx.globalAlpha = 0.34;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(128, 34); ctx.lineTo(222, 128); ctx.lineTo(128, 222); ctx.lineTo(34, 128); ctx.closePath();
  ctx.stroke();

  // Delicate center sunburst filigree & corner medallions
  ctx.globalAlpha = 0.42;
  ctx.beginPath();
  ctx.arc(128, 128, 30, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(a) * 10, 128 + Math.sin(a) * 10);
    ctx.lineTo(128 + Math.cos(a) * 30, 128 + Math.sin(a) * 30);
    ctx.stroke();
  }
  ctx.fillStyle = pal.gold;
  ctx.globalAlpha = 0.38;
  for (const [cx, cy] of [[128, 128], [16, 16], [240, 16], [16, 240], [240, 240]]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  return wrapTexture(c, repeat, repeat, true);
}

/**
 * Luxury architectural casino wall paneling: lower mahogany/walnut wainscoting + upper silk damask.
 */
export function createWallPanelMaps(floorNum = 1, repeatX = 12) {
  const palettes = {
    1: { upper: '#181d2e', pattern: '#27304a', wood: '#3b1d14', trim: '#c9a148' },
    2: { upper: '#102033', pattern: '#1c3652', wood: '#1e2c3a', trim: '#94b8d4' },
    3: { upper: '#291015', pattern: '#421922', wood: '#36130d', trim: '#d4a644' },
    4: { upper: '#15161d', pattern: '#232530', wood: '#1f1a17', trim: '#d8b25a' },
  };
  const pal = palettes[floorNum] || palettes[1];
  const w = 256, h = 256;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');

  // Upper damask silk wallpaper (top 72%)
  ctx.fillStyle = pal.upper;
  ctx.fillRect(0, 0, w, 184);
  ctx.strokeStyle = pal.pattern;
  ctx.lineWidth = 2;
  for (let x = 0; x < w; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0); ctx.lineTo(x, 184);
    ctx.stroke();
  }
  ctx.globalAlpha = 0.45;
  for (let y = 24; y < 176; y += 44) {
    for (let x = 16; x < w; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, y - 12); ctx.lineTo(x + 9, y); ctx.lineTo(x, y + 12); ctx.lineTo(x - 9, y); ctx.closePath();
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;

  // Lower dark mahogany/walnut wainscoting (bottom 28%)
  ctx.fillStyle = pal.wood;
  ctx.fillRect(0, 184, w, 72);
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 4;
  ctx.strokeRect(14, 194, 104, 48);
  ctx.strokeRect(138, 194, 104, 48);
  ctx.strokeStyle = pal.trim;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 198, 96, 40);
  ctx.strokeRect(142, 198, 96, 40);
  ctx.fillStyle = pal.trim;
  ctx.fillRect(0, 182, w, 4);
  ctx.globalAlpha = 1;

  // Matching relief normal map for paneling & flutes
  const hc = makeCanvas(128, 128);
  const hctx = hc.getContext('2d');
  hctx.fillStyle = '#808080';
  hctx.fillRect(0, 0, 128, 128);
  hctx.fillStyle = '#929292';
  for (let x = 0; x < 128; x += 16) hctx.fillRect(x, 0, 4, 92);
  hctx.fillStyle = '#a8a8a8';
  hctx.fillRect(0, 91, 128, 4);
  hctx.fillStyle = '#686868';
  hctx.fillRect(7, 97, 52, 24);
  hctx.fillRect(69, 97, 52, 24);
  hctx.fillStyle = '#909090';
  hctx.fillRect(11, 101, 44, 16);
  hctx.fillRect(73, 101, 44, 16);

  return {
    map: wrapTexture(c, repeatX, 1, true),
    normalMap: heightCanvasToNormalTexture(hc, 1.5, repeatX, 1),
  };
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
      const cols = variant === 'walnut' ? ['#422616', '#1e1008'] : ['#561c12', '#260a05'];
      const maps = createWoodMaps(2, 2);
      return new THREE.MeshPhysicalMaterial({
        map: createWoodTexture(cols[0], cols[1], 2, 2),
        normalMap: maps.normalMap,
        normalScale: new THREE.Vector2(0.42, 0.42),
        roughnessMap: maps.roughnessMap,
        roughness: CONFIG.RENDER.ROUGHNESS.wood,
        metalness: 0.0,
        clearcoat: 0.58,
        clearcoatRoughness: 0.22,
      });
    }, false);
  }

  leather(color = '#2b1610') {
    return this.get(`leather_${color}`, () => {
      const maps = createLeatherMaps(color, 4, 1);
      return new THREE.MeshPhysicalMaterial({
        map: maps.map,
        normalMap: maps.normalMap,
        normalScale: new THREE.Vector2(0.52, 0.52),
        roughness: CONFIG.RENDER.ROUGHNESS.leather,
        metalness: 0.0,
        clearcoat: 0.24,
        clearcoatRoughness: 0.38,
      });
    }, false);
  }

  felt(color = '#0b5233') {
    return this.get(`felt_${color}`, () => new THREE.MeshStandardMaterial({
      map: createFeltTexture(color, 3),
      normalMap: createFeltNormalMap(3),
      normalScale: new THREE.Vector2(0.40, 0.40),
      roughness: CONFIG.RENDER.ROUGHNESS.felt,
      metalness: 0.0,
    }), false);
  }

  marble(base = '#e2e8f0', vein = '#94a3b8') {
    return this.get(`marble_${base}_${vein}`, () => new THREE.MeshPhysicalMaterial({
      map: createMarbleTexture(base, vein, 2),
      normalMap: createMicroGrainNormalMap(0.35, 2, 2),
      normalScale: new THREE.Vector2(0.14, 0.14),
      roughness: CONFIG.RENDER.ROUGHNESS.marble,
      metalness: 0.0,
      clearcoat: 0.85,
      clearcoatRoughness: 0.10,
    }), false);
  }

  wallPanel(floorNum = 1) {
    return this.get(`wallPanel_${floorNum}`, () => {
      const maps = createWallPanelMaps(floorNum, 10);
      return new THREE.MeshStandardMaterial({
        map: maps.map,
        normalMap: maps.normalMap,
        normalScale: new THREE.Vector2(0.55, 0.55),
        roughness: 0.64,
        metalness: 0.05,
      });
    }, false);
  }

  skin(hex = 0xc69676) {
    return this.get(`skin_${hex}`, () => new THREE.MeshPhysicalMaterial({
      color: hex,
      normalMap: createMicroGrainNormalMap(0.45, 5, 5),
      normalScale: new THREE.Vector2(0.08, 0.08),
      roughness: 0.70,
      metalness: 0.0,
      sheen: 0.16,
      sheenRoughness: 0.78,
      sheenColor: new THREE.Color(0xdcb498),
    }), false);
  }

  suitFabric(hex = 0x1a1e29) {
    return this.get(`suitFabric_${hex}`, () => new THREE.MeshPhysicalMaterial({
      color: hex,
      normalMap: createFeltNormalMap(5),
      normalScale: new THREE.Vector2(0.34, 0.34),
      roughness: 0.80,
      metalness: 0.0,
      sheen: 0.40,
      sheenRoughness: 0.68,
    }), false);
  }

  bronze(hex = 0x5c422c) {
    return this.get(`bronze_${hex}`, () => {
      const maps = createBrushedMetalMaps(2);
      return new THREE.MeshStandardMaterial({
        color: hex,
        metalness: 0.86,
        roughness: 0.28,
        normalMap: maps.normalMap,
        normalScale: new THREE.Vector2(0.32, 0.32),
      });
    }, true);
  }

  smokedGlass() {
    return this.get('smokedGlass', () => new THREE.MeshPhysicalMaterial({
      color: 0x121824,
      roughness: 0.08,
      metalness: 0.12,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      transparent: true,
      opacity: 0.86,
    }), true);
  }

  bark() {
    return this.get('tree_bark', () => {
      const maps = createWoodMaps(2, 4);
      return new THREE.MeshStandardMaterial({
        map: createWoodTexture('#4a3728', '#241a12', 2, 4),
        normalMap: maps.normalMap,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughness: 0.90,
        metalness: 0.0,
      });
    }, false);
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
