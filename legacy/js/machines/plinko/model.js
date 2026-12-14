import * as THREE from 'three';
import { CONFIG } from '../../config.js';
import { i18n } from '../../i18n.js';
import { MATS, createRoundedBoxGeometry, FONT_STACK } from '../../materials.js';
import { PLINKO_ROWS, PLINKO_RISK_MODES } from './logic.js';

function createBinLabelCanvas() {
  const c = document.createElement('canvas');
  c.width = 96; c.height = 96;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const draw = (mult, bgHex = '#be185d') => {
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, 96, 96);
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 88, 88);
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${mult >= 10 ? 28 : 32}px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${mult}×`, 48, 50, 82);
    tex.needsUpdate = true;
  };
  return { tex, draw };
}

/**
 * Builds the 2.3 m tall Plinko upright pegboard cabinet:
 * - Walnut & magenta neon cabinet + clear front glass pane
 * - 8 rows of real 3D chrome pegs (pyramid layout) that flash when struck
 * - 9 illuminated payout bins along the bottom with live multiplier labels
 * - Top sliding dropper carriage + real 3D golden Plinko ball
 * - Front risk-level physical button rail (LOW / MED / HIGH)
 */
export function buildPlinkoModel() {
  const group = new THREE.Group();

  const plinth = new THREE.Mesh(createRoundedBoxGeometry(1.78, 0.14, 1.02, 0.03, 3), MATS.brushedSteel());
  plinth.position.set(0, 0.07, 0);
  plinth.castShadow = true;

  const baseBody = new THREE.Mesh(createRoundedBoxGeometry(1.62, 0.62, 0.88, 0.04, 4), MATS.painted(0x831843));
  baseBody.position.set(0, 0.45, 0);
  baseBody.castShadow = true;

  // Upright Plinko Pegboard Frame (y = 0.76 .. 2.24 m)
  const boardBack = new THREE.Mesh(createRoundedBoxGeometry(1.56, 1.48, 0.24, 0.03, 3), MATS.lacqueredWood('walnut'));
  boardBack.position.set(0, 1.50, -0.06);
  boardBack.castShadow = true;

  const boardFace = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 1.36), MATS.painted(0x1e1b4b));
  boardFace.position.set(0, 1.50, 0.065);

  const glassPane = new THREE.Mesh(new THREE.PlaneGeometry(1.44, 1.38), MATS.glass());
  glassPane.position.set(0, 1.50, 0.155);

  group.add(plinth, baseBody, boardBack, boardFace, glassPane);

  // 8 Rows of Real 3D Chrome Pegs
  const pegSpacingX = 0.142;
  const topPegY = 2.02;
  const rowStepY = 0.125;
  const pegZ = 0.105;
  const pegGeo = new THREE.CylinderGeometry(0.013, 0.013, 0.07, 24);
  const pegRows = [];

  for (let r = 0; r < PLINKO_ROWS; r++) {
    const count = r + 3; // row 0 has 3 pegs -> row 7 has 10 pegs
    const rowArr = [];
    for (let c = 0; c < count; c++) {
      const px = (c - (count - 1) / 2) * pegSpacingX;
      const py = topPegY - r * rowStepY;
      const mat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        emissive: new THREE.Color(0x000000),
        emissiveIntensity: 0,
        roughness: 0.22,
        metalness: 0.85,
      }), false);
      const peg = new THREE.Mesh(pegGeo, mat);
      peg.rotation.x = Math.PI / 2;
      peg.position.set(px, py, pegZ);
      group.add(peg);
      rowArr.push({ mesh: peg, mat, x: px, y: py, flash: 0 });
    }
    pegRows.push(rowArr);
  }

  // 9 Bottom Payout Bins (matching 8 binary bounces -> 9 slots)
  const binY = 0.94;
  const bins = [];
  for (let i = 0; i < 9; i++) {
    const bx = (i - 4) * pegSpacingX;
    const lbl = createBinLabelCanvas();
    const mat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
      map: lbl.tex,
      emissiveMap: lbl.tex,
      emissive: new THREE.Color(0xe2e8f0),
      emissiveIntensity: 0.35,
      roughness: 0.4,
    }), false);
    const binMesh = new THREE.Mesh(createRoundedBoxGeometry(pegSpacingX - 0.014, 0.13, 0.07, 0.012, 3), mat);
    binMesh.position.set(bx, binY, 0.105);
    group.add(binMesh);
    bins.push({ mesh: binMesh, mat, lbl, x: bx, y: binY, flash: 0 });
  }

  // Top Sliding Dropper Carriage
  const dropper = new THREE.Mesh(createRoundedBoxGeometry(0.14, 0.08, 0.09, 0.018, 4), MATS.gold());
  dropper.position.set(0, 2.15, 0.105);
  group.add(dropper);

  // Real 3D Glowing Golden Plinko Ball
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(0.032, 28, 22),
    MATS.registerMaterial(new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.9,
      roughness: 0.2,
      metalness: 0.4,
    }), false)
  );
  ball.position.set(0, 2.10, 0.105);
  group.add(ball);

  // Front Risk-Level Button Rail (LOW / MED / HIGH)
  const riskRail = new THREE.Group();
  riskRail.position.set(0, 0.68, 0.48);
  riskRail.rotation.x = -0.55;
  const railSlab = new THREE.Mesh(createRoundedBoxGeometry(0.96, 0.18, 0.055, 0.015, 3), MATS.painted(0x0f172a));
  riskRail.add(railSlab);
  group.add(riskRail);

  return {
    group,
    pegRows,
    bins,
    dropper,
    ball,
    pegSpacingX,
    topPegY,
    rowStepY,
    binY,
    riskRail,
    riskModes: PLINKO_RISK_MODES,
  };
}
