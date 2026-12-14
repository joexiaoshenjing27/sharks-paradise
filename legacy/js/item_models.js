import * as THREE from 'three';
import { createRoundedBoxGeometry, createHighResLathe, FONT_STACK } from './materials.js';

/**
 * Procedural 3D Item Model Builder — Shark's Paradise
 * Builds distinct, tactile, grounded (minY = 0) 3D models for all 15 shop/casino items.
 * Used across:
 *   - Item Trailer shelf & Checkout Box (mode: 'shelf')
 *   - First-Person Viewmodel hands (mode: 'viewmodel')
 *   - World-deployed props like Holy Statue (mode: 'world')
 */

const TEX_CACHE = new Map();

function cachedCanvasTex(key, w, h, drawFn) {
  if (TEX_CACHE.has(key)) return TEX_CACHE.get(key);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  drawFn(ctx, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  TEX_CACHE.set(key, tex);
  return tex;
}

function makeMat(color, { roughness = 0.48, metalness = 0.0, emissive = null, emissiveIntensity = 0.0, transparent = false, opacity = 1.0, map = null, side = THREE.FrontSide } = {}) {
  const opts = { color, roughness, metalness, transparent, opacity, side };
  if (map) opts.map = map;
  if (emissive !== null) {
    opts.emissive = new THREE.Color(emissive);
    opts.emissiveIntensity = emissiveIntensity;
  }
  return new THREE.MeshStandardMaterial(opts);
}

function setShadow(obj, cast = true) {
  obj.traverse((c) => {
    if (c.isMesh && !c.userData._isHitbox && !c.userData._skipOutline) {
      c.castShadow = cast;
      c.receiveShadow = true;
    }
  });
}

function markDecal(mesh) {
  mesh.userData._skipOutline = true;
  return mesh;
}

// ============================================================================
// 1. ANGEL'S REEL (天使转轮) — Pearly golden celestial mini reel with wings & halo
// ============================================================================
function buildAngelsReel() {
  const g = new THREE.Group();
  const pearlMat = makeMat(0xfefce8, { roughness: 0.34, metalness: 0.12 });
  const goldMat = makeMat(0xf5c542, { roughness: 0.24, metalness: 0.85 });
  const wingMat = makeMat(0xf8fafc, { roughness: 0.55, metalness: 0.05 });
  const haloMat = makeMat(0xfef08a, { roughness: 0.2, metalness: 0.3, emissive: 0xfde047, emissiveIntensity: 1.35 });

  // Scalloped pearl & gold pedestal
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.045, 24), pearlMat);
  base.position.y = 0.0225;
  const baseTrim = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.012, 10, 28), goldMat);
  baseTrim.rotation.x = Math.PI / 2;
  baseTrim.position.y = 0.042;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.055, 0.09, 16), goldMat);
  stem.position.y = 0.085;
  g.add(base, baseTrim, stem);

  // Curved brass cradle holding the spinning drum
  const frameL = new THREE.Mesh(createRoundedBoxGeometry(0.022, 0.13, 0.04, 0.006, 2), goldMat);
  frameL.position.set(-0.095, 0.17, 0);
  const frameR = frameL.clone();
  frameR.position.x = 0.095;
  const crossBar = new THREE.Mesh(createRoundedBoxGeometry(0.21, 0.026, 0.045, 0.006, 2), goldMat);
  crossBar.position.set(0, 0.115, 0);
  g.add(frameL, frameR, crossBar);

  // Spinning celestial reel drum with canvas symbols
  const reelTex = cachedCanvasTex('item_angels_reel_strip', 256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#fffbeb';
    ctx.fillRect(0, 0, w, h);
    const syms = ['★', '♥', '✦', '☀'];
    const cols = ['#eab308', '#38bdf8', '#f59e0b', '#fbbf24'];
    for (let i = 0; i < 4; i++) {
      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 4;
      ctx.strokeRect(i * 64 + 3, 6, 58, h - 12);
      ctx.fillStyle = cols[i];
      ctx.font = `900 48px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(syms[i], i * 64 + 32, h / 2 + 2);
    }
  });
  const drum = new THREE.Mesh(
    new THREE.CylinderGeometry(0.082, 0.082, 0.15, 28),
    makeMat(0xffffff, { roughness: 0.32, metalness: 0.05, map: reelTex, emissive: 0xfef3c7, emissiveIntensity: 0.25 })
  );
  drum.rotation.z = Math.PI / 2;
  drum.position.set(0, 0.20, 0);
  g.add(drum);

  // Brass side caps & mini lever
  const capL = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.014, 24), goldMat);
  capL.rotation.z = Math.PI / 2;
  capL.position.set(-0.078, 0.20, 0);
  const capR = capL.clone();
  capR.position.x = 0.078;
  g.add(capL, capR);

  // Sculpted Angel Wings flanking the reel
  for (const side of [-1, 1]) {
    const wing = new THREE.Group();
    wing.position.set(side * 0.11, 0.21, -0.015);
    const feathers = [
      { x: 0.045, y: 0.065, rz: -0.45, sx: 0.09, sy: 0.032 },
      { x: 0.068, y: 0.025, rz: -0.18, sx: 0.11, sy: 0.030 },
      { x: 0.055, y: -0.015, rz: 0.12, sx: 0.09, sy: 0.026 },
    ];
    for (const f of feathers) {
      const fm = new THREE.Mesh(new THREE.CapsuleGeometry(f.sy * 0.5, f.sx, 6, 12), wingMat);
      fm.rotation.z = Math.PI / 2 + side * f.rz;
      fm.position.set(side * f.x, f.y, 0);
      wing.add(fm);
    }
    g.add(wing);
  }

  // Floating glowing Halo overhead
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.013, 12, 28), haloMat);
  halo.rotation.x = Math.PI / 2;
  halo.position.set(0, 0.345, 0);
  markDecal(halo);
  g.add(halo);

  g.userData.animParts = { drum, halo, baseHaloY: 0.345 };
  g.userData.gripStyle = 'cradle';
  return g;
}

// ============================================================================
// 2. DEVIL'S REEL (恶魔转轮) — Crimson & obsidian mini reel with curved horns & bat fins
// ============================================================================
function buildDevilsReel() {
  const g = new THREE.Group();
  const ironMat = makeMat(0x1f2937, { roughness: 0.38, metalness: 0.72 });
  const crimsonMat = makeMat(0xdc2626, { roughness: 0.35, metalness: 0.22 });
  const hornMat = makeMat(0x111827, { roughness: 0.28, metalness: 0.45 });
  const glowMat = makeMat(0xf97316, { roughness: 0.25, emissive: 0xef4444, emissiveIntensity: 1.3 });

  // Heavy iron hexagonal base
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.145, 0.05, 6), ironMat);
  base.position.y = 0.025;
  const trim = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.012, 8, 6), crimsonMat);
  trim.rotation.x = Math.PI / 2;
  trim.position.y = 0.046;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 0.08, 6), ironMat);
  stem.position.y = 0.085;
  g.add(base, trim, stem);

  // Housing cradle
  const cross = new THREE.Mesh(createRoundedBoxGeometry(0.22, 0.03, 0.05, 0.006, 2), ironMat);
  cross.position.set(0, 0.115, 0);
  const sideL = new THREE.Mesh(createRoundedBoxGeometry(0.024, 0.14, 0.048, 0.006, 2), crimsonMat);
  sideL.position.set(-0.098, 0.175, 0);
  const sideR = sideL.clone();
  sideR.position.x = 0.098;
  g.add(cross, sideL, sideR);

  // Spinning crimson/lava reel drum
  const reelTex = cachedCanvasTex('item_devils_reel_strip', 256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#2a0606';
    ctx.fillRect(0, 0, w, h);
    const syms = ['3×', '666', '🔥', '✖'];
    const cols = ['#facc15', '#ef4444', '#fb923c', '#f87171'];
    for (let i = 0; i < 4; i++) {
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 4;
      ctx.strokeRect(i * 64 + 3, 6, 58, h - 12);
      ctx.fillStyle = cols[i];
      ctx.font = `900 32px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(syms[i], i * 64 + 32, h / 2 + 2);
    }
  });
  const drum = new THREE.Mesh(
    new THREE.CylinderGeometry(0.084, 0.084, 0.15, 28),
    makeMat(0xffffff, { roughness: 0.35, map: reelTex, emissive: 0x991b1b, emissiveIntensity: 0.45 })
  );
  drum.rotation.z = Math.PI / 2;
  drum.position.set(0, 0.20, 0);
  g.add(drum);

  // Curved Devil Horns rising from top of side brackets
  for (const side of [-1, 1]) {
    const h1 = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.095, 10), hornMat);
    h1.position.set(side * 0.085, 0.285, 0.01);
    h1.rotation.z = -side * 0.42;
    const h2 = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.075, 10), crimsonMat);
    h2.position.set(side * 0.115, 0.345, 0.01);
    h2.rotation.z = side * 0.22;
    g.add(h1, h2);

    // Jagged bat-wing side fins
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.12, 4), crimsonMat);
    fin.position.set(side * 0.15, 0.19, -0.01);
    fin.rotation.z = -side * 1.35;
    fin.scale.set(0.45, 1, 1);
    g.add(fin);
  }

  // Glowing ruby eye jewel at top center
  const jewel = new THREE.Mesh(new THREE.OctahedronGeometry(0.024, 0), glowMat);
  jewel.position.set(0, 0.305, 0.055);
  markDecal(jewel);
  g.add(jewel);

  g.userData.animParts = { drum, jewel, reverse: true };
  g.userData.gripStyle = 'cradle';
  return g;
}

