import * as THREE from 'three';
import { i18n } from '../../i18n.js';
import {
  MATS,
  FONT_STACK,
  createRoundedBoxGeometry,
  createHighResLathe,
  createCardFaceTexture,
} from '../../materials.js';
import { P1P_PAYTABLE } from './logic.js';

function createPokerFeltTexture() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(512, 256, 40, 512, 256, 560);
  g.addColorStop(0, '#1e3a8a');
  g.addColorStop(0.65, '#172554');
  g.addColorStop(1, '#0f172a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1024, 512);

  // Subtle felt weave
  ctx.strokeStyle = 'rgba(255,255,255,0.025)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 1024; i += 6) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 512); ctx.stroke();
  }

  // Gold decorative border arc
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 4;
  ctx.strokeRect(36, 36, 952, 440);

  // 5 card slot outlines
  const slotW = 128;
  const slotH = 178;
  const startX = 112;
  const gap = 166;
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.78)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 5; i++) {
    const sx = startX + i * gap;
    const sy = 178;
    ctx.strokeRect(sx, sy, slotW, slotH);
    ctx.fillStyle = 'rgba(250, 204, 21, 0.08)';
    ctx.fillRect(sx, sy, slotW, slotH);
  }

  // Banner text
  ctx.fillStyle = '#fde047';
  ctx.font = `900 34px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.fillText(i18n.pick('JACKS OR BETTER • 5-CARD DRAW', '杰克或以上 • 五张换牌扑克'), 512, 118);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return { tex, canvas: c, ctx };
}

function createPokerCardBackTexture() {
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 224;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 160, 224);
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(10, 10, 140, 204);
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 4;
  ctx.strokeRect(18, 18, 124, 188);
  ctx.fillStyle = '#facc15';
  ctx.font = `900 44px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('♠', 80, 112);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createHoldCapTexture(active) {
  const c = document.createElement('canvas');
  c.width = 192;
  c.height = 96;
  const ctx = c.getContext('2d');
  ctx.fillStyle = active ? '#f59e0b' : '#1e293b';
  ctx.fillRect(0, 0, 192, 96);
  ctx.strokeStyle = active ? '#fef08a' : '#60a5fa';
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 180, 84);
  ctx.fillStyle = active ? '#0f172a' : '#e2e8f0';
  ctx.font = `900 36px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(i18n.pick('HOLD', '保留'), 96, 50);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDrawCapTexture(enabled) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d');
  ctx.fillStyle = enabled ? '#16a34a' : '#1e293b';
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = enabled ? '#bbf7d0' : '#475569';
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 244, 84);
  ctx.fillStyle = enabled ? '#ffffff' : '#94a3b8';
  ctx.font = `900 38px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(i18n.pick('DRAW', '换牌'), 128, 50);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPaytableBoard() {
  const c = document.createElement('canvas');
  c.width = 640;
  c.height = 384;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;

  const redraw = (highlightId = null, statusNote = '') => {
    ctx.fillStyle = '#090d1e';
    ctx.fillRect(0, 0, 640, 384);
    ctx.strokeStyle = '#3b82f6';
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, 628, 372);

    ctx.fillStyle = '#fde047';
    ctx.font = `900 28px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.fillText(i18n.pick('JACKS OR BETTER PAYTABLE', '杰克或以上赔率表'), 320, 42);

    const startY = 72;
    const rowH = 31;
    P1P_PAYTABLE.forEach((row, idx) => {
      const y = startY + idx * rowH;
      const isHi = row.id === highlightId;
      if (isHi) {
        ctx.fillStyle = 'rgba(250, 204, 21, 0.28)';
        ctx.fillRect(24, y - 20, 592, 28);
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 2;
        ctx.strokeRect(24, y - 20, 592, 28);
      }
      ctx.fillStyle = isHi ? '#fef08a' : '#e2e8f0';
      ctx.font = `${isHi ? '900' : '700'} 21px ${FONT_STACK}`;
      ctx.textAlign = 'left';
      ctx.fillText(i18n.pick(row.en, row.zh), 40, y);

      ctx.fillStyle = isHi ? '#ffffff' : '#60a5fa';
      ctx.textAlign = 'right';
      ctx.fillText(`${row.mult}×`, 600, y);
    });

    if (statusNote) {
      ctx.fillStyle = '#38bdf8';
      ctx.font = `800 20px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.fillText(statusNote, 320, 362);
    }
    tex.needsUpdate = true;
  };
  redraw(null, '');
  return { tex, redraw };
}

