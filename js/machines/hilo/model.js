import * as THREE from 'three';
import { CONFIG } from '../../config.js';
import { i18n } from '../../i18n.js';
import { MATS, createRoundedBoxGeometry, createCardFaceTexture, FONT_STACK } from '../../materials.js';

function createHiLoBackMat() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 192;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f8fafc'; ctx.fillRect(0, 0, 128, 192);
  ctx.fillStyle = '#312e81'; ctx.fillRect(8, 8, 112, 176);
  ctx.strokeStyle = '#facc15'; ctx.lineWidth = 5; ctx.strokeRect(14, 14, 100, 164);
  ctx.fillStyle = '#facc15'; ctx.font = `900 36px ${FONT_STACK}`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('▲▼', 64, 96);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return MATS.registerMaterial(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45 }), false);
}

function createOddsScreen() {
  const c = document.createElement('canvas');
  c.width = 480; c.height = 180;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
    map: tex, emissiveMap: tex, emissive: 0xe2e8f0,
    emissiveIntensity: CONFIG.RENDER.EMISSIVE_INTENSITY_SIGN, roughness: 0.35,
  }), false);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.16, 0.42), mat);

  const redraw = ({ streakMult = 1.0, higherMult = 0, lowerMult = 0, status = '' }) => {
    ctx.fillStyle = '#090d1a';
    ctx.fillRect(0, 0, 480, 180);
    ctx.strokeStyle = '#818cf8';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 472, 172);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#facc15';
    ctx.font = `900 32px ${FONT_STACK}`;
    ctx.fillText(
      status || i18n.pick(`STREAK: ${streakMult.toFixed(2)}×`, `连胜倍率：${streakMult.toFixed(2)}倍`),
      240, 48, 448
    );

    if (higherMult > 0 && lowerMult > 0) {
      ctx.fillStyle = '#4ade80';
      ctx.font = `900 28px ${FONT_STACK}`;
      ctx.fillText(i18n.pick(`▲ HIGHER ${higherMult.toFixed(2)}×`, `▲ 更大 ${higherMult.toFixed(2)}倍`), 128, 124, 210);
      ctx.fillStyle = '#f87171';
      ctx.fillText(i18n.pick(`▼ LOWER ${lowerMult.toFixed(2)}×`, `▼ 更小 ${lowerMult.toFixed(2)}倍`), 352, 124, 210);
    } else {
      ctx.fillStyle = '#94a3b8';
      ctx.font = `700 24px ${FONT_STACK}`;
      ctx.fillText(i18n.pick('PRESS START TO DRAW OPENING CARD', '按开始抽取起始牌'), 240, 124, 448);
    }
    tex.needsUpdate = true;
  };
  return { mesh, redraw };
}

/**
 * Builds the 1.9 m tall HiLo royal-indigo & gold card cabinet:
 * - Velvet card easel with Left (Current) & Right (Next) 3D card presentation stands
 * - Acrylic card dispenser shoe
 * - Live streak & dynamic HIGHER/LOWER odds 3D screen
 * - Front physical HIGHER / LOWER / CASH OUT button deck
 */
export function buildHiLoModel() {
  const group = new THREE.Group();

  const plinth = new THREE.Mesh(createRoundedBoxGeometry(1.68, 0.14, 1.06, 0.03, 3), MATS.brushedSteel());
  plinth.position.set(0, 0.07, 0);
  plinth.castShadow = true;

  const baseBody = new THREE.Mesh(createRoundedBoxGeometry(1.54, 0.72, 0.94, 0.04, 4), MATS.painted(0x1e1b4b));
  baseBody.position.set(0, 0.50, 0);
  baseBody.castShadow = true;

  const upperBack = new THREE.Mesh(createRoundedBoxGeometry(1.48, 0.96, 0.52, 0.035, 3), MATS.painted(0x312e81));
  upperBack.position.set(0, 1.32, -0.18);
  upperBack.castShadow = true;

  const goldTrim = new THREE.Mesh(createRoundedBoxGeometry(1.58, 0.055, 0.98, 0.015, 2), MATS.gold());
  goldTrim.position.set(0, 0.88, 0);

  // Velvet easel top
  const easel = new THREE.Mesh(createRoundedBoxGeometry(1.36, 0.04, 0.62, 0.015, 2), MATS.felt('#1e1b4b'));
  easel.position.set(0, 0.92, 0.08);
  group.add(plinth, baseBody, upperBack, goldTrim, easel);

  // Live 3D Streak & Odds Screen
  const oddsScreen = createOddsScreen();
  oddsScreen.mesh.position.set(0, 1.48, 0.09);
  group.add(oddsScreen.mesh);

  // Acrylic Card Dispenser Shoe (far left)
  const shoe = new THREE.Mesh(createRoundedBoxGeometry(0.14, 0.12, 0.22, 0.01, 2), MATS.glass());
  shoe.position.set(-0.56, 1.00, 0.02);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.085, 0.17), MATS.painted(0xf8fafc));
  deck.position.set(-0.56, 0.99, 0.02);
  group.add(shoe, deck);

  // Two Gold-Rimmed Card Presentation Stands (Current on left, Next on right)
  const standGeo = createRoundedBoxGeometry(0.24, 0.02, 0.32, 0.008, 2);
  const leftStand = new THREE.Mesh(standGeo, MATS.gold());
  leftStand.position.set(-0.18, 0.95, 0.08);
  const rightStand = new THREE.Mesh(standGeo, MATS.gold());
  rightStand.position.set(0.22, 0.95, 0.08);
  group.add(leftStand, rightStand);

  // Front Action Rail (HIGHER / LOWER / CASH OUT)
  const actionRail = new THREE.Group();
  actionRail.position.set(0, 0.89, 0.54);
  actionRail.rotation.x = -0.58;
  const railSlab = new THREE.Mesh(createRoundedBoxGeometry(1.06, 0.20, 0.06, 0.016, 3), MATS.painted(0x0f172a));
  actionRail.add(railSlab);
  group.add(actionRail);

  const cardLayer = new THREE.Group();
  group.add(cardLayer);

  const backMat = createHiLoBackMat();
  const edgeMat = MATS.painted(0xf8fafc);
  const createCardMesh = (rank, suit) => {
    const faceMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
      map: createCardFaceTexture(rank, suit), roughness: 0.42,
    }), false);
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.004, 0.25),
      [edgeMat, edgeMat, faceMat, backMat, edgeMat, edgeMat]
    );
    mesh.castShadow = true;
    return mesh;
  };

  return {
    group,
    oddsScreen,
    shoePos: new THREE.Vector3(-0.56, 1.02, 0.02),
    leftPos: new THREE.Vector3(-0.18, 0.97, 0.08),
    rightPos: new THREE.Vector3(0.22, 0.97, 0.08),
    actionRail,
    cardLayer,
    createCardMesh,
  };
}