// ============================================================================
// 3. TASER (电击枪) — Tactical yellow/gunmetal stun gun with twin steel prongs & cyan arc
// ============================================================================
function buildTaser() {
  const g = new THREE.Group();
  const bodyMat = makeMat(0xfacc15, { roughness: 0.40, metalness: 0.08 });
  const darkMat = makeMat(0x1e293b, { roughness: 0.55, metalness: 0.25 });
  const steelMat = makeMat(0xcbd5e1, { roughness: 0.22, metalness: 0.90 });
  const redMat = makeMat(0xef4444, { roughness: 0.42, metalness: 0.05 });
  const arcMat = makeMat(0x38bdf8, { roughness: 0.15, emissive: 0x38bdf8, emissiveIntensity: 1.8 });

  // Ergonomic angled pistol grip resting cleanly on y = 0
  const grip = new THREE.Mesh(createRoundedBoxGeometry(0.068, 0.155, 0.082, 0.014, 3), darkMat);
  grip.position.set(0, 0.075, 0.055);
  grip.rotation.x = 0.24;
  const gripBase = new THREE.Mesh(createRoundedBoxGeometry(0.076, 0.024, 0.096, 0.008, 2), bodyMat);
  gripBase.position.set(0, 0.012, 0.072);
  g.add(grip, gripBase);

  // Upper stun-gun chassis (oriented facing -Z for aiming forward in hand, rotated nicely on shelf)
  const chassis = new THREE.Mesh(createRoundedBoxGeometry(0.088, 0.095, 0.24, 0.018, 3), bodyMat);
  chassis.position.set(0, 0.175, -0.01);
  const topSlide = new THREE.Mesh(createRoundedBoxGeometry(0.072, 0.028, 0.22, 0.010, 2), darkMat);
  topSlide.position.set(0, 0.225, -0.008);
  const muzzleBlock = new THREE.Mesh(createRoundedBoxGeometry(0.082, 0.082, 0.036, 0.008, 2), darkMat);
  muzzleBlock.position.set(0, 0.175, -0.132);
  g.add(chassis, topSlide, muzzleBlock);

  // Trigger guard & red trigger
  const guard = new THREE.Mesh(createRoundedBoxGeometry(0.024, 0.058, 0.072, 0.005, 2), darkMat);
  guard.position.set(0, 0.115, -0.02);
  const trigger = new THREE.Mesh(createRoundedBoxGeometry(0.026, 0.042, 0.018, 0.004, 2), redMat);
  trigger.position.set(0, 0.122, -0.005);
  trigger.rotation.x = 0.3;
  g.add(guard, trigger);

  // Side LED charge indicators (both sides)
  for (const side of [-1, 1]) {
    const strip = new THREE.Mesh(createRoundedBoxGeometry(0.009, 0.022, 0.10, 0.003, 3), arcMat);
    strip.position.set(side * 0.045, 0.185, 0.02);
    markDecal(strip);
    g.add(strip);
  }

  // Twin steel electrode prongs + crackling cyan electric arc between them
  for (const sx of [-0.025, 0.025]) {
    const prong = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.009, 0.072, 24), steelMat);
    prong.rotation.x = Math.PI / 2;
    prong.position.set(sx, 0.178, -0.178);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.007, 0.016, 20), steelMat);
    tip.rotation.x = -Math.PI / 2;
    tip.position.set(sx, 0.178, -0.220);
    g.add(prong, tip);
  }
  const spark = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.052, 20), arcMat);
  spark.rotation.z = Math.PI / 2;
  spark.position.set(0, 0.178, -0.205);
  markDecal(spark);
  g.add(spark);

  g.userData.animParts = { spark };
  g.userData.gripStyle = 'pistol';
  return g;
}