export function buildPoker1PModel() {
  const group = new THREE.Group();

  // Floor mat (2.5m x 1.55m)
  const matMesh = new THREE.Mesh(
    new THREE.BoxGeometry(2.50, 0.015, 1.55),
    MATS.registerMaterial(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.92 }), false)
  );
  matMesh.position.y = 0.008;
  group.add(matMesh);

  // 4 turned mahogany legs with brass caps
  const legProfile = [
    new THREE.Vector2(0.055, 0.0),
    new THREE.Vector2(0.045, 0.14),
    new THREE.Vector2(0.062, 0.42),
    new THREE.Vector2(0.044, 0.68),
    new THREE.Vector2(0.058, 0.84),
  ];
  const legGeo = createHighResLathe(legProfile, 18);
  const woodMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({ color: 0x3b1d12, roughness: 0.45, metalness: 0.12 }), false);
  const brassMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.25, metalness: 0.86 }), false);
  const legCoords = [[-0.86, -0.44], [0.86, -0.44], [-0.86, 0.44], [0.86, 0.44]];
  for (const [lx, lz] of legCoords) {
    const leg = new THREE.Mesh(legGeo, woodMat);
    leg.position.set(lx, 0.015, lz);
    group.add(leg);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.064, 0.05, 16), brassMat);
    foot.position.set(lx, 0.04, lz);
    group.add(foot);
  }

  // Table apron & main body (2.2m x 1.25m, height 0.90m)
  const apron = new THREE.Mesh(createRoundedBoxGeometry(2.14, 0.16, 1.18, 0.03), woodMat);
  apron.position.y = 0.80;
  group.add(apron);

  // Padded leather rail
  const leatherMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({ color: 0x1e1b2e, roughness: 0.52 }), false);
  const railOuter = new THREE.Mesh(createRoundedBoxGeometry(2.24, 0.09, 1.28, 0.04), leatherMat);
  railOuter.position.y = 0.90;
  group.add(railOuter);

  // Sapphire felt surface
  const feltObj = createPokerFeltTexture();
  const feltMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({ map: feltObj.tex, roughness: 0.86 }), false);
  const felt = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.025, 1.02), feltMat);
  felt.position.y = 0.935;
  group.add(felt);

  // Acrylic card shoe (left) & discard tray (right)
  const shoeMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
    color: 0x93c5fd, roughness: 0.18, metalness: 0.15, transparent: true, opacity: 0.72,
  }), false);
  const shoe = new THREE.Mesh(createRoundedBoxGeometry(0.14, 0.12, 0.24, 0.015), shoeMat);
  shoe.position.set(-0.84, 1.00, -0.22);
  shoe.rotation.y = 0.24;
  group.add(shoe);

  const discardTray = new THREE.Mesh(createRoundedBoxGeometry(0.14, 0.08, 0.20, 0.012), shoeMat);
  discardTray.position.set(0.84, 0.98, -0.22);
  discardTray.rotation.y = -0.22;
  group.add(discardTray);

  // 5 card slot X coordinates
  const slotXs = [-0.56, -0.28, 0.0, 0.28, 0.56];

  // 5 HOLD buttons (below slots) + 5 amber indicator lamps (above slots)
  const holdButtons = [];
  const holdLamps = [];
  const bezelMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.6 }), false);

  for (let i = 0; i < 5; i++) {
    const sx = slotXs[i];
    // Lamp above card
    const lampMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
      color: 0x334155, emissive: 0xf59e0b, emissiveIntensity: 0.0, roughness: 0.25,
    }), false);
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.022, 16), lampMat);
    lamp.position.set(sx, 0.96, -0.17);
    group.add(lamp);
    holdLamps.push({ mesh: lamp, mat: lampMat });

    // Physical HOLD button below card
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.026, 0.086), bezelMat);
    bezel.position.set(sx, 0.955, 0.30);
    group.add(bezel);

    const offTex = createHoldCapTexture(false);
    const onTex = createHoldCapTexture(true);
    const btnMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
      map: offTex, emissive: 0x1e3a8a, emissiveIntensity: 0.2, roughness: 0.35,
    }), false);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.024, 0.072), btnMat);
    cap.position.set(sx, 0.972, 0.30);
    group.add(cap);
    holdButtons.push({
      index: i,
      mesh: cap,
      mat: btnMat,
      baseY: 0.972,
      offTex,
      onTex,
    });
  }

  // Front physical DRAW button (centered in front of the 5 HOLD buttons)
  const drawBezel = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.03, 0.11), bezelMat);
  drawBezel.position.set(0, 0.955, 0.45);
  group.add(drawBezel);

  const drawOffTex = createDrawCapTexture(false);
  const drawOnTex = createDrawCapTexture(true);
  const drawMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
    map: drawOffTex, emissive: 0x16a34a, emissiveIntensity: 0.1, roughness: 0.32,
  }), false);
  const drawMesh = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.028, 0.092), drawMat);
  drawMesh.position.set(0, 0.975, 0.45);
  group.add(drawMesh);

  // Backboard + large 3D Jacks-or-Better Paytable Screen
  const standL = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.74, 14), brassMat);
  standL.position.set(-0.62, 1.24, -0.56);
  group.add(standL);
  const standR = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.74, 14), brassMat);
  standR.position.set(0.62, 1.24, -0.56);
  group.add(standR);

  const payBoard = createPaytableBoard();
  const boardFrame = new THREE.Mesh(createRoundedBoxGeometry(1.52, 0.92, 0.07, 0.02), woodMat);
  boardFrame.position.set(0, 1.54, -0.56);
  boardFrame.rotation.x = 0.08;
  group.add(boardFrame);

  const boardScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(1.42, 0.84),
    MATS.registerMaterial(new THREE.MeshStandardMaterial({
      map: payBoard.tex, emissiveMap: payBoard.tex, emissive: 0xffffff, emissiveIntensity: 0.48, roughness: 0.22,
    }), false)
  );
  boardScreen.position.set(0, 1.54, -0.52);
  boardScreen.rotation.x = 0.08;
  group.add(boardScreen);

  // Card layer
  const cardLayer = new THREE.Group();
  group.add(cardLayer);

  const cardBackTex = createPokerCardBackTexture();
  const cardBackMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({ map: cardBackTex, roughness: 0.45 }), false);
  const cardEdgeMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 }), false);
  const cardGeo = new THREE.BoxGeometry(0.18, 0.0045, 0.25);

  const createCardMesh = (rank, suit) => {
    const faceTex = createCardFaceTexture(rank, suit);
    const faceMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.42 }), false);
    const mesh = new THREE.Mesh(cardGeo, [cardEdgeMat, cardEdgeMat, faceMat, cardBackMat, cardEdgeMat, cardEdgeMat]);
    return mesh;
  };

  const refreshBilingualTextures = (heldFlags, drawEnabled) => {
    for (let i = 0; i < holdButtons.length; i++) {
      const hb = holdButtons[i];
      hb.offTex = createHoldCapTexture(false);
      hb.onTex = createHoldCapTexture(true);
      hb.mat.map = heldFlags[i] ? hb.onTex : hb.offTex;
      hb.mat.needsUpdate = true;
    }
    const newOff = createDrawCapTexture(false);
    const newOn = createDrawCapTexture(true);
    drawButton.offTex = newOff;
    drawButton.onTex = newOn;
    drawMat.map = drawEnabled ? newOn : newOff;
    drawMat.needsUpdate = true;
  };

  const drawButton = {
    mesh: drawMesh,
    mat: drawMat,
    baseY: 0.975,
    offTex: drawOffTex,
    onTex: drawOnTex,
  };

  return {
    group,
    slotXs,
    holdButtons,
    holdLamps,
    drawButton,
    payBoard,
    cardLayer,
    createCardMesh,
    refreshBilingualTextures,
    shoePos: new THREE.Vector3(-0.84, 1.03, -0.22),
    discardPos: new THREE.Vector3(0.84, 1.01, -0.22),
  };
}
