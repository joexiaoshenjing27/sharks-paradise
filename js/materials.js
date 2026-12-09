import * as THREE from 'three';
import { i18n } from './i18n.js';

/**
 * Procedural PBR Texture & Material Library (Phase U1)
 * Generates crisp canvas-based albedo/roughness/bump textures for felt, lacquered wood,
 * casino carpets, veined marble, brushed chrome, gold, glass, playing cards, chips, and live bilingual signs.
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
 * Woven casino felt texture with subtle fiber noise and diagonal weave.
 */
export function createFeltTexture(baseColor = '#0f6a3b', repeat = 3) {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4200; i++) {
    const x = (i * 73) % 256;
    const y = (i * 137) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(x, y, 2, 1);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.025)';
  ctx.lineWidth = 1;
  for (let i = -256; i < 512; i += 6) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 256, 256);
    ctx.stroke();
  }
  return wrapTexture(c, repeat, repeat, true);
}

/**
 * Rich lacquered wood grain texture (mahogany / walnut / oak).
 */
export function createWoodTexture(base = '#5c2d16', dark = '#361708', repeatX = 2, repeatY = 2) {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) {
    const wave = Math.sin(y * 0.14) * 0.5 + Math.sin(y * 0.043) * 0.5;
    ctx.fillStyle = wave > 0.1 ? 'rgba(255,210,160,0.06)' : 'rgba(0,0,0,0.12)';
    ctx.fillRect(0, y, 256, 1);
  }
  ctx.strokeStyle = dark;
  ctx.globalAlpha = 0.28;
  for (let i = 0; i < 28; i++) {
    ctx.lineWidth = 1 + (i % 3);
    ctx.beginPath();
    const y0 = (i * 9.3) % 256;
    ctx.moveTo(0, y0);
    ctx.bezierCurveTo(85, y0 + Math.sin(i) * 14, 170, y0 - Math.cos(i) * 14, 256, y0);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  return wrapTexture(c, repeatX, repeatY, true);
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
    1: { bg: '#2c0b3d', a: '#ec4899', b: '#facc15', c: '#4c1d95' }, // Neon Boardwalk
    2: { bg: '#082f49', a: '#38bdf8', b: '#e0f2fe', c: '#0c4a6e' }, // Frostbite Lounge
    3: { bg: '#3b090e', a: '#facc15', b: '#dc2626', c: '#5c1118' }, // Imperial Vault
    4: { bg: '#111116', a: '#f59e0b', b: '#52525b', c: '#1f1f27' }, // Apex Penthouse
  };
  const pal = palettes[floorNum] || palettes[1];
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = pal.bg;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle fabric grain
  for (let i = 0; i < 2400; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.05)';
    ctx.fillRect((i * 53) % 256, (i * 97) % 256, 2, 2);
  }

  // Ornate diamond / Art Deco lattice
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

  // Corner motifs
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
 * Automatically redraws whenever the user switches between English and Simplified Chinese.
 */
export function createBilingualSignMaterial(drawFn, width = 512, height = 160, emissiveIntensity = 0.65) {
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

  return new THREE.MeshStandardMaterial({
    map: tex,
    emissiveMap: tex,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity,
    roughness: 0.3,
    metalness: 0.1,
  });
}

/**
 * Shared PBR material palette for reuse across lobby, casino, and 3D machines.
 */
class MaterialLibrary {
  constructor() {
    this.cache = new Map();
  }

  get(key, factory) {
    if (!this.cache.has(key)) this.cache.set(key, factory());
    return this.cache.get(key);
  }

  chrome() {
    return this.get('chrome', () => new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.92,
      roughness: 0.16,
    }));
  }

  brushedSteel() {
    return this.get('brushedSteel', () => new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      metalness: 0.82,
      roughness: 0.34,
    }));
  }

  gold() {
    return this.get('gold', () => new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      metalness: 0.9,
      roughness: 0.2,
    }));
  }

  lacqueredWood(variant = 'mahogany') {
    return this.get(`wood_${variant}`, () => {
      const cols = variant === 'walnut' ? ['#4a2b18', '#261409'] : ['#6b2217', '#380e08'];
      return new THREE.MeshStandardMaterial({
        map: createWoodTexture(cols[0], cols[1], 2, 2),
        roughness: 0.24,
        metalness: 0.06,
      });
    });
  }

  felt(color = '#0f6a3b') {
    return this.get(`felt_${color}`, () => new THREE.MeshStandardMaterial({
      map: createFeltTexture(color, 3),
      roughness: 0.92,
      metalness: 0.0,
    }));
  }

  marble(base = '#f1f5f9', vein = '#94a3b8') {
    return this.get(`marble_${base}_${vein}`, () => new THREE.MeshStandardMaterial({
      map: createMarbleTexture(base, vein, 2),
      roughness: 0.22,
      metalness: 0.05,
    }));
  }

  carpet(floorNum = 1) {
    return this.get(`carpet_${floorNum}`, () => new THREE.MeshStandardMaterial({
      map: createCarpetTexture(floorNum, 10),
      roughness: 0.94,
      metalness: 0.0,
    }));
  }

  glass() {
    return this.get('glass', () => new THREE.MeshPhysicalMaterial({
      color: 0xe0f2fe,
      transmission: 0.86,
      opacity: 1,
      transparent: true,
      roughness: 0.07,
      metalness: 0.02,
      ior: 1.5,
      thickness: 0.12,
    }));
  }

  neon(hex = 0xec4899, intensity = 2.1) {
    return this.get(`neon_${hex}_${intensity}`, () => new THREE.MeshStandardMaterial({
      color: hex,
      emissive: hex,
      emissiveIntensity: intensity,
      roughness: 0.2,
      metalness: 0.1,
    }));
  }
}

export const MATS = new MaterialLibrary();
