import * as THREE from 'three';
import { CONFIG } from '../../config.js';
import { i18n } from '../../i18n.js';
import { MATS, createRoundedBoxGeometry, createHighResLathe, FONT_STACK } from '../../materials.js';
import { WOF_SEGMENTS, WOF_BOARD_TYPES } from './logic.js';

function createWofWheelTexture() {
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
    const n = WOF_SEGMENTS.length;
    const step = (Math.PI * 2) / n;

    for (let i = 0; i < n; i++) {
      const seg = WOF_SEGMENTS[i];
      const a0 = i * step;
      const a1 = (i + 1) * step;

      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r, a0, a1);
      ctx.closePath();
      ctx.fillStyle = seg.color;
      ctx.fill();
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 4;
      ctx.stroke();

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(a0 + step / 2);
      ctx.fillStyle = seg.text;
      const txt = i18n.getLang() === 'zh-CN' ? seg.labelZh : seg.labelEn;
      ctx.font = `900 ${txt.length > 4 ? 28 : 34}px ${FONT_STACK}`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(txt, r - 38, 0);
      ctx.restore();
    }

    // Inner decorative ring
    ctx.beginPath();
    ctx.arc(cx, cy, 128, 0, Math.PI * 2);
    ctx.fillStyle = '#0f172a';
    ctx.fill();
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 10;
    ctx.stroke();

    tex.needsUpdate = true;
  };
  i18n.registerCanvasSign(draw);
  return tex;
}

/**
 * Builds the 2.2 m tall Wheel of Fortune machine:
 * - Decorated pedestal base & gold-trimmed upright frame
 * - 1.6 m diameter vertical wheel (24 painted segments + 24 metal rim pegs + spinning hub cap)
 * - Flexible hinged top clapper at 12 o'clock
 * - Outer bulb ring (24 chasing bulbs)
 * - Physical pull-handle on the right rim (draggable down)
 * - Angled betting board below with a lit physical button per segment type
 */