// ============================================================================
// 4. MYSTERY BOX (神秘礼盒) — Bevelled purple gift box with gold ribbons, bow & ? panels
// ============================================================================
function buildMysteryBox() {
  const g = new THREE.Group();
  const boxMat = makeMat(0x9333ea, { roughness: 0.42, metalness: 0.08 });
  const lidMat = makeMat(0xa855f7, { roughness: 0.38, metalness: 0.10 });
  const ribbonMat = makeMat(0xfacc15, { roughness: 0.25, metalness: 0.78 });

  const qTex = cachedCanvasTex('item_mystery_q', 128, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#581c87';
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 46, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.fillStyle = '#fef08a';
    ctx.font = `900 72px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', w / 2, h / 2 + 4);
  });

  // Main body + slightly overhanging lid
  const body = new THREE.Mesh(createRoundedBoxGeometry(0.24, 0.20, 0.24, 0.022, 3), boxMat);
  body.position.y = 0.10;
  const lid = new THREE.Mesh(createRoundedBoxGeometry(0.264, 0.058, 0.264, 0.018, 3), lidMat);
  lid.position.y = 0.215;
  g.add(body, lid);

  // Crossed gold ribbons wrapping body & lid
  const ribX = new THREE.Mesh(createRoundedBoxGeometry(0.272, 0.252, 0.044, 0.006, 2), ribbonMat);
  ribX.position.y = 0.126;
  const ribZ = new THREE.Mesh(createRoundedBoxGeometry(0.044, 0.252, 0.272, 0.006, 2), ribbonMat);
  ribZ.position.y = 0.126;
  g.add(ribX, ribZ);

  // Sculpted double-loop gold bow on top
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.028, 14, 12), ribbonMat);
  knot.position.y = 0.258;
  g.add(knot);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.013, 10, 20), ribbonMat);
    loop.position.set(Math.cos(a) * 0.042, 0.278, Math.sin(a) * 0.042);
    loop.rotation.y = -a;
    loop.rotation.x = 0.45;
    g.add(loop);
  }

  // Glowing '?' medallion decals on front & back
  const badgeMat = makeMat(0xffffff, { roughness: 0.3, map: qTex, transparent: true, emissive: 0xfde047, emissiveIntensity: 0.35 });
  for (const dir of [1, -1]) {
    const badge = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.11), badgeMat);
    badge.position.set(0, 0.105, dir * 0.141);
    if (dir < 0) badge.rotation.y = Math.PI;
    markDecal(badge);
    g.add(badge);
  }

  g.userData.gripStyle = 'cradle';
  return g;
}

// ============================================================================
// 5. GOLDEN CHIP (黄金筹码) — Oversized gleaming gold casino chip on mini velvet cradle
// ============================================================================
function buildGoldenChip() {
  const g = new THREE.Group();
  const goldMat = makeMat(0xf5c542, { roughness: 0.20, metalness: 0.90, emissive: 0xb45309, emissiveIntensity: 0.25 });
  const rimStripeMat = makeMat(0xb91c1c, { roughness: 0.35, metalness: 0.15 });
  const standMat = makeMat(0x1e1b4b, { roughness: 0.85, metalness: 0.0 });

  const faceTex = cachedCanvasTex('item_golden_chip_face', 256, 256, (ctx, w, h) => {
    const cx = w / 2, cy = h / 2;
    ctx.fillStyle = '#eab308';
    ctx.fillRect(0, 0, w, h);
    // Dashed outer ring
    ctx.strokeStyle = '#991b1b';
    ctx.lineWidth = 14;
    ctx.setLineDash([24, 18]);
    ctx.beginPath();
    ctx.arc(cx, cy, 108, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    // Inner cream-gold medallion
    ctx.fillStyle = '#fef9c3';
    ctx.beginPath();
    ctx.arc(cx, cy, 78, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#b45309';
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.fillStyle = '#b45309';
    ctx.font = `900 84px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('$', cx, cy + 4);
  });

  // Mini velvet display stand so chip stands proudly upright on shelf
  const stand = new THREE.Mesh(createRoundedBoxGeometry(0.18, 0.036, 0.11, 0.008, 2), standMat);
  stand.position.set(0, 0.018, 0);
  const cradleBack = new THREE.Mesh(createRoundedBoxGeometry(0.14, 0.075, 0.024, 0.006, 2), standMat);
  cradleBack.position.set(0, 0.055, -0.038);
  cradleBack.rotation.x = -0.22;
  g.add(stand, cradleBack);

  // Standing oversized Golden Chip
  const chipGroup = new THREE.Group();
  chipGroup.position.set(0, 0.175, 0.006);
  chipGroup.rotation.x = -0.15;

  const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.034, 36), goldMat);
  coin.rotation.x = Math.PI / 2;
  chipGroup.add(coin);

  // 8 crimson inlaid edge stripes around rim
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const stripe = new THREE.Mesh(createRoundedBoxGeometry(0.028, 0.026, 0.038, 0.006, 3), rimStripeMat);
    stripe.position.set(Math.cos(a) * 0.136, Math.sin(a) * 0.136, 0);
    stripe.rotation.z = a;
    chipGroup.add(stripe);
  }

  // Front & back embossed faces
  const faceMat = makeMat(0xffffff, { roughness: 0.28, metalness: 0.45, map: faceTex });
  for (const dir of [1, -1]) {
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.128, 32), faceMat);
    face.position.z = dir * 0.018;
    if (dir < 0) face.rotation.y = Math.PI;
    markDecal(face);
    chipGroup.add(face);
  }

  g.add(chipGroup);
  g.userData.animParts = { chipGroup };
  g.userData.gripStyle = 'cradle';
  return g;
}

