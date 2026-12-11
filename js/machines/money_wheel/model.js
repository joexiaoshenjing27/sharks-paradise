import * as THREE from 'three';
import { CONFIG } from '../../config.js';
import { i18n } from '../../i18n.js';
import { MATS, createRoundedBoxGeometry, createHighResLathe, FONT_STACK } from '../../materials.js';
import { MW_SEGMENTS, MW_COLORS } from './logic.js';

function createMoneyWheelTexture() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

  const draw = () => {
    const cx = 512, cy = 512, r = 496;
    ctx.clearRect(0, 0, 1024, 1024);
    const n = MW_SEGMENTS.length;
    const step = (Math.PI * 2) / n;

    for (let i = 0; i < n; i++) {
      const seg = MW_SEGMENTS[i];
      const a0 = i * step;
      const a1 = (i + 1) * step;

      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r, a0, a1);
      ctx.closePath();
      ctx.fillStyle = seg.css;
      ctx.fill();
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 4;
      ctx.stroke();

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(a0 + step / 2);
      ctx.fillStyle = seg.text;
      const txt = i18n.getLang() === 'zh-CN' ? `${seg.mult}倍` : `${seg.mult}×`;
      ctx.font = `900 34px ${FONT_STACK}`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(txt, r - 38, 0);
      ctx.restore();
    }

    ctx.beginPath();
    ctx.arc(cx, cy, 132, 0, Math.PI * 2);
    ctx.fillStyle = '#064e3b';
    ctx.fill();
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 10;
    ctx.stroke();
    ctx.fillStyle = '#facc15';
    ctx.font = `900 72px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('$', cx, cy + 4);

    tex.needsUpdate = true;
  };
  i18n.registerCanvasSign(draw);
  return tex;
}

/**
 * Builds the 2.2 m tall emerald-and-gold Money Wheel:
 * - 1.6 m 24-segment vertical color wheel + 24 chrome rim pegs + gold hub cap
 * - Hinged top clapper + 24 outer chasing bulbs + right-rim pull handle
 * - Angled 4-color betting board below (GREEN 2×, BLUE 3×, PURPLE 5×, GOLD 12×)
 */
export function buildMoneyWheelModel() {
  const group = new THREE.Group();

  const plinth = new THREE.Mesh(createRoundedBoxGeometry(1.78, 0.14, 1.05, 0.03, 3), MATS.brushedSteel());
  plinth.position.set(0, 0.07, 0);
  plinth.castShadow = true;

  const base = new THREE.Mesh(createRoundedBoxGeometry(1.56, 0.56, 0.86, 0.04, 4), MATS.painted(0x064e3b));
  base.position.set(0, 0.42, -0.02);
  base.castShadow = true;

  const trim = new THREE.Mesh(createRoundedBoxGeometry(1.62, 0.05, 0.92, 0.015, 2), MATS.gold());
  trim.position.set(0, 0.70, -0.02);

  const stGeo = createRoundedBoxGeometry(0.14, 1.32, 0.18, 0.025, 3);
  const stL = new THREE.Mesh(stGeo, MATS.painted(0x065f46)); stL.position.set(-0.76, 1.34, -0.14);
  const stR = new THREE.Mesh(stGeo, MATS.painted(0x065f46)); stR.position.set(0.76, 1.34, -0.14);
  group.add(plinth, base, trim, stL, stR);

  const wheelCenterY = 1.34;
  const wheelZ = 0.04;
  const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.045, 16, 64), MATS.gold());
  bezel.position.set(0, wheelCenterY, wheelZ - 0.02);
  group.add(bezel);

  // 24 outer chase bulbs
  const ringBulbs = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.024, 12, 10),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xffffff,
      emissiveIntensity: CONFIG.RENDER.EMISSIVE_INTENSITY_BULB,
      roughness: 0.35,
    }),
    24
  );
  const dummy = new THREE.Object3D();
  const c0 = new THREE.Color(0x4ade80);
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    dummy.position.set(Math.cos(a) * 0.85, wheelCenterY + Math.sin(a) * 0.85, wheelZ + 0.02);
    dummy.updateMatrix();
    ringBulbs.setMatrixAt(i, dummy.matrix);
    ringBulbs.setColorAt(i, c0);
  }
  group.add(ringBulbs);

  const wheelPivot = new THREE.Group();
  wheelPivot.position.set(0, wheelCenterY, wheelZ);
  group.add(wheelPivot);

  const backing = new THREE.Mesh(new THREE.CylinderGeometry(0.80, 0.80, 0.06, 64), MATS.painted(0x064e3b));
  backing.rotation.x = Math.PI / 2;
  wheelPivot.add(backing);

  const faceMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
    map: createMoneyWheelTexture(),
    roughness: 0.52,
    metalness: 0.0,
  }), false);
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.79, 64), faceMat);
  face.position.z = 0.032;
  wheelPivot.add(face);

  const pegGeo = new THREE.CylinderGeometry(0.011, 0.013, 0.065, 14);
  for (let i = 0; i < MW_SEGMENTS.length; i++) {
    const a = (i / MW_SEGMENTS.length) * Math.PI * 2;
    const peg = new THREE.Mesh(pegGeo, MATS.chrome());
    peg.rotation.x = Math.PI / 2;
    peg.position.set(Math.cos(a) * 0.76, Math.sin(a) * 0.76, 0.055);
    wheelPivot.add(peg);
  }

  const hubCap = new THREE.Mesh(
    createHighResLathe([[0.16, 0], [0.15, 0.03], [0.11, 0.06], [0.05, 0.09], [0.01, 0.10]], 32),
    MATS.gold()
  );
  hubCap.rotation.x = Math.PI / 2;
  hubCap.position.z = 0.035;
  wheelPivot.add(hubCap);

  // Pull handle on right rim
  const pullHandleGroup = new THREE.Group();
  pullHandleGroup.position.set(0.84, wheelCenterY - 0.08, wheelZ + 0.02);
  const hBracket = new THREE.Mesh(createRoundedBoxGeometry(0.12, 0.06, 0.06, 0.016, 4), MATS.chrome());
  const hGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.22, 28), MATS.glossyPlastic(0x16a34a));
  hGrip.rotation.x = Math.PI / 2;
  hGrip.position.set(0.06, 0, 0.08);
  const hBall = new THREE.Mesh(new THREE.SphereGeometry(0.042, 26, 20), MATS.gold());
  hBall.position.set(0.06, 0, 0.19);
  pullHandleGroup.add(hBracket, hGrip, hBall);
  group.add(pullHandleGroup);

  // Hinged top clapper
  const clapperMount = new THREE.Mesh(createRoundedBoxGeometry(0.18, 0.10, 0.12, 0.025, 4), MATS.gold());
  clapperMount.position.set(0, 2.20, wheelZ + 0.04);
  group.add(clapperMount);

  const clapperPivot = new THREE.Group();
  clapperPivot.position.set(0, 2.16, wheelZ + 0.07);
  const blade = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.18, 24), MATS.glossyPlastic(0xfacc15));
  blade.rotation.z = Math.PI;
  blade.position.y = -0.09;
  clapperPivot.add(blade);
  group.add(clapperPivot);

  const winGlowMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xfacc15,
    emissiveIntensity: 0,
    transparent: true,
    opacity: 0,
    roughness: 0.3,
  }), false);
  const winWedge = new THREE.Mesh(new THREE.CircleGeometry(0.785, 8, Math.PI / 2 - Math.PI / 24, Math.PI / 12), winGlowMat);
  winWedge.position.set(0, wheelCenterY, wheelZ + 0.045);
  group.add(winWedge);

  // Angled color betting board below wheel
  const boardGroup = new THREE.Group();
  boardGroup.position.set(0, 0.50, 0.44);
  boardGroup.rotation.x = -0.58;
  const boardSlab = new THREE.Mesh(createRoundedBoxGeometry(1.36, 0.24, 0.06, 0.018, 3), MATS.painted(0x0f172a));
  boardGroup.add(boardSlab);
  group.add(boardGroup);

  return {
    group,
    wheelPivot,
    clapperPivot,
    ringBulbs,
    pullHandleGroup,
    pullHandleBaseY: wheelCenterY - 0.08,
    winGlowMat,
    boardGroup,
    colors: MW_COLORS,
  };
}
