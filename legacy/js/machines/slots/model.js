import * as THREE from 'three';
import { CONFIG } from '../../config.js';
import { i18n } from '../../i18n.js';
import { MATS, createRoundedBoxGeometry, createHighResLathe, FONT_STACK } from '../../materials.js';
import { SLOTS_REEL_STOPS } from './logic.js';

function createHieroglyphCabinetTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#92400e';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle gold sandstone bands
  ctx.fillStyle = '#b45309';
  for (let y = 0; y < 512; y += 64) {
    ctx.fillRect(0, y, 512, 6);
    ctx.fillStyle = '#d97706';
    ctx.fillRect(0, y + 6, 512, 2);
    ctx.fillStyle = '#b45309';
  }

  // Painted Egyptian glyphs
  const glyphs = ['☥', '👁', '☀', '▲', '≈', '✦'];
  ctx.fillStyle = 'rgba(253, 224, 71, 0.36)';
  ctx.font = `700 32px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      ctx.fillText(glyphs[(row * 3 + col) % glyphs.length], col * 64 + 32, row * 64 + 34);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createReelTexture(blurred = false) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 192;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

  const draw = () => {
    const n = SLOTS_REEL_STOPS.length;
    const sw = c.width / n;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, c.width, c.height);

    for (let i = 0; i < n; i++) {
      const sym = SLOTS_REEL_STOPS[i];
      const x0 = i * sw;
      ctx.fillStyle = sym.bg;
      ctx.fillRect(x0 + 3, 6, sw - 6, c.height - 12);

      if (blurred) {
        // Motion-blur horizontal streaks while spinning fast
        const grad = ctx.createLinearGradient(x0, 0, x0 + sw, 0);
        grad.addColorStop(0, sym.bg);
        grad.addColorStop(0.5, sym.color);
        grad.addColorStop(1, sym.bg);
        ctx.fillStyle = grad;
        ctx.globalAlpha = 0.65;
        ctx.fillRect(x0 + 4, 28, sw - 8, c.height - 56);
        ctx.globalAlpha = 1.0;
      } else {
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 4;
        ctx.strokeRect(x0 + 4, 8, sw - 8, c.height - 16);

        ctx.save();
        ctx.translate(x0 + sw / 2, c.height / 2);
        // CylinderGeometry rotated by rotateZ(+pi/2) maps canvas +X (u) -> world +Y (up)
        // and canvas +Y (flipY -> -v) -> world +X (right) on the front (+Z) face.
        // Rotating +90 deg maps text +X (right) -> canvas +Y (world right) and text -Y (up) -> canvas +X (world up).
        ctx.rotate(Math.PI / 2);
        ctx.fillStyle = sym.color;
        ctx.font = `900 54px ${FONT_STACK}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(sym.icon, 0, -14);
        ctx.fillStyle = '#f8fafc';
        ctx.font = `900 18px ${FONT_STACK}`;
        ctx.fillText(i18n.getLang() === 'zh-CN' ? sym.zh : sym.en, 0, 34, 118);
        ctx.restore();
      }
    }
    tex.needsUpdate = true;
  };
  i18n.registerCanvasSign(draw);
  return tex;
}

/**
 * Builds the 1.9 m tall Egyptian Slots cabinet:
 * - Gold-painted cabinet with hieroglyph patterns + 2 decorative side pillars
 * - Temple-roof topper cornice
 * - Clear glass window over 3 real 3D cylinder reels + single glowing payline
 * - Long draggable side lever with red ball grip
 * - Bottom coin tray with real 3D coin pool
 */
