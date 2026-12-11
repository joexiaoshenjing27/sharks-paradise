import * as THREE from 'three';
import { CONFIG } from '../../config.js';
import { i18n } from '../../i18n.js';
import { MATS, createRoundedBoxGeometry, createHighResLathe, FONT_STACK } from '../../materials.js';
import { ROULETTE_WHEEL, getRouletteColor } from './logic.js';

function createNumberRingTexture() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext('2d');
  const cx = 512, cy = 512;
  ctx.clearRect(0, 0, 1024, 1024);

  const count = ROULETTE_WHEEL.length;
  const step = (Math.PI * 2) / count;
  for (let i = 0; i < count; i++) {
    const num = ROULETTE_WHEEL[i];
    const col = getRouletteColor(num);
    const a0 = i * step - step / 2;
    const a1 = i * step + step / 2;

    ctx.beginPath();
    ctx.arc(cx, cy, 490, a0, a1);
    ctx.arc(cx, cy, 310, a1, a0, true);
    ctx.closePath();
    ctx.fillStyle = col === 'green' ? '#15803d' : (col === 'red' ? '#b91c1c' : '#0f172a');
    ctx.fill();
    ctx.strokeStyle = '#d4af37';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(i * step + Math.PI / 2);
    ctx.fillStyle = '#f8fafc';
    ctx.font = `900 32px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(num), 0, -408);
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createSpotLabelTexture(textEn, textZh, bgHex, textColor = '#f8fafc') {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 96;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const draw = () => {
    const txt = i18n.getLang() === 'zh-CN' ? textZh : textEn;
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, 128, 96);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 5;
    ctx.strokeRect(3, 3, 122, 90);
    ctx.fillStyle = textColor;
    ctx.font = `900 ${txt.length > 4 ? 26 : 36}px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(txt, 64, 50, 114);
    tex.needsUpdate = true;
  };
  i18n.registerCanvasSign(draw);
  return tex;
}

/**
 * Builds the full 2.4 m × 1.3 m × 0.9 m oval Roulette table, 0.8 m mahogany bowl
 * with 8 diamond deflectors, 37-pocket rotor + frets + number ring + 4-arm chrome turret,
 * full clickable 0–36 + outside felt grid, chip rack, clear glass dolly, and cartoon dealer NPC.
 */