// ============================================================================
// 6. QUOTA GUN (指标手枪) — Retro-sci-fi orange & gunmetal cash-blaster pistol
// ============================================================================
function buildQuotaGun() {
  const g = new THREE.Group();
  const orangeMat = makeMat(0xf97316, { roughness: 0.38, metalness: 0.12 });
  const gunmetalMat = makeMat(0x334155, { roughness: 0.34, metalness: 0.78 });
  const brassMat = makeMat(0xeab308, { roughness: 0.26, metalness: 0.85 });
  const cashGlowMat = makeMat(0x22c55e, { roughness: 0.22, emissive: 0x22c55e, emissiveIntensity: 1.5 });

  // Angled pistol grip touching y = 0
  const grip = new THREE.Mesh(createRoundedBoxGeometry(0.064, 0.145, 0.078, 0.014, 3), gunmetalMat);
  grip.position.set(0, 0.074, 0.068);
  grip.rotation.x = 0.28;
  const pommel = new THREE.Mesh(createRoundedBoxGeometry(0.072, 0.022, 0.088, 0.008, 2), brassMat);
  pommel.position.set(0, 0.011, 0.088);
  g.add(grip, pommel);

  // Main receiver
  const receiver = new THREE.Mesh(createRoundedBoxGeometry(0.084, 0.092, 0.19, 0.018, 3), orangeMat);
  receiver.position.set(0, 0.172, 0.01);
  g.add(receiver);

  // Telescoping sci-fi barrel + brass cooling rings + flared raygun muzzle
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.16, 20), gunmetalMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.178, -0.14);
  g.add(barrel);

  for (const rz of [-0.11, -0.145, -0.18]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.009, 10, 22), brassMat);
    ring.position.set(0, 0.178, rz);
    g.add(ring);
  }
  const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.028, 0.04, 20), orangeMat);
  muzzle.rotation.x = Math.PI / 2;
  muzzle.position.set(0, 0.178, -0.225);
  const muzzleCore = new THREE.Mesh(new THREE.CircleGeometry(0.032, 16), cashGlowMat);
  muzzleCore.rotation.y = Math.PI;
  muzzleCore.position.set(0, 0.178, -0.246);
  markDecal(muzzleCore);
  g.add(muzzle, muzzleCore);

  // Glowing green energy core cylinder on top of receiver
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.11, 16), cashGlowMat);
  core.rotation.x = Math.PI / 2;
  core.position.set(0, 0.232, 0.005);
  markDecal(core);
  const capFront = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.030, 0.018, 16), brassMat);
  capFront.rotation.x = Math.PI / 2;
  capFront.position.set(0, 0.232, -0.055);
  const capBack = capFront.clone();
  capBack.position.z = 0.065;
  g.add(core, capFront, capBack);

  // Trigger guard & trigger
  const guard = new THREE.Mesh(createRoundedBoxGeometry(0.022, 0.052, 0.068, 0.005, 2), gunmetalMat);
  guard.position.set(0, 0.112, -0.005);
  const trig = new THREE.Mesh(createRoundedBoxGeometry(0.024, 0.036, 0.016, 0.004, 2), brassMat);
  trig.position.set(0, 0.12, 0.008);
  trig.rotation.x = 0.35;
  g.add(guard, trig);

  g.userData.gripStyle = 'pistol';
  return g;
}

// ============================================================================
// 7. DRINK (烈酒) — Frothy emerald-amber casino beer stein with handle & foam crown
// ============================================================================
function buildDrink() {
  const g = new THREE.Group();
  const glassMat = makeMat(0xdbeafe, { roughness: 0.12, metalness: 0.05, transparent: true, opacity: 0.55 });
  const liquidMat = makeMat(0x22c55e, { roughness: 0.25, emissive: 0x16a34a, emissiveIntensity: 0.55 });
  const foamMat = makeMat(0xfefce8, { roughness: 0.85, metalness: 0.0 });
  const goldBandMat = makeMat(0xeab308, { roughness: 0.28, metalness: 0.82 });

  // Heavy glass stein base & outer glass wall
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.105, 0.034, 24), goldBandMat);
  base.position.y = 0.017;
  const liquid = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.078, 0.21, 24), liquidMat);
  liquid.position.y = 0.138;
  const outerGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.096, 0.090, 0.24, 24), glassMat);
  outerGlass.position.y = 0.15;
  markDecal(outerGlass);
  const topRim = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.009, 10, 28), goldBandMat);
  topRim.rotation.x = Math.PI / 2;
  topRim.position.y = 0.268;
  g.add(base, liquid, outerGlass, topRim);

  // Curved stein handle on +X side
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.017, 12, 24, Math.PI), goldBandMat);
  handle.rotation.z = -Math.PI / 2;
  handle.position.set(0.092, 0.155, 0);
  g.add(handle);

  // Fluffy bubbling white foam crown overflowing top
  const foamSpecs = [
    [0, 0.285, 0, 0.068],
    [-0.052, 0.278, 0.032, 0.044],
    [0.054, 0.282, 0.025, 0.046],
    [0.015, 0.276, -0.052, 0.045],
    [-0.045, 0.275, -0.038, 0.042],
    [0.022, 0.315, 0.010, 0.042],
    [-0.075, 0.240, 0.045, 0.028], // foam drip down front
  ];
  for (const [fx, fy, fz, fr] of foamSpecs) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(fr, 14, 12), foamMat);
    puff.position.set(fx, fy, fz);
    g.add(puff);
  }

  // Vintage label on front
  const lblTex = cachedCanvasTex('item_drink_lbl', 128, 96, (ctx, w, h) => {
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 6;
    ctx.strokeRect(5, 5, w - 10, h - 10);
    ctx.fillStyle = '#15803d';
    ctx.font = `900 40px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('2×', w / 2, h / 2 + 2);
  });
  const label = new THREE.Mesh(
    new THREE.CylinderGeometry(0.097, 0.095, 0.095, 20, 1, true, -0.65, 1.3),
    makeMat(0xffffff, { roughness: 0.65, map: lblTex })
  );
  label.position.y = 0.145;
  markDecal(label);
  g.add(label);

  g.userData.gripStyle = 'handle';
  return g;
}

// ============================================================================
// 8. TIME MACHINE (时光机) — Brass & cobalt sci-fi pocket chronometer with glowing cyan dial
// ============================================================================
function buildTimeMachine() {
  const g = new THREE.Group();
  const brassMat = makeMat(0xd99b26, { roughness: 0.24, metalness: 0.88 });
  const cobaltMat = makeMat(0x1d4ed8, { roughness: 0.36, metalness: 0.35 });
  const copperMat = makeMat(0xc2410c, { roughness: 0.30, metalness: 0.82 });
  const cyanGlow = makeMat(0x38bdf8, { roughness: 0.15, emissive: 0x38bdf8, emissiveIntensity: 1.6 });

  const dialTex = cachedCanvasTex('item_time_dial', 256, 256, (ctx, w, h) => {
    const cx = w / 2, cy = h / 2;
    const grd = ctx.createRadialGradient(cx, cy, 10, cx, cy, 120);
    grd.addColorStop(0, '#0ea5e9');
    grd.addColorStop(0.65, '#0c4a6e');
    grd.addColorStop(1, '#082f49');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(cx, cy, 112, 0, Math.PI * 2);
    ctx.stroke();
    // 12 hour ticks
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.strokeStyle = i % 3 === 0 ? '#fde047' : '#bae6fd';
      ctx.lineWidth = i % 3 === 0 ? 7 : 4;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 82, cy + Math.sin(a) * 82);
      ctx.lineTo(cx + Math.cos(a) * 102, cy + Math.sin(a) * 102);
      ctx.stroke();
    }
    // Rewind arrows
    ctx.fillStyle = '#e0f2fe';
    ctx.font = `900 32px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('↺ 60s', cx, cy + 50);
  });

  // Curved cobalt-and-brass desktop cradle base
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.135, 0.036, 24), cobaltMat);
  base.position.y = 0.018;
  const strut = new THREE.Mesh(createRoundedBoxGeometry(0.06, 0.07, 0.06, 0.01, 2), brassMat);
  strut.position.y = 0.062;
  g.add(base, strut);

  // Main round brass chronometer casing
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.072, 32), brassMat);
  body.rotation.x = Math.PI / 2;
  body.position.set(0, 0.195, 0);
  const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.124, 0.015, 12, 32), brassMat);
  bezel.position.set(0, 0.195, 0.036);
  g.add(body, bezel);

  // Glowing clock dial + animated rotating hands
  const dial = new THREE.Mesh(
    new THREE.CircleGeometry(0.112, 32),
    makeMat(0xffffff, { roughness: 0.2, map: dialTex, emissive: 0x0284c7, emissiveIntensity: 0.45 })
  );
  dial.position.set(0, 0.195, 0.038);
  markDecal(dial);
  g.add(dial);

  const handGroup = new THREE.Group();
  handGroup.position.set(0, 0.195, 0.044);
  const hourHand = new THREE.Mesh(createRoundedBoxGeometry(0.012, 0.055, 0.006, 0.002, 2), brassMat);
  hourHand.position.y = 0.022;
  const minHand = new THREE.Mesh(createRoundedBoxGeometry(0.008, 0.082, 0.006, 0.002, 2), cyanGlow);
  minHand.position.y = 0.035;
  minHand.rotation.z = -0.8;
  markDecal(minHand);
  handGroup.add(hourHand, minHand);
  g.add(handGroup);

  // Top stopwatch crown + twin copper temporal antennas
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.038, 28), brassMat);
  crown.position.set(0, 0.335, 0);
  const crownRing = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.007, 14, 32), brassMat);
  crownRing.position.set(0, 0.365, 0);
  g.add(crown, crownRing);

  for (const side of [-1, 1]) {
    const coil = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.075, 12), copperMat);
    coil.position.set(side * 0.108, 0.295, 0);
    coil.rotation.z = -side * 0.48;
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.018, 12, 12), cyanGlow);
    orb.position.set(side * 0.132, 0.338, 0);
    markDecal(orb);
    g.add(coil, orb);
  }

  g.userData.animParts = { handGroup };
  g.userData.gripStyle = 'cradle';
  return g;
}

