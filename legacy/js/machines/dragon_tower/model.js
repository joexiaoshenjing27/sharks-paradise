import * as THREE from 'three';
import { i18n } from '../../i18n.js';
import {
  MATS,
  FONT_STACK,
  createRoundedBoxGeometry,
} from '../../materials.js';
import { DT_DIFFICULTIES } from './logic.js';

function createDtButtonTex(textEn, textZh, bgHex, borderHex, textHex) {
  const c = document.createElement('canvas');
  c.width = 192;
  c.height = 84;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 192, 84);
  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 6;
  ctx.strokeRect(5, 5, 182, 74);
  ctx.fillStyle = textHex;
  ctx.font = `900 30px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(i18n.pick(textEn, textZh), 96, 44);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createLadderBoard() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;

  const redraw = (diffId = 'medium', clearedRows = 0, activeRow = -1, busted = false) => {
    const cfg = DT_DIFFICULTIES[diffId] || DT_DIFFICULTIES.medium;
    ctx.fillStyle = '#14080a';
    ctx.fillRect(0, 0, 256, 512);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 6;
    ctx.strokeRect(5, 5, 246, 502);

    ctx.fillStyle = '#fde047';
    ctx.font = `900 22px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.fillText(i18n.pick('TOWER MULT', '龙塔倍率'), 128, 38);

    // Draw rows top (5) to bottom (0)
    const startY = 74;
    const rowH = 66;
    for (let r = cfg.rows - 1; r >= 0; r--) {
      const visualIdx = cfg.rows - 1 - r;
      const y = startY + visualIdx * rowH;
      const isCleared = r < clearedRows;
      const isActive = r === activeRow;
      ctx.fillStyle = isActive
        ? (busted ? 'rgba(239,68,68,0.45)' : 'rgba(250,204,21,0.32)')
        : (isCleared ? 'rgba(34,197,94,0.28)' : 'rgba(255,255,255,0.04)');
      ctx.fillRect(16, y, 224, 54);
      ctx.strokeStyle = isActive ? '#facc15' : (isCleared ? '#4ade80' : '#451a03');
      ctx.lineWidth = 2;
      ctx.strokeRect(16, y, 224, 54);

      ctx.fillStyle = isCleared ? '#86efac' : (isActive ? '#fef08a' : '#cbd5e1');
      ctx.font = `800 18px ${FONT_STACK}`;
      ctx.textAlign = 'left';
      ctx.fillText(`F${r + 1}`, 28, y + 34);

      ctx.fillStyle = isActive ? '#ffffff' : (isCleared ? '#4ade80' : '#fbbf24');
      ctx.font = `900 24px ${FONT_STACK}`;
      ctx.textAlign = 'right';
      ctx.fillText(`${cfg.mults[r].toFixed(2)}×`, 228, y + 35);
    }
    tex.needsUpdate = true;
  };
  redraw('medium', 0, -1, false);
  return { tex, redraw };
}