export function buildRouletteModel() {
  const group = new THREE.Group();

  // 1. 4 lathe-turned mahogany legs with gold ferrules
  const legProfile = [
    [0.065, 0.0], [0.068, 0.05], [0.045, 0.14], [0.058, 0.36],
    [0.044, 0.56], [0.064, 0.72], [0.070, 0.78],
  ];
  const legGeo = createHighResLathe(legProfile, 36);
  const ferruleGeo = new THREE.CylinderGeometry(0.068, 0.066, 0.07, 28);
  for (const [lx, lz] of [[-0.86, -0.42], [0.86, -0.42], [-0.86, 0.42], [0.86, 0.42]]) {
    const leg = new THREE.Mesh(legGeo, MATS.lacqueredWood('mahogany'));
    leg.position.set(lx, 0, lz);
    leg.castShadow = true;
    const ferrule = new THREE.Mesh(ferruleGeo, MATS.gold());
    ferrule.position.set(lx, 0.035, lz);
    group.add(leg, ferrule);
  }

  // 2. Oval table body (2.4 m × 1.3 m × 0.9 m) with stitched leather rail & green felt
  const outerShape = new THREE.Shape();
  outerShape.absellipse(0, 0, 1.20, 0.65, 0, Math.PI * 2, false, 0);
  const apronGeo = new THREE.ExtrudeGeometry(outerShape, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 3, curveSegments: 48 });
  apronGeo.rotateX(Math.PI / 2);
  const apron = new THREE.Mesh(apronGeo, MATS.lacqueredWood('mahogany'));
  apron.position.y = 0.87;
  apron.castShadow = true;
  apron.receiveShadow = true;
  group.add(apron);

  // Stitched padded leather oval rail (outer ring)
  const railShape = new THREE.Shape();
  railShape.absellipse(0, 0, 1.22, 0.67, 0, Math.PI * 2, false, 0);
  const railHole = new THREE.Path();
  railHole.absellipse(0, 0, 1.11, 0.56, 0, Math.PI * 2, true, 0);
  railShape.holes.push(railHole);
  const railGeo = new THREE.ExtrudeGeometry(railShape, { depth: 0.055, bevelEnabled: true, bevelThickness: 0.022, bevelSize: 0.018, bevelSegments: 4, curveSegments: 48 });
  railGeo.rotateX(Math.PI / 2);
  const leatherRail = new THREE.Mesh(railGeo, MATS.leather('#2b1610'));
  leatherRail.position.y = 0.92;
  leatherRail.castShadow = true;
  group.add(leatherRail);

  // Inner oval green felt playing surface (height 0.885 m)
  const feltShape = new THREE.Shape();
  feltShape.absellipse(0, 0, 1.12, 0.57, 0, Math.PI * 2, false, 0);
  const feltGeo = new THREE.ExtrudeGeometry(feltShape, { depth: 0.02, bevelEnabled: false, curveSegments: 48 });
  feltGeo.rotateX(Math.PI / 2);
  const feltMesh = new THREE.Mesh(feltGeo, MATS.felt('#0f6a3b'));
  feltMesh.position.y = 0.895;
  feltMesh.receiveShadow = true;
  group.add(feltMesh);

  // 3. 0.8 m Mahogany Roulette Bowl (radius 0.40 m) on left side of table
  const bowlCenter = new THREE.Vector3(-0.68, 0.90, 0.0);
  const bowlGroup = new THREE.Group();
  bowlGroup.position.copy(bowlCenter);
  group.add(bowlGroup);

  const bowlProfile = [
    [0.02, 0.0], [0.40, 0.0], [0.40, 0.145], [0.375, 0.165],
    [0.345, 0.145], [0.315, 0.095], [0.245, 0.05], [0.02, 0.04],
  ];
  const bowlMesh = new THREE.Mesh(createHighResLathe(bowlProfile, 64), MATS.lacqueredWood('mahogany'));
  bowlMesh.castShadow = true;
  bowlGroup.add(bowlMesh);

  const bowlRimGold = new THREE.Mesh(new THREE.TorusGeometry(0.388, 0.011, 12, 64), MATS.gold());
  bowlRimGold.rotation.x = Math.PI / 2;
  bowlRimGold.position.y = 0.16;
  bowlGroup.add(bowlRimGold);

  // 8 Diamond Deflectors around sloped track
  const deflectorGeo = new THREE.OctahedronGeometry(0.017, 0);
  const deflectors = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const def = new THREE.Mesh(deflectorGeo, MATS.gold());
    def.scale.set(1.5, 0.45, 0.85);
    def.position.set(Math.cos(a) * 0.325, 0.118, Math.sin(a) * 0.325);
    def.rotation.y = -a;
    bowlGroup.add(def);
    deflectors.push({ angle: a, mesh: def });
  }

  // 37-Pocket Spinning Rotor
  const rotor = new THREE.Group();
  rotor.position.y = 0.055;
  bowlGroup.add(rotor);

  const rotorBase = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.248, 0.03, 56), MATS.brushedSteel());
  rotor.add(rotorBase);

  // Number ring plane directly above pockets
  const ringTex = createNumberRingTexture();
  const ringMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
    map: ringTex,
    roughness: 0.45,
    metalness: 0.05,
    transparent: true,
  }), false);
  const numberRing = new THREE.Mesh(new THREE.RingGeometry(0.155, 0.246, 56), ringMat);
  numberRing.rotation.x = -Math.PI / 2;
  numberRing.position.y = 0.018;
  rotor.add(numberRing);

  // 37 Colored Pocket Wells + 37 Radial Metallic Frets
  const count = ROULETTE_WHEEL.length;
  const pocketStep = (Math.PI * 2) / count;
  const fretGeo = createRoundedBoxGeometry(0.058, 0.018, 0.005, 0.0015, 2);
  const pocketMats = {
    green: MATS.glossyPlastic(0x15803d),
    red:   MATS.glossyPlastic(0xb91c1c),
    black: MATS.glossyPlastic(0x0f172a),
  };
  const wellGeo = createRoundedBoxGeometry(0.048, 0.008, 0.020, 0.002, 2);
  for (let i = 0; i < count; i++) {
    const a = i * pocketStep;
    const fretA = a + pocketStep / 2;
    const fret = new THREE.Mesh(fretGeo, MATS.chrome());
    fret.position.set(Math.cos(fretA) * 0.178, 0.022, Math.sin(fretA) * 0.178);
    fret.rotation.y = -fretA;
    rotor.add(fret);

    const col = getRouletteColor(ROULETTE_WHEEL[i]);
    const well = new THREE.Mesh(wellGeo, pocketMats[col]);
    well.position.set(Math.cos(a) * 0.175, 0.016, Math.sin(a) * 0.175);
    well.rotation.y = -a;
    rotor.add(well);
  }

  // Center cone & 4-arm chrome turret
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.145, 0.075, 40), MATS.gold());
  cone.position.y = 0.052;
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.024, 24, 16), MATS.chrome());
  finial.position.y = 0.105;
  rotor.add(cone, finial);

  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.12, 20), MATS.chrome());
    arm.rotation.z = Math.PI / 2;
    arm.rotation.y = (i * Math.PI) / 2;
    arm.position.y = 0.095;
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.011, 20, 16), MATS.chrome());
    knob.position.set(Math.cos((i * Math.PI) / 2) * 0.06, 0.095, Math.sin((i * Math.PI) / 2) * 0.06);
    rotor.add(arm, knob);
  }

  // Ivory Ball
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(0.0155, 28, 22),
    MATS.ceramic(0xfefce8)
  );
  ball.position.set(0.35, 0.14, 0);
  bowlGroup.add(ball);

  // 4. Full Clickable Felt Betting Grid (0–36 + Outside Bets)
  const feltSpots = [];
  const addSpot = (id, enLabel, zhLabel, x, z, w, d, bgHex) => {
    const tex = createSpotLabelTexture(enLabel, zhLabel, bgHex);
    const mat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
      map: tex,
      roughness: CONFIG.RENDER.ROUGHNESS.felt,
      metalness: 0.0,
      emissive: new THREE.Color(0x000000),
      emissiveIntensity: 0,
    }), false);
    const mesh = new THREE.Mesh(createRoundedBoxGeometry(w, 0.007, d, 0.0025, 2), mat);
    mesh.position.set(x, 0.902, z);
    group.add(mesh);
    feltSpots.push({ id, enLabel, zhLabel, mesh, mat, x, z, w, d });
  };

  // Zero spot
  addSpot('num:0', '0', '0', -0.14, -0.06, 0.085, 0.275, '#15803d');

  // 1–36 grid (12 columns × 3 rows)
  const startX = -0.055;
  const colW = 0.080;
  const rowD = 0.088;
  for (let col = 0; col < 12; col++) {
    for (let row = 0; row < 3; row++) {
      // Top row (row 0) = 3, 6, 9...; middle (row 1) = 2, 5, 8...; bottom (row 2) = 1, 4, 7...
      const num = col * 3 + (3 - row);
      const isRed = getRouletteColor(num) === 'red';
      const sx = startX + col * (colW + 0.004);
      const sz = -0.152 + row * (rowD + 0.004);
      addSpot(`num:${num}`, String(num), String(num), sx, sz, colW, rowD, isRed ? '#b91c1c' : '#111827');
    }
  }

  // 3 Column 2:1 spots on right end of grid
  const colEndX = startX + 12 * (colW + 0.004) + 0.006;
  addSpot('col3', '2:1', '列3', colEndX, -0.152, 0.078, rowD, '#14532d');
  addSpot('col2', '2:1', '列2', colEndX, -0.060, 0.078, rowD, '#14532d');
  addSpot('col1', '2:1', '列1', colEndX,  0.032, 0.078, rowD, '#14532d');

  // 3 Dozens row
  const dozW = colW * 4 + 0.010;
  addSpot('dozen1', '1st 12', '1-12',  startX + dozW * 0.5 - colW * 0.5,       0.145, dozW, 0.084, '#14532d');
  addSpot('dozen2', '2nd 12', '13-24', startX + dozW * 1.5 - colW * 0.5 + 0.006, 0.145, dozW, 0.084, '#14532d');
  addSpot('dozen3', '3rd 12', '25-36', startX + dozW * 2.5 - colW * 0.5 + 0.012, 0.145, dozW, 0.084, '#14532d');

  // Even-money outside bets row
  const outW = colW * 2 + 0.002;
  const outs = [
    ['low',   '1-18',  '小', '#14532d'],
    ['even',  'EVEN',  '双', '#14532d'],
    ['red',   'RED',   '红', '#b91c1c'],
    ['black', 'BLACK', '黑', '#111827'],
    ['odd',   'ODD',   '单', '#14532d'],
    ['high',  '19-36', '大', '#14532d'],
  ];
  outs.forEach(([id, en, zh, bg], i) => {
    addSpot(id, en, zh, startX + i * (outW + 0.006) + colW * 0.5, 0.245, outW, 0.084, bg);
  });

  // 5. Physical Chip Rack beside player (front-right edge)
  const chipRackGroup = new THREE.Group();
  chipRackGroup.position.set(0.72, 0.905, 0.44);
  const rackTray = new THREE.Mesh(createRoundedBoxGeometry(0.46, 0.025, 0.12, 0.008, 2), MATS.lacqueredWood('walnut'));
  chipRackGroup.add(rackTray);
  const rackChipGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.007, 28);
  const rackColors = [0xdc2626, 0x2563eb, 0x16a34a, 0xfacc15, 0x9333ea];
  rackColors.forEach((hex, colIdx) => {
    const cm = MATS.glossyPlastic(hex);
    for (let h = 0; h < 6; h++) {
      const ch = new THREE.Mesh(rackChipGeo, cm);
      ch.position.set(-0.16 + colIdx * 0.08, 0.016 + h * 0.0075, 0);
      chipRackGroup.add(ch);
    }
  });
  group.add(chipRackGroup);

  // 6. Clear Glass Dolly Marker
  const dollyProfile = [
    [0.024, 0.0], [0.022, 0.012], [0.011, 0.032], [0.014, 0.058], [0.018, 0.072], [0.004, 0.082],
  ];
  const dolly = new THREE.Mesh(createHighResLathe(dollyProfile, 36), MATS.glass());
  dolly.position.set(-0.24, 0.902, -0.30);
  group.add(dolly);

  // 7. Smooth Dealer NPC at wheel end (standing at x = -1.46, facing +X)
  const dealer = new THREE.Group();
  dealer.position.set(-1.46, 0, 0);
  dealer.rotation.y = Math.PI / 2;

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.21, 0.56, 32), MATS.fabric(0x111827));
  torso.position.y = 1.12;
  const shirt = new THREE.Mesh(createRoundedBoxGeometry(0.18, 0.36, 0.06, 0.02, 4), MATS.fabric(0xf8fafc));
  shirt.position.set(0, 1.16, 0.16);
  const bowtie = new THREE.Mesh(createRoundedBoxGeometry(0.10, 0.045, 0.03, 0.012, 3), MATS.glossyPlastic(0xdc2626));
  bowtie.position.set(0, 1.34, 0.19);
  const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.14, 0.84, 32), MATS.fabric(0x0f172a));
  legs.position.y = 0.42;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 32, 24), MATS.fabric(0xfde68a));
  head.position.y = 1.54;
  const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.165, 0.04, 32), MATS.glossyPlastic(0x15803d));
  visor.position.set(0, 1.62, 0.04);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(-0.22, 1.32, 0.05);
  const rArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.38, 10, 22), MATS.fabric(0x111827));
  rArm.position.set(0, -0.20, 0.12);
  rArm.rotation.x = -0.6;
  const rHand = new THREE.Mesh(new THREE.SphereGeometry(0.052, 22, 18), MATS.fabric(0xfde68a));
  rHand.position.set(0, -0.38, 0.26);
  rightArmPivot.add(rArm, rHand);

  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(0.22, 1.32, 0.05);
  const lArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.38, 10, 22), MATS.fabric(0x111827));
  lArm.position.set(0, -0.20, 0.12);
  lArm.rotation.x = -0.6;
  const lHand = new THREE.Mesh(new THREE.SphereGeometry(0.052, 22, 18), MATS.fabric(0xfde68a));
  lHand.position.set(0, -0.38, 0.26);

  // Brass-tipped croupier rake attached to left hand
  const rakeGroup = new THREE.Group();
  rakeGroup.position.set(0, -0.38, 0.26);
  const rakeStick = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.010, 0.95, 20), MATS.lacqueredWood('walnut'));
  rakeStick.rotation.x = Math.PI / 2;
  rakeStick.position.z = 0.46;
  const rakeHead = new THREE.Mesh(createRoundedBoxGeometry(0.20, 0.032, 0.018, 0.006, 3), MATS.gold());
  rakeHead.position.z = 0.94;
  rakeGroup.add(rakeStick, rakeHead);
  rakeGroup.visible = false;
  leftArmPivot.add(lArm, lHand, rakeGroup);

  dealer.add(legs, torso, shirt, bowtie, head, visor, rightArmPivot, leftArmPivot);
  group.add(dealer);

  // Dynamic container for placed 3D chip stacks on felt
  const chipLayer = new THREE.Group();
  group.add(chipLayer);

  return {
    group,
    bowlCenter,
    bowlGroup,
    rotor,
    ball,
    deflectors,
    feltSpots,
    dolly,
    dollyRestPos: new THREE.Vector3(-0.24, 0.902, -0.30),
    chipRackPos: new THREE.Vector3(0.72, 0.92, 0.44),
    chipLayer,
    dealer: { root: dealer, rightArmPivot, leftArmPivot, rakeGroup, head },
  };
}