// ============================================================================
// 9. CAMERA (照相机) — Classic chunky retro SLR / instant camera with lens & flash
// ============================================================================
function buildCamera() {
  const g = new THREE.Group();
  const silverMat = makeMat(0xd1d5db, { roughness: 0.26, metalness: 0.85 });
  const leatherMat = makeMat(0x1f2937, { roughness: 0.78, metalness: 0.02 });
  const lensMetal = makeMat(0x111827, { roughness: 0.32, metalness: 0.75 });
  const glassLens = makeMat(0x38bdf8, { roughness: 0.08, metalness: 0.25, emissive: 0x0ea5e9, emissiveIntensity: 0.35 });
  const redBtnMat = makeMat(0xef4444, { roughness: 0.38, metalness: 0.1 });
  const flashMat = makeMat(0xfef9c3, { roughness: 0.18, emissive: 0xfef08a, emissiveIntensity: 1.25 });

  // Main camera body: dark leather lower band + brushed silver top plate
  const body = new THREE.Mesh(createRoundedBoxGeometry(0.28, 0.175, 0.125, 0.018, 3), leatherMat);
  body.position.set(0, 0.090, 0);
  const topPlate = new THREE.Mesh(createRoundedBoxGeometry(0.284, 0.052, 0.128, 0.014, 3), silverMat);
  topPlate.position.set(0, 0.172, 0);
  const prismHump = new THREE.Mesh(createRoundedBoxGeometry(0.115, 0.055, 0.105, 0.012, 3), silverMat);
  prismHump.position.set(0, 0.212, -0.005);
  g.add(body, topPlate, prismHump);

  // Protruding multi-ring telescoping lens barrel facing +Z
  const outerRing = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.072, 0.058, 28), lensMetal);
  outerRing.rotation.x = Math.PI / 2;
  outerRing.position.set(0, 0.095, 0.082);
  const silverRing = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.008, 10, 28), silverMat);
  silverRing.position.set(0, 0.095, 0.108);
  const innerRing = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.058, 0.036, 24), lensMetal);
  innerRing.rotation.x = Math.PI / 2;
  innerRing.position.set(0, 0.095, 0.116);
  const optic = new THREE.Mesh(new THREE.SphereGeometry(0.048, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.45), glassLens);
  optic.rotation.x = Math.PI / 2;
  optic.position.set(0, 0.095, 0.106);
  markDecal(optic);
  g.add(outerRing, silverRing, innerRing, optic);

  // Flash lamp window, red shutter button & winding dial
  const flash = new THREE.Mesh(createRoundedBoxGeometry(0.062, 0.036, 0.018, 0.005, 2), flashMat);
  flash.position.set(0.086, 0.172, 0.064);
  markDecal(flash);
  const shutter = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.020, 0.022, 16), redBtnMat);
  shutter.position.set(-0.092, 0.208, 0.015);
  const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.024, 16), silverMat);
  dial.position.set(0.095, 0.208, -0.015);
  g.add(flash, shutter, dial);

  g.userData.gripStyle = 'cradle';
  return g;
}

// ============================================================================
// 10. STAKE HOLDER (持股人) — Luxury purple-gold executive rising stock chart trophy
// ============================================================================
function buildStakeHolder() {
  const g = new THREE.Group();
  const baseMat = makeMat(0x4c1d95, { roughness: 0.44, metalness: 0.18 });
  const goldMat = makeMat(0xf5c542, { roughness: 0.22, metalness: 0.88 });
  const barMat = makeMat(0xa78bfa, { roughness: 0.34, metalness: 0.25 });
  const arrowGlow = makeMat(0x34d399, { roughness: 0.22, emissive: 0x10b981, emissiveIntensity: 1.25 });

  // Stepped executive trophy pedestal
  const base = new THREE.Mesh(createRoundedBoxGeometry(0.28, 0.048, 0.16, 0.012, 3), baseMat);
  base.position.y = 0.024;
  const trim = new THREE.Mesh(createRoundedBoxGeometry(0.25, 0.018, 0.13, 0.006, 2), goldMat);
  trim.position.y = 0.055;
  g.add(base, trim);

  // Back frame plaque
  const backing = new THREE.Mesh(createRoundedBoxGeometry(0.25, 0.22, 0.026, 0.008, 2), baseMat);
  backing.position.set(0, 0.165, -0.04);
  g.add(backing);

  // 4 rising 3D golden/violet stock bars
  const heights = [0.065, 0.105, 0.155, 0.215];
  heights.forEach((bh, i) => {
    const bar = new THREE.Mesh(createRoundedBoxGeometry(0.042, bh, 0.042, 0.006, 2), i === 3 ? goldMat : barMat);
    bar.position.set(-0.082 + i * 0.055, 0.062 + bh / 2, 0.005);
    g.add(bar);
  });

  // Glowing emerald diagonal upward trend line + arrowhead
  const shaft = new THREE.Mesh(createRoundedBoxGeometry(0.22, 0.020, 0.020, 0.005, 2), arrowGlow);
  shaft.position.set(-0.005, 0.195, 0.042);
  shaft.rotation.z = 0.62;
  markDecal(shaft);
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.068, 4), arrowGlow);
  head.position.set(0.095, 0.268, 0.042);
  head.rotation.z = -0.95;
  markDecal(head);
  g.add(shaft, head);

  g.userData.gripStyle = 'cradle';
  return g;
}