export function buildDragonTowerModel() {
  const group = new THREE.Group();

  // Floor mat
  const matMesh = new THREE.Mesh(
    createRoundedBoxGeometry(2.15, 0.016, 1.45, 0.006, 2),
    MATS.fabric(0x1c0b0e)
  );
  matMesh.position.y = 0.008;
  group.add(matMesh);

  const lacquerMat = MATS.carPaint(0x5c1118);
  const darkStoneMat = MATS.marble('#1e1b24', '#475569');
  const goldMat = MATS.gold();

  // Lower cabinet base (0.90m high)
  const base = new THREE.Mesh(createRoundedBoxGeometry(1.80, 0.90, 1.08, 0.045, 4), lacquerMat);
  base.position.set(0, 0.46, 0);
  group.add(base);

  // Control ledge extending slightly forward at hand height (~0.94m)
  const ledge = new THREE.Mesh(createRoundedBoxGeometry(1.86, 0.12, 0.42, 0.03, 4), darkStoneMat);
  ledge.position.set(0, 0.92, 0.44);
  group.add(ledge);

  // Tower back wall & carved pagoda columns
  const backWall = new THREE.Mesh(createRoundedBoxGeometry(1.72, 1.44, 0.24, 0.035, 4), darkStoneMat);
  backWall.position.set(0, 1.60, -0.32);
  group.add(backWall);

  // Twin gold/crimson side pillars
  for (const px of [-0.82, 0.82]) {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 1.50, 32), lacquerMat);
    pillar.position.set(px, 1.62, -0.22);
    group.add(pillar);
    const ringTop = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.015, 14, 32), goldMat);
    ringTop.rotation.x = Math.PI * 0.5;
    ringTop.position.set(px, 2.28, -0.22);
    group.add(ringTop);
  }

  // Pagoda cornice roof beam
  const roof = new THREE.Mesh(createRoundedBoxGeometry(1.94, 0.12, 0.48, 0.035, 4), lacquerMat);
  roof.position.set(0, 2.36, -0.24);
  group.add(roof);
  const roofTrim = new THREE.Mesh(createRoundedBoxGeometry(1.98, 0.035, 0.50, 0.012, 3), goldMat);
  roofTrim.position.set(0, 2.31, -0.24);
  group.add(roofTrim);

  // Left-side 3D Multiplier Ladder screen
  const ladder = createLadderBoard();
  const ladderScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.38, 0.98),
    MATS.registerMaterial(new THREE.MeshStandardMaterial({
      map: ladder.tex, emissiveMap: ladder.tex, emissive: 0xffffff, emissiveIntensity: 0.55, roughness: 0.25,
    }), false)
  );
  ladderScreen.position.set(-0.62, 1.56, -0.18);
  group.add(ladderScreen);

  // 6 rows x 4 columns physical tiles (tilted slightly back for clear sightlines at 1.6m eye height)
  const tileWall = new THREE.Group();
  tileWall.position.set(0.18, 1.56, -0.14);
  tileWall.rotation.x = -0.12;
  group.add(tileWall);

  const tiles = []; // [row][col]
  const eggGeo = new THREE.SphereGeometry(0.052, 28, 22);
  eggGeo.scale(0.85, 1.25, 0.85);
  const bombGeo = new THREE.IcosahedronGeometry(0.054, 2);

  const eggMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
    color: 0xfacc15, emissive: 0xd97706, emissiveIntensity: 0.75, roughness: 0.22, metalness: 0.72,
  }), false);
  const bombMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
    color: 0xdc2626, emissive: 0xef4444, emissiveIntensity: 1.15, roughness: 0.35, metalness: 0.25,
  }), false);

  const colSpacing = 0.245;
  const rowSpacing = 0.175;

  for (let r = 0; r < 6; r++) {
    const rowArr = [];
    const y = -0.44 + r * rowSpacing;
    for (let c = 0; c < 4; c++) {
      const x = -0.37 + c * colSpacing;
      const cellGroup = new THREE.Group();
      cellGroup.position.set(x, y, 0);
      tileWall.add(cellGroup);

      // Recessed alcove behind tile
      const alcove = new THREE.Mesh(
        createRoundedBoxGeometry(0.21, 0.145, 0.06, 0.012, 3),
        MATS.painted(0x09070c)
      );
      alcove.position.z = -0.02;
      cellGroup.add(alcove);

      // Physical stone door cover
      const coverMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
        color: 0x3f2e3e, emissive: 0x000000, emissiveIntensity: 0, roughness: 0.42, metalness: 0.35,
      }), false);
      const cover = new THREE.Mesh(createRoundedBoxGeometry(0.195, 0.132, 0.036, 0.01), coverMat);
      cover.position.z = 0.02;
      cellGroup.add(cover);

      // Hidden Egg & Bomb meshes inside alcove
      const egg = new THREE.Mesh(eggGeo, eggMat);
      egg.position.set(0, 0, -0.01);
      egg.visible = false;
      cellGroup.add(egg);

      const bomb = new THREE.Mesh(bombGeo, bombMat);
      bomb.position.set(0, 0, -0.01);
      bomb.visible = false;
      cellGroup.add(bomb);

      rowArr.push({
        row: r,
        col: c,
        cellGroup,
        cover,
        coverMat,
        egg,
        bomb,
        openProgress: 0,
        targetOpen: 0,
        revealedType: null,
        sealed: false,
      });
    }
    tiles.push(rowArr);
  }

  // Physical Difficulty buttons + CASH OUT button on front ledge
  const bezelMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.6 }), false);
  const diffButtons = [];
  const diffDefs = [
    { id: 'easy', en: 'EASY', zh: '简单', x: -0.62 },
    { id: 'medium', en: 'MED', zh: '中等', x: -0.34 },
    { id: 'hard', en: 'HARD', zh: '困难', x: -0.06 },
  ];

  for (const d of diffDefs) {
    const bez = new THREE.Mesh(createRoundedBoxGeometry(0.24, 0.026, 0.11, 0.008, 4), bezelMat);
    bez.position.set(d.x, 0.985, 0.44);
    group.add(bez);
    const offTex = createDtButtonTex(d.en, d.zh, '#1e293b', '#64748b', '#cbd5e1');
    const onTex = createDtButtonTex(d.en, d.zh, '#b45309', '#fde047', '#ffffff');
    const mat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
      map: offTex, emissive: 0xf59e0b, emissiveIntensity: 0.08, roughness: 0.30,
    }), false);
    const cap = new THREE.Mesh(createRoundedBoxGeometry(0.215, 0.024, 0.092, 0.007, 4), mat);
    cap.position.set(d.x, 1.002, 0.44);
    group.add(cap);
    diffButtons.push({ ...d, mesh: cap, mat, baseY: 1.002, offTex, onTex });
  }

  // CASH OUT physical button on right side of ledge
  const coBez = new THREE.Mesh(createRoundedBoxGeometry(0.46, 0.03, 0.13, 0.009, 4), bezelMat);
  coBez.position.set(0.46, 0.985, 0.44);
  group.add(coBez);
  const coOffTex = createDtButtonTex('CASH OUT', '立即兑现', '#1e293b', '#475569', '#94a3b8');
  const coOnTex = createDtButtonTex('CASH OUT', '立即兑现', '#15803d', '#86efac', '#ffffff');
  const coMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
    map: coOffTex, emissive: 0x22c55e, emissiveIntensity: 0.08, roughness: 0.28,
  }), false);
  const coCap = new THREE.Mesh(createRoundedBoxGeometry(0.42, 0.028, 0.11, 0.009, 4), coMat);
  coCap.position.set(0.46, 1.004, 0.44);
  group.add(coCap);
  const cashoutButton = { mesh: coCap, mat: coMat, baseY: 1.004, offTex: coOffTex, onTex: coOnTex };

  const refreshBilingualTextures = (activeDiffId, canCashOut) => {
    for (const db of diffButtons) {
      db.offTex = createDtButtonTex(db.en, db.zh, '#1e293b', '#64748b', '#cbd5e1');
      db.onTex = createDtButtonTex(db.en, db.zh, '#b45309', '#fde047', '#ffffff');
      db.mat.map = db.id === activeDiffId ? db.onTex : db.offTex;
      db.mat.needsUpdate = true;
    }
    cashoutButton.offTex = createDtButtonTex('CASH OUT', '立即兑现', '#1e293b', '#475569', '#94a3b8');
    cashoutButton.onTex = createDtButtonTex('CASH OUT', '立即兑现', '#15803d', '#86efac', '#ffffff');
    cashoutButton.mat.map = canCashOut ? cashoutButton.onTex : cashoutButton.offTex;
    cashoutButton.mat.needsUpdate = true;
  };

  return {
    group,
    tiles,
    ladder,
    diffButtons,
    cashoutButton,
    refreshBilingualTextures,
  };
}
