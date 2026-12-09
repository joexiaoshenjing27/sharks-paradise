import * as THREE from 'three';
import { CONFIG } from '../../config.js';
import { i18n } from '../../i18n.js';
import { MATS, createRoundedBoxGeometry, createHighResLathe, createCardFaceTexture, FONT_STACK } from '../../materials.js';
import { BAC_SPOTS } from './logic.js';

function createBacCardBackMat() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 192;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f8fafc'; ctx.fillRect(0, 0, 128, 192);
  ctx.fillStyle = '#581c87'; ctx.fillRect(8, 8, 112, 176);
  ctx.strokeStyle = '#facc15'; ctx.lineWidth = 5; ctx.strokeRect(14, 14, 100, 164);
  ctx.fillStyle = '#facc15'; ctx.font = `900 42px ${FONT_STACK}`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('♦', 64, 96);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return MATS.registerMaterial(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.42 }), false);
}

function createSpotTex(en, zh, bgHex) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 96;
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
    ctx.font = `900 ${txt.length > 10 ? 24 : 30}px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(txt, 128, 50, 232);
    tex.needsUpdate = true;
  };
  i18n.registerCanvasSign(draw);
  return tex;
}

function createBacPlaque() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 84;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
    map: tex, emissiveMap: tex, emissive: 0xe2e8f0, emissiveIntensity: 0.35, roughness: 0.45,
  }), false);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.15), mat);
  mesh.rotation.x = -Math.PI / 2;

  const setText = (title, val, col = '#facc15') => {
    ctx.fillStyle = '#090d1a';
    ctx.fillRect(0, 0, 256, 84);
    ctx.strokeStyle = col;
    ctx.lineWidth = 5;
    ctx.strokeRect(4, 4, 248, 76);
    ctx.fillStyle = '#94a3b8';
    ctx.font = `700 20px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.fillText(title, 128, 28, 236);
    ctx.fillStyle = col;
    ctx.font = `900 32px ${FONT_STACK}`;
    ctx.fillText(val, 128, 64, 236);
    tex.needsUpdate = true;
  };
  return { mesh, setText };
}

function createBeadRoadBoard() {
  const c = document.createElement('canvas');
  c.width = 360; c.height = 140;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
    map: tex, emissiveMap: tex, emissive: 0xe2e8f0,
    emissiveIntensity: CONFIG.RENDER.EMISSIVE_INTENSITY_SIGN, roughness: 0.35,
  }), false);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.32), mat);

  const redraw = (history = []) => {
    ctx.fillStyle = '#090d1a';
    ctx.fillRect(0, 0, 360, 140);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 5;
    ctx.strokeRect(4, 4, 352, 132);
    ctx.fillStyle = '#facc15';
    ctx.font = `900 20px ${FONT_STACK}`;
    ctx.textAlign = 'left';
    ctx.fillText(i18n.pick('BEAD ROAD', '珠盘路'), 16, 28);

    const recent = history.slice(-16);
    recent.forEach((w, idx) => {
      const col = idx % 8;
      const row = Math.floor(idx / 8);
      const cx = 34 + col * 42;
      const cy = 62 + row * 44;
      ctx.beginPath();
      ctx.arc(cx, cy, 16, 0, Math.PI * 2);
      ctx.fillStyle = w === 'player' ? '#2563eb' : (w === 'banker' ? '#dc2626' : '#16a34a');
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 16px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        w === 'player' ? i18n.pick('P', '闲') : (w === 'banker' ? i18n.pick('B', '庄') : i18n.pick('T', '和')),
        cx, cy + 1
      );
    });
    tex.needsUpdate = true;
  };
  return { mesh, redraw };
}

/**
 * Builds the 2.3 m × 1.3 m × 0.90 m royal-purple oval Baccarat table:
 * - 4 turned mahogany legs + stitched leather oval rail + plush purple felt
 * - 3 clickable betting zones (PLAYER 2×, TIE 9×, BANKER 1.95×)
 * - Clear acrylic 8-deck shoe + discard tray + Player/Banker 3D score plaques
 * - Standing Bead Road history board + cartoon tuxedo Dealer NPC
 */