// ============================================================================
// 11. MICROPHONE (麦克风) — Vintage lounge-singer chrome & hot-pink mic on desktop base
// ============================================================================
function buildMicrophone() {
  const g = new THREE.Group();
  const pinkMat = makeMat(0xec4899, { roughness: 0.32, metalness: 0.22 });
  const darkMat = makeMat(0x1e293b, { roughness: 0.45, metalness: 0.35 });
  const chromeMat = makeMat(0xe2e8f0, { roughness: 0.18, metalness: 0.92 });
  const ringGlow = makeMat(0xf472b6, { roughness: 0.2, emissive: 0xf472b6, emissiveIntensity: 1.4 });

  // Weighted round desktop stand base
  const standBase = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.105, 0.026, 24), darkMat);
  standBase.position.y = 0.013;
  const collarBase = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.046, 0.028, 18), chromeMat);
  collarBase.position.y = 0.036;
  g.add(standBase, collarBase);

  // Tapered glossy handle tilted slightly forward
  const micBody = new THREE.Group();
  micBody.position.set(0, 0.042, 0);
  micBody.rotation.x = 0.14;

  const handleProfile = [
    [0.016, 0.00], [0.022, 0.02], [0.026, 0.12], [0.034, 0.19], [0.028, 0.21],
  ];
  const handle = new THREE.Mesh(createHighResLathe(handleProfile, 24), pinkMat);
  micBody.add(handle);

  // Power switch on handle
  const sw = new THREE.Mesh(createRoundedBoxGeometry(0.014, 0.034, 0.016, 0.003, 2), darkMat);
  sw.position.set(0, 0.12, 0.026);
  micBody.add(sw);

  // Glowing pink accent collar + bulbous chrome wire-mesh head
  const glowRing = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.008, 10, 24), ringGlow);
  glowRing.rotation.x = Math.PI / 2;
  glowRing.position.y = 0.205;
  markDecal(glowRing);

  const meshHead = new THREE.Mesh(new THREE.SphereGeometry(0.068, 22, 16), chromeMat);
  meshHead.scale.set(1.0, 1.12, 1.0);
  meshHead.position.y = 0.275;

  // Classic equatorial chrome band around mic ball
  const eqBand = new THREE.Mesh(new THREE.TorusGeometry(0.069, 0.009, 10, 28), darkMat);
  eqBand.rotation.x = Math.PI / 2;
  eqBand.position.y = 0.275;

  micBody.add(glowRing, meshHead, eqBand);
  g.add(micBody);

  g.userData.gripStyle = 'handle';
  return g;
}

// ============================================================================
// 12. INSURANCE (保险单) — Armored teal & silver heraldic shield with gold cross
// ============================================================================
function buildInsurance() {
  const g = new THREE.Group();
  const tealMat = makeMat(0x14b8a6, { roughness: 0.34, metalness: 0.28 });
  const steelMat = makeMat(0xd1d5db, { roughness: 0.22, metalness: 0.90 });
  const goldMat = makeMat(0xfacc15, { roughness: 0.24, metalness: 0.86, emissive: 0xca8a04, emissiveIntensity: 0.25 });
  const standMat = makeMat(0x0f172a, { roughness: 0.65, metalness: 0.2 });

  // Small display plinth
  const plinth = new THREE.Mesh(createRoundedBoxGeometry(0.16, 0.032, 0.11, 0.008, 2), standMat);
  plinth.position.y = 0.016;
  g.add(plinth);

  // Extruded classic heater-shield silhouette
  const shieldShape = new THREE.Shape();
  shieldShape.moveTo(0, 0.0);
  shieldShape.quadraticCurveTo(0.115, 0.065, 0.125, 0.20);
  shieldShape.lineTo(0.125, 0.285);
  shieldShape.quadraticCurveTo(0.06, 0.305, 0, 0.312);
  shieldShape.quadraticCurveTo(-0.06, 0.305, -0.125, 0.285);
  shieldShape.lineTo(-0.125, 0.20);
  shieldShape.quadraticCurveTo(-0.115, 0.065, 0, 0.0);

  const shieldGroup = new THREE.Group();
  shieldGroup.position.set(0, 0.026, 0);
  shieldGroup.rotation.x = -0.10;

  const rimGeo = new THREE.ExtrudeGeometry(shieldShape, {
    depth: 0.034, bevelEnabled: true, bevelThickness: 0.009, bevelSize: 0.009, bevelSegments: 3, curveSegments: 14,
  });
  rimGeo.translate(0, 0, -0.017);
  const rim = new THREE.Mesh(rimGeo, steelMat);
  shieldGroup.add(rim);

  // Inner teal enamel face (proud of silver beveled rim so teal core shows clearly)
  const innerGeo = new THREE.ExtrudeGeometry(shieldShape, {
    depth: 0.056, bevelEnabled: false, curveSegments: 14,
  });
  innerGeo.scale(0.84, 0.86, 1);
  innerGeo.translate(0, 0.024, -0.028);
  const inner = new THREE.Mesh(innerGeo, tealMat);
  shieldGroup.add(inner);

  // Embossed golden guardian cross on front
  const vBar = new THREE.Mesh(createRoundedBoxGeometry(0.032, 0.16, 0.016, 0.004, 2), goldMat);
  vBar.position.set(0, 0.175, 0.034);
  const hBar = new THREE.Mesh(createRoundedBoxGeometry(0.125, 0.032, 0.016, 0.004, 2), goldMat);
  hBar.position.set(0, 0.195, 0.034);
  const boss = new THREE.Mesh(new THREE.SphereGeometry(0.024, 14, 12), goldMat);
  boss.scale.set(1, 1, 0.55);
  boss.position.set(0, 0.195, 0.040);
  shieldGroup.add(vBar, hBar, boss);

  g.add(shieldGroup);
  g.userData.gripStyle = 'cradle';
  return g;
}

