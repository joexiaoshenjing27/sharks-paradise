import * as THREE from 'three';
import { CONFIG } from '../../config.js';
import { i18n } from '../../i18n.js';
import { MATS, createRoundedBoxGeometry, FONT_STACK } from '../../materials.js';
import { PENGUIN_STEPS } from './logic.js';

function createFloeMultiplierTexture(mult) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const draw = () => {
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 120, 120);
    ctx.fillStyle = '#0c4a6e';
    ctx.font = `900 36px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const txt = i18n.getLang() === 'zh-CN' ? `${mult}倍` : `${mult}×`;
    ctx.fillText(txt, 64, 66, 110);
    tex.needsUpdate = true;
  };
  i18n.registerCanvasSign(draw);
  return tex;
}

function buildCartoonPenguin() {
  const p = new THREE.Group();
  const blackMat = MATS.painted(0x0f172a);
  const whiteMat = MATS.painted(0xf8fafc);
  const orangeMat = MATS.painted(0xf97316);
  const scarfMat = MATS.painted(0xef4444);

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.085, 20, 16), blackMat);
  body.scale.set(0.95, 1.32, 0.95);
  body.position.y = 0.12;
  body.castShadow = true;

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.068, 18, 14), whiteMat);
  belly.scale.set(0.85, 1.15, 0.65);
  belly.position.set(0.042, 0.115, 0);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.064, 18, 14), blackMat);
  head.position.y = 0.245;

  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.055, 10), orangeMat);
  beak.rotation.z = -Math.PI / 2;
  beak.position.set(0.075, 0.24, 0);

  const eyeGeo = new THREE.SphereGeometry(0.011, 10, 8);
  const eyeL = new THREE.Mesh(eyeGeo, whiteMat); eyeL.position.set(0.048, 0.262, 0.032);
  const eyeR = new THREE.Mesh(eyeGeo, whiteMat); eyeR.position.set(0.048, 0.262, -0.032);

  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.014, 10, 20), scarfMat);
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 0.195;

  const footGeo = new THREE.BoxGeometry(0.055, 0.016, 0.036);
  const footL = new THREE.Mesh(footGeo, orangeMat); footL.position.set(0.015, 0.01, 0.036);
  const footR = new THREE.Mesh(footGeo, orangeMat); footR.position.set(0.015, 0.01, -0.036);

  const flipGeo = new THREE.BoxGeometry(0.025, 0.11, 0.045);
  const flipL = new THREE.Group();
  flipL.position.set(0, 0.165, 0.082);
  const fmL = new THREE.Mesh(flipGeo, blackMat); fmL.position.y = -0.045;
  flipL.add(fmL);

  const flipR = new THREE.Group();
  flipR.position.set(0, 0.165, -0.082);
  const fmR = new THREE.Mesh(flipGeo, blackMat); fmR.position.y = -0.045;
  flipR.add(fmR);

  p.add(body, belly, head, beak, eyeL, eyeR, scarf, footL, footR, flipL, flipR);
  return { root: p, flipL, flipR };
}

/**
 * Builds the 2.6 m × 1.35 m × 1.05 m Penguin Cross icy arcade cabinet:
 * - Frosted glacier base + icy water channel + clear splash guards
 * - Starting snowbank + 6 numbered 3D ice floes (each individually sinkable!) + golden fish trophy
 * - Circling 3D shark fin in the water
 * - Multi-part cartoon 3D penguin with scarf & flapping flippers
 * - Front physical HOP and CASH OUT button rail
 */
export function buildPenguinCrossModel() {
  const group = new THREE.Group();

  const plinth = new THREE.Mesh(createRoundedBoxGeometry(2.68, 0.14, 1.32, 0.03, 3), MATS.brushedSteel());
  plinth.position.set(0, 0.07, 0);
  plinth.castShadow = true;

  const baseBody = new THREE.Mesh(createRoundedBoxGeometry(2.54, 0.72, 1.18, 0.04, 4), MATS.painted(0x0c4a6e));
  baseBody.position.set(0, 0.50, 0);
  baseBody.castShadow = true;

  const iceRim = new THREE.Mesh(createRoundedBoxGeometry(2.62, 0.06, 1.24, 0.02, 3), MATS.painted(0x7dd3fc));
  iceRim.position.set(0, 0.88, 0);

  // Translucent Arctic Water Channel
  const waterMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
    color: 0x0284c7,
    emissive: 0x0369a1,
    emissiveIntensity: 0.24,
    roughness: 0.25,
    transparent: true,
    opacity: 0.86,
  }), false);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(2.38, 0.94), waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, 0.935, -0.02);

  const guardF = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.20, 0.02), MATS.glass());
  guardF.position.set(0, 1.01, 0.46);
  const guardB = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.20, 0.02), MATS.glass());
  guardB.position.set(0, 1.01, -0.50);

  group.add(plinth, baseBody, iceRim, water, guardF, guardB);

  // Starting Snowbank (step 0)
  const startBank = new THREE.Mesh(createRoundedBoxGeometry(0.32, 0.09, 0.72, 0.02, 2), MATS.painted(0xf1f5f9));
  startBank.position.set(-1.04, 0.945, -0.02);
  group.add(startBank);

  // 6 Individual Stepping-Stone Ice Floes (each has its own group so it can crack & sink!)
  const floes = [];
  const floePositions = [];
  for (let i = 0; i < PENGUIN_STEPS.length; i++) {
    const stepMeta = PENGUIN_STEPS[i];
    const fx = -0.68 + i * 0.305;
    const fz = (i % 2 === 0 ? -0.10 : 0.08);
    const floeGroup = new THREE.Group();
    floeGroup.position.set(fx, 0.945, fz);

    const iceMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: new THREE.Color(0x000000),
      emissiveIntensity: 0,
      roughness: 0.35,
    }), false);
    const slab = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.138, 0.055, 7), iceMat);
    const plaqueMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
      map: createFloeMultiplierTexture(stepMeta.mult),
      roughness: 0.45,
    }), false);
    const plaque = new THREE.Mesh(new THREE.PlaneGeometry(0.145, 0.145), plaqueMat);
    plaque.rotation.x = -Math.PI / 2;
    plaque.position.y = 0.029;

    floeGroup.add(slab, plaque);
    group.add(floeGroup);
    floes.push({ group: floeGroup, iceMat, baseY: 0.945, x: fx, z: fz });
    floePositions.push(new THREE.Vector3(fx, 0.975, fz));
  }

  // Golden Fish Trophy on far snowbank
  const goalBank = new THREE.Mesh(createRoundedBoxGeometry(0.26, 0.09, 0.72, 0.02, 2), MATS.painted(0xf1f5f9));
  goalBank.position.set(1.12, 0.945, -0.02);
  const trophy = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), MATS.gold());
  trophy.scale.set(1.3, 0.85, 0.55);
  trophy.position.set(1.12, 1.12, -0.02);
  group.add(goalBank, trophy);

  // Circling 3D Shark Fin in water
  const sharkFin = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.16, 4), MATS.painted(0x475569));
  sharkFin.scale.set(0.35, 1.0, 1.2);
  sharkFin.position.set(0, 0.96, 0.32);
  group.add(sharkFin);

  // Cartoon 3D Penguin
  const penguin = buildCartoonPenguin();
  const startPos = new THREE.Vector3(-1.04, 0.99, -0.02);
  penguin.root.position.copy(startPos);
  group.add(penguin.root);

  // Front Action Rail (HOP & CASH OUT)
  const actionRail = new THREE.Group();
  actionRail.position.set(-0.08, 0.88, 0.66);
  actionRail.rotation.x = -0.58;
  const railSlab = new THREE.Mesh(createRoundedBoxGeometry(0.84, 0.20, 0.06, 0.016, 3), MATS.painted(0x0f172a));
  actionRail.add(railSlab);
  group.add(actionRail);

  return {
    group,
    penguin,
    startPos,
    floes,
    floePositions,
    sharkFin,
    trophy,
    actionRail,
  };
}