export function buildBaccaratModel() {
  const group = new THREE.Group();

  const legProfile = [[0.065, 0], [0.068, 0.05], [0.046, 0.20], [0.060, 0.52], [0.072, 0.78]];
  const legGeo = createHighResLathe(legProfile, 30);
  for (const [lx, lz] of [[-0.86, -0.42], [0.86, -0.42], [-0.86, 0.42], [0.86, 0.42]]) {
    const leg = new THREE.Mesh(legGeo, MATS.lacqueredWood('mahogany'));
    leg.position.set(lx, 0, lz);
    leg.castShadow = true;
    group.add(leg);
  }

  const ovalShape = new THREE.Shape();
  ovalShape.absellipse(0, 0, 1.16, 0.64, 0, Math.PI * 2, false, 0);
  const apronGeo = new THREE.ExtrudeGeometry(ovalShape, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 3, curveSegments: 48 });
  apronGeo.rotateX(Math.PI / 2);
  const apron = new THREE.Mesh(apronGeo, MATS.lacqueredWood('mahogany'));
  apron.position.y = 0.87;
  apron.castShadow = true;
  group.add(apron);

  const railShape = new THREE.Shape();
  railShape.absellipse(0, 0, 1.18, 0.66, 0, Math.PI * 2, false, 0);
  const railHole = new THREE.Path();
  railHole.absellipse(0, 0, 1.07, 0.55, 0, Math.PI * 2, true, 0);
  railShape.holes.push(railHole);
  const railGeo = new THREE.ExtrudeGeometry(railShape, { depth: 0.055, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.016, bevelSegments: 4, curveSegments: 48 });
  railGeo.rotateX(Math.PI / 2);
  const leatherRail = new THREE.Mesh(railGeo, MATS.leather('#2b1610'));
  leatherRail.position.y = 0.92;
  group.add(leatherRail);

  const feltShape = new THREE.Shape();
  feltShape.absellipse(0, 0, 1.08, 0.56, 0, Math.PI * 2, false, 0);
  const feltGeo = new THREE.ExtrudeGeometry(feltShape, { depth: 0.02, bevelEnabled: false, curveSegments: 48 });
  feltGeo.rotateX(Math.PI / 2);
  const felt = new THREE.Mesh(feltGeo, MATS.felt('#4c1d95'));
  felt.position.y = 0.895;
  felt.receiveShadow = true;
  group.add(felt);

  // Acrylic Card Shoe & Discard Tray
  const shoe = new THREE.Mesh(createRoundedBoxGeometry(0.14, 0.13, 0.28, 0.012, 2), MATS.glass());
  shoe.position.set(0.76, 0.965, -0.22);
  shoe.rotation.y = -0.35;
  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.095, 0.22), MATS.painted(0xf8fafc));
  deck.position.set(0.76, 0.955, -0.22);
  deck.rotation.y = -0.35;
  const discard = new THREE.Mesh(createRoundedBoxGeometry(0.14, 0.11, 0.18, 0.01, 2), MATS.glass());
  discard.position.set(-0.76, 0.955, -0.22);
  group.add(shoe, deck, discard);

  // Player & Banker 3D Score Plaques
  const playerPlaque = createBacPlaque();
  playerPlaque.mesh.position.set(-0.36, 0.903, -0.26);
  const bankerPlaque = createBacPlaque();
  bankerPlaque.mesh.position.set(0.36, 0.903, -0.26);
  group.add(playerPlaque.mesh, bankerPlaque.mesh);

  // Bead Road Scoreboard on upright stand behind table
  const roadPost = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.58, 16), MATS.gold());
  roadPost.position.set(0.76, 1.18, -0.58);
  const beadRoad = createBeadRoadBoard();
  beadRoad.mesh.position.set(0.76, 1.56, -0.56);
  group.add(roadPost, beadRoad.mesh);

  // 3 Clickable Felt Betting Spots (PLAYER / TIE / BANKER)
  const betSpots = [];
  const xs = [-0.56, 0.0, 0.56];
  BAC_SPOTS.forEach((meta, idx) => {
    const tex = createSpotTex(meta.en, meta.zh, meta.bg);
    const mat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
      map: tex,
      roughness: CONFIG.RENDER.ROUGHNESS.felt,
      emissive: new THREE.Color(0x000000),
      emissiveIntensity: 0,
    }), false);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.008, 0.18), mat);
    mesh.position.set(xs[idx], 0.903, 0.30);
    group.add(mesh);
    betSpots.push({ id: meta.id, en: meta.en, zh: meta.zh, mesh, mat, x: xs[idx], z: 0.30 });
  });

  // Cartoon Tuxedo Dealer NPC behind table
  const dealer = new THREE.Group();
  dealer.position.set(0, 0, -0.92);
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.21, 0.56, 20), MATS.painted(0x111827));
  torso.position.y = 1.12;
  const shirt = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.34, 0.06), MATS.painted(0xf8fafc));
  shirt.position.set(0, 1.16, 0.16);
  const bowtie = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.04, 0.03), MATS.painted(0xfacc15));
  bowtie.position.set(0, 1.34, 0.19);
  const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.14, 0.84, 18), MATS.painted(0x0f172a));
  legs.position.y = 0.42;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 20, 16), MATS.painted(0xfde68a));
  head.position.y = 1.54;
  const dealArm = new THREE.Group();
  dealArm.position.set(0.24, 1.30, 0.06);
  const armM = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.038, 0.46, 14), MATS.painted(0x111827));
  armM.position.set(0, -0.18, 0.14); armM.rotation.x = -0.7;
  const handM = new THREE.Mesh(new THREE.SphereGeometry(0.05, 14, 12), MATS.painted(0xfde68a));
  handM.position.set(0, -0.34, 0.30);
  dealArm.add(armM, handM);
  dealer.add(legs, torso, shirt, bowtie, head, dealArm);
  group.add(dealer);

  const cardLayer = new THREE.Group();
  const chipLayer = new THREE.Group();
  group.add(cardLayer, chipLayer);

  const backMat = createBacCardBackMat();
  const edgeMat = MATS.painted(0xf8fafc);
  const createCardMesh = (rank, suit) => {
    const faceMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
      map: createCardFaceTexture(rank, suit), roughness: 0.42,
    }), false);
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.115, 0.003, 0.165),
      [edgeMat, edgeMat, faceMat, backMat, edgeMat, edgeMat]
    );
    mesh.castShadow = true;
    return mesh;
  };

  return {
    group,
    shoePos: new THREE.Vector3(0.72, 0.96, -0.20),
    discardPos: new THREE.Vector3(-0.76, 0.96, -0.22),
    playerPlaque,
    bankerPlaque,
    beadRoad,
    betSpots,
    dealer: { root: dealer, dealArm },
    cardLayer,
    chipLayer,
    createCardMesh,
  };
}