// ============================================================================
// 13. GAMBLER'S CONFIDENCE (赌徒自信) — Blazing sculpted flame trophy with lucky die
// ============================================================================
function buildGamblersConfidence() {
  const g = new THREE.Group();
  const baseMat = makeMat(0x27272a, { roughness: 0.38, metalness: 0.65 });
  const goldMat = makeMat(0xf5c542, { roughness: 0.24, metalness: 0.88 });
  const flameOuter = makeMat(0xf97316, { roughness: 0.25, emissive: 0xea580c, emissiveIntensity: 1.35 });
  const flameInner = makeMat(0xfef08a, { roughness: 0.18, emissive: 0xfacc15, emissiveIntensity: 1.7 });
  const dieMat = makeMat(0xfffbeb, { roughness: 0.35, metalness: 0.05 });
  const pipMat = makeMat(0xdc2626, { roughness: 0.4 });

  // Trophy cup base
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.13, 0.048, 24), baseMat);
  base.position.y = 0.024;
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.055, 0.068, 20), goldMat);
  cup.position.y = 0.082;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.011, 10, 24), goldMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.114;
  g.add(base, cup, ring);

  // Layered blazing flame tongues rising from golden chalice
  const flameGroup = new THREE.Group();
  flameGroup.position.y = 0.115;

  const mainTongue = new THREE.Mesh(new THREE.ConeGeometry(0.082, 0.22, 14), flameOuter);
  mainTongue.position.y = 0.11;
  const sideL = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.155, 12), flameOuter);
  sideL.position.set(-0.048, 0.075, 0.01);
  sideL.rotation.z = 0.32;
  const sideR = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.165, 12), flameOuter);
  sideR.position.set(0.050, 0.080, -0.01);
  sideR.rotation.z = -0.34;
  const core = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.15, 12), flameInner);
  core.position.set(0, 0.085, 0.022);
  markDecal(core);
  flameGroup.add(mainTongue, sideL, sideR, core);
  g.add(flameGroup);

  // Lucky tilted white die nestled at front of flame cup
  const die = new THREE.Mesh(createRoundedBoxGeometry(0.068, 0.068, 0.068, 0.012, 2), dieMat);
  die.position.set(0, 0.132, 0.068);
  die.rotation.set(0.35, 0.45, 0.2);
  const pip = new THREE.Mesh(new THREE.SphereGeometry(0.010, 10, 10), pipMat);
  pip.position.set(0, 0, 0.034);
  die.add(pip);
  g.add(die);

  g.userData.animParts = { flameGroup };
  g.userData.gripStyle = 'cradle';
  return g;
}

// ============================================================================
// 14. HOLY STATUE (神圣雕像) — Sacred golden-marble idol statuette with floating halo
// ============================================================================
function buildHolyStatue() {
  const g = new THREE.Group();
  const marbleMat = makeMat(0xfef9c3, { roughness: 0.40, metalness: 0.08 });
  const goldMat = makeMat(0xf5c542, { roughness: 0.22, metalness: 0.88 });
  const eyeGlow = makeMat(0xfef08a, { roughness: 0.15, emissive: 0xfde047, emissiveIntensity: 1.8 });

  // Stepped temple plinth
  const step1 = new THREE.Mesh(createRoundedBoxGeometry(0.22, 0.038, 0.20, 0.008, 2), goldMat);
  step1.position.y = 0.019;
  const step2 = new THREE.Mesh(createRoundedBoxGeometry(0.175, 0.032, 0.16, 0.008, 2), marbleMat);
  step2.position.y = 0.052;
  g.add(step1, step2);

  // Sculpted idol torso & robe
  const robe = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.088, 0.155, 16), marbleMat);
  robe.position.y = 0.145;
  const sash = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.012, 10, 20), goldMat);
  sash.rotation.x = Math.PI / 2;
  sash.position.y = 0.145;
  g.add(robe, sash);

  // Serene totem / moai-inspired golden head with brow ridge & glowing eyes
  const head = new THREE.Mesh(createRoundedBoxGeometry(0.105, 0.125, 0.095, 0.024, 3), goldMat);
  head.position.set(0, 0.275, 0);
  const brow = new THREE.Mesh(createRoundedBoxGeometry(0.096, 0.020, 0.034, 0.006, 2), goldMat);
  brow.position.set(0, 0.305, 0.044);
  const nose = new THREE.Mesh(createRoundedBoxGeometry(0.024, 0.048, 0.028, 0.006, 2), goldMat);
  nose.position.set(0, 0.275, 0.048);
  g.add(head, brow, nose);

  for (const sx of [-0.026, 0.026]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.011, 10, 10), eyeGlow);
    eye.position.set(sx, 0.288, 0.046);
    markDecal(eye);
    g.add(eye);

    // Folded prayer arms
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.055, 6, 12), marbleMat);
    arm.position.set(sx * 1.9, 0.165, 0.042);
    arm.rotation.z = sx > 0 ? 0.55 : -0.55;
    arm.rotation.x = 0.45;
    g.add(arm);
  }

  // Floating radiant halo overhead
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.012, 12, 28), eyeGlow);
  halo.rotation.x = Math.PI / 2;
  halo.position.set(0, 0.382, 0);
  markDecal(halo);
  g.add(halo);

  g.userData.animParts = { halo, baseHaloY: 0.382 };
  g.userData.gripStyle = 'cradle';
  return g;
}

// ============================================================================
// 15. BONUS DRAW (额外抽奖) — Fanned emerald & gold VIP Raffle Ticket bundle
// ============================================================================
function buildBonusDraw() {
  const g = new THREE.Group();
  const standMat = makeMat(0x064e3b, { roughness: 0.72, metalness: 0.05 });
  const goldMat = makeMat(0xfacc15, { roughness: 0.24, metalness: 0.88 });

  const ticketTex = cachedCanvasTex('item_bonus_ticket', 256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#10b981';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    // Dashed stub perforation
    ctx.strokeStyle = '#ecfdf5';
    ctx.lineWidth = 4;
    ctx.setLineDash([8, 8]);
    ctx.beginPath();
    ctx.moveTo(w * 0.72, 12);
    ctx.lineTo(w * 0.72, h - 12);
    ctx.stroke();
    ctx.setLineDash([]);
    // VIP +1 print
    ctx.fillStyle = '#fef9c3';
    ctx.font = `900 44px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('★ +1 ★', w * 0.37, h * 0.45);
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 24px ${FONT_STACK}`;
    ctx.fillText('★ ★ ★', w * 0.37, h * 0.76);
    ctx.fillStyle = '#fde047';
    ctx.font = `900 28px ${FONT_STACK}`;
    ctx.fillText('777', w * 0.86, h * 0.52);
  });

  const ticketMat = makeMat(0xffffff, { roughness: 0.42, map: ticketTex });
  const ticketEdge = makeMat(0x059669, { roughness: 0.50 });
  const materials = [ticketEdge, ticketEdge, ticketEdge, ticketEdge, ticketMat, ticketMat];

  // Velvet slot holder base
  const base = new THREE.Mesh(createRoundedBoxGeometry(0.24, 0.036, 0.11, 0.008, 2), standMat);
  base.position.y = 0.018;
  g.add(base);

  // Fan of 3 angled chunky VIP Raffle Tickets
  const fanConfigs = [
    { x: -0.042, y: 0.135, z: -0.018, rz: 0.24, ry: 0.08 },
    { x:  0.000, y: 0.152, z:  0.000, rz: 0.00, ry: 0.00 },
    { x:  0.042, y: 0.135, z:  0.018, rz: -0.24, ry: -0.08 },
  ];
  for (const fc of fanConfigs) {
    const stub = new THREE.Group();
    const core = new THREE.Mesh(createRoundedBoxGeometry(0.21, 0.115, 0.014, 0.004, 3), ticketEdge);
    const faceF = new THREE.Mesh(new THREE.PlaneGeometry(0.20, 0.105), ticketMat);
    faceF.position.z = 0.0078;
    const faceB = new THREE.Mesh(new THREE.PlaneGeometry(0.20, 0.105), ticketMat);
    faceB.rotation.y = Math.PI;
    faceB.position.z = -0.0078;
    markDecal(faceF);
    markDecal(faceB);
    stub.add(core, faceF, faceB);
    stub.position.set(fc.x, fc.y, fc.z);
    stub.rotation.set(-0.12, fc.ry, fc.rz);
    g.add(stub);
  }

  // Golden clasp clip holding tickets together
  const clip = new THREE.Mesh(createRoundedBoxGeometry(0.056, 0.048, 0.058, 0.008, 2), goldMat);
  clip.position.set(0, 0.052, 0.006);
  g.add(clip);

  g.userData.gripStyle = 'cradle';
  return g;
}

