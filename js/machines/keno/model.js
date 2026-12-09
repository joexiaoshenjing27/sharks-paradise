import * as THREE from 'three';
import { CONFIG } from '../../config.js';
import { i18n } from '../../i18n.js';
import { MATS, createRoundedBoxGeometry, FONT_STACK } from '../../materials.js';

function createBallNumberTexture(num) {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fef3c7';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#0f766e';
  ctx.beginPath();
  ctx.arc(64, 64, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 34px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(num), 64, 66);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createKenoPayoutScreen() {
  const c = document.createElement('canvas');
  c.width = 360; c.height = 240;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
    map: tex, emissiveMap: tex, emissive: 0xe2e8f0,
    emissiveIntensity: CONFIG.RENDER.EMISSIVE_INTENSITY_SIGN, roughness: 0.35,
  }), false);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.50), mat);

  const redraw = (pickCount = 5, drawnNums = [], hits = 0) => {
    ctx.fillStyle = '#042f2e';
    ctx.fillRect(0, 0, 360, 240);
    ctx.strokeStyle = '#5eead4';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 352, 232);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#5eead4';
    ctx.font = `900 24px ${FONT_STACK}`;
    ctx.fillText(
      i18n.pick(`KENO (${pickCount}/5 PICKS)`, `基诺 (${pickCount}/5 选号)`),
      180, 34, 336
    );

    ctx.fillStyle = '#fef08a';
    ctx.font = `800 20px ${FONT_STACK}`;
    const drawnStr = drawnNums.length
      ? `${i18n.pick('DRAWN', '开出')}: ${drawnNums.join(' · ')}`
      : i18n.pick('PICK 1–5 NUMBERS BELOW', '在下方点击选择 1–5 个号码');
    ctx.fillText(drawnStr, 180, 74, 336);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = `700 18px ${FONT_STACK}`;
    ctx.fillText(i18n.pick('5-PICK PAYOUTS: 1H 0.5× · 2H 1.5×', '5选赔率：1中0.5× · 2中1.5×'), 180, 126, 336);
    ctx.fillText(i18n.pick('3H 4.5× · 4H 14× · 5H 45×', '3中4.5× · 4中14× · 5中45×'), 180, 158, 336);

    ctx.fillStyle = hits > 0 ? '#4ade80' : '#94a3b8';
    ctx.font = `900 26px ${FONT_STACK}`;
    ctx.fillText(i18n.pick(`MATCHES: ${hits}`, `命中数：${hits}`), 180, 206);
    tex.needsUpdate = true;
  };
  return { mesh, redraw };
}

/**
 * Builds the 2.1 m tall Keno lounge cabinet:
 * - Transparent glass spherical blower cage with 20 tumbling 3D numbered balls
 * - Clear curved extraction tube + 5-ball display rack
 * - Upper-left 3D payout & live draw screen
 * - Angled 4×5 physical backlit Keno number keypad (1..20)
 */
export function buildKenoModel() {
  const group = new THREE.Group();

  const plinth = new THREE.Mesh(createRoundedBoxGeometry(1.86, 0.14, 1.12, 0.03, 3), MATS.brushedSteel());
  plinth.position.set(0, 0.07, 0);
  plinth.castShadow = true;

  const baseBody = new THREE.Mesh(createRoundedBoxGeometry(1.72, 0.72, 1.00, 0.04, 4), MATS.painted(0x0f766e));
  baseBody.position.set(0, 0.50, 0);
  baseBody.castShadow = true;

  const upperBack = new THREE.Mesh(createRoundedBoxGeometry(1.68, 1.04, 0.56, 0.035, 3), MATS.painted(0x134e4a));
  upperBack.position.set(0, 1.38, -0.20);
  upperBack.castShadow = true;

  const goldTrim = new THREE.Mesh(createRoundedBoxGeometry(1.76, 0.055, 1.04, 0.015, 2), MATS.gold());
  goldTrim.position.set(0, 0.88, 0);
  group.add(plinth, baseBody, upperBack, goldTrim);

  // Payout Screen (upper left)
  const payoutScreen = createKenoPayoutScreen();
  payoutScreen.mesh.position.set(-0.38, 1.54, 0.09);
  group.add(payoutScreen.mesh);

  // Transparent Glass Blower Sphere (upper right) with 20 swirling 3D balls
  const blowerCenter = new THREE.Vector3(0.42, 1.54, 0.06);
  const blowerBase = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.10, 24), MATS.gold());
  blowerBase.position.set(blowerCenter.x, blowerCenter.y - 0.28, blowerCenter.z);
  const glassDome = new THREE.Mesh(new THREE.SphereGeometry(0.28, 28, 20), MATS.glass());
  glassDome.position.copy(blowerCenter);
  group.add(blowerBase, glassDome);

  const cageBalls = [];
  const ballGeo = new THREE.SphereGeometry(0.036, 14, 12);
  for (let i = 0; i < 20; i++) {
    const bm = MATS.painted(i % 2 === 0 ? 0xfef08a : 0x5eead4);
    const b = new THREE.Mesh(ballGeo, bm);
    b.position.copy(blowerCenter);
    group.add(b);
    cageBalls.push({
      mesh: b,
      phase: i * 0.73,
      speed: 2.2 + (i % 5) * 0.6,
      radius: 0.08 + (i % 4) * 0.042,
    });
  }

  // Clear Ball Extraction Rack (5 slots across middle front)
  const rackTube = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.62, 18, 1, true), MATS.glass());
  rackTube.rotation.z = Math.PI / 2;
  rackTube.position.set(0.42, 1.18, 0.18);
  group.add(rackTube);

  const drawnBallLayer = new THREE.Group();
  group.add(drawnBallLayer);

  const createDrawnBallMesh = (num) => {
    const mat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
      map: createBallNumberTexture(num),
      roughness: 0.28,
    }), false);
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.044, 18, 14), mat);
    mesh.rotation.y = -Math.PI / 2;
    return mesh;
  };

  // Angled 4×5 Keno Physical Number Board (1..20)
  const keypadBoard = new THREE.Group();
  keypadBoard.position.set(-0.08, 0.96, 0.36);
  keypadBoard.rotation.x = -0.68;
  const boardSlab = new THREE.Mesh(createRoundedBoxGeometry(1.16, 0.66, 0.06, 0.018, 3), MATS.painted(0x042f2e));
  keypadBoard.add(boardSlab);
  group.add(keypadBoard);

  return {
    group,
    payoutScreen,
    blowerCenter,
    cageBalls,
    drawnBallLayer,
    createDrawnBallMesh,
    keypadBoard,
    rackSlotPos: (slotIdx) => new THREE.Vector3(0.20 + slotIdx * 0.11, 1.18, 0.18),
  };
}
