import * as THREE from 'three';
import { CONFIG } from '../../config.js';
import { i18n } from '../../i18n.js';
import { MATS, createRoundedBoxGeometry, createRoundedDieMesh, createHighResLathe, FONT_STACK } from '../../materials.js';
import { CRAPS_BETS, CRAPS_POINT_NUMBERS } from './logic.js';

function createDieFaceTexture(pip) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#b91c1c';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#7f1d1d';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 120, 120);

  const pts = {
    1: [[64, 64]],
    2: [[34, 34], [94, 94]],
    3: [[34, 34], [64, 64], [94, 94]],
    4: [[34, 34], [94, 34], [34, 94], [94, 94]],
    5: [[34, 34], [94, 34], [64, 64], [34, 94], [94, 94]],
    6: [[34, 30], [94, 30], [34, 64], [94, 64], [34, 98], [94, 98]],
  }[pip];

  ctx.fillStyle = '#f8fafc';
  for (const [x, y] of pts) {
    ctx.beginPath();
    ctx.arc(x, y, 12.5, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createZoneTexture(en, zh, bgHex) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const draw = () => {
    const txt = i18n.getLang() === 'zh-CN' ? zh : en;
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, 256, 96);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 248, 88);
    ctx.fillStyle = '#f8fafc';
    ctx.font = `900 ${txt.length > 8 ? 26 : 34}px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(txt, 128, 50, 232);
    tex.needsUpdate = true;
  };
  i18n.registerCanvasSign(draw);
  return tex;
}

function createPuckFaceTexture(isOn) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const draw = () => {
    ctx.fillStyle = isOn ? '#f8fafc' : '#0f172a';
    ctx.beginPath();
    ctx.arc(64, 64, 62, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.fillStyle = isOn ? '#0f172a' : '#f8fafc';
    ctx.font = `900 38px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(isOn ? i18n.pick('ON', '开') : i18n.pick('OFF', '关'), 64, 66);
    tex.needsUpdate = true;
  };
  i18n.registerCanvasSign(draw);
  return tex;
}

function createDieMesh() {
  // Face order: +X=3, -X=4, +Y=1, -Y=6, +Z=2, -Z=5
  const mats = [3, 4, 1, 6, 2, 5].map((pip) =>
    MATS.registerMaterial(new THREE.MeshStandardMaterial({
      map: createDieFaceTexture(pip),
      roughness: 0.22,
      metalness: 0.05,
    }), false)
  );
  const mesh = createRoundedDieMesh(0.056, mats, MATS.glossyPlastic(0xb91c1c));
  mesh.rotation.order = 'YXZ';
  return mesh;
}

/**
 * Builds the 2.3 m × 1.3 m × 0.90 m walled Street Craps tub table:
 * - High mahogany tub walls with pyramid-studded rubber bumper pads on the far back wall
 * - Green felt with clickable PASS, DON'T PASS, FIELD, and ANY 7 zones
 * - Point boxes (4, 5, 6, 8, 9, 10) + physical flipping ON/OFF puck
 * - 2 real 3D ruby-red casino dice with crisp white pips
 */
