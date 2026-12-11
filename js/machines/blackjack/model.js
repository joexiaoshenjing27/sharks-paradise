import * as THREE from 'three';
import { CONFIG } from '../../config.js';
import { i18n } from '../../i18n.js';
import { MATS, createRoundedBoxGeometry, createHighResLathe, createCardFaceTexture, FONT_STACK } from '../../materials.js';

function createCardBackTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 192;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 128, 192);
  ctx.fillStyle = '#991b1b';
  ctx.fillRect(8, 8, 112, 176);
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 4;
  ctx.strokeRect(14, 14, 100, 164);
  ctx.fillStyle = '#facc15';
  ctx.font = `900 42px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('♠', 64, 96);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createFeltArcBannerTexture() {
  const c = document.createElement('canvas');
  c.width = 768;
  c.height = 128;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const draw = () => {
    ctx.clearRect(0, 0, 768, 128);
    ctx.fillStyle = '#fef08a';
    ctx.font = `900 34px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(i18n.pick('BLACKJACK PAYS 3 TO 2', '黑杰克 3 赔 2'), 384, 44);
    ctx.fillStyle = 'rgba(248,250,252,0.85)';
    ctx.font = `700 22px ${FONT_STACK}`;
    ctx.fillText(i18n.pick('DEALER MUST STAND ON ALL 17s', '庄家 17 点及以上必须停牌'), 384, 92);
    tex.needsUpdate = true;
  };
  i18n.registerCanvasSign(draw);
  return tex;
}

