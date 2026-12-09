import * as THREE from 'three';
import { i18n } from '../../i18n.js';
import {
  MATS,
  FONT_STACK,
  createRoundedBoxGeometry,
} from '../../materials.js';

function createMsButtonTex(en, zh, bgHex, borderHex, textHex) {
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
  ctx.font = `900 28px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(i18n.pick(en, zh), 96, 44);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMinesHudBoard() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;

  const redraw = ({ mineCount = 5, gems = 0, mult = 0, nextMult = 1.21, status = '' } = {}) => {
    ctx.fillStyle = '#061311';
    ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 7;
    ctx.strokeRect(6, 6, 500, 244);

    ctx.fillStyle = '#34d399';
    ctx.font = `900 26px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.fillText(i18n.pick('MINE SWEEPER • 5×5 GRID', '扫雷寻宝 • 5×5 雷区'), 256, 42);

    ctx.font = `800 22px ${FONT_STACK}`;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#f87171';
    ctx.fillText(i18n.pick(`MINES: ${mineCount}`, `地雷数：${mineCount}`), 34, 96);
    ctx.fillStyle = '#34d399';
    ctx.fillText(i18n.pick(`GEMS: ${gems}`, `已获宝石：${gems}`), 34, 134);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#fde047';
    ctx.fillText(i18n.pick(`MULT: ${mult.toFixed(2)}×`, `当前倍率：${mult.toFixed(2)}×`), 478, 96);
    ctx.fillStyle = '#93c5fd';
    ctx.fillText(i18n.pick(`NEXT: ${nextMult.toFixed(2)}×`, `下格倍率：${nextMult.toFixed(2)}×`), 478, 134);

    ctx.fillStyle = 'rgba(16,185,129,0.14)';
    ctx.fillRect(28, 168, 456, 56);
    ctx.strokeStyle = '#059669';
    ctx.lineWidth = 2;
    ctx.strokeRect(28, 168, 456, 56);

    ctx.fillStyle = '#ecfdf5';
    ctx.font = `900 21px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.fillText(status || i18n.pick('SELECT MINES & PRESS START', '选择雷数后按开始'), 256, 203);

    tex.needsUpdate = true;
  };
  redraw();
  return { tex, redraw };
}

export function buildMineSweeperModel() {
  const group = new THREE.Group();

  // Floor mat
  const matMesh = new THREE.Mesh(
    new THREE.BoxGeometry(2.25, 0.015, 1.50),
    MATS.registerMaterial(new THREE.MeshStandardMaterial({ color: 0x071512, roughness: 0.92 }), false)
  );
  matMesh.position.y = 0.008;
  group.add(matMesh);

  const steelMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.42, metalness: 0.65 }), false);
  const darkMetalMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.55, metalness: 0.5 }), false);
  const trimMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0.45, roughness: 0.3 }), false);

  // Main console pedestal
  const body = new THREE.Mesh(createRoundedBoxGeometry(1.88, 0.90, 1.14, 0.04), steelMat);
  body.position.set(0, 0.46, 0);
  group.add(body);

  // Slanted deck housing for 5x5 physical tile grid (reachable at ~0.95–1.35m height)
  const deckGroup = new THREE.Group();
  deckGroup.position.set(0, 1.08, 0.02);
  deckGroup.rotation.x = 0.44;
  group.add(deckGroup);

  const deckBase = new THREE.Mesh(createRoundedBoxGeometry(1.56, 0.08, 1.06, 0.03), darkMetalMat);
  deckGroup.add(deckBase);
  const deckBorder = new THREE.Mesh(new THREE.BoxGeometry(1.60, 0.02, 1.10), trimMat);
  deckBorder.position.y = -0.02;
  deckGroup.add(deckBorder);

  // 5x5 physical pressure-plate tiles
  const tiles = [];
  const gemGeo = new THREE.OctahedronGeometry(0.056, 0);
  const mineGeo = new THREE.IcosahedronGeometry(0.052, 0);
  const gemMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
    color: 0x34d399, emissive: 0x10b981, emissiveIntensity: 0.95, roughness: 0.14, metalness: 0.35,
  }), false);
  const mineMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
    color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 1.2, roughness: 0.32, metalness: 0.45,
  }), false);

  const spacingX = 0.24;
  const spacingZ = 0.175;
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      const idx = r * 5 + c;
      const tx = (c - 2) * spacingX;
      const tz = (r - 2) * spacingZ;
      const cellGroup = new THREE.Group();
      cellGroup.position.set(tx, 0.045, tz);
      deckGroup.add(cellGroup);

      const plateMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
        color: 0x334155, emissive: 0x0f172a, emissiveIntensity: 0.15, roughness: 0.38, metalness: 0.55,
      }), false);
      const plate = new THREE.Mesh(createRoundedBoxGeometry(0.20, 0.032, 0.145, 0.01), plateMat);
      plate.position.y = 0.015;
      cellGroup.add(plate);

      const gem = new THREE.Mesh(gemGeo, gemMat);
      gem.position.set(0, 0.055, 0);
      gem.visible = false;
      cellGroup.add(gem);

      const mine = new THREE.Mesh(mineGeo, mineMat);
      mine.position.set(0, 0.052, 0);
      mine.visible = false;
      cellGroup.add(mine);

      tiles.push({
        index: idx,
        cellGroup,
        plate,
        plateMat,
        gem,
        mine,
        revealed: false,
        openAnim: 0,
      });
    }
  }

  // Front control bar (3 mine-count buttons + CASH OUT button)
  const frontLedge = new THREE.Mesh(createRoundedBoxGeometry(1.88, 0.10, 0.30, 0.025), darkMetalMat);
  frontLedge.position.set(0, 0.88, 0.56);
  group.add(frontLedge);

  const bezelMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({ color: 0x020617, roughness: 0.4, metalness: 0.6 }), false);
  const mineButtons = [];
  const mineDefs = [
    { count: 3, en: '3 MINES', zh: '3 颗雷', x: -0.64 },
    { count: 5, en: '5 MINES', zh: '5 颗雷', x: -0.36 },
    { count: 10, en: '10 MINES', zh: '10 颗雷', x: -0.08 },
  ];
  for (const md of mineDefs) {
    const bez = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.024, 0.11), bezelMat);
    bez.position.set(md.x, 0.94, 0.56);
    group.add(bez);
    const offTex = createMsButtonTex(md.en, md.zh, '#1e293b', '#475569', '#cbd5e1');
    const onTex = createMsButtonTex(md.en, md.zh, '#047857', '#6ee7b7', '#ffffff');
    const mat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
      map: offTex, emissive: 0x10b981, emissiveIntensity: 0.08, roughness: 0.35,
    }), false);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.215, 0.022, 0.092), mat);
    cap.position.set(md.x, 0.956, 0.56);
    group.add(cap);
    mineButtons.push({ ...md, mesh: cap, mat, baseY: 0.956, offTex, onTex });
  }

  // CASH OUT physical button
  const coBez = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.028, 0.12), bezelMat);
  coBez.position.set(0.46, 0.94, 0.56);
  group.add(coBez);
  const coOffTex = createMsButtonTex('CASH OUT', '立即兑现', '#1e293b', '#475569', '#94a3b8');
  const coOnTex = createMsButtonTex('CASH OUT', '立即兑现', '#15803d', '#86efac', '#ffffff');
  const coMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
    map: coOffTex, emissive: 0x22c55e, emissiveIntensity: 0.08, roughness: 0.32,
  }), false);
  const coCap = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.026, 0.10), coMat);
  coCap.position.set(0.46, 0.958, 0.56);
  group.add(coCap);
  const cashoutButton = { mesh: coCap, mat: coMat, baseY: 0.958, offTex: coOffTex, onTex: coOnTex };

  // Upper tactical HUD screen mounted behind deck
  for (const px of [-0.56, 0.56]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.92, 12), steelMat);
    post.position.set(px, 1.38, -0.52);
    group.add(post);
  }
  const hudBoard = createMinesHudBoard();
  const hudFrame = new THREE.Mesh(createRoundedBoxGeometry(1.42, 0.72, 0.07, 0.02), darkMetalMat);
  hudFrame.position.set(0, 1.78, -0.52);
  hudFrame.rotation.x = 0.08;
  group.add(hudFrame);

  const hudScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(1.32, 0.64),
    MATS.registerMaterial(new THREE.MeshStandardMaterial({
      map: hudBoard.tex, emissiveMap: hudBoard.tex, emissive: 0xffffff, emissiveIntensity: 0.55, roughness: 0.22,
    }), false)
  );
  hudScreen.position.set(0, 1.78, -0.48);
  hudScreen.rotation.x = 0.08;
  group.add(hudScreen);

  const refreshBilingualTextures = (activeMineCount, canCashOut) => {
    for (const mb of mineButtons) {
      mb.offTex = createMsButtonTex(mb.en, mb.zh, '#1e293b', '#475569', '#cbd5e1');
      mb.onTex = createMsButtonTex(mb.en, mb.zh, '#047857', '#6ee7b7', '#ffffff');
      mb.mat.map = mb.count === activeMineCount ? mb.onTex : mb.offTex;
      mb.mat.needsUpdate = true;
    }
    cashoutButton.offTex = createMsButtonTex('CASH OUT', '立即兑现', '#1e293b', '#475569', '#94a3b8');
    cashoutButton.onTex = createMsButtonTex('CASH OUT', '立即兑现', '#15803d', '#86efac', '#ffffff');
    cashoutButton.mat.map = canCashOut ? cashoutButton.onTex : cashoutButton.offTex;
    cashoutButton.mat.needsUpdate = true;
  };

  return {
    group,
    tiles,
    mineButtons,
    cashoutButton,
    hudBoard,
    refreshBilingualTextures,
  };
}
