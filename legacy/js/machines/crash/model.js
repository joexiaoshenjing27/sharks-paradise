import * as THREE from 'three';
import { CONFIG } from '../../config.js';
import { i18n } from '../../i18n.js';
import { MATS, createRoundedBoxGeometry, FONT_STACK } from '../../materials.js';

function createCrashLiveScreen() {
  const c = document.createElement('canvas');
  c.width = 480;
  c.height = 320;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
    map: tex,
    emissiveMap: tex,
    emissive: 0xe2e8f0,
    emissiveIntensity: CONFIG.RENDER.EMISSIVE_INTENSITY_SIGN,
    roughness: 0.35,
  }), false);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.94, 0.62), mat);

  const redraw = ({ mult = 1.0, state = 'IDLE', history = [], crashPoint = null }) => {
    ctx.fillStyle = '#020617';
    ctx.fillRect(0, 0, 480, 320);

    // Subtle radar grid
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
    ctx.lineWidth = 1;
    for (let x = 40; x < 480; x += 60) { ctx.beginPath(); ctx.moveTo(x, 20); ctx.lineTo(x, 290); ctx.stroke(); }
    for (let y = 40; y < 300; y += 50) { ctx.beginPath(); ctx.moveTo(20, y); ctx.lineTo(460, y); ctx.stroke(); }

    // Rising trajectory curve
    if (history.length > 1) {
      ctx.beginPath();
      ctx.strokeStyle = state === 'CRASHED' ? '#ef4444' : (state === 'CASHED' ? '#4ade80' : '#f97316');
      ctx.lineWidth = 6;
      const maxH = Math.max(2.0, mult * 1.1);
      history.forEach((v, idx) => {
        const px = 30 + (idx / Math.max(1, history.length - 1)) * 410;
        const py = 278 - Math.min(1, (v - 1) / (maxH - 1)) * 220;
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
    }

    // Center big multiplier readout
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (state === 'CRASHED') {
      ctx.fillStyle = '#ef4444';
      ctx.font = `900 44px ${FONT_STACK}`;
      ctx.fillText(i18n.pick('CRASHED!', '已坠毁！'), 240, 118);
      ctx.font = `900 58px ${FONT_STACK}`;
      ctx.fillText(`@ ${(crashPoint || mult).toFixed(2)}×`, 240, 186);
    } else if (state === 'CASHED') {
      ctx.fillStyle = '#4ade80';
      ctx.font = `900 38px ${FONT_STACK}`;
      ctx.fillText(i18n.pick('EJECTED SAFE!', '安全弹射！'), 240, 118);
      ctx.font = `900 62px ${FONT_STACK}`;
      ctx.fillText(`${mult.toFixed(2)}×`, 240, 186);
    } else if (state === 'FLYING') {
      ctx.fillStyle = '#fde047';
      ctx.font = `900 68px ${FONT_STACK}`;
      ctx.fillText(`${mult.toFixed(2)}×`, 240, 148);
    } else {
      ctx.fillStyle = '#38bdf8';
      ctx.font = `900 42px ${FONT_STACK}`;
      ctx.fillText(i18n.pick('READY TO LAUNCH', '准备发射'), 240, 138);
      ctx.fillStyle = '#94a3b8';
      ctx.font = `700 24px ${FONT_STACK}`;
      ctx.fillText('1.00×', 240, 196);
    }

    ctx.strokeStyle = state === 'CRASHED' ? '#ef4444' : '#f97316';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 472, 312);
    tex.needsUpdate = true;
  };
  return { mesh, redraw };
}

/**
 * Builds the 2.2 m tall Crash Rocket Launch arcade cabinet:
 * - Brushed steel gantry cabinet with clear glass flight tube
 * - Real 3D multi-part rocket on vertical launch rail + glowing engine plume + debris shard pool
 * - Large 3D live multiplier curve screen
 * - Top warning beacon light
 * - Front physical EJECT / CASH OUT button console
 */