export function buildSlotsModel() {
  const group = new THREE.Group();

  const hieroMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
    map: createHieroglyphCabinetTexture(),
    roughness: 0.58,
    metalness: 0.08,
  }), false);

  // 1. Cabinet Base & Main Body (height 1.9 m)
  const plinth = new THREE.Mesh(createRoundedBoxGeometry(1.36, 0.14, 0.96, 0.025, 3), MATS.brushedSteel());
  plinth.position.set(0, 0.07, 0);
  plinth.castShadow = true;

  const lowerBody = new THREE.Mesh(createRoundedBoxGeometry(1.20, 0.72, 0.84, 0.035, 4), hieroMat);
  lowerBody.position.set(0, 0.50, 0);
  lowerBody.castShadow = true;

  const upperBody = new THREE.Mesh(createRoundedBoxGeometry(1.16, 0.82, 0.74, 0.035, 4), hieroMat);
  upperBody.position.set(0, 1.24, -0.04);
  upperBody.castShadow = true;

  // Recessed dark reel bay
  const bayBack = new THREE.Mesh(createRoundedBoxGeometry(0.92, 0.52, 0.34, 0.025, 3), MATS.painted(0x090d1a));
  bayBack.position.set(0, 1.24, 0.14);

  // 2 Decorative Egyptian Side Pillars with Lotus Capitals
  const pillarProfile = [
    [0.075, 0.0], [0.068, 0.06], [0.052, 0.14], [0.050, 1.38], [0.088, 1.50], [0.095, 1.56],
  ];
  const pillarGeo = createHighResLathe(pillarProfile, 32);
  const pilL = new THREE.Mesh(pillarGeo, MATS.gold());
  pilL.position.set(-0.58, 0.14, 0.34);
  const pilR = new THREE.Mesh(pillarGeo, MATS.gold());
  pilR.position.set(0.58, 0.14, 0.34);

  // Temple-Roof Topper Cornice (y = 1.66 .. 1.92 m)
  const roof1 = new THREE.Mesh(createRoundedBoxGeometry(1.38, 0.11, 0.86, 0.02, 3), MATS.gold());
  roof1.position.set(0, 1.71, -0.02);
  const roof2 = new THREE.Mesh(createRoundedBoxGeometry(1.14, 0.12, 0.74, 0.02, 3), hieroMat);
  roof2.position.set(0, 1.82, -0.02);
  const sunDisc = new THREE.Mesh(new THREE.SphereGeometry(0.085, 22, 16), MATS.neon(0xfacc15, 1.2));
  sunDisc.scale.set(1.2, 0.85, 0.45);
  sunDisc.position.set(0, 1.82, 0.36);

  group.add(plinth, lowerBody, upperBody, bayBack, pilL, pilR, roof1, roof2, sunDisc);

  // 2. Three Real 3D Cylinder Reels (Sharp + Motion-Blur Textures)
  const sharpTex = createReelTexture(false);
  const blurTex = createReelTexture(true);

  const reelGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.24, 48, 1, true);
  reelGeo.rotateZ(Math.PI / 2);

  const reels = [];
  for (let i = 0; i < 3; i++) {
    const mat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
      map: sharpTex,
      roughness: 0.42,
      metalness: 0.05,
    }), false);
    const mesh = new THREE.Mesh(reelGeo, mat);
    mesh.position.set((i - 1) * 0.28, 1.24, 0.14);
    group.add(mesh);
    reels.push({ mesh, mat, sharpTex, blurTex });
  }

  // Crystal-Clear Reel Window + Side Golden Payline Pointers (keeps symbols 100% sharp & unobstructed)
  const clearGlassMat = MATS.registerMaterial(new THREE.MeshPhysicalMaterial({
    color: 0xe0f2fe,
    roughness: 0.05,
    metalness: 0.08,
    transparent: true,
    opacity: 0.11,
    depthWrite: false,
  }), false);
  const glassWindow = new THREE.Mesh(new THREE.PlaneGeometry(0.90, 0.48), clearGlassMat);
  glassWindow.position.set(0, 1.24, 0.375);
  group.add(glassWindow);

  const paylineMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xfacc15,
    emissiveIntensity: 0.9,
    roughness: 0.28,
    metalness: 0.15,
  }), false);
  const ptrGeo = new THREE.ConeGeometry(0.026, 0.068, 16);
  const payPtrL = new THREE.Mesh(ptrGeo, paylineMat);
  payPtrL.rotation.z = -Math.PI / 2;
  payPtrL.position.set(-0.445, 1.24, 0.388);
  const payPtrR = new THREE.Mesh(ptrGeo, paylineMat);
  payPtrR.rotation.z = Math.PI / 2;
  payPtrR.position.set(0.445, 1.24, 0.388);
  group.add(payPtrL, payPtrR);

  // 3. Long Side Lever with Red Ball Grip (right side, draggable down)
  const leverMount = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.075, 0.10, 32), MATS.gold());
  leverMount.rotation.z = Math.PI / 2;
  leverMount.position.set(0.64, 1.05, 0.12);
  group.add(leverMount);

  const leverPivot = new THREE.Group();
  leverPivot.position.set(0.69, 1.05, 0.12);
  const leverArm = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.56, 28), MATS.chrome());
  leverArm.position.set(0.04, 0.26, 0);
  const leverGrip = new THREE.Mesh(
    new THREE.SphereGeometry(0.062, 32, 24),
    MATS.carPaint(0xdc2626)
  );
  leverGrip.position.set(0.04, 0.56, 0);
  leverPivot.add(leverArm, leverGrip);
  group.add(leverPivot);

  // 4. Bottom Coin Tray + Pool of Real 3D Golden Coins
  const trayBase = new THREE.Mesh(createRoundedBoxGeometry(0.84, 0.06, 0.28, 0.015, 3), MATS.brushedSteel());
  trayBase.position.set(0, 0.44, 0.48);
  const trayFrontLip = new THREE.Mesh(createRoundedBoxGeometry(0.84, 0.09, 0.04, 0.012, 3), MATS.gold());
  trayFrontLip.position.set(0, 0.48, 0.60);
  group.add(trayBase, trayFrontLip);

  const coinPool = [];
  const coinGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.006, 28);
  for (let i = 0; i < 24; i++) {
    const coin = new THREE.Mesh(coinGeo, MATS.gold());
    coin.visible = false;
    group.add(coin);
    coinPool.push({
      mesh: coin,
      active: false,
      vx: 0, vy: 0, vz: 0,
      rotSpeed: 0,
    });
  }

  return {
    group,
    reels,
    paylineMat,
    leverPivot,
    coinPool,
  };
}