function createScorePlaque() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 84;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
    map: tex,
    emissiveMap: tex,
    emissive: 0xe2e8f0,
    emissiveIntensity: 0.35,
    roughness: 0.45,
  }), false);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.14), mat);
  mesh.rotation.x = -Math.PI / 2;

  const setText = (title, value, highlightHex = '#facc15') => {
    ctx.fillStyle = '#090d1a';
    ctx.fillRect(0, 0, 256, 84);
    ctx.strokeStyle = highlightHex;
    ctx.lineWidth = 5;
    ctx.strokeRect(4, 4, 248, 76);
    ctx.fillStyle = '#94a3b8';
    ctx.font = `700 20px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.fillText(title, 128, 28, 236);
    ctx.fillStyle = highlightHex;
    ctx.font = `900 32px ${FONT_STACK}`;
    ctx.fillText(value, 128, 64, 236);
    tex.needsUpdate = true;
  };
  return { mesh, setText };
}

/**
 * Builds the 2.2 m × 1.25 m × 0.90 m semicircular Blackjack table:
 * - Turned mahogany legs + curved leather rail + green felt with 3:2 printed arc
 * - Clear acrylic card shoe (with card stack) + discard tray + dealer chip tray
 * - Clickable felt betting circle + Dealer & Player 3D score plaques
 * - Cartoon Dealer NPC with animated dealing arm
 * - Front player rail for physical HIT / STAND / DOUBLE buttons
 */
export function buildBlackjackModel() {
  const group = new THREE.Group();

  // 1. Turned Mahogany Legs
  const legProfile = [[0.065, 0], [0.068, 0.05], [0.048, 0.22], [0.060, 0.50], [0.072, 0.78]];
  const legGeo = createHighResLathe(legProfile, 32);
  for (const [lx, lz] of [[-0.78, -0.35], [0.78, -0.35], [-0.62, 0.35], [0.62, 0.35]]) {
    const leg = new THREE.Mesh(legGeo, MATS.lacqueredWood('mahogany'));
    leg.position.set(lx, 0, lz);
    leg.castShadow = true;
    group.add(leg);
  }

  // 2. Curved Semicircular Table Body (2.2 m wide × 1.5 m deep, flush with curved leatherRim & backRim)
  const makeDShape = (rx, backLen) => {
    const sh = new THREE.Shape();
    sh.moveTo(-rx, -backLen);
    sh.lineTo(rx, -backLen);
    sh.lineTo(rx, 0);
    sh.absarc(0, 0, rx, 0, Math.PI, false); // curves toward +Y in 2D -> +Z after rotateX(pi/2)
    sh.lineTo(-rx, -backLen);
    sh.closePath();
    return sh;
  };

  const baseShape = makeDShape(1.06, 0.43);
  const apronGeo = new THREE.ExtrudeGeometry(baseShape, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 3, curveSegments: 40 });
  apronGeo.rotateX(Math.PI / 2);
  const apron = new THREE.Mesh(apronGeo, MATS.lacqueredWood('mahogany'));
  apron.position.set(0, 0.87, -0.15);
  apron.castShadow = true;
  group.add(apron);

  const feltShape = makeDShape(1.00, 0.39);
  const feltGeo = new THREE.ExtrudeGeometry(feltShape, { depth: 0.02, bevelEnabled: false, curveSegments: 40 });
  feltGeo.rotateX(Math.PI / 2);
  const felt = new THREE.Mesh(feltGeo, MATS.felt('#14532d'));
  felt.position.set(0, 0.895, -0.15);
  felt.receiveShadow = true;
  group.add(felt);

  // Curved Padded Leather Rim (semicircle front + straight side segments + straight back)
  const rimCurve = new THREE.TorusGeometry(1.06, 0.055, 16, 48, Math.PI);
  const leatherRim = new THREE.Mesh(rimCurve, MATS.leather('#2b1610'));
  leatherRim.rotation.x = Math.PI / 2;
  leatherRim.position.set(0, 0.905, -0.15);
  const sideRimGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.43, 18);
  const leftSideRim = new THREE.Mesh(sideRimGeo, MATS.leather('#2b1610'));
  leftSideRim.rotation.x = Math.PI / 2;
  leftSideRim.position.set(-1.06, 0.905, -0.365);
  const rightSideRim = new THREE.Mesh(sideRimGeo, MATS.leather('#2b1610'));
  rightSideRim.rotation.x = Math.PI / 2;
  rightSideRim.position.set(1.06, 0.905, -0.365);
  const cornerGeo = new THREE.SphereGeometry(0.055, 14, 12);
  const backLeftCorner = new THREE.Mesh(cornerGeo, MATS.leather('#2b1610'));
  backLeftCorner.position.set(-1.06, 0.905, -0.58);
  const backRightCorner = new THREE.Mesh(cornerGeo, MATS.leather('#2b1610'));
  backRightCorner.position.set(1.06, 0.905, -0.58);
  const backRim = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 2.12, 24), MATS.leather('#2b1610'));
  backRim.rotation.z = Math.PI / 2;
  backRim.position.set(0, 0.905, -0.58);
  group.add(leatherRim, leftSideRim, rightSideRim, backLeftCorner, backRightCorner, backRim);

  // Printed 3:2 Arc Banner on Felt
  const arcBanner = new THREE.Mesh(
    new THREE.PlaneGeometry(1.18, 0.20),
    new THREE.MeshBasicMaterial({ map: createFeltArcBannerTexture(), transparent: true })
  );
  arcBanner.rotation.x = -Math.PI / 2;
  arcBanner.position.set(0, 0.901, 0.04);
  group.add(arcBanner);

  // 3. Clear Acrylic Card Shoe (dealer's left, x = 0.68, z = -0.30) + Visible Card Deck
  const shoeGroup = new THREE.Group();
  shoeGroup.position.set(0.68, 0.90, -0.32);
  shoeGroup.rotation.y = -0.35;
  const shoeBody = new THREE.Mesh(createRoundedBoxGeometry(0.14, 0.13, 0.26, 0.012, 2), MATS.glass());
  shoeBody.position.y = 0.065;
  const deckStack = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.095, 0.20), MATS.painted(0xf8fafc));
  deckStack.position.set(0, 0.055, -0.01);
  shoeGroup.add(shoeBody, deckStack);
  group.add(shoeGroup);

  // Discard Tray (dealer's right, x = -0.68, z = -0.32)
  const discardTray = new THREE.Mesh(createRoundedBoxGeometry(0.14, 0.11, 0.18, 0.01, 2), MATS.glass());
  discardTray.position.set(-0.68, 0.955, -0.32);
  group.add(discardTray);

  // Dealer Chip Tray
  const dealerTray = new THREE.Mesh(createRoundedBoxGeometry(0.46, 0.045, 0.16, 0.01, 2), MATS.lacqueredWood('walnut'));
  dealerTray.position.set(0, 0.918, -0.44);
  group.add(dealerTray);

  // 4. Clickable Felt Betting Circle
  const betCircleMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xca8a04,
    emissiveIntensity: 0.25,
    roughness: 0.65,
  }), false);
  const betCircle = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.008, 32), betCircleMat);
  betCircle.position.set(0, 0.902, 0.56);
  group.add(betCircle);

  // 5. Dealer & Player 3D Score Plaques on Felt
  const dealerPlaque = createScorePlaque();
  dealerPlaque.mesh.position.set(-0.52, 0.903, -0.14);
  const playerPlaque = createScorePlaque();
  playerPlaque.mesh.position.set(-0.52, 0.903, 0.30);
  group.add(dealerPlaque.mesh, playerPlaque.mesh);

  // 6. Front Action Button Rail (HIT / STAND / DOUBLE) — mounted cleanly in front of leatherRim (zero clipping)
  const actionRail = new THREE.Group();
  actionRail.position.set(0, 0.90, 1.07);
  actionRail.rotation.x = -0.52;
  const railSlab = new THREE.Mesh(createRoundedBoxGeometry(0.86, 0.18, 0.085, 0.015, 3), MATS.painted(0x0f172a));
  railSlab.position.z = 0.012;
  actionRail.add(railSlab);
  group.add(actionRail);
  for (const bx of [-0.28, 0.28]) {
    const bracket = new THREE.Mesh(createRoundedBoxGeometry(0.055, 0.045, 0.24, 0.008, 2), MATS.brushedSteel());
    bracket.position.set(bx, 0.82, 0.94);
    bracket.rotation.x = -0.22;
    group.add(bracket);
  }

  // 7. Cartoon Dealer NPC behind the table (z = -0.92, facing +Z)
  const dealer = new THREE.Group();
  dealer.position.set(0, 0, -0.92);
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.21, 0.56, 20), MATS.painted(0x111827));
  torso.position.y = 1.12;
  const shirt = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.34, 0.06), MATS.painted(0xf8fafc));
  shirt.position.set(0, 1.16, 0.16);
  const tie = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.04, 0.03), MATS.painted(0xdc2626));
  tie.position.set(0, 1.34, 0.19);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 20, 16), MATS.painted(0xfde68a));
  head.position.y = 1.54;
  const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.165, 0.04, 20), MATS.painted(0x15803d));
  visor.position.set(0, 1.62, 0.04);
  const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.14, 0.84, 18), MATS.painted(0x0f172a));
  legs.position.y = 0.42;

  const dealArmPivot = new THREE.Group();
  dealArmPivot.position.set(0.24, 1.30, 0.06);
  const armMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.038, 0.46, 14), MATS.painted(0x111827));
  armMesh.position.set(0, -0.18, 0.14);
  armMesh.rotation.x = -0.7;
  const handMesh = new THREE.Mesh(new THREE.SphereGeometry(0.05, 14, 12), MATS.painted(0xfde68a));
  handMesh.position.set(0, -0.34, 0.30);
  dealArmPivot.add(armMesh, handMesh);

  dealer.add(legs, torso, shirt, tie, head, visor, dealArmPivot);
  group.add(dealer);

  // Dynamic card & chip layers
  const cardLayer = new THREE.Group();
  const chipLayer = new THREE.Group();
  group.add(cardLayer, chipLayer);

  const cardBackTex = createCardBackTexture();
  const cardBackMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({ map: cardBackTex, roughness: 0.45 }), false);
  const cardEdgeMat = MATS.painted(0xf8fafc);

  const createCardMesh = (rank, suit) => {
    const faceTex = createCardFaceTexture(rank, suit);
    const faceMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.45 }), false);
    // BoxGeometry material order: +x, -x, +y (top/face-up), -y (bottom/back), +z, -z
    const geo = new THREE.BoxGeometry(0.115, 0.003, 0.165);
    const mesh = new THREE.Mesh(geo, [cardEdgeMat, cardEdgeMat, faceMat, cardBackMat, cardEdgeMat, cardEdgeMat]);
    mesh.castShadow = true;
    return mesh;
  };

  return {
    group,
    shoePos: new THREE.Vector3(0.64, 0.96, -0.26),
    discardPos: new THREE.Vector3(-0.68, 0.96, -0.32),
    betCircle,
    betCirclePos: new THREE.Vector3(0, 0.908, 0.56),
    dealerPlaque,
    playerPlaque,
    actionRail,
    dealer: { root: dealer, dealArmPivot },
    cardLayer,
    chipLayer,
    createCardMesh,
  };
}