// ============================================================================
// BUILDER DISPATCH + NORMALIZATION
// ============================================================================
const BUILDERS = {
  angels_reel: buildAngelsReel,
  devils_reel: buildDevilsReel,
  taser: buildTaser,
  mystery_box: buildMysteryBox,
  golden_chip: buildGoldenChip,
  quota_gun: buildQuotaGun,
  drink: buildDrink,
  time_machine: buildTimeMachine,
  camera: buildCamera,
  stake_holder: buildStakeHolder,
  microphone: buildMicrophone,
  insurance: buildInsurance,
  gamblers_confidence: buildGamblersConfidence,
  holy_statue: buildHolyStatue,
  bonus_draw: buildBonusDraw,
};

const SHELF_Y_ROTATION = {
  taser: -Math.PI * 0.42,       // show crisp side profile on shop counter
  quota_gun: -Math.PI * 0.42,   // show crisp raygun side profile on counter
  camera: 0.22,
  golden_chip: 0.18,
  bonus_draw: 0.12,
};

/**
 * Creates a grounded 3D model for any of the 15 items.
 * @param {string} itemId
 * @param {{ mode?: 'shelf' | 'viewmodel' | 'world', color?: number }} opts
 * @returns {THREE.Group}
 */
export function createItemModel(itemId, { mode = 'shelf', color = 0xeab308 } = {}) {
  const wrapper = new THREE.Group();
  const builder = BUILDERS[itemId];
  let inner;
  if (builder) {
    inner = builder();
  } else {
    // Fallback bevelled crate if an unknown ID is passed
    inner = new THREE.Group();
    const box = new THREE.Mesh(createRoundedBoxGeometry(0.24, 0.24, 0.24, 0.025, 3), makeMat(color));
    box.position.y = 0.12;
    inner.add(box);
    inner.userData.gripStyle = 'cradle';
  }

  // Enforce exact ground rest at y = 0 in local inner space
  inner.updateMatrixWorld(true);
  const bbox = new THREE.Box3().setFromObject(inner);
  if (Number.isFinite(bbox.min.y) && Math.abs(bbox.min.y) > 0.001) {
    inner.position.y -= bbox.min.y;
  }

  if (mode === 'shelf') {
    // Scale up slightly so items read clearly from across the Item Trailer counter
    inner.scale.setScalar(1.22);
    inner.rotation.y = SHELF_Y_ROTATION[itemId] ?? 0;
    // Invisible generous pickup hitbox so slim models are effortless to aim at
    const hitbox = new THREE.Mesh(
      new THREE.CylinderGeometry(0.25, 0.25, 0.44, 12),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.0, depthWrite: false })
    );
    hitbox.position.y = 0.22;
    hitbox.userData._isHitbox = true;
    hitbox.userData._skipOutline = true;
    wrapper.add(hitbox);
  } else if (mode === 'viewmodel') {
    const grip = inner.userData.gripStyle || 'cradle';
    if (grip === 'pistol') {
      // Pistol grip centered around palm, barrel pointing forward (-Z)
      inner.scale.setScalar(0.95);
      inner.position.set(0, -0.075, -0.045);
    } else if (grip === 'handle') {
      inner.scale.setScalar(0.86);
      inner.position.set(0, -0.10, 0);
    } else {
      // Center vertically on the right palm cradle
      inner.scale.setScalar(0.82);
      inner.position.set(0, -0.095, 0);
      if (itemId === 'camera') inner.rotation.y = Math.PI; // point lens outward toward world!
    }
  } else if (mode === 'world') {
    inner.scale.setScalar(1.0);
  }

  setShadow(inner, mode !== 'viewmodel');
  wrapper.add(inner);
  wrapper.userData.itemId = itemId;
  wrapper.userData.gripStyle = inner.userData.gripStyle || 'cradle';
  wrapper.userData.animParts = inner.userData.animParts || null;
  return wrapper;
}

/**
 * Lightweight idle animation for item models (shelf, held, or deployed).
 */
export function updateItemModel(root, dt, elapsed = 0) {
  const anim = root?.userData?.animParts;
  if (!anim) return;
  if (anim.drum) {
    anim.drum.rotation.x += dt * (anim.reverse ? -1.4 : 1.1);
  }
  if (anim.halo) {
    anim.halo.position.y = anim.baseHaloY + Math.sin(elapsed * 3.2) * 0.012;
    anim.halo.rotation.z = Math.sin(elapsed * 1.8) * 0.14;
  }
  if (anim.jewel) {
    anim.jewel.rotation.y += dt * 2.2;
  }
  if (anim.spark) {
    const pulse = 0.65 + Math.abs(Math.sin(elapsed * 26.0)) * 0.65;
    anim.spark.scale.set(1, pulse, pulse);
    anim.spark.visible = Math.sin(elapsed * 31.0) > -0.45;
  }
  if (anim.handGroup) {
    anim.handGroup.rotation.z += dt * 1.8; // rewind counterclockwise
  }
  if (anim.flameGroup) {
    const flick = 1.0 + Math.sin(elapsed * 11.0) * 0.08;
    anim.flameGroup.scale.set(1.0 - (flick - 1) * 0.3, flick, 1.0 - (flick - 1) * 0.3);
  }
  if (anim.chipGroup) {
    anim.chipGroup.rotation.y = Math.sin(elapsed * 1.6) * 0.18;
  }
}