export function buildCrashModel() {
  const group = new THREE.Group();

  const plinth = new THREE.Mesh(createRoundedBoxGeometry(1.76, 0.14, 1.06, 0.03, 3), MATS.brushedSteel());
  plinth.position.set(0, 0.07, 0);
  plinth.castShadow = true;

  const baseBody = new THREE.Mesh(createRoundedBoxGeometry(1.62, 0.72, 0.94, 0.04, 4), MATS.painted(0x1e293b));
  baseBody.position.set(0, 0.50, 0);
  baseBody.castShadow = true;

  const upperTower = new THREE.Mesh(createRoundedBoxGeometry(1.56, 1.24, 0.72, 0.035, 3), MATS.painted(0x0f172a));
  upperTower.position.set(0, 1.48, -0.08);
  upperTower.castShadow = true;

  const goldTrim = new THREE.Mesh(createRoundedBoxGeometry(1.64, 0.055, 0.96, 0.015, 2), MATS.gold());
  goldTrim.position.set(0, 0.87, 0);

  group.add(plinth, baseBody, upperTower, goldTrim);

  // 1. Live 3D Multiplier Curve Screen (left-center of upper tower)
  const liveScreen = createCrashLiveScreen();
  liveScreen.mesh.position.set(-0.22, 1.50, 0.29);
  group.add(liveScreen.mesh);

  // 2. Vertical Launch Rail & Clear Glass Flight Tube (right side of upper tower)
  const tubeX = 0.48;
  const railRod = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 1.20, 12), MATS.chrome());
  railRod.position.set(tubeX, 1.48, 0.18);
  const glassTube = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.18, 1.22, 36, 1, true),
    MATS.glass()
  );
  glassTube.position.set(tubeX, 1.48, 0.18);
  const padDisk = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.20, 0.04, 36), MATS.brushedSteel());
  padDisk.position.set(tubeX, 0.89, 0.18);
  group.add(railRod, glassTube, padDisk);

  // Multi-part High-Poly 3D Rocket
  const rocket = new THREE.Group();
  const rocketBaseY = 1.02;
  rocket.position.set(tubeX, rocketBaseY, 0.18);
  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.062, 0.22, 32), MATS.carPaint(0xf8fafc));
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.11, 32), MATS.carPaint(0xef4444));
  nose.position.y = 0.165;
  const windowRing = new THREE.Mesh(new THREE.SphereGeometry(0.025, 22, 18), MATS.glass());
  windowRing.position.set(0, 0.04, 0.045);
  rocket.add(fuselage, nose, windowRing);

  for (let i = 0; i < 4; i++) {
    const fin = new THREE.Mesh(createRoundedBoxGeometry(0.014, 0.085, 0.065, 0.004, 3), MATS.carPaint(0xf97316));
    const a = (i * Math.PI) / 2;
    fin.position.set(Math.cos(a) * 0.068, -0.075, Math.sin(a) * 0.068);
    fin.rotation.y = -a;
    rocket.add(fin);
  }

  const plumeMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: 0xfacc15,
    emissiveIntensity: 1.8,
    transparent: true,
    opacity: 0.9,
    roughness: 0.2,
  }), false);
  const plume = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.18, 24), plumeMat);
  plume.rotation.x = Math.PI;
  plume.position.y = -0.19;
  plume.visible = false;
  rocket.add(plume);
  group.add(rocket);

  // Explosion Debris Shard Pool
  const debrisPool = [];
  const shardGeo = new THREE.TetrahedronGeometry(0.032, 0);
  const shardMat = MATS.neon(0xf97316, 1.5);
  for (let i = 0; i < 16; i++) {
    const sh = new THREE.Mesh(shardGeo, shardMat);
    sh.visible = false;
    group.add(sh);
    debrisPool.push({ mesh: sh, vx: 0, vy: 0, vz: 0, active: false });
  }

  // Top Warning Beacon
  const beaconMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: 0xf97316,
    emissiveIntensity: 0.5,
    roughness: 0.25,
  }), false);
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.065, 18, 14), beaconMat);
  beacon.position.set(tubeX, 2.14, 0.18);
  group.add(beacon);

  // Front EJECT / CASH OUT Console Deck
  const ejectDeck = new THREE.Group();
  ejectDeck.position.set(-0.22, 0.89, 0.50);
  ejectDeck.rotation.x = -0.55;
  const deckSlab = new THREE.Mesh(createRoundedBoxGeometry(0.68, 0.20, 0.06, 0.016, 3), MATS.painted(0x0f172a));
  ejectDeck.add(deckSlab);
  group.add(ejectDeck);

  return {
    group,
    liveScreen,
    rocket,
    rocketBaseY,
    rocketTopY: 1.92,
    tubeX,
    plume,
    debrisPool,
    beaconMat,
    ejectDeck,
  };
}
