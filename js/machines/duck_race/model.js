import * as THREE from 'three';
import { CONFIG } from '../../config.js';
import { i18n } from '../../i18n.js';
import { MATS, createRoundedBoxGeometry, FONT_STACK } from '../../materials.js';
import { DUCK_LANES } from './logic.js';

function createCheckeredBannerTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const draw = () => {
    const sq = 32;
    for (let y = 0; y < 128; y += sq) {
      for (let x = 0; x < 512; x += sq) {
        ctx.fillStyle = ((x / sq + y / sq) % 2 === 0) ? '#f8fafc' : '#0f172a';
        ctx.fillRect(x, y, sq, sq);
      }
    }
    ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
    ctx.fillRect(110, 24, 292, 80);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 6;
    ctx.strokeRect(110, 24, 292, 80);
    ctx.fillStyle = '#facc15';
    ctx.font = `900 42px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(i18n.pick('FINISH', '终点'), 256, 66);
    tex.needsUpdate = true;
  };
  i18n.registerCanvasSign(draw);
  return tex;
}

function createDuckNumberTexture(num, bgCss, txtCss) {
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 96;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bgCss;
  ctx.fillRect(0, 0, 96, 96);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 84, 84);
  ctx.fillStyle = txtCss;
  ctx.font = `900 58px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(num), 48, 52);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildCartoonDuck(laneMeta) {
  const duck = new THREE.Group();
  const bodyMat = MATS.painted(laneMeta.hex);
  const billMat = MATS.painted(0xf97316);
  const eyeMat = MATS.painted(0x090d1a);

  // Body (elongated ellipsoid along +X)
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.088, 22, 16), bodyMat);
  body.scale.set(1.38, 0.86, 0.92);
  body.position.set(0, 0.06, 0);
  body.castShadow = true;

  // Tail tuft
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.09, 10), bodyMat);
  tail.rotation.z = 0.95;
  tail.position.set(-0.125, 0.095, 0);

  // Neck + Head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.062, 20, 16), bodyMat);
  head.position.set(0.095, 0.148, 0);
  head.castShadow = true;

  // Flat duck bill pointing +X
  const bill = new THREE.Mesh(new THREE.SphereGeometry(0.036, 14, 10), billMat);
  bill.scale.set(1.45, 0.42, 0.85);
  bill.position.set(0.165, 0.138, 0);

  // Two eyes
  const eyeGeo = new THREE.SphereGeometry(0.011, 10, 8);
  const eyeL = new THREE.Mesh(eyeGeo, eyeMat); eyeL.position.set(0.132, 0.168, 0.038);
  const eyeR = new THREE.Mesh(eyeGeo, eyeMat); eyeR.position.set(0.132, 0.168, -0.038);

  // Articulated flapping wings
  const wingGeo = new THREE.SphereGeometry(0.055, 14, 10);
  wingGeo.scale(1.2, 0.35, 0.72);
  const wingLPivot = new THREE.Group();
  wingLPivot.position.set(-0.01, 0.075, 0.072);
  const wingL = new THREE.Mesh(wingGeo, bodyMat);
  wingL.position.set(0, 0, 0.025);
  wingLPivot.add(wingL);

  const wingRPivot = new THREE.Group();
  wingRPivot.position.set(-0.01, 0.075, -0.072);
  const wingR = new THREE.Mesh(wingGeo, bodyMat);
  wingR.position.set(0, 0, -0.025);
  wingRPivot.add(wingR);

  // Racing number saddle on back
  const saddleTex = createDuckNumberTexture(laneMeta.id + 1, '#0f172a', laneMeta.css);
  const saddleMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({ map: saddleTex, roughness: 0.6 }), false);
  const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.015, 0.082), saddleMat);
  saddle.position.set(-0.015, 0.132, 0);

  // Expanding water wake ring around duck
  const wakeMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.35,
    transparent: true,
    opacity: 0.55,
    roughness: 0.4,
  }), false);
  const wake = new THREE.Mesh(new THREE.RingGeometry(0.095, 0.125, 24), wakeMat);
  wake.rotation.x = -Math.PI / 2;
  wake.position.set(-0.03, 0.008, 0);

  duck.add(body, tail, head, bill, eyeL, eyeR, wingLPivot, wingRPivot, saddle, wake);
  return { root: duck, wingLPivot, wingRPivot, wake, wakeMat };
}

/**
 * Builds the 3.0 m × 1.35 m × 1.05 m carnival Duck Race water trough machine:
 * - 4 water racing lanes separated by floating buoy ropes
 * - Animated translucent water surface + clear acrylic splash guards
 * - Hinged starting gate that flips open on race start
 * - Checkered finish gantry with photo-finish strobe flash
 * - 4 multi-part animated 3D cartoon ducks
 * - Front lane-selection button console
 */