export function buildStreetCrapsModel() {
  const group = new THREE.Group();

  // 1. Turned Legs & Tub Base
  const legProfile = [[0.065, 0], [0.068, 0.05], [0.048, 0.22], [0.062, 0.55], [0.072, 0.78]];
  const legGeo = createHighResLathe(legProfile, 30);
  for (const [lx, lz] of [[-0.95, -0.48], [0.95, -0.48], [-0.95, 0.48], [0.95, 0.48]]) {
    const leg = new THREE.Mesh(legGeo, MATS.lacqueredWood('mahogany'));
    leg.position.set(lx, 0, lz);
    leg.castShadow = true;
    group.add(leg);
  }

  const tubFloor = new THREE.Mesh(createRoundedBoxGeometry(2.30, 0.14, 1.30, 0.03, 3), MATS.lacqueredWood('mahogany'));
  tubFloor.position.set(0, 0.82, 0);
  tubFloor.castShadow = true;
  group.add(tubFloor);

  const felt = new THREE.Mesh(createRoundedBoxGeometry(2.08, 0.02, 1.08, 0.008, 3), MATS.felt('#14532d'));
  felt.position.set(0, 0.895, 0);
  felt.receiveShadow = true;
  group.add(felt);

  // High Tub Walls around perimeter
  const wallMat = MATS.lacqueredWood('mahogany');
  const railMat = MATS.leather('#2b1610');
  const backWall = new THREE.Mesh(createRoundedBoxGeometry(2.30, 0.26, 0.12, 0.02, 2), wallMat);
  backWall.position.set(0, 1.01, -0.59);
  const frontWall = new THREE.Mesh(createRoundedBoxGeometry(2.30, 0.16, 0.12, 0.02, 2), wallMat);
  frontWall.position.set(0, 0.96, 0.59);
  const leftWall = new THREE.Mesh(createRoundedBoxGeometry(0.12, 0.24, 1.30, 0.02, 2), wallMat);
  leftWall.position.set(-1.09, 1.00, 0);
  const rightWall = new THREE.Mesh(createRoundedBoxGeometry(0.12, 0.24, 1.30, 0.02, 2), wallMat);
  rightWall.position.set(1.09, 1.00, 0);
  const frontPad = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 2.28, 24), railMat);
  frontPad.rotation.z = Math.PI / 2;
  frontPad.position.set(0, 1.05, 0.59);
  group.add(backWall, frontWall, leftWall, rightWall, frontPad);

  // Pyramid-Studded Rubber Bumper Pads on the far back wall (z = -0.52)
  const bumperBase = new THREE.Mesh(createRoundedBoxGeometry(2.02, 0.18, 0.028, 0.008, 3), MATS.painted(0x14532d));
  bumperBase.position.set(0, 0.99, -0.52);
  group.add(bumperBase);
  const pyrGeo = new THREE.ConeGeometry(0.028, 0.032, 4);
  const pyrMat = MATS.painted(0x166534);
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 22; col++) {
      const p = new THREE.Mesh(pyrGeo, pyrMat);
      p.rotation.x = Math.PI / 2;
      p.rotation.y = Math.PI / 4;
      p.position.set(-0.96 + col * 0.091, 0.95 + row * 0.075, -0.50);
      group.add(p);
    }
  }

  // 2. Point Number Boxes (4, 5, 6, 8, 9, 10) along upper felt
  const pointBoxes = new Map();
  CRAPS_POINT_NUMBERS.forEach((num, idx) => {
    const px = -0.75 + idx * 0.30;
    const pz = -0.32;
    const tex = createZoneTexture(String(num), String(num), '#0f172a');
    const mat = MATS.registerMaterial(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 }), false);
    const box = new THREE.Mesh(createRoundedBoxGeometry(0.24, 0.008, 0.16, 0.003, 3), mat);
    box.position.set(px, 0.908, pz);
    group.add(box);
    pointBoxes.set(num, { x: px, z: pz, mat });
  });

  // 3. Physical ON/OFF Puck Disk (top = ON white, bottom = OFF black)
  const onMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({ map: createPuckFaceTexture(true), roughness: 0.4 }), false);
  const offMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({ map: createPuckFaceTexture(false), roughness: 0.4 }), false);
  const puckSide = MATS.painted(0x334155);
  const puck = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.022, 28), [puckSide, onMat, offMat]);
  puck.position.set(-0.92, 0.918, -0.10);
  puck.rotation.x = Math.PI; // starts OFF side up
  group.add(puck);

  // 4. Clickable Felt Betting Zones (PASS, DON'T PASS, FIELD, ANY 7)
  const betZones = [];
  const layout = [
    { meta: CRAPS_BETS[0], x: -0.46, z: 0.34, w: 0.86, d: 0.17 },
    { meta: CRAPS_BETS[1], x:  0.46, z: 0.34, w: 0.86, d: 0.17 },
    { meta: CRAPS_BETS[2], x: -0.46, z: 0.12, w: 0.86, d: 0.17 },
    { meta: CRAPS_BETS[3], x:  0.46, z: 0.12, w: 0.86, d: 0.17 },
  ];
  for (const item of layout) {
    const tex = createZoneTexture(item.meta.en, item.meta.zh, item.meta.bg);
    const mat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
      map: tex,
      roughness: CONFIG.RENDER.ROUGHNESS.felt,
      emissive: new THREE.Color(0x000000),
      emissiveIntensity: 0,
    }), false);
    const mesh = new THREE.Mesh(createRoundedBoxGeometry(item.w, 0.010, item.d, 0.004, 3), mat);
    mesh.position.set(item.x, 0.908, item.z);
    group.add(mesh);
    betZones.push({ id: item.meta.id, en: item.meta.en, zh: item.meta.zh, mesh, mat, x: item.x, z: item.z });
  }

  // 5. Two Real 3D Casino Dice
  const die1 = createDieMesh();
  const die2 = createDieMesh();
  die1.position.set(-0.12, 0.935, -0.06);
  die2.position.set(0.12, 0.935, -0.06);
  group.add(die1, die2);

  const chipLayer = new THREE.Group();
  group.add(chipLayer);

  return {
    group,
    die1,
    die2,
    puck,
    puckRestPos: new THREE.Vector3(-0.92, 0.918, -0.10),
    pointBoxes,
    betZones,
    chipLayer,
  };
}