export function buildWheelOfFortuneModel() {
  const group = new THREE.Group();

  // 1. Decorated Pedestal Base + Upright Twin Stanchions
  const basePlinth = new THREE.Mesh(createRoundedBoxGeometry(1.78, 0.14, 1.05, 0.03, 3), MATS.brushedSteel());
  basePlinth.position.set(0, 0.07, 0);
  basePlinth.castShadow = true;
  basePlinth.receiveShadow = true;

  const cabinetBase = new THREE.Mesh(createRoundedBoxGeometry(1.56, 0.56, 0.86, 0.04, 4), MATS.lacqueredWood('mahogany'));
  cabinetBase.position.set(0, 0.42, -0.02);
  cabinetBase.castShadow = true;

  const goldTrim = new THREE.Mesh(createRoundedBoxGeometry(1.62, 0.05, 0.92, 0.015, 2), MATS.gold());
  goldTrim.position.set(0, 0.70, -0.02);

  // Twin vertical stanchions holding the 1.6 m wheel
  const stanchionGeo = createRoundedBoxGeometry(0.14, 1.32, 0.18, 0.025, 3);
  const stL = new THREE.Mesh(stanchionGeo, MATS.lacqueredWood('walnut'));
  stL.position.set(-0.76, 1.34, -0.14);
  const stR = new THREE.Mesh(stanchionGeo, MATS.lacqueredWood('walnut'));
  stR.position.set(0.76, 1.34, -0.14);

  const backHubMount = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.24, 28), MATS.brushedSteel());
  backHubMount.rotation.x = Math.PI / 2;
  backHubMount.position.set(0, 1.34, -0.14);

  group.add(basePlinth, cabinetBase, goldTrim, stL, stR, backHubMount);

  // 2. Outer Bezel Ring + 24 Chasing Bulbs around wheel
  const wheelCenterY = 1.34;
  const wheelZ = 0.04;
  const outerBezel = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.045, 16, 64), MATS.gold());
  outerBezel.position.set(0, wheelCenterY, wheelZ - 0.02);
  group.add(outerBezel);

  const ringBulbCount = 24;
  const ringBulbs = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.024, 12, 10),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xffffff,
      emissiveIntensity: CONFIG.RENDER.EMISSIVE_INTENSITY_BULB,
      roughness: 0.35,
      metalness: 0.0,
    }),
    ringBulbCount
  );
  const dummy = new THREE.Object3D();
  const baseBulbCol = new THREE.Color(0xfacc15);
  for (let i = 0; i < ringBulbCount; i++) {
    const a = (i / ringBulbCount) * Math.PI * 2;
    dummy.position.set(Math.cos(a) * 0.85, wheelCenterY + Math.sin(a) * 0.85, wheelZ + 0.02);
    dummy.updateMatrix();
    ringBulbs.setMatrixAt(i, dummy.matrix);
    ringBulbs.setColorAt(i, baseBulbCol);
  }
  group.add(ringBulbs);

  // 3. 1.6 m Vertical Wheel Rotor (radius = 0.80 m)
  const wheelPivot = new THREE.Group();
  wheelPivot.position.set(0, wheelCenterY, wheelZ);
  group.add(wheelPivot);

  const wheelBacking = new THREE.Mesh(new THREE.CylinderGeometry(0.80, 0.80, 0.06, 64), MATS.lacqueredWood('walnut'));
  wheelBacking.rotation.x = Math.PI / 2;
  wheelPivot.add(wheelBacking);

  const wheelTex = createWofWheelTexture();
  const wheelFaceMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
    map: wheelTex,
    roughness: 0.55,
    metalness: 0.0,
  }), false);
  const wheelFace = new THREE.Mesh(new THREE.CircleGeometry(0.79, 64), wheelFaceMat);
  wheelFace.position.z = 0.032;
  wheelPivot.add(wheelFace);

  // 24 Metal Rim Pegs at segment boundaries
  const pegGeo = new THREE.CylinderGeometry(0.011, 0.013, 0.065, 14);
  for (let i = 0; i < WOF_SEGMENTS.length; i++) {
    const a = (i / WOF_SEGMENTS.length) * Math.PI * 2;
    const peg = new THREE.Mesh(pegGeo, MATS.chrome());
    peg.rotation.x = Math.PI / 2;
    peg.position.set(Math.cos(a) * 0.76, Math.sin(a) * 0.76, 0.055);
    wheelPivot.add(peg);
  }

  // Spinning Ornate Hub Cap
  const hubProfile = [
    [0.16, 0.0], [0.15, 0.03], [0.11, 0.06], [0.06, 0.09], [0.01, 0.10],
  ];
  const hubCap = new THREE.Mesh(createHighResLathe(hubProfile, 36), MATS.gold());
  hubCap.rotation.x = Math.PI / 2;
  hubCap.position.z = 0.035;
  wheelPivot.add(hubCap);

  // Physical Pull Handle on Right Rim (0.80 m out, easy to grab & drag down)
  const pullHandleGroup = new THREE.Group();
  pullHandleGroup.position.set(0.84, 0.0, 0.06);
  const handleBracket = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 0.06), MATS.chrome());
  const handleGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.22, 18), MATS.painted(0xdc2626));
  handleGrip.rotation.x = Math.PI / 2;
  handleGrip.position.set(0.06, 0, 0.08);
  const handleBall = new THREE.Mesh(new THREE.SphereGeometry(0.042, 18, 14), MATS.gold());
  handleBall.position.set(0.06, 0, 0.19);
  pullHandleGroup.add(handleBracket, handleGrip, handleBall);
  group.add(pullHandleGroup);
  pullHandleGroup.position.set(0.84, wheelCenterY - 0.08, wheelZ + 0.02);

  // 4. Flexible Hinged Top Clapper at 12 o'clock (y = 2.18 m)
  const clapperMount = new THREE.Mesh(createRoundedBoxGeometry(0.18, 0.10, 0.12, 0.02, 2), MATS.gold());
  clapperMount.position.set(0, 2.20, wheelZ + 0.04);
  group.add(clapperMount);

  const clapperPivot = new THREE.Group();
  clapperPivot.position.set(0, 2.16, wheelZ + 0.07);
  const clapperBlade = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.18, 4), MATS.painted(0xef4444));
  clapperBlade.rotation.z = Math.PI;
  clapperBlade.position.y = -0.09;
  clapperPivot.add(clapperBlade);
  group.add(clapperPivot);

  // Winning segment spotlight wedge at 12 o'clock
  const winGlowMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xfacc15,
    emissiveIntensity: 0,
    transparent: true,
    opacity: 0.0,
    roughness: 0.3,
  }), false);
  const winWedge = new THREE.Mesh(new THREE.CircleGeometry(0.785, 8, Math.PI / 2 - Math.PI / 24, Math.PI / 12), winGlowMat);
  winWedge.position.set(0, wheelCenterY, wheelZ + 0.045);
  group.add(winWedge);

  // 5. Angled Betting Board Below Wheel (with lit button per segment type)
  const boardGroup = new THREE.Group();
  boardGroup.position.set(0, 0.50, 0.44);
  boardGroup.rotation.x = -0.58;
  const boardSlab = new THREE.Mesh(createRoundedBoxGeometry(1.42, 0.24, 0.06, 0.018, 3), MATS.painted(0x0f172a));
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
    boardTypes: WOF_BOARD_TYPES,
  };
}