export function buildDuckRaceModel() {
  const group = new THREE.Group();

  // 1. Carnival Water Trough Cabinet Base
  const plinth = new THREE.Mesh(createRoundedBoxGeometry(3.02, 0.14, 1.32, 0.03, 3), MATS.brushedSteel());
  plinth.position.set(0, 0.07, 0);
  plinth.castShadow = true;

  const baseBody = new THREE.Mesh(createRoundedBoxGeometry(2.88, 0.72, 1.18, 0.04, 4), MATS.painted(0x0369a1));
  baseBody.position.set(0, 0.50, 0);
  baseBody.castShadow = true;

  const goldRail = new THREE.Mesh(createRoundedBoxGeometry(2.96, 0.065, 1.26, 0.02, 3), MATS.gold());
  goldRail.position.set(0, 0.88, 0);

  // Trough basin floor & side walls
  const basinFloor = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.04, 0.98), MATS.painted(0x0c4a6e));
  basinFloor.position.set(0, 0.87, -0.02);

  const waterMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
    color: 0x0284c7,
    emissive: 0x0369a1,
    emissiveIntensity: 0.22,
    roughness: 0.28,
    metalness: 0.05,
    transparent: true,
    opacity: 0.84,
  }), false);
  const waterSurface = new THREE.Mesh(new THREE.PlaneGeometry(2.66, 0.96, 20, 8), waterMat);
  waterSurface.rotation.x = -Math.PI / 2;
  waterSurface.position.set(0, 0.945, -0.02);

  // Clear acrylic splash guards front & back
  const guardF = new THREE.Mesh(new THREE.BoxGeometry(2.70, 0.22, 0.02), MATS.glass());
  guardF.position.set(0, 1.02, 0.47);
  const guardB = new THREE.Mesh(new THREE.BoxGeometry(2.70, 0.22, 0.02), MATS.glass());
  guardB.position.set(0, 1.02, -0.51);

  group.add(plinth, baseBody, goldRail, basinFloor, waterSurface, guardF, guardB);

  // 2. 4 Lanes & Floating Buoy Dividers
  const laneZ = [-0.36, -0.13, 0.10, 0.33];
  const startX = -1.10;
  const finishX = 1.04;
  const dividerZ = [-0.245, -0.015, 0.215];
  const buoyGeo = new THREE.SphereGeometry(0.022, 12, 10);
  for (const dz of dividerZ) {
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 2.52, 8), MATS.painted(0xf8fafc));
    rope.rotation.z = Math.PI / 2;
    rope.position.set(-0.02, 0.955, dz);
    group.add(rope);
    for (let i = 0; i < 11; i++) {
      const b = new THREE.Mesh(buoyGeo, MATS.painted(i % 2 === 0 ? 0xef4444 : 0xf8fafc));
      b.position.set(-1.15 + i * 0.23, 0.958, dz);
      group.add(b);
    }
  }

  // 3. Hinged Starting Gate (flips up on race start)
  const gatePostGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.42, 14);
  const gp1 = new THREE.Mesh(gatePostGeo, MATS.chrome()); gp1.position.set(startX + 0.18, 1.09, -0.49);
  const gp2 = new THREE.Mesh(gatePostGeo, MATS.chrome()); gp2.position.set(startX + 0.18, 1.09, 0.45);
  const gatePivot = new THREE.Group();
  gatePivot.position.set(startX + 0.18, 1.24, -0.02);
  const gateBar = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.24, 0.94), MATS.painted(0xef4444));
  gateBar.position.y = -0.14;
  gatePivot.add(gateBar);
  group.add(gp1, gp2, gatePivot);

  // 4. Checkered Finish Gantry + Photo-Finish Strobe Light
  const finPostL = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.72, 16), MATS.gold());
  finPostL.position.set(finishX, 1.24, -0.49);
  const finPostR = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.72, 16), MATS.gold());
  finPostR.position.set(finishX, 1.24, 0.45);
  const bannerMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
    map: createCheckeredBannerTexture(),
    emissive: 0xffffff,
    emissiveIntensity: 0.18,
    roughness: 0.5,
  }), false);
  const banner = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 1.02), bannerMat);
  banner.position.set(finishX, 1.54, -0.02);

  const strobeMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfef08a,
    emissiveIntensity: 0.1,
    roughness: 0.2,
  }), false);
  const strobeBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.96), strobeMat);
  strobeBar.position.set(finishX, 1.40, -0.02);
  group.add(finPostL, finPostR, banner, strobeBar);

  // 5. Four 3D Cartoon Ducks
  const ducks = DUCK_LANES.map((meta, idx) => {
    const d = buildCartoonDuck(meta);
    d.root.position.set(startX, 0.945, laneZ[idx]);
    group.add(d.root);
    return d;
  });

  // 6. Front Lane-Selection Console mounted along front rail
  const laneBoard = new THREE.Group();
  laneBoard.position.set(-0.15, 0.88, 0.66);
  laneBoard.rotation.x = -0.58;
  const boardSlab = new THREE.Mesh(createRoundedBoxGeometry(1.36, 0.22, 0.06, 0.016, 3), MATS.painted(0x0f172a));
  laneBoard.add(boardSlab);
  group.add(laneBoard);

  return {
    group,
    ducks,
    laneZ,
    startX,
    finishX,
    gatePivot,
    strobeMat,
    waterSurface,
    laneBoard,
  };
}
