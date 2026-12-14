import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { CONFIG } from './config.js';
import { i18n } from './i18n.js';
import { MATS, FONT_STACK, createRoundedBoxGeometry, createHighResLathe, drawLuxuryPlaque } from './materials.js';
import { StylizedCharacter } from './characters.js';
import { createItemModel, updateItemModel } from './item_models.js';

const LOBBY_SIGN_MAP = {
  'ITEM TRAILER': 'signs.itemTrailer',
  'SHARK PHONE': 'signs.sharkPhone',
  'BODY SHREDDER': 'signs.bodyShredder',
  'SECOND-HAND SHOP': 'signs.wardrobe',
  'OBSTACLE COURSE': 'signs.obstacle',
};

function makeSignTexture(textOrFn, bg = '#141722', fg = '#d4af37', subOrFn = '') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;

  const draw = () => {
    const rawText = typeof textOrFn === 'function' ? textOrFn() : textOrFn;
    const key = typeof textOrFn === 'string' ? LOBBY_SIGN_MAP[String(rawText).toUpperCase()] : null;
    const mainLabel = key ? i18n.t(key) : rawText;
    const subLabel = typeof subOrFn === 'function' ? subOrFn() : subOrFn;
    drawLuxuryPlaque(ctx, c.width, c.height, mainLabel, subLabel, {
      bgTop: bg,
      bgBottom: '#080a10',
      accent: fg,
      subColor: '#e2e8f0',
    });
    tex.needsUpdate = true;
  };
  i18n.registerCanvasSign(draw);
  return tex;
}

function makeHazardTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#111827';
  for (let i = -256; i < 512; i += 48) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 24, 0);
    ctx.lineTo(i - 232, 256);
    ctx.lineTo(i - 256, 256);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCheckerTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const sz = 32;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? '#fef3c7' : '#334155';
      ctx.fillRect(x * sz, y * sz, sz, sz);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class LobbyScene {
  constructor({ scene, physics, interact, state, sound, player, ui, particles, getNet }) {
    this.getNet = getNet;
    this.scene = scene;
    this.physics = physics;
    this.interact = interact;
    this.state = state;
    this.sound = sound;
    this.player = player;
    this.ui = ui;
    this.particles = particles;

    this.root = new THREE.Group();
    this.scene.add(this.root);

    this.animTime = 0;
    this.shelfMeshes = [];
    this.droppedBoxItems = [];
    this.plushies = [];
    this.steamPuffs = [];
    this.inHotTub = false;
    this.hoopCooldown = 0;

    this.buildEnvironment();
    this.buildNeighborhoodDressing();
    this.buildCardboardBox();
    this.buildSharkStatueAndPhone();
    this.buildBodyShredder();
    this.buildItemTrailer();
    this.buildClothingShop();
    this.buildLimo();
    this.buildHotTub();
    this.buildBasketballCourt();
    this.buildBatAndRagdoll();
    this.buildBoardGameTable();
    this.buildObstacleCourse();
    this.buildPlushies();

    this.wirePlayerActions();
    this.state.on('shopChanged', () => this.rebuildShopShelves());
  }

  addBoxMesh(w, h, d, color, x, y, z, collide = true, rotY = 0, matOverride = null, radius = 0.06) {
    const mesh = new THREE.Mesh(
      createRoundedBoxGeometry(w, h, d, radius, 4),
      matOverride || MATS.painted(color)
    );
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.root.add(mesh);
    if (collide) this.physics.addStaticBox(x, y, z, w, h, d, rotY);
    return mesh;
  }

  buildRealisticTree(tx, tz, scale = 1.0, seed = 1) {
    const tree = new THREE.Group();
    tree.position.set(tx, 0, tz);
    const barkMat = MATS.bark();
    const leafPalette = [
      MATS.foliage(0x2d4f2e),
      MATS.foliage(0x3a6337),
      MATS.foliage(0x243f26),
      MATS.foliage(0x4a7340),
    ];

    // Flared organic trunk with root buttresses
    const trunkGeo = createHighResLathe([
      [0.44 * scale, 0.0], [0.33 * scale, 0.35 * scale], [0.25 * scale, 1.05 * scale],
      [0.21 * scale, 2.0 * scale], [0.16 * scale, 2.85 * scale], [0.09 * scale, 3.35 * scale],
    ], 24);
    const trunk = new THREE.Mesh(trunkGeo, barkMat);
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    tree.add(trunk);

    // 4 angled primary boughs radiating from upper trunk
    const boughGeo = new THREE.CylinderGeometry(0.045 * scale, 0.11 * scale, 1.45 * scale, 12);
    for (let b = 0; b < 4; b++) {
      const ang = (b / 4) * Math.PI * 2 + seed * 0.7;
      const bough = new THREE.Mesh(boughGeo, barkMat);
      bough.position.set(Math.cos(ang) * 0.48 * scale, 2.75 * scale, Math.sin(ang) * 0.48 * scale);
      bough.rotation.z = -Math.cos(ang) * 0.68;
      bough.rotation.x = Math.sin(ang) * 0.68;
      bough.castShadow = true;
      tree.add(bough);
    }

    // 9 organic overlapping flattened foliage bough clusters (natural Mediterranean oak silhouette)
    const clusterOffsets = [
      [0.0, 3.95, 0.0, 1.32, 0.76, 1.24],
      [0.95, 3.35, 0.55, 1.04, 0.66, 0.96],
      [-0.92, 3.42, 0.48, 0.98, 0.64, 1.02],
      [0.32, 3.48, -0.96, 1.08, 0.68, 0.94],
      [-0.55, 3.28, -0.82, 0.92, 0.62, 0.92],
      [0.72, 4.18, -0.35, 0.86, 0.58, 0.84],
      [-0.68, 4.12, 0.28, 0.88, 0.60, 0.86],
      [0.18, 4.45, 0.42, 0.78, 0.52, 0.78],
      [-0.12, 3.12, 0.88, 0.85, 0.56, 0.82],
    ];
    const unitFoliageGeo = new THREE.IcosahedronGeometry(1.0, 2);
    clusterOffsets.forEach(([ox, oy, oz, sx, sy, sz], idx) => {
      const c = new THREE.Mesh(unitFoliageGeo, leafPalette[(idx + seed) % leafPalette.length]);
      c.position.set(ox * scale, oy * scale, oz * scale);
      c.scale.set(sx * scale, sy * scale, sz * scale);
      c.rotation.set(idx * 0.4, seed + idx * 0.9, idx * 0.2);
      c.castShadow = true;
      c.receiveShadow = true;
      tree.add(c);
    });
    return tree;
  }

  buildNeighborhoodDressing() {
    // Travertine & veined marble central estate promenade with recessed bronze border curbs
    const plaza = new THREE.Mesh(
      createRoundedBoxGeometry(5.6, 0.06, 16.8, 0.025, 4),
      MATS.marble('#dfd8cc', '#9c9284')
    );
    plaza.position.set(0, 0.03, 2.5);
    plaza.receiveShadow = true;
    this.root.add(plaza);

    const bronzeBorderMat = MATS.bronze(0x52402d);
    for (const bx of [-2.82, 2.82]) {
      const border = new THREE.Mesh(createRoundedBoxGeometry(0.10, 0.08, 16.9, 0.02, 3), bronzeBorderMat);
      border.position.set(bx, 0.04, 2.5);
      border.receiveShadow = true;
      this.root.add(border);
    }

    // Ornate Victorian/Parisian cast-iron street lamps (clear of Body Shredder sign!)
    const lampCoords = [[-3.5, 8.5], [3.5, 8.5], [-3.5, 1.5], [6.2, 2.2], [-9.5, -2.5], [9.5, -2.5]];
    const lampPostGeo = createHighResLathe([
      [0.30, 0.0], [0.28, 0.16], [0.20, 0.30], [0.13, 0.52],
      [0.085, 1.25], [0.068, 3.30], [0.15, 3.46], [0.10, 3.55],
    ], 28);
    const bulbGeo = new THREE.SphereGeometry(0.14, 20, 16);
    const globeGeo = new THREE.SphereGeometry(0.24, 24, 18);
    const capGeo = createHighResLathe([
      [0.32, 0.0], [0.24, 0.08], [0.11, 0.22], [0.035, 0.32], [0.004, 0.36],
    ], 28);
    const bulbMat = MATS.neon(0xffe7b3, 1.65);
    const castIronMat = MATS.satinMetal(0x1f242c);
    for (const [lx, lz] of lampCoords) {
      const lamp = new THREE.Group();
      lamp.position.set(lx, 0, lz);
      const pole = new THREE.Mesh(lampPostGeo, castIronMat);
      pole.castShadow = true;
      const bulb = new THREE.Mesh(bulbGeo, bulbMat);
      bulb.position.y = 3.76;
      const globe = new THREE.Mesh(globeGeo, MATS.glass());
      globe.position.y = 3.76;
      const cap = new THREE.Mesh(capGeo, bronzeBorderMat);
      cap.position.y = 3.96;
      lamp.add(pole, bulb, globe, cap);
      this.root.add(lamp);
    }

    // Natural multi-bough Mediterranean estate trees
    const treeCoords = [[-19, 13], [-18, -11], [19, 12], [18, -12], [-15, 15], [14, 15]];
    treeCoords.forEach(([tx, tz], idx) => {
      const tree = this.buildRealisticTree(tx, tz, 0.92 + (idx % 3) * 0.10, idx + 1);
      this.root.add(tree);
    });

    this.vendorChar = new StylizedCharacter({ npcRole: 'goatee_vendor', outfitColor: 0x1e3a2f, skinColor: 0xdcb092 });
    this.vendorChar.root.position.set(-10.2, 0, -4.6);
    this.vendorChar.root.rotation.y = 0.55;
    this.root.add(this.vendorChar.root);
  }

  buildEnvironment() {
    // Distant scenic rolling Mediterranean hillside ring around perimeter (eliminates flat horizon cutoff)
    const hillMat = MATS.foliage(0x46584b);
    for (let h = 0; h < 18; h++) {
      const ang = (h / 18) * Math.PI * 2;
      const dist = 54 + (h % 3) * 6;
      const hill = new THREE.Mesh(new THREE.SphereGeometry(14 + (h % 4) * 3, 20, 14), hillMat);
      hill.scale.set(1.8, 0.42 + (h % 3) * 0.14, 1.2);
      hill.position.set(Math.cos(ang) * dist, -2.0, Math.sin(ang) * dist);
      this.root.add(hill);
    }

    // Lush textured PBR grass yard
    const grass = new THREE.Mesh(
      new THREE.PlaneGeometry(110, 110, 8, 8),
      MATS.grass()
    );
    grass.rotation.x = -Math.PI / 2;
    grass.receiveShadow = true;
    this.root.add(grass);

    // Granular PBR asphalt street + rounded concrete curbs
    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(110, 9),
      MATS.asphalt()
    );
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0.02, -16);
    road.receiveShadow = true;
    this.root.add(road);

    const curbMat = MATS.concrete(0xcbd5e1);
    const curbGeo = createRoundedBoxGeometry(110, 0.14, 0.32, 0.05, 4);
    for (const cz of [-11.45, -20.55]) {
      const curb = new THREE.Mesh(curbGeo, curbMat);
      curb.position.set(0, 0.07, cz);
      curb.receiveShadow = true;
      this.root.add(curb);
    }

    // Bevelled yellow road dashes
    const dashGeo = createRoundedBoxGeometry(2.8, 0.02, 0.30, 0.01, 2);
    const dashMat = MATS.painted(0xfacc15);
    for (let x = -40; x <= 40; x += 6) {
      const dash = new THREE.Mesh(dashGeo, dashMat);
      dash.position.set(x, 0.026, -16);
      this.root.add(dash);
    }

    // Concrete sidewalk path with subtle bevel
    const walk = new THREE.Mesh(
      createRoundedBoxGeometry(4.2, 0.05, 24, 0.02, 3),
      MATS.concrete(0xd6d3d1)
    );
    walk.position.set(0, 0.025, 0);
    walk.receiveShadow = true;
    this.root.add(walk);

    // Luxury estate stone-plinth & wrought-iron perimeter fence with limestone pillars
    const stoneMat = MATS.concrete(0xd8d0c4);
    const stoneCapMat = MATS.marble('#e6dfd4', '#a89f92');
    const ironMat = MATS.satinMetal(0x1b1f26);
    const pillarGeo = createRoundedBoxGeometry(0.46, 2.02, 0.46, 0.04, 4);
    const pillarCapGeo = createRoundedBoxGeometry(0.56, 0.12, 0.56, 0.03, 4);
    const finialGeo = new THREE.SphereGeometry(0.10, 18, 14);
    const balusterGeo = new THREE.CylinderGeometry(0.022, 0.022, 1.32, 10);
    const buildFenceRun = (x0, z0, x1, z1, collideCenter, collideSize) => {
      const len = Math.hypot(x1 - x0, z1 - z0);
      const angle = Math.atan2(x1 - x0, z1 - z0);
      const railGroup = new THREE.Group();
      railGroup.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2);
      railGroup.rotation.y = angle;
      // Low limestone wall plinth
      const plinth = new THREE.Mesh(createRoundedBoxGeometry(0.34, 0.54, len, 0.04, 3), stoneMat);
      plinth.position.y = 0.27;
      plinth.castShadow = true;
      plinth.receiveShadow = true;
      railGroup.add(plinth);
      // Wrought-iron top & bottom rails
      for (const ry of [0.68, 1.72]) {
        const rail = new THREE.Mesh(createRoundedBoxGeometry(0.08, 0.07, len, 0.02, 3), ironMat);
        rail.position.y = ry;
        rail.castShadow = true;
        railGroup.add(rail);
      }
      // Stone pillars every ~4.6m + iron pickets between
      const pillarSteps = Math.max(4, Math.round(len / 4.6));
      for (let i = 0; i <= pillarSteps; i++) {
        const zOff = -len / 2 + (i / pillarSteps) * len;
        const post = new THREE.Mesh(pillarGeo, stoneMat);
        post.position.set(0, 1.01, zOff);
        post.castShadow = true;
        const cap = new THREE.Mesh(pillarCapGeo, stoneCapMat);
        cap.position.set(0, 2.06, zOff);
        const fin = new THREE.Mesh(finialGeo, MATS.bronze(0x6b5134));
        fin.position.set(0, 2.20, zOff);
        railGroup.add(post, cap, fin);
      }
      const picketCount = Math.floor(len / 0.55);
      for (let p = 0; p <= picketCount; p++) {
        const zOff = -len / 2 + (p / picketCount) * len;
        const bar = new THREE.Mesh(balusterGeo, ironMat);
        bar.position.set(0, 1.20, zOff);
        railGroup.add(bar);
      }
      this.root.add(railGroup);
      this.physics.addStaticBox(collideCenter[0], 0.9, collideCenter[1], collideSize[0], 1.8, collideSize[1]);
    };
    buildFenceRun(-29, 24, 29, 24, [0, 24], [60, 0.4]);
    buildFenceRun(-29, -22, -29, 24, [-29, 1], [0.4, 46]);
    buildFenceRun(29, -22, 29, 24, [29, 1], [0.4, 46]);

    // Natural perimeter estate oak trees
    const treePositions = [[-25, 12], [22, 17], [-24, -8], [23, -10], [18, 20], [-25, 22]];
    treePositions.forEach(([tx, tz], idx) => {
      const tree = this.buildRealisticTree(tx, tz, 1.18 + (idx % 2) * 0.14, idx + 11);
      this.root.add(tree);
      this.physics.addStaticBox(tx, 1.3, tz, 0.9, 2.6, 0.9);
    });

    // Refined Mediterranean / Riviera Luxury Villas across the avenue (warm limestone, ivory, ochre, terracotta & slate roofs)
    const houseColors = [0xe8dfd1, 0xd8ccb8, 0xe5d3be];
    const roofColors = [0x6e3528, 0x2f3540, 0x7c3e26];
    const shutterColors = [0x2c4239, 0x263447, 0x4b2b24];
    [-18, 0, 18].forEach((hx, i) => {
      const hGroup = new THREE.Group();
      hGroup.position.set(hx, 0, -26);
      const stonePlinth = new THREE.Mesh(createRoundedBoxGeometry(8.8, 0.62, 6.8, 0.06, 4), MATS.concrete(0xa8a094));
      stonePlinth.position.y = 0.31;
      stonePlinth.receiveShadow = true;
      const walls = new THREE.Mesh(createRoundedBoxGeometry(8.4, 5.2, 6.2, 0.10, 4), MATS.stucco(houseColors[i]));
      walls.position.y = 3.22;
      walls.castShadow = true;
      walls.receiveShadow = true;
      // Stone cornice belt between floors & under eaves
      const cornice1 = new THREE.Mesh(createRoundedBoxGeometry(8.62, 0.18, 6.42, 0.04, 3), MATS.concrete(0xd8d0c4));
      cornice1.position.y = 3.25;
      const cornice2 = new THREE.Mesh(createRoundedBoxGeometry(8.76, 0.24, 6.56, 0.04, 3), MATS.concrete(0xd8d0c4));
      cornice2.position.y = 5.82;
      // Pitched Mediterranean hip/gable roof
      const roofShape = new THREE.Shape();
      roofShape.moveTo(-4.75, 0);
      roofShape.lineTo(0, 2.35);
      roofShape.lineTo(4.75, 0);
      roofShape.closePath();
      const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
        depth: 6.9, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 4,
      });
      roofGeo.center();
      const roof = new THREE.Mesh(roofGeo, MATS.painted(roofColors[i]));
      roof.position.set(0, 7.05, 0);
      roof.castShadow = true;
      // Brick chimney with stone cap
      const chimney = new THREE.Mesh(createRoundedBoxGeometry(0.92, 2.1, 0.92, 0.05, 4), MATS.stucco(0x7c4332));
      chimney.position.set(2.4, 7.25, -1.2);
      // Classical entry portico with twin columns & mahogany paneled door
      const door = new THREE.Mesh(createRoundedBoxGeometry(1.42, 2.52, 0.16, 0.05, 4), MATS.lacqueredWood('mahogany'));
      door.position.set(0, 1.88, 3.12);
      const porticoRoof = new THREE.Mesh(createRoundedBoxGeometry(2.6, 0.22, 1.25, 0.05, 3), MATS.concrete(0xd8d0c4));
      porticoRoof.position.set(0, 3.35, 3.65);
      for (const px of [-1.05, 1.05]) {
        const pCol = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 2.72, 20), MATS.marble('#eae4da', '#b8afa2'));
        pCol.position.set(px, 1.98, 4.10);
        pCol.castShadow = true;
        hGroup.add(pCol);
      }
      // Two tiers of shuttered architectural windows with warm interior glow
      const winFrameMat = MATS.stucco(0xf5f0e6);
      const shutterMat = MATS.painted(shutterColors[i]);
      const winGlassMat = MATS.neon(0xffdfa3, 0.78);
      for (const wy of [2.1, 4.55]) {
        for (const wx of [-2.65, 2.65]) {
          const wf = new THREE.Mesh(createRoundedBoxGeometry(1.36, 1.48, 0.14, 0.04, 3), winFrameMat);
          wf.position.set(wx, wy, 3.12);
          const wg = new THREE.Mesh(createRoundedBoxGeometry(1.12, 1.24, 0.06, 0.02, 2), winGlassMat);
          wg.position.set(wx, wy, 3.18);
          const shL = new THREE.Mesh(createRoundedBoxGeometry(0.36, 1.42, 0.06, 0.02, 2), shutterMat);
          shL.position.set(wx - 0.88, wy, 3.16);
          const shR = shL.clone();
          shR.position.x = wx + 0.88;
          hGroup.add(wf, wg, shL, shR);
        }
      }
      hGroup.add(stonePlinth, walls, cornice1, cornice2, roof, chimney, door, porticoRoof);
      this.root.add(hGroup);
      this.physics.addStaticBox(hx, 2.5, -26, 8.4, 5.2, 6.2);
    });
  }

  buildCardboardBox() {
    const boxGroup = new THREE.Group();
    boxGroup.position.set(0, 0, 10);
    const mat = MATS.cardboard();

    const wallGeo = createRoundedBoxGeometry(1.5, 1.2, 0.09, 0.025, 4);
    const front = new THREE.Mesh(wallGeo, mat); front.position.set(0, 0.6, -0.75); front.castShadow = true;
    const back  = new THREE.Mesh(wallGeo, mat); back.position.set(0, 0.6, 0.75); back.castShadow = true;
    const sideGeo = createRoundedBoxGeometry(0.09, 1.2, 1.5, 0.025, 4);
    const left  = new THREE.Mesh(sideGeo, mat); left.position.set(-0.75, 0.6, 0); left.castShadow = true;
    const right = new THREE.Mesh(sideGeo, mat); right.position.set(0.75, 0.6, 0); right.castShadow = true;

    // Flaps splayed outward with soft bevelled cardboard edges
    const flapGeo = createRoundedBoxGeometry(1.5, 0.06, 0.45, 0.02, 4);
    const flapF = new THREE.Mesh(flapGeo, mat); flapF.position.set(0, 1.28, -0.92); flapF.rotation.x = 0.55;
    const flapB = new THREE.Mesh(flapGeo, mat); flapB.position.set(0, 1.28, 0.92);  flapB.rotation.x = -0.55;
    const flapSGeo = createRoundedBoxGeometry(0.42, 0.06, 1.48, 0.02, 4);
    const flapL = new THREE.Mesh(flapSGeo, mat); flapL.position.set(-0.92, 1.26, 0); flapL.rotation.z = 0.52;
    const flapR = new THREE.Mesh(flapSGeo, mat); flapR.position.set(0.92, 1.26, 0);  flapR.rotation.z = -0.52;

    boxGroup.add(front, back, left, right, flapF, flapB, flapL, flapR);
    this.root.add(boxGroup);
    this.cardboardBox = boxGroup;

    this.interact.register(boxGroup, {
      label: () => (this.state.data.inCardboardBox ? i18n.pick('[E] Climb Out of Cardboard Box', '[E] 爬出纸箱') : i18n.pick('[E] Hop Back Into Box', '[E] 钻回纸箱')),
      onInteract: () => {
        if (this.state.data.inCardboardBox) {
          this.state.exitCardboardBox();
          this.player.teleport(0, 0.5, 8.2);
          this.sound.playCardboardOut();
          this.ui.toast(i18n.pick('Climbed out of the cardboard box! Answer the Shark Phone to get your quota.', '爬出了纸箱！去接听鲨鱼雕像上的电话获取今日指标。'));
        } else {
          this.state.data.inCardboardBox = true;
          this.state.emit('stateChanged', this.state.data);
          this.sound.playCardboardOut();
        }
      },
    });
  }

  buildSharkStatueAndPhone() {
    const group = new THREE.Group();
    group.position.set(0, 0, 1);

    // Tiered Nero Marquina & Carrara marble circular fountain monument
    const basinGeo = createHighResLathe([
      [2.12, 0.0], [2.10, 0.16], [1.96, 0.24], [1.94, 0.62],
      [2.02, 0.68], [1.92, 0.72], [1.74, 0.68], [1.68, 0.42], [0.01, 0.42],
    ], 48);
    const basin = new THREE.Mesh(basinGeo, MATS.marble('#222630', '#94a3b8'));
    basin.castShadow = true;
    basin.receiveShadow = true;
    group.add(basin);

    const fountainWater = new THREE.Mesh(
      new THREE.CylinderGeometry(1.76, 1.76, 0.04, 44),
      MATS.water(0x1f6f8b)
    );
    fountainWater.position.y = 0.56;
    group.add(fountainWater);

    const pedGeo = createHighResLathe([
      [1.22, 0.42], [1.14, 0.68], [0.98, 0.92], [1.06, 1.06], [0.98, 1.16], [0.01, 1.16],
    ], 44);
    const ped = new THREE.Mesh(pedGeo, MATS.marble('#e2ddd4', '#8b8378'));
    ped.castShadow = true;
    ped.receiveShadow = true;
    group.add(ped);

    const pedGold1 = new THREE.Mesh(new THREE.TorusGeometry(1.98, 0.032, 16, 56), MATS.gold());
    pedGold1.rotation.x = Math.PI / 2;
    pedGold1.position.y = 0.68;
    const pedGold2 = new THREE.Mesh(new THREE.TorusGeometry(1.03, 0.034, 16, 48), MATS.gold());
    pedGold2.rotation.x = Math.PI / 2;
    pedGold2.position.y = 1.08;
    group.add(pedGold1, pedGold2);

    // Sculpted museum-grade burnished bronze breaching Shark sculpture (anatomical hydro-profile)
    const bronzeSharkMat = MATS.bronze(0x6b5336);
    const darkBronzeMat = MATS.bronze(0x3e2f1f);
    const sharkBodyGeo = createHighResLathe([
      [0.01, 0.0], [0.64, 0.08], [0.76, 0.52], [0.80, 1.15],
      [0.74, 1.78], [0.58, 2.38], [0.36, 2.86], [0.14, 3.16], [0.004, 3.24],
    ], 48);
    const sharkBody = new THREE.Mesh(sharkBodyGeo, bronzeSharkMat);
    sharkBody.position.set(0, 0.96, -0.06);
    sharkBody.rotation.x = 0.22;
    sharkBody.scale.set(0.84, 1.0, 1.12);
    sharkBody.castShadow = true;
    group.add(sharkBody);

    // Swept sculpted dorsal fin + hydrodynamic pectoral fins using ExtrudeGeometry
    const finShape = new THREE.Shape();
    finShape.moveTo(0, 0);
    finShape.quadraticCurveTo(0.36, 0.62, 0.04, 1.24);
    finShape.quadraticCurveTo(-0.28, 0.68, -0.48, 0);
    finShape.closePath();
    const finGeo = new THREE.ExtrudeGeometry(finShape, {
      depth: 0.08, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 4, curveSegments: 18,
    });
    finGeo.center();
    const dorsalFin = new THREE.Mesh(finGeo, darkBronzeMat);
    dorsalFin.rotation.y = Math.PI / 2;
    dorsalFin.position.set(0, 2.68, -0.82);
    dorsalFin.rotation.x = -0.38;
    dorsalFin.castShadow = true;
    group.add(dorsalFin);

    for (const sx of [-1, 1]) {
      const pec = new THREE.Mesh(finGeo, bronzeSharkMat);
      pec.scale.set(0.76, 0.72, 0.80);
      pec.position.set(sx * 0.84, 1.88, 0.14);
      pec.rotation.set(0.20, sx * 0.44, -sx * 1.16);
      pec.castShadow = true;
      group.add(pec);
    }

    // Subtle anatomical gill slits, obsidian eyes, and sculpted bronze jaw
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.062, 20, 16), MATS.carPaint(0x090b10));
      eye.position.set(sx * 0.36, 2.34, 0.56);
      sharkBody.add(eye);
      for (let g = 0; g < 3; g++) {
        const gill = new THREE.Mesh(createRoundedBoxGeometry(0.018, 0.24, 0.04, 0.006, 2), darkBronzeMat);
        gill.position.set(sx * 0.72, 1.62 + g * 0.14, 0.12 - g * 0.08);
        gill.rotation.z = sx * 0.12;
        sharkBody.add(gill);
      }
    }
    const mouthCavity = new THREE.Mesh(new THREE.SphereGeometry(0.32, 24, 18), darkBronzeMat);
    mouthCavity.scale.set(1.12, 0.32, 0.48);
    mouthCavity.position.set(0, 2.02, 0.64);
    sharkBody.add(mouthCavity);
    const toothGeo = new THREE.ConeGeometry(0.036, 0.10, 14);
    const toothMat = MATS.gold();
    for (let i = -3; i <= 3; i++) {
      const t = new THREE.Mesh(toothGeo, toothMat);
      t.rotation.x = Math.PI;
      t.position.set(i * 0.085, 2.08, 0.78 - Math.abs(i) * 0.032);
      sharkBody.add(t);
    }

    // Classic crimson enamel & brushed brass payphone mounted on fountain plinth front
    const phoneStand = new THREE.Mesh(createRoundedBoxGeometry(0.22, 1.12, 0.22, 0.04, 4), MATS.satinMetal(0x1f242c));
    phoneStand.position.set(0, 0.56, 1.72);
    const phoneBox = new THREE.Mesh(
      createRoundedBoxGeometry(0.54, 0.78, 0.32, 0.05, 5),
      MATS.carPaint(0x991b1b)
    );
    phoneBox.position.set(0, 1.32, 1.72);
    phoneBox.castShadow = true;
    const faceplate = new THREE.Mesh(
      createRoundedBoxGeometry(0.40, 0.58, 0.05, 0.02, 4),
      MATS.brushedSteel()
    );
    faceplate.position.set(0, 1.32, 1.87);
    const handsetBar = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.32, 12, 24), MATS.carPaint(0x111318));
    handsetBar.position.set(-0.18, 1.34, 1.88);
    const earCupTop = new THREE.Mesh(new THREE.SphereGeometry(0.064, 20, 16), MATS.carPaint(0x111318));
    earCupTop.position.set(-0.18, 1.52, 1.89);
    const earCupBot = earCupTop.clone();
    earCupBot.position.y = 1.16;
    group.add(phoneStand, phoneBox, faceplate, handsetBar, earCupTop, earCupBot);

    this.phoneLight = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 24, 18),
      MATS.neon(0xfde047, 1.7)
    );
    this.phoneLight.position.set(0, 1.80, 1.72);
    const beaconRim = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.06, 28), MATS.gold());
    beaconRim.position.set(0, 1.73, 1.72);
    group.add(this.phoneLight, beaconRim);

    // Floating Art-Deco bronze-framed plaque above monument
    const signFrame = new THREE.Mesh(
      createRoundedBoxGeometry(3.34, 1.24, 0.12, 0.04, 4),
      MATS.bronze(0x52402d)
    );
    signFrame.position.set(0, 4.72, -0.05);
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 1.1),
      new THREE.MeshBasicMaterial({ map: makeSignTexture(() => i18n.pick('LOAN SHARK', '高利贷鲨鱼'), '#121622', '#e5c158', () => i18n.pick('ANSWER PHONE', '接听电话')), side: THREE.DoubleSide })
    );
    sign.position.set(0, 4.72, 0.03);
    group.add(signFrame, sign);

    this.root.add(group);
    this.physics.addStaticBox(0, 1.5, 1, 2.4, 3.0, 2.4);

    this.interact.register(group, {
      label: () => (this.state.data.phoneAnswered ? i18n.pick('[E] Check Loan Shark Phone', '[E] 查看高利贷电话') : i18n.pick('[E] Answer Ringing Phone!', '[E] 接听响铃电话！')),
      onInteract: () => {
        this.sound.playLoanSharkVoice();
        this.getNet?.()?.sendLobbyRequest('answer_phone');
        this.ui.openPhoneModal();
      },
    });
  }

  buildBodyShredder() {
    const group = new THREE.Group();
    group.position.set(3.8, 0, 1.2);

    // Heavy industrial bevelled chassis with brushed hazard steel + chrome corner bumpers
    const body = new THREE.Mesh(
      createRoundedBoxGeometry(1.72, 2.04, 1.42, 0.10, 5),
      MATS.hazardMetal()
    );
    body.position.y = 1.10;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    const footGeo = new THREE.CylinderGeometry(0.14, 0.16, 0.14, 24);
    const footMat = MATS.painted(0x18181b);
    for (const [fx, fz] of [[-0.68, -0.52], [0.68, -0.52], [-0.68, 0.52], [0.68, 0.52]]) {
      const foot = new THREE.Mesh(footGeo, footMat);
      foot.position.set(fx, 0.07, fz);
      group.add(foot);
    }

    // Front brushed-steel control panel + red emergency stop dome
    const panel = new THREE.Mesh(createRoundedBoxGeometry(0.95, 0.52, 0.12, 0.03, 4), MATS.brushedSteel());
    panel.position.set(0, 1.32, 0.71);
    const stopBtn = new THREE.Mesh(new THREE.SphereGeometry(0.09, 24, 18), MATS.glossyPlastic(0xdc2626));
    stopBtn.scale.set(1, 1, 0.55);
    stopBtn.position.set(0.28, 1.32, 0.78);
    const chute = new THREE.Mesh(createRoundedBoxGeometry(0.86, 0.42, 0.18, 0.04, 4), MATS.satinMetal(0x18181b));
    chute.position.set(0, 0.52, 0.72);
    group.add(panel, stopBtn, chute);

    // Smooth 36-seg brushed steel hopper funnel + chrome rim + inner steel rollers
    const hopper = new THREE.Mesh(
      new THREE.CylinderGeometry(0.78, 0.48, 0.68, 36),
      MATS.satinMetal(0x334155)
    );
    hopper.position.y = 2.42;
    hopper.castShadow = true;
    const hopperRim = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.045, 16, 40), MATS.chrome());
    hopperRim.rotation.x = Math.PI / 2;
    hopperRim.position.y = 2.75;
    const rollerGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.85, 24);
    for (const rz of [-0.14, 0.14]) {
      const r = new THREE.Mesh(rollerGeo, MATS.chrome());
      r.rotation.z = Math.PI / 2;
      r.position.set(0, 2.38, rz);
      group.add(r);
    }
    group.add(hopper, hopperRim);

    // Framed sign
    const signFrame = new THREE.Mesh(createRoundedBoxGeometry(2.32, 0.96, 0.12, 0.04, 4), MATS.satinMetal(0x450a0a));
    signFrame.position.set(0, 3.32, -0.04);
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.2, 0.85),
      new THREE.MeshBasicMaterial({ map: makeSignTexture(() => i18n.pick('BODY SHREDDER', '身体粉碎机'), '#7f1d1d', '#facc15', () => i18n.pick('PARTS FOR TICKETS', '器官换奖券')), side: THREE.DoubleSide })
    );
    sign.position.set(0, 3.32, 0.03);
    group.add(signFrame, sign);

    this.root.add(group);
    this.physics.addStaticBox(3.8, 1.1, 1.2, 1.7, 2.2, 1.4);

    this.interact.register(group, {
      label: () => i18n.pick('[E] Use Body Shredder (Sell / Buy Parts)', '[E] 使用身体粉碎机（出售 / 赎回部位）'),
      onInteract: () => {
        this.sound.playClick();
        this.ui.openShredderModal();
      },
    });
  }

  buildItemTrailer() {
    const group = new THREE.Group();
    group.position.set(-13, 0, -2);

    // Authentic streamlined bullet-nosed brushed-aluminum Airstream bistro trailer
    const aluMat = MATS.chrome();
    const hullCyl = new THREE.Mesh(new THREE.CylinderGeometry(1.48, 1.48, 5.2, 40), aluMat);
    hullCyl.rotation.z = Math.PI / 2;
    hullCyl.scale.set(1.0, 1.0, 0.88);
    hullCyl.position.set(0, 2.08, -0.35);
    hullCyl.castShadow = true;
    hullCyl.receiveShadow = true;
    group.add(hullCyl);
    for (const sx of [-1, 1]) {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(1.48, 36, 24), aluMat);
      cap.scale.set(0.68, 1.0, 0.88);
      cap.position.set(sx * 2.6, 2.08, -0.35);
      cap.castShadow = true;
      group.add(cap);
    }
    // Aluminum seam ribs & warm backlit serving hatch window
    const ribGeo = new THREE.TorusGeometry(1.49, 0.024, 10, 40);
    for (const rx of [-2.1, -0.7, 0.7, 2.1]) {
      const rib = new THREE.Mesh(ribGeo, MATS.brushedSteel());
      rib.rotation.y = Math.PI / 2;
      rib.scale.set(0.88, 1.0, 1.0);
      rib.position.set(rx, 2.08, -0.35);
      group.add(rib);
    }
    const hatchFrame = new THREE.Mesh(createRoundedBoxGeometry(4.4, 1.35, 0.14, 0.04, 3), MATS.bronze(0x5c442a));
    hatchFrame.position.set(0, 2.12, 0.94);
    const hatchGlow = new THREE.Mesh(createRoundedBoxGeometry(4.15, 1.12, 0.06, 0.02, 2), MATS.neon(0xffdfa3, 0.72));
    hatchGlow.position.set(0, 2.12, 0.98);
    group.add(hatchFrame, hatchGlow);

    // Deep burgundy lacquer lower skirt band + polished chrome bumper beltline
    const stripe = new THREE.Mesh(
      createRoundedBoxGeometry(6.95, 0.50, 2.58, 0.22, 5),
      MATS.carPaint(0x6b1420)
    );
    stripe.position.set(0, 1.12, -0.35);
    const chromeBelt = new THREE.Mesh(
      createRoundedBoxGeometry(7.05, 0.08, 2.64, 0.03, 4),
      MATS.chrome()
    );
    chromeBelt.position.set(0, 1.44, -0.35);
    group.add(stripe, chromeBelt);

    // Trailer wheels with chrome hubcaps underneath
    const tireGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.30, 32);
    const hubGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.32, 24);
    for (const wx of [-2.2, 2.2]) {
      for (const wz of [-1.45, 0.80]) {
        const tire = new THREE.Mesh(tireGeo, MATS.painted(0x18181b));
        tire.rotation.x = Math.PI / 2;
        tire.position.set(wx, 0.46, wz);
        const hub = new THREE.Mesh(hubGeo, MATS.chrome());
        hub.rotation.x = Math.PI / 2;
        hub.position.set(wx, 0.46, wz);
        group.add(tire, hub);
      }
    }

    // Tailored burgundy-and-ivory canvas bistro awning + warm Edison bulbs
    const awningGroup = new THREE.Group();
    awningGroup.position.set(0, 3.42, 1.85);
    awningGroup.rotation.x = 0.22;
    const stripeW = 6.8 / 9;
    for (let i = 0; i < 9; i++) {
      const mat = i % 2 === 0 ? MATS.fabric(0x6b1420) : MATS.fabric(0xeae0cc);
      const seg = new THREE.Mesh(createRoundedBoxGeometry(stripeW - 0.015, 0.14, 2.25, 0.04, 4), mat);
      seg.position.x = -3.4 + stripeW * (i + 0.5);
      seg.castShadow = true;
      awningGroup.add(seg);
      const valance = new THREE.Mesh(createRoundedBoxGeometry(stripeW - 0.03, 0.20, 0.06, 0.025, 4), mat);
      valance.position.set(seg.position.x, -0.10, 1.12);
      awningGroup.add(valance);
    }
    group.add(awningGroup);
    const edisonMat = MATS.neon(0xffdfa3, 1.5);
    const edisonGeo = new THREE.SphereGeometry(0.055, 16, 12);
    for (let b = -2.7; b <= 2.71; b += 0.9) {
      const bulb = new THREE.Mesh(edisonGeo, edisonMat);
      bulb.position.set(b, 3.04, 2.76);
      group.add(bulb);
    }
    for (const sx of [-3.1, 3.1]) {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 2.20, 20), MATS.bronze(0x5c422c));
      strut.position.set(sx, 2.15, 2.62);
      group.add(strut);
    }

    // Walnut cabinetry counter with polished Carrara marble countertop
    const counterBase = new THREE.Mesh(
      createRoundedBoxGeometry(6.3, 1.02, 0.84, 0.07, 4),
      MATS.lacqueredWood('walnut')
    );
    counterBase.position.set(0, 0.51, 2.25);
    counterBase.castShadow = true;
    counterBase.receiveShadow = true;
    const counterTop = new THREE.Mesh(
      createRoundedBoxGeometry(6.52, 0.12, 0.98, 0.04, 5),
      MATS.marble('#ebe6dd', '#9d9589')
    );
    counterTop.position.set(0, 1.05, 2.25);
    counterTop.castShadow = true;
    counterTop.receiveShadow = true;
    group.add(counterBase, counterTop);

    // Smooth Realistic Shopkeeper standing cleanly behind the marble counter
    this.trailerKeeperChar = new StylizedCharacter({ npcRole: 'goatee_vendor', outfitColor: 0x1d3b32, skinColor: 0xdcb092 });
    this.trailerKeeperChar.root.position.set(0, 0.35, 1.40);
    this.trailerKeeperChar.root.scale.setScalar(0.95);
    group.add(this.trailerKeeperChar.root);

    // Framed Trailer Sign raised cleanly above awning
    const signFrame = new THREE.Mesh(createRoundedBoxGeometry(5.36, 1.54, 0.16, 0.05, 4), MATS.gold());
    signFrame.position.set(0, 4.65, 1.05);
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(5.2, 1.4),
      new THREE.MeshBasicMaterial({ map: makeSignTexture(() => i18n.pick('ITEM TRAILER', '道具拖车店'), '#1e1b4b', '#facc15', () => i18n.pick('PICK -> BOX -> BUY', '拿取 → 装箱 → 购买')), side: THREE.DoubleSide })
    );
    sign.position.set(0, 4.65, 1.15);
    group.add(signFrame, sign);

    // Hollow Open-Top Checkout Crate (bevelled walnut & brass-trimmed panels)
    const crateGroup = new THREE.Group();
    crateGroup.position.set(2.45, 1.11, 2.22);
    const crateWoodMat = MATS.lacqueredWood('walnut');
    const crateTrimMat = MATS.lacqueredWood('mahogany');
    const crateW = 1.10, crateH = 0.36, crateD = 0.84, wallT = 0.055;
    const crateFloor = new THREE.Mesh(createRoundedBoxGeometry(crateW, 0.05, crateD, 0.015, 3), crateWoodMat);
    crateFloor.position.y = 0.025;
    const wallF = new THREE.Mesh(createRoundedBoxGeometry(crateW, crateH, wallT, 0.018, 4), crateTrimMat);
    wallF.position.set(0, crateH / 2, crateD / 2 - wallT / 2);
    const wallB = new THREE.Mesh(createRoundedBoxGeometry(crateW, crateH, wallT, 0.018, 4), crateTrimMat);
    wallB.position.set(0, crateH / 2, -crateD / 2 + wallT / 2);
    const wallL = new THREE.Mesh(createRoundedBoxGeometry(wallT, crateH, crateD - wallT * 2, 0.018, 4), crateTrimMat);
    wallL.position.set(-crateW / 2 + wallT / 2, crateH / 2, 0);
    const wallR = new THREE.Mesh(createRoundedBoxGeometry(wallT, crateH, crateD - wallT * 2, 0.018, 4), crateTrimMat);
    wallR.position.set(crateW / 2 - wallT / 2, crateH / 2, 0);
    // Brass corner posts on crate
    const cPostGeo = new THREE.CylinderGeometry(0.026, 0.026, crateH + 0.02, 16);
    for (const [cx, cz] of [[-crateW / 2 + 0.02, -crateD / 2 + 0.02], [crateW / 2 - 0.02, -crateD / 2 + 0.02], [-crateW / 2 + 0.02, crateD / 2 - 0.02], [crateW / 2 - 0.02, crateD / 2 - 0.02]]) {
      const cp = new THREE.Mesh(cPostGeo, MATS.gold());
      cp.position.set(cx, crateH / 2, cz);
      crateGroup.add(cp);
    }
    const crateBadge = new THREE.Mesh(
      new THREE.PlaneGeometry(0.84, 0.24),
      new THREE.MeshBasicMaterial({ map: makeSignTexture(() => i18n.pick('CHECKOUT', '结账箱'), '#78350f', '#fef08a', '') })
    );
    crateBadge.position.set(0, crateH * 0.52, crateD / 2 + 0.006);
    crateBadge.userData._skipOutline = true;
    crateGroup.add(crateFloor, wallF, wallB, wallL, wallR, crateBadge);
    this.checkoutBoxMesh = crateGroup;
    group.add(this.checkoutBoxMesh);

    this.interact.register(this.checkoutBoxMesh, {
      label: () => {
        const held = this.state.data.heldItem;
        return held?.kind === 'shop_item'
          ? i18n.pick(`[E] Drop ${held.name} into Checkout Box`, `[E] 将 ${i18n.itemName(held.id)} 放入结账箱`)
          : i18n.pick('[E] Checkout Box (Drop items here before buying)', '[E] 结账箱（购买前请将道具放入此箱）');
      },
      onInteract: () => {
        const held = this.state.data.heldItem;
        if (held?.kind === 'shop_item') {
          this.placeShopItemInBox(held.slotIndex);
        } else {
          const count = this.state.data.shopStock.filter((s) => s.inBox && !s.purchased).length;
          this.ui.toast(count > 0 ? i18n.pick(`${count} item(s) in the box. Press the green BUY button!`, `结账箱中有 ${count} 件道具，请按绿色购买按钮！`) : i18n.pick('Pick an item off the shelf first!', '请先从货架上拿取道具！'));
        }
      },
    });

    // Helper for crisp beveled counter arcade buttons (BUY / REROLL) tilted toward customer
    const makeCounterButton = (xPos, baseHex, topHex, textFn, bgHex, fgHex) => {
      const btnGroup = new THREE.Group();
      btnGroup.position.set(xPos, 1.12, 2.42);
      const tilt = new THREE.Group();
      tilt.rotation.x = 0.34;
      const housing = new THREE.Mesh(
        createRoundedBoxGeometry(0.50, 0.12, 0.42, 0.02, 2),
        new THREE.MeshStandardMaterial({ color: baseHex, roughness: 0.42, metalness: 0.35 })
      );
      housing.position.y = 0.055;
      const cap = new THREE.Mesh(
        createRoundedBoxGeometry(0.42, 0.09, 0.34, 0.02, 2),
        new THREE.MeshStandardMaterial({ color: topHex, roughness: 0.34, metalness: 0.1, emissive: topHex, emissiveIntensity: 0.25 })
      );
      cap.position.y = 0.125;
      const lbl = new THREE.Mesh(
        new THREE.PlaneGeometry(0.38, 0.26),
        new THREE.MeshBasicMaterial({ map: makeSignTexture(textFn, bgHex, fgHex, '') })
      );
      lbl.rotation.x = -Math.PI / 2;
      lbl.position.y = 0.173;
      lbl.userData._skipOutline = true;
      tilt.add(housing, cap, lbl);
      btnGroup.add(tilt);
      return btnGroup;
    };

    // Green BUY button on counter
    const buyBtn = makeCounterButton(1.42, 0x1e293b, 0x22c55e, () => i18n.pick('BUY', '购买'), '#15803d', '#ffffff');
    group.add(buyBtn);
    this.interact.register(buyBtn, {
      label: () => {
        const queued = this.state.data.shopStock.filter((s) => s.inBox && !s.purchased);
        const total = queued.reduce((a, b) => a + b.price, 0);
        return queued.length > 0
          ? i18n.pick(`[E] BUY ${queued.length} Item(s) (${total} Tickets)`, `[E] 购买 ${queued.length} 件道具 (${total} 奖券)`)
          : i18n.pick('[E] BUY Button (Put items in box first)', '[E] 购买按钮（请先将道具放入结账箱）');
      },
      onInteract: () => this.handleBuyItems(),
    });

    // Blue REROLL button
    const rerollBtn = makeCounterButton(-2.65, 0x1e293b, 0x3b82f6, () => i18n.pick('REROLL', '刷新'), '#1d4ed8', '#ffffff');
    group.add(rerollBtn);
    this.interact.register(rerollBtn, {
      label: () => i18n.pick(`[E] Reroll Shop Stock (${CONFIG.SHOP.REROLL_COST} Tickets)`, `[E] 刷新商店货架 (${CONFIG.SHOP.REROLL_COST} 奖券)`),
      onInteract: () => {
        this.getNet?.()?.sendLobbyRequest('shop_reroll');
      },
    });

    // 4 subtle display mats along the counter so each item sits on its own showcase pad
    const padMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.72, metalness: 0.1 });
    const padRimMat = MATS.gold();
    for (let i = 0; i < 4; i++) {
      const px = -1.85 + i * 0.85;
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.02, 24), padMat);
      pad.position.set(px, 1.11, 2.20);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.245, 0.008, 8, 28), padRimMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.set(px, 1.12, 2.20);
      group.add(pad, rim);
    }

    this.trailerGroup = group;
    this.root.add(group);
    this.physics.addStaticBox(-13, 1.8, -2, 7.3, 3.6, 4.0);
    this.physics.addStaticBox(-13, 0.55, 0.25, 6.4, 1.1, 1.0);

    this.rebuildShopShelves();
  }

  rebuildShopShelves() {
    for (const m of this.shelfMeshes) {
      this.interact.unregister(m);
      this.trailerGroup.remove(m);
    }
    this.shelfMeshes = [];

    const stock = this.state.data.shopStock;
    stock.forEach((item, i) => {
      if (item.purchased) return;
      const mesh = createItemModel(item.id, { mode: 'shelf', color: item.color });
      if (item.inBox) {
        mesh.scale.setScalar(0.72);
        mesh.position.set(
          2.45 + ((i % 2) - 0.5) * 0.44,
          1.15,
          2.22 + (Math.floor(i / 2) - 0.5) * 0.34
        );
      } else {
        mesh.position.set(-1.85 + i * 0.85, 1.12, 2.20);
      }
      this.trailerGroup.add(mesh);
      this.shelfMeshes.push(mesh);

      this.interact.register(mesh, {
        label: () => i18n.pick(`[E] Pick up ${item.name} (${item.price} Tickets) — ${item.effect}`, `[E] 拿取 ${i18n.itemName(item.id)} (${item.price} 奖券) — ${i18n.itemEffect(item.id)}`),
        onInteract: () => {
          this.restorePreviousHeldProp(this.state.data.heldItem);
          if (item.inBox) {
            this.getNet?.()?.sendLobbyRequest('shop_box_toggle', { slotIndex: item.slotIndex, inBox: false });
          }
          this.state.setHeldItem({ kind: 'shop_item', ...item });
          mesh.visible = false;
          this.sound.playClick();
          this.ui.toast(i18n.pick(`Holding ${item.name}. Drop in Checkout Box, LMB to toss, or [Q] to put down.`, `正拿着 ${i18n.itemName(item.id)}，可放入结账箱、左键投掷或按 [Q] 放下。`));
        },
      });
    });
  }

  placeShopItemInBox(slotIndex) {
    const item = this.state.data.shopStock[slotIndex];
    if (!item || item.purchased) return;
    this.state.setHeldItem(null);
    this.getNet?.()?.sendLobbyRequest('shop_box_toggle', { slotIndex, inBox: true });
    this.sound.playClick();
    this.ui.toast(i18n.pick(`${item.name} placed in checkout box! Press the green BUY button.`, `已将 ${i18n.itemName(item.id)} 放入结账箱！按绿色购买按钮结账。`));
  }

  handleBuyItems() {
    const queued = this.state.data.shopStock.filter((s) => s.inBox && !s.purchased);
    if (queued.length === 0) {
      this.sound.playError();
      this.ui.toast(i18n.pick('Put at least one item into the checkout box first!', '请先将至少一件道具放进结账箱！'));
      return;
    }
    this.state.setHeldItem(null);
    this.getNet?.()?.sendLobbyRequest('shop_buy', { slotIndices: queued.map((s) => s.slotIndex) });
  }

  buildClothingShop() {
    const group = new THREE.Group();
    group.position.set(14, 0, -3);

    // Refined Savile Row / Parisian Limestone Tailor Boutique (replaces bright pink booth)
    const basePlinth = new THREE.Mesh(createRoundedBoxGeometry(5.8, 0.42, 4.5, 0.06, 4), MATS.marble('#272b36', '#6b7280'));
    basePlinth.position.y = 0.21;
    const booth = new THREE.Mesh(
      createRoundedBoxGeometry(5.5, 3.45, 4.2, 0.12, 5),
      MATS.stucco(0xe6dfd3)
    );
    booth.position.y = 1.94;
    booth.castShadow = true;
    booth.receiveShadow = true;
    const cornice = new THREE.Mesh(createRoundedBoxGeometry(5.82, 0.20, 4.52, 0.05, 4), MATS.concrete(0xd4cbbd));
    cornice.position.y = 3.68;
    const roofCap = new THREE.Mesh(createRoundedBoxGeometry(5.40, 0.42, 4.10, 0.10, 4), MATS.painted(0x1f2937));
    roofCap.position.y = 3.96;
    group.add(basePlinth, booth, cornice, roofCap);

    // Corner decorative marble pilasters
    for (const px of [-2.68, 2.68]) {
      const pilaster = new THREE.Mesh(createRoundedBoxGeometry(0.28, 3.32, 0.28, 0.04, 3), MATS.marble('#f0ebe1', '#b5ada0'));
      pilaster.position.set(px, 2.02, 2.06);
      group.add(pilaster);
    }

    // Deep forest-emerald bespoke canvas canopy & brass display vitrine
    const canopy = new THREE.Mesh(createRoundedBoxGeometry(4.8, 0.14, 1.25, 0.05, 4), MATS.fabric(0x154734));
    canopy.position.set(0, 3.18, 2.55);
    canopy.rotation.x = 0.24;
    const winFrame = new THREE.Mesh(createRoundedBoxGeometry(1.42, 1.55, 0.14, 0.04, 4), MATS.bronze(0x5c422c));
    winFrame.position.set(1.72, 1.95, 2.12);
    const winGlass = new THREE.Mesh(createRoundedBoxGeometry(1.24, 1.38, 0.06, 0.02, 3), MATS.smokedGlass());
    winGlass.position.set(1.72, 1.95, 2.17);
    group.add(canopy, winFrame, winGlass);

    const signFrame = new THREE.Mesh(createRoundedBoxGeometry(4.56, 1.44, 0.14, 0.05, 4), MATS.bronze(0x52402d));
    signFrame.position.set(0, 4.55, 2.08);
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(4.4, 1.3),
      new THREE.MeshBasicMaterial({ map: makeSignTexture(() => i18n.pick('BESPOKE WARDROBE', '精品裁缝与衣柜'), '#13261f', '#e5c158', () => i18n.pick('ATELIER & COSMETICS', '服饰外观商店')), side: THREE.DoubleSide })
    );
    sign.position.set(0, 4.55, 2.17);
    group.add(signFrame, sign);

    // Sculpted bevelled walnut double-door armoire with brass handles
    const wardrobe = new THREE.Group();
    wardrobe.position.set(0, 0, 2.5);
    const cabBody = new THREE.Mesh(createRoundedBoxGeometry(1.72, 2.38, 0.80, 0.08, 5), MATS.lacqueredWood('walnut'));
    cabBody.position.y = 1.19;
    cabBody.castShadow = true;
    const cabCrown = new THREE.Mesh(createRoundedBoxGeometry(1.88, 0.14, 0.92, 0.05, 4), MATS.lacqueredWood('mahogany'));
    cabCrown.position.y = 2.42;
    for (const sx of [-1, 1]) {
      const doorPanel = new THREE.Mesh(createRoundedBoxGeometry(0.72, 1.96, 0.06, 0.02, 4), MATS.lacqueredWood('mahogany'));
      doorPanel.position.set(sx * 0.40, 1.22, 0.41);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.052, 20, 16), MATS.gold());
      knob.position.set(sx * 0.10, 1.20, 0.48);
      wardrobe.add(doorPanel, knob);
    }
    wardrobe.add(cabBody, cabCrown);
    group.add(wardrobe);

    this.root.add(group);
    this.physics.addStaticBox(14, 1.8, -3, 5.6, 3.6, 4.4);
    this.physics.addStaticBox(14, 1.2, -0.5, 1.8, 2.4, 0.9);

    this.interact.register(wardrobe, {
      label: () => i18n.pick('[E] Open Second-Hand Shop & Wardrobe', '[E] 打开二手店与衣柜'),
      onInteract: () => {
        this.sound.playClick();
        this.ui.openWardrobeModal();
      },
    });
  }

  buildLimo() {
    const group = new THREE.Group();
    group.position.set(0, 0, -14.8);

    const obsidianPaint = MATS.carPaint(0x0b0e14);
    const goldMat = MATS.gold();
    const chromeMat = MATS.chrome();
    const smokedGlass = MATS.smokedGlass();

    // Sculpted Rolls-Royce Phantom / Maybach Pullman extruded automotive side profile
    const bodyShape = new THREE.Shape();
    bodyShape.moveTo(-4.55, 0.48);
    bodyShape.lineTo(4.48, 0.48);
    bodyShape.quadraticCurveTo(4.72, 0.56, 4.70, 0.96);
    bodyShape.quadraticCurveTo(4.68, 1.30, 4.45, 1.38); // upright luxury nose
    bodyShape.lineTo(2.42, 1.46);                       // long sculpted hood
    bodyShape.lineTo(1.62, 2.22);                       // raked windshield A-pillar
    bodyShape.quadraticCurveTo(1.42, 2.34, 1.05, 2.34); // roofline front
    bodyShape.lineTo(-2.75, 2.34);                      // stretch executive roof
    bodyShape.quadraticCurveTo(-3.12, 2.32, -3.55, 1.62); // sweeping C-pillar
    bodyShape.lineTo(-4.48, 1.48);                      // sculpted rear decklid
    bodyShape.quadraticCurveTo(-4.68, 1.38, -4.68, 0.90);
    bodyShape.quadraticCurveTo(-4.66, 0.54, -4.55, 0.48);
    bodyShape.closePath();

    const limoGeo = new THREE.ExtrudeGeometry(bodyShape, {
      depth: 2.16,
      bevelEnabled: true,
      bevelThickness: 0.14,
      bevelSize: 0.10,
      bevelSegments: 5,
      curveSegments: 18,
    });
    limoGeo.translate(0, 0, -1.08);
    const body = new THREE.Mesh(limoGeo, obsidianPaint);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    // Reflective sky-tinted luxury automotive windows with crisp chrome frames & B/C pillars
    const limoGlassMat = MATS.registerMaterial(new THREE.MeshPhysicalMaterial({
      color: 0x2c425e,
      roughness: 0.05,
      metalness: 0.58,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
    }), true);
    for (const sz of [-1.22, 1.22]) {
      for (const [wx, ww] of [[0.65, 1.32], [-0.92, 1.46], [-2.42, 1.08]]) {
        const winFrame = new THREE.Mesh(createRoundedBoxGeometry(ww + 0.08, 0.68, 0.04, 0.015, 2), chromeMat);
        winFrame.position.set(wx, 1.88, sz * 0.99);
        const win = new THREE.Mesh(createRoundedBoxGeometry(ww, 0.60, 0.05, 0.015, 3), limoGlassMat);
        win.position.set(wx, 1.88, sz * 1.01);
        group.add(winFrame, win);
      }
      // Chrome door handles & rocker panel chrome trim
      for (const hx of [0.95, -0.35, -1.85]) {
        const handle = new THREE.Mesh(createRoundedBoxGeometry(0.24, 0.045, 0.06, 0.015, 2), chromeMat);
        handle.position.set(hx, 1.24, sz * 1.03);
        group.add(handle);
      }
      // Side mirror
      const mirror = new THREE.Mesh(createRoundedBoxGeometry(0.24, 0.15, 0.22, 0.04, 3), obsidianPaint);
      mirror.position.set(1.92, 1.54, sz * 1.10);
      group.add(mirror);
    }
    const frontWindshield = new THREE.Mesh(createRoundedBoxGeometry(0.06, 0.96, 1.92, 0.02, 2), limoGlassMat);
    frontWindshield.position.set(2.04, 1.84, 0);
    frontWindshield.rotation.z = 0.78;
    const rearWindshield = new THREE.Mesh(createRoundedBoxGeometry(0.06, 0.86, 1.92, 0.02, 2), limoGlassMat);
    rearWindshield.position.set(-3.26, 1.92, 0);
    rearWindshield.rotation.z = -0.68;
    group.add(frontWindshield, rearWindshield);

    // Ground contact AO shadow decal beneath the limousine chassis (eliminates floating look on asphalt)
    const aoCanvas = document.createElement('canvas');
    aoCanvas.width = 256; aoCanvas.height = 128;
    const aoCtx = aoCanvas.getContext('2d');
    const aoGrad = aoCtx.createRadialGradient(128, 64, 16, 128, 64, 122);
    aoGrad.addColorStop(0, 'rgba(5, 7, 12, 0.88)');
    aoGrad.addColorStop(0.68, 'rgba(5, 7, 12, 0.62)');
    aoGrad.addColorStop(1, 'rgba(5, 7, 12, 0.0)');
    aoCtx.fillStyle = aoGrad;
    aoCtx.fillRect(0, 0, 256, 128);
    const aoTex = new THREE.CanvasTexture(aoCanvas);
    const aoPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(10.4, 3.2),
      new THREE.MeshBasicMaterial({ map: aoTex, transparent: true, depthWrite: false })
    );
    aoPlane.rotation.x = -Math.PI / 2;
    aoPlane.position.set(0, 0.032, 0);
    group.add(aoPlane);

    // Classic Champagne-Gold Waistline Pinstripe & Chrome Lower Trim
    const trim = new THREE.Mesh(createRoundedBoxGeometry(9.18, 0.045, 2.46, 0.015, 3), goldMat);
    trim.position.y = 1.28;
    const rockerTrim = new THREE.Mesh(createRoundedBoxGeometry(8.90, 0.08, 2.44, 0.02, 3), chromeMat);
    rockerTrim.position.y = 0.56;
    const frontBumper = new THREE.Mesh(createRoundedBoxGeometry(0.26, 0.26, 2.42, 0.07, 4), chromeMat);
    frontBumper.position.set(4.68, 0.62, 0);
    const rearBumper = frontBumper.clone();
    rearBumper.position.x = -4.64;
    group.add(trim, rockerTrim, frontBumper, rearBumper);

    // Iconic Vertical Parthenon Chrome Radiator Grille + Golden Hood Fin Ornament
    const grilleFrame = new THREE.Mesh(createRoundedBoxGeometry(0.14, 0.64, 1.06, 0.03, 4), chromeMat);
    grilleFrame.position.set(4.68, 1.04, 0);
    group.add(grilleFrame);
    for (let gz = -0.42; gz <= 0.43; gz += 0.095) {
      const slat = new THREE.Mesh(createRoundedBoxGeometry(0.16, 0.54, 0.025, 0.006, 2), MATS.satinMetal(0x94a3b8));
      slat.position.set(4.70, 1.04, gz);
      group.add(slat);
    }
    const hoodOrnament = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.16, 16), goldMat);
    hoodOrnament.position.set(4.52, 1.48, 0);
    hoodOrnament.rotation.z = -0.32;
    group.add(hoodOrnament);

    // Sculpted Crystalline LED Projector Headlights, Crimson Taillights & Twin Chrome Exhausts
    const hlBezelGeo = createRoundedBoxGeometry(0.12, 0.24, 0.46, 0.04, 3);
    const hlLensGeo = createRoundedBoxGeometry(0.08, 0.14, 0.36, 0.02, 2);
    const exhaustGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.26, 20);
    for (const lz of [-0.82, 0.82]) {
      const hlBezel = new THREE.Mesh(hlBezelGeo, chromeMat);
      hlBezel.position.set(4.64, 1.08, lz);
      const hl = new THREE.Mesh(hlLensGeo, MATS.neon(0xfff5d6, 1.75));
      hl.position.set(4.70, 1.08, lz);
      const tl = new THREE.Mesh(createRoundedBoxGeometry(0.10, 0.20, 0.48, 0.03, 3), MATS.neon(0xdc2626, 1.55));
      tl.position.set(-4.68, 1.08, lz);
      const ex = new THREE.Mesh(exhaustGeo, chromeMat);
      ex.rotation.z = Math.PI / 2;
      ex.position.set(-4.66, 0.44, lz * 0.62);
      group.add(hlBezel, hl, tl, ex);
    }

    // Wheel wells + wide rubber tires + multi-spoke polished alloy rims with gold center caps
    const tireGeo = new THREE.TorusGeometry(0.37, 0.14, 18, 40);
    const discGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.24, 32);
    const capGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.29, 24);
    const spokeGeo = createRoundedBoxGeometry(0.48, 0.042, 0.28, 0.01, 2);
    [-3.05, 3.05].forEach((wx) => {
      [-1.14, 1.14].forEach((wz) => {
        const wheel = new THREE.Group();
        wheel.position.set(wx, 0.51, wz);
        const tire = new THREE.Mesh(tireGeo, MATS.painted(0x14161a));
        const disc = new THREE.Mesh(discGeo, MATS.satinMetal(0x2b303a));
        disc.rotation.x = Math.PI / 2;
        const cap = new THREE.Mesh(capGeo, goldMat);
        cap.rotation.x = Math.PI / 2;
        wheel.add(tire, disc, cap);
        for (let s = 0; s < 5; s++) {
          const sp = new THREE.Mesh(spokeGeo, chromeMat);
          sp.rotation.z = (s / 5) * Math.PI;
          wheel.add(sp);
        }
        group.add(wheel);
      });
    });

    const signFrame = new THREE.Mesh(createRoundedBoxGeometry(5.36, 1.48, 0.14, 0.05, 4), goldMat);
    signFrame.position.set(0, 3.6, -0.05);
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(5.2, 1.35),
      new THREE.MeshBasicMaterial({
        map: makeSignTexture(
          () => i18n.pick("JEFF BOOTH'S LIMO", '豪华接送轿车'),
          '#09090b',
          '#facc15',
          () => {
            const net = this.getNet?.();
            const rs = net?.getReadySummary?.();
            if (net && net.role !== 'offline' && rs?.zone === 'lobby_limo' && rs.readyCount > 0) {
              const cd = rs.countdown > 0 ? ` (${rs.countdown}s)` : '';
              return i18n.pick(
                `Waiting for players ${rs.readyCount}/${rs.totalPlayers}${cd}`,
                `等待玩家就绪 ${rs.readyCount}/${rs.totalPlayers}${cd}`
              );
            }
            return i18n.pick('DEPART TO CASINO', '前往赌场');
          }
        ),
        side: THREE.DoubleSide,
      })
    );
    sign.position.set(0, 3.6, 0.03);
    group.add(signFrame, sign);

    this.root.add(group);
    this.physics.addStaticBox(0, 1.2, -14.8, 9.2, 2.4, 2.5);

    this.interact.register(group, {
      label: () => (this.state.data.phoneAnswered
        ? i18n.pick("[E] Enter Limo -> Depart to Jeff Booth's Paradise", '[E] 上车 -> 前往鲨鱼天堂赌场')
        : i18n.pick('[E] Enter Limo (Answer Shark Phone First!)', '[E] 上车（请先接听鲨鱼电话！）')),
      onInteract: () => {
        if (!this.state.data.phoneAnswered) {
          this.sound.playError();
          this.ui.toast(i18n.pick('Answer the Loan Shark phone on the shark statue first!', '请先接听鲨鱼雕像上的高利贷电话！'));
          return;
        }
        this.sound.playLimoHorn();
        this.ui.openLimoModal();
      },
    });
  }

  buildHotTub() {
    const cx = 12, cz = 8;
    const cedarMat = MATS.lacqueredWood('walnut');
    // Bevelled cedar-wood deck surround
    this.addBoxMesh(5.2, 1.35, 0.48, 0x92400e, cx, 0.675, cz - 2.4, true, 0, cedarMat, 0.08);
    this.addBoxMesh(5.2, 1.35, 0.48, 0x92400e, cx, 0.675, cz + 2.4, true, 0, cedarMat, 0.08);
    this.addBoxMesh(0.48, 1.35, 4.4, 0x92400e, cx - 2.4, 0.675, cz, true, 0, cedarMat, 0.08);
    this.addBoxMesh(0.48, 1.35, 4.4, 0x92400e, cx + 2.4, 0.675, cz, true, 0, cedarMat, 0.08);

    // Shimmering rippled PBR water surface
    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(4.4, 4.4, 16, 16),
      MATS.water(0x22d3ee)
    );
    water.rotation.x = -Math.PI / 2;
    water.position.set(cx, 1.05, cz);
    this.root.add(water);

    const signFrame = new THREE.Mesh(createRoundedBoxGeometry(3.32, 1.06, 0.12, 0.04, 4), MATS.satinMetal(0x0e7490));
    signFrame.position.set(cx, 2.4, cz - 2.75);
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 0.95),
      new THREE.MeshBasicMaterial({ map: makeSignTexture(() => i18n.pick('HOT TUB', '热水浴缸'), '#0e7490', '#fef08a', () => i18n.pick('DOUBLE-JUMP IN!', '二段跳入水！')), side: THREE.DoubleSide })
    );
    sign.position.set(cx, 2.4, cz - 2.68);
    this.root.add(signFrame, sign);

    // Smooth rising steam puffs
    const steamMat = new THREE.MeshStandardMaterial({ color: 0xf0f9ff, roughness: 0.9, transparent: true, opacity: 0.45 });
    const steamGeo = new THREE.SphereGeometry(0.28, 20, 16);
    for (let i = 0; i < 8; i++) {
      const puff = new THREE.Mesh(steamGeo, steamMat);
      puff.position.set(cx + (Math.random() - 0.5) * 3.2, 1.2 + Math.random() * 1.5, cz + (Math.random() - 0.5) * 3.2);
      puff.userData.phase = Math.random() * Math.PI * 2;
      this.root.add(puff);
      this.steamPuffs.push(puff);
    }
    this.hotTubBounds = { cx, cz, half: 2.1 };
  }

  buildBasketballCourt() {
    const cx = -13, cz = 12;
    const court = new THREE.Mesh(
      createRoundedBoxGeometry(11.2, 0.05, 13.2, 0.02, 3),
      MATS.painted(0x28364a)
    );
    court.position.set(cx, 0.025, cz);
    court.receiveShadow = true;
    this.root.add(court);

    // Terracotta pro paint key + crisp white boundary lines
    const key = new THREE.Mesh(
      createRoundedBoxGeometry(4.2, 0.02, 5.0, 0.01, 2),
      MATS.painted(0x9a4228)
    );
    key.position.set(cx, 0.052, cz + 3.6);
    this.root.add(key);
    const lineMat = MATS.painted(0xeae6de);
    for (const [lw, ld, lx, lz] of [
      [10.4, 0.09, cx, cz - 6.1], [10.4, 0.09, cx, cz + 6.1],
      [0.09, 12.2, cx - 5.2, cz], [0.09, 12.2, cx + 5.2, cz],
    ]) {
      const l = new THREE.Mesh(createRoundedBoxGeometry(lw, 0.014, ld, 0.004, 2), lineMat);
      l.position.set(lx, 0.054, lz);
      this.root.add(l);
    }

    // 32-seg brushed steel pole, bevelled acrylic backboard with red shooter's square, 36-seg rim
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 4.15, 32), MATS.satinMetal(0x334155));
    pole.position.set(cx, 2.075, cz + 6.1);
    pole.castShadow = true;
    this.root.add(pole);
    this.physics.addStaticBox(cx, 2.05, cz + 6.1, 0.34, 4.1, 0.34);

    const bbFrame = new THREE.Mesh(createRoundedBoxGeometry(2.44, 1.54, 0.12, 0.05, 4), MATS.chrome());
    bbFrame.position.set(cx, 3.85, cz + 5.72);
    const bbGlass = new THREE.Mesh(createRoundedBoxGeometry(2.26, 1.36, 0.06, 0.02, 3), MATS.glass());
    bbGlass.position.set(cx, 3.85, cz + 5.66);
    const shooterSq = new THREE.Mesh(createRoundedBoxGeometry(0.68, 0.52, 0.03, 0.01, 2), MATS.glossyPlastic(0xef4444));
    shooterSq.position.set(cx, 3.62, cz + 5.63);
    this.root.add(bbFrame, bbGlass, shooterSq);
    this.physics.addStaticBox(cx, 3.85, cz + 5.7, 2.4, 1.5, 0.14);

    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(0.46, 0.048, 16, 40),
      MATS.carPaint(0xea580c)
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.set(cx, 3.35, cz + 5.15);
    const net = new THREE.Mesh(
      new THREE.CylinderGeometry(0.44, 0.28, 0.52, 24, 1, true),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.85, wireframe: true })
    );
    net.position.set(cx, 3.08, cz + 5.15);
    this.root.add(rim, net);
    this.hoopSensorPos = new THREE.Vector3(cx, 3.25, cz + 5.15);

    // High-segment PBR Physics Basketball with leather seams
    const ballGroup = new THREE.Group();
    const ballSphere = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 40, 30),
      MATS.leather('#d9531e')
    );
    ballSphere.castShadow = true;
    const seamMat = MATS.painted(0x18181b);
    const seam1 = new THREE.Mesh(new THREE.TorusGeometry(0.241, 0.008, 12, 40), seamMat);
    const seam2 = seam1.clone(); seam2.rotation.y = Math.PI / 2;
    const seam3 = seam1.clone(); seam3.rotation.x = Math.PI / 2;
    ballGroup.add(ballSphere, seam1, seam2, seam3);
    this.ballMesh = ballGroup;
    this.root.add(this.ballMesh);
    this.ballBody = this.physics.addDynamicSphere(this.ballMesh, 0.24, 0.65, new THREE.Vector3(cx, 0.8, cz + 1.2));
    this.ballBody.addEventListener('collide', (e) => {
      const speed = Math.abs(e.contact.getImpactVelocityAlongNormal());
      if (speed > 2.2) this.sound.playBounce(speed);
    });

    this.ballHomePos = new THREE.Vector3(cx, 1.0, cz + 1.2);

    // 3D Ball Finder Beacon
    this.ballBeacon = new THREE.Group();
    const arrowMat = MATS.neon(0xf97316, 1.4);
    const arrowCone = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.36, 28), arrowMat);
    arrowCone.rotation.x = Math.PI;
    arrowCone.position.y = 0.85;
    const beaconRing = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.032, 16, 40), MATS.neon(0xfacc15, 1.2));
    beaconRing.rotation.x = Math.PI / 2;
    beaconRing.position.y = 0.05;
    this.ballBeacon.add(arrowCone, beaconRing);
    this.root.add(this.ballBeacon);

    // Bevelled Physical Ball Return Button on the hoop pole
    const returnBtn = new THREE.Mesh(
      createRoundedBoxGeometry(0.38, 0.38, 0.16, 0.05, 4),
      MATS.neon(0xf97316, 1.1)
    );
    returnBtn.position.set(cx, 1.35, cz + 5.88);
    this.root.add(returnBtn);
    this.interact.register(returnBtn, {
      label: () => i18n.pick('[E] Return Basketball to Court', '[E] 召回篮球到球场'),
      onInteract: () => {
        if (this.state.data.heldItem?.kind === 'ball') {
          this.state.setHeldItem(null);
        }
        this.ballMesh.visible = true;
        this.ballBody.type = CANNON.Body.DYNAMIC;
        this.ballBody.collisionResponse = true;
        this.ballBody.position.set(this.ballHomePos.x, this.ballHomePos.y, this.ballHomePos.z);
        this.ballBody.velocity.set(0, 0, 0);
        this.ballBody.angularVelocity.set(0, 0, 0);
        this.sound.playClick();
        this.ui.toast(i18n.pick('Basketball returned to the court!', '篮球已召回至球场！'));
      },
    });

    this.interact.register(this.ballMesh, {
      label: () => i18n.pick('[E] Grab Basketball (Hold LMB to Shoot)', '[E] 捡起篮球（按住左键投篮）'),
      onInteract: () => {
        this.restorePreviousHeldProp(this.state.data.heldItem);
        this.state.setHeldItem({ kind: 'ball', name: i18n.pick('Basketball', '篮球') });
        this.ballBody.collisionResponse = false;
        this.ballBody.type = CANNON.Body.KINEMATIC;
        this.ballBody.position.set(0, -20, 0);
        this.ballBody.velocity.set(0, 0, 0);
        this.ballMesh.visible = false;
        this.sound.playClick();
      },
    });
  }

  buildBatAndRagdoll() {
    // High-res 56-segment Lathe-turned Mahogany Baseball Bat with leather grip & gold pommel
    const batGroup = new THREE.Group();
    const batProfile = [
      [0.002, -0.45], [0.036, -0.44], [0.034, -0.39], [0.022, -0.36],
      [0.023, -0.10], [0.034,  0.12], [0.052,  0.38], [0.055,  0.54],
      [0.048,  0.60], [0.024,  0.63], [0.002,  0.64],
    ];
    const batBody = new THREE.Mesh(createHighResLathe(batProfile, 56), MATS.lacqueredWood('mahogany'));
    batBody.castShadow = true;
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.26, 36), MATS.leather('#18181b'));
    grip.position.y = -0.24;
    const pommel = new THREE.Mesh(new THREE.TorusGeometry(0.030, 0.007, 14, 36), MATS.gold());
    pommel.rotation.x = Math.PI / 2;
    pommel.position.y = -0.41;
    batGroup.add(batBody, grip, pommel);
    batGroup.position.set(-5.8, 0.65, 8.8);
    batGroup.rotation.z = 0.25;
    this.root.add(batGroup);
    this.worldBatMesh = batGroup;

    this.interact.register(batGroup, {
      label: () => i18n.pick('[E] Pick up Free Baseball Bat (Whacks Ragdolls!)', '[E] 捡起免费棒球棍（击飞假人！）'),
      onInteract: () => {
        this.restorePreviousHeldProp(this.state.data.heldItem);
        this.state.setHeldItem({ kind: 'bat', name: i18n.pick('Baseball Bat', '棒球棍') });
        batGroup.visible = false;
        this.sound.playClick();
        this.ui.toast(i18n.pick('Equipped Baseball Bat! Left Click to whack, or press [Q] to put down.', '已装备棒球棍！按左键挥击，或按 [Q] 放下。'));
      },
    });

    // Articulated cannon-es Ragdoll Test Dummy (high-segment capsules + sphere head)
    this.testRagdoll = this.physics.createRagdoll(THREE, this.root, new THREE.Vector3(-4.2, 0.05, 8.5), 0xf43f5e);
  }

  buildBoardGameTable() {
    const tx = 6.5, tz = 12.5;
    // Turned walnut pedestal + bevelled tabletop
    const ped = new THREE.Mesh(
      createHighResLathe([[0.62, 0], [0.56, 0.12], [0.22, 0.28], [0.18, 0.72], [0.36, 0.84]], 36),
      MATS.lacqueredWood('walnut')
    );
    ped.position.set(tx, 0, tz);
    ped.castShadow = true;
    const top = new THREE.Mesh(createRoundedBoxGeometry(2.05, 0.14, 2.05, 0.06, 5), MATS.lacqueredWood('mahogany'));
    top.position.set(tx, 0.85, tz);
    top.castShadow = true;
    top.receiveShadow = true;
    this.root.add(ped, top);
    this.physics.addStaticBox(tx, 0.45, tz, 2.0, 0.9, 2.0);

    const board = new THREE.Mesh(
      createRoundedBoxGeometry(1.42, 0.07, 1.42, 0.025, 4),
      new THREE.MeshPhysicalMaterial({ map: makeCheckerTexture(), roughness: 0.24, clearcoat: 0.75 })
    );
    board.position.set(tx, 0.955, tz);
    // Decorative 3D checker pieces
    const pieceGeo = new THREE.CylinderGeometry(0.065, 0.068, 0.035, 24);
    const pRed = MATS.glossyPlastic(0xdc2626);
    const pWht = MATS.ceramic(0xf8fafc);
    for (let i = 0; i < 4; i++) {
      const rP = new THREE.Mesh(pieceGeo, pRed);
      rP.position.set(-0.44 + i * 0.28, 0.055, -0.44);
      const wP = new THREE.Mesh(pieceGeo, pWht);
      wP.position.set(-0.30 + i * 0.28, 0.055, 0.44);
      board.add(rP, wP);
    }
    this.root.add(board);

    this.interact.register(board, {
      label: () => i18n.pick('[E] Play Checkers / Chess Table', '[E] 玩公园跳棋桌'),
      onInteract: () => {
        this.sound.playClick();
        this.ui.openBoardGameModal();
      },
    });
  }

  buildObstacleCourse() {
    const ox = -18, oz = -10;
    const signFrame = new THREE.Mesh(createRoundedBoxGeometry(4.12, 1.22, 0.12, 0.04, 4), MATS.satinMetal(0x581c87));
    signFrame.position.set(ox + 2.5, 2.6, oz + 3.15);
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(4.0, 1.1),
      new THREE.MeshBasicMaterial({ map: makeSignTexture(() => i18n.pick('OBSTACLE COURSE', '跑酷障碍赛'), '#581c87', '#facc15', () => i18n.pick('JUMP TO THE BELL!', '跳上终点敲钟！')), side: THREE.DoubleSide })
    );
    sign.position.set(ox + 2.5, 2.6, oz + 3.22);
    this.root.add(signFrame, sign);

    // Architectural marble, slate & bronze stepping platforms (replaces bright neon toy blocks)
    this.addBoxMesh(2.6, 0.5, 2.6, 0x334155, ox, 0.65, oz, true, 0, MATS.marble('#333947', '#8b95a8'), 0.08);
    this.addBoxMesh(2.4, 0.5, 2.4, 0x475569, ox - 3.6, 1.55, oz, true, 0, MATS.marble('#4a3c31', '#a89682'), 0.08);

    // Brushed titanium moving platform (kinematic)
    this.movingPlatMesh = new THREE.Mesh(
      createRoundedBoxGeometry(2.6, 0.45, 2.6, 0.08, 4),
      MATS.satinMetal(0x3b4859)
    );
    this.movingPlatMesh.castShadow = true;
    this.root.add(this.movingPlatMesh);
    this.movingPlatBody = this.physics.addKinematicBox(ox - 7.5, 2.45, oz, 2.6, 0.45, 2.6);

    // Burnished brass balance beam + emerald marble summit platform
    this.addBoxMesh(0.75, 0.35, 5.2, 0xd4af37, ox - 7.5, 3.1, oz - 4.2, true, 0, MATS.bronze(0x6b5134), 0.06);
    this.addBoxMesh(3.4, 0.6, 3.4, 0x1e4d3b, ox - 7.5, 3.55, oz - 8.2, true, 0, MATS.marble('#1e3d33', '#7ea896'), 0.10);

    // 44-seg Lathe-turned Golden Finish Bell + clapper
    const bellGroup = new THREE.Group();
    bellGroup.position.set(ox - 7.5, 4.25, oz - 8.2);
    const bellProfile = [
      [0.48, 0.0], [0.46, 0.06], [0.36, 0.22], [0.30, 0.48],
      [0.24, 0.66], [0.12, 0.76], [0.004, 0.78],
    ];
    const bellMesh = new THREE.Mesh(createHighResLathe(bellProfile, 44), MATS.gold());
    bellMesh.castShadow = true;
    const clapper = new THREE.Mesh(new THREE.SphereGeometry(0.11, 20, 16), MATS.chrome());
    clapper.position.y = 0.06;
    const topLoop = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.025, 14, 28), MATS.gold());
    topLoop.position.y = 0.84;
    bellGroup.add(bellMesh, clapper, topLoop);
    this.root.add(bellGroup);

    this.interact.register(bellGroup, {
      label: () => i18n.pick('[E] Ring Obstacle Course Finish Bell!', '[E] 敲响跑酷终点铃铛！'),
      onInteract: () => {
        this.sound.playBell();
        this.ui.toast(i18n.pick('DING DING! You conquered the neighborhood obstacle course!', '叮叮！你征服了社区跑酷障碍赛！'));
      },
    });
  }

  buildPlushies() {
    const defs = [
      { id: 'sharky',  name: 'Sharky Plush',  color: 0x0ea5e9, pos: [-2.2, 0.32, 3.5] },
      { id: 'ducky',   name: 'Ducky Plush',   color: 0xfacc15, pos: [14.5, 0.32, 6.2] },
      { id: 'penguin', name: 'Penguin Plush', color: 0x1e293b, pos: [-9.2, 0.32, 16.5] },
      { id: 'froggy',  name: 'Froggy Plush',  color: 0x22c55e, pos: [-16.8, 1.15, -10] },
      { id: 'kitty',   name: 'Kitty Plush',   color: 0xf472b6, pos: [11.2, 0.32, -0.5] },
    ];

    const bodyGeo = new THREE.SphereGeometry(0.32, 32, 24);
    const earGeo = new THREE.CapsuleGeometry(0.072, 0.12, 10, 20);
    const bellyGeo = new THREE.SphereGeometry(0.22, 24, 18);
    const eyeGeo = new THREE.SphereGeometry(0.052, 20, 16);
    const glintGeo = new THREE.SphereGeometry(0.018, 12, 10);
    const eyeMat = MATS.glossyPlastic(0x0f172a);
    const glintMat = MATS.ceramic(0xffffff);
    const bellyMat = MATS.fabric(0xf8fafc);

    for (const d of defs) {
      const g = new THREE.Group();
      g.position.set(...d.pos);
      const pMat = MATS.fabric(d.color);
      const body = new THREE.Mesh(bodyGeo, pMat);
      body.castShadow = true;
      const belly = new THREE.Mesh(bellyGeo, bellyMat);
      belly.scale.set(0.95, 0.85, 0.55);
      belly.position.set(0, -0.05, 0.22);
      const earL = new THREE.Mesh(earGeo, pMat);
      earL.position.set(-0.18, 0.28, 0);
      earL.rotation.z = 0.28;
      const earR = new THREE.Mesh(earGeo, pMat);
      earR.position.set(0.18, 0.28, 0);
      earR.rotation.z = -0.28;
      const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
      eyeL.position.set(-0.105, 0.065, 0.285);
      const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
      eyeR.position.set(0.105, 0.065, 0.285);
      const gL = new THREE.Mesh(glintGeo, glintMat);
      gL.position.set(-0.09, 0.08, 0.33);
      const gR = new THREE.Mesh(glintGeo, glintMat);
      gR.position.set(0.12, 0.08, 0.33);
      g.add(body, belly, earL, earR, eyeL, eyeR, gL, gR);
      g.userData.baseY = d.pos[1];
      g.userData.squish = 0;
      this.root.add(g);
      this.plushies.push(g);

      this.interact.register(g, {
        label: () => i18n.pick(`[E] Squeeze ${d.name}`, `[E] 捏一下玩偶`),
        onInteract: () => {
          g.userData.squish = 1.0;
          this.sound.playPlushie(d.id);
          const isNew = this.state.recordPlushie(d.id);
          const found = this.state.data.lobbyStats.plushiesFound.length;
          this.ui.toast(isNew
            ? i18n.pick(`Found ${d.name}! (${found}/5 plushies discovered)`, `发现了隐藏玩偶！（已找到 ${found}/5）`)
            : i18n.pick(`Squeezed ${d.name}!`, `捏了一下玩偶！`));
        },
      });
    }
  }

  restorePreviousHeldProp(prevHeld) {
    if (!prevHeld) return;
    if (prevHeld.kind === 'bat' && this.worldBatMesh) {
      this.worldBatMesh.position.set(-5.8, 0.65, 8.8);
      this.worldBatMesh.rotation.set(0, 0, 0.25);
      this.worldBatMesh.visible = true;
    } else if (prevHeld.kind === 'ball' && this.ballMesh && this.ballBody) {
      this.ballMesh.visible = true;
      this.ballBody.type = CANNON.Body.DYNAMIC;
      this.ballBody.collisionResponse = true;
      this.ballBody.position.set(this.ballHomePos.x, this.ballHomePos.y, this.ballHomePos.z);
      this.ballBody.velocity.set(0, 0, 0);
      this.ballBody.angularVelocity.set(0, 0, 0);
    } else if (prevHeld.kind === 'shop_item') {
      this.rebuildShopShelves();
    }
  }

  ensurePropsVisible() {
    const held = this.state.data.heldItem;
    if (this.worldBatMesh && (!held || held.kind !== 'bat') && !this.worldBatMesh.visible) {
      this.worldBatMesh.position.set(-5.8, 0.65, 8.8);
      this.worldBatMesh.rotation.set(0, 0, 0.25);
      this.worldBatMesh.visible = true;
    }
    if (this.ballMesh && this.ballBody && (!held || held.kind !== 'ball') && !this.ballMesh.visible) {
      this.ballMesh.visible = true;
      this.ballBody.type = CANNON.Body.DYNAMIC;
      this.ballBody.collisionResponse = true;
      this.ballBody.position.set(this.ballHomePos.x, this.ballHomePos.y, this.ballHomePos.z);
      this.ballBody.velocity.set(0, 0, 0);
      this.ballBody.angularVelocity.set(0, 0, 0);
    }
  }

  wirePlayerActions() {
    this.player.onDropHeld = (held, dropPos, dir) => {
      if (!held) return false;
      if (held.kind === 'shop_item') {
        this.state.setHeldItem(null);
        this.rebuildShopShelves();
        this.sound.playClick();
        this.ui.toast(i18n.pick(`Put down ${held.name}.`, `已放下 ${i18n.itemName(held.id)}。`));
        return true;
      }
      if (held.kind === 'bat') {
        this.state.setHeldItem(null);
        if (this.worldBatMesh) {
          if (this.state.data.phase === 'lobby') {
            const flatDir = new THREE.Vector3(dir.x, 0, dir.z);
            if (flatDir.lengthSq() < 1e-4) flatDir.set(0, 0, -1);
            flatDir.normalize();
            const bx = THREE.MathUtils.clamp(this.player.body.position.x + flatDir.x * 1.0, -26, 26);
            const bz = THREE.MathUtils.clamp(this.player.body.position.z + flatDir.z * 1.0, -18, 22);
            this.worldBatMesh.position.set(bx, 0.07, bz);
            this.worldBatMesh.rotation.set(Math.PI / 2, this.player.yaw + 0.35, 0);
          } else {
            this.worldBatMesh.position.set(-5.8, 0.65, 8.8);
            this.worldBatMesh.rotation.set(0, 0, 0.25);
          }
          this.worldBatMesh.visible = true;
        }
        this.sound.playClick();
        this.ui.toast(i18n.pick('Put down Baseball Bat.', '已放下棒球棍。'));
        return true;
      }
      if (held.kind === 'ball') {
        this.state.setHeldItem(null);
        if (this.ballMesh && this.ballBody) {
          this.ballMesh.visible = true;
          this.ballBody.type = CANNON.Body.DYNAMIC;
          this.ballBody.collisionResponse = true;
          if (this.state.data.phase === 'lobby') {
            this.ballBody.position.set(dropPos.x, Math.max(0.45, dropPos.y - 0.35), dropPos.z);
            this.ballBody.velocity.set(dir.x * 1.4, 0.4, dir.z * 1.4);
          } else {
            this.ballBody.position.set(this.ballHomePos.x, this.ballHomePos.y, this.ballHomePos.z);
            this.ballBody.velocity.set(0, 0, 0);
          }
          this.ballBody.angularVelocity.set(0, 0, 0);
        }
        this.sound.playBounce(3.2);
        this.ui.toast(i18n.pick('Put down Basketball.', '已放下篮球。'));
        return true;
      }
      if (held.kind === 'item') {
        this.state.setHeldItem(null);
        this.sound.playClick();
        const label = held.id ? i18n.itemName(held.id) : (held.name || '');
        this.ui.toast(i18n.pick(`Put away ${held.name || label}.`, `已收起 ${label}。`));
        return true;
      }
      return false;
    };

    this.player.onThrowHeld = (held, spawnPos, dir, speed) => {
      if (held.kind === 'ball') {
        this.state.setHeldItem(null);
        this.ballMesh.visible = true;
        this.ballBody.type = CANNON.Body.DYNAMIC;
        this.ballBody.collisionResponse = true;
        this.ballBody.position.set(spawnPos.x, spawnPos.y, spawnPos.z);
        this.ballBody.velocity.set(dir.x * speed, dir.y * speed + 2.2, dir.z * speed);
        this.sound.playJump(false);
      } else if (held.kind === 'shop_item') {
        // Check if aiming near the trailer checkout box -> snap it in!
        const boxWorld = new THREE.Vector3();
        this.checkoutBoxMesh.getWorldPosition(boxWorld);
        if (spawnPos.distanceTo(boxWorld) < 6.5) {
          this.placeShopItemInBox(held.slotIndex);
        } else {
          // Return to shelf if tossed elsewhere
          this.state.setHeldItem(null);
          this.rebuildShopShelves();
          this.ui.toast(i18n.pick('Tossed item returned to the shelf — aim near the Checkout Box to buy!', '道具已弹回货架——请对准结账箱投掷以购买！'));
        }
      }
    };

    this.player.onBatSwing = (origin, dir) => {
      // Whack Test Buddy ragdoll if within 3.8m
      const torsoPos = this.testRagdoll.parts.torso.body.position;
      const dist = origin.distanceTo(new THREE.Vector3(torsoPos.x, torsoPos.y, torsoPos.z));
      if (dist < 4.0) {
        this.testRagdoll.whack(dir, CONFIG.PLAYER.BAT_IMPULSE * 12);
        this.ui.toast(i18n.pick('HOMERUN! Test Buddy went full ragdoll!', '全垒打！测试假人飞出去了！'));
      }
      // Also whack basketball if nearby!
      const bPos = this.ballBody.position;
      if (origin.distanceTo(new THREE.Vector3(bPos.x, bPos.y, bPos.z)) < 3.4) {
        this.ballBody.velocity.set(dir.x * 16, Math.max(5, dir.y * 16 + 4), dir.z * 16);
      }
    };
  }

  resetRagdolls() {
    this.testRagdoll.reset();
  }

  update(dt) {
    this.animTime += dt;

    // Blink phone light until answered
    if (this.phoneLight) {
      this.phoneLight.visible = this.state.data.phoneAnswered
        ? false
        : Math.sin(this.animTime * 8) > 0;
    }

    // Moving obstacle course platform
    if (this.movingPlatBody) {
      const px = -25.5 + Math.sin(this.animTime * 1.4) * 2.0;
      this.movingPlatBody.position.set(px, 2.45, -10);
      this.movingPlatMesh.position.set(px, 2.45, -10);
    }

    // Hot tub steam & entry detection
    for (const p of this.steamPuffs) {
      const t = (this.animTime * 0.7 + p.userData.phase) % 2.0;
      p.position.y = 1.15 + t * 1.1;
      p.scale.setScalar(0.7 + t * 0.35);
    }
    const pp = this.player.body.position;
    const ht = this.hotTubBounds;
    const inside = Math.abs(pp.x - ht.cx) < ht.half && Math.abs(pp.z - ht.cz) < ht.half && pp.y < 1.6;
    if (inside && !this.inHotTub) {
      this.inHotTub = true;
      this.sound.playSplash();
      this.particles?.emitSplash(new THREE.Vector3(pp.x, 0.8, pp.z), 22);
      this.ui.toast(i18n.pick('Splash! Chilling in the hot tub before facing the loan shark.', '扑通！在见高利贷前先泡个热水澡。'));
    } else if (!inside) {
      this.inHotTub = false;
    }

    // 3D Ball Finder Beacon tracks loose basketball + auto-returns if out of bounds
    if (this.ballBeacon && this.ballMesh) {
      this.ballBeacon.visible = this.ballMesh.visible;
      if (this.ballMesh.visible) {
        const bp = this.ballMesh.position;
        this.ballBeacon.position.set(bp.x, Math.max(0.06, bp.y) + Math.sin(this.animTime * 4.5) * 0.14, bp.z);
        this.ballBeacon.rotation.y += dt * 2.2;
        if (bp.y < -4 || Math.abs(bp.x) > 32 || Math.abs(bp.z) > 28) {
          this.ballBody.position.set(this.ballHomePos.x, this.ballHomePos.y, this.ballHomePos.z);
          this.ballBody.velocity.set(0, 0, 0);
        }
      }
    }

    // Basketball hoop sensor
    if (this.hoopCooldown > 0) this.hoopCooldown -= dt;
    if (this.ballMesh.visible && this.hoopCooldown <= 0) {
      const bp = this.ballBody.position;
      const d = Math.hypot(bp.x - this.hoopSensorPos.x, bp.z - this.hoopSensorPos.z);
      if (d < 0.55 && Math.abs(bp.y - this.hoopSensorPos.y) < 0.4 && this.ballBody.velocity.y < 0) {
        this.hoopCooldown = 1.5;
        this.state.data.lobbyStats.hoopsScored++;
        this.state.emit('stateChanged', this.state.data);
        this.sound.playSwish();
        this.particles?.emitSparkles(this.hoopSensorPos.clone(), 0xfacc15, 24);
        this.ui.toast(`SWISH! ${i18n.t('signs.hoops', { score: this.state.data.lobbyStats.hoopsScored })}`);
      }
    }

    if (this.vendorChar) this.vendorChar.update(dt, 0, false);
    if (this.trailerKeeperChar) this.trailerKeeperChar.update(dt, 0, false);

    // Subtle idle animations for displayed shop item 3D models
    for (const m of this.shelfMeshes) {
      if (m.visible) updateItemModel(m, dt, this.animTime);
    }

    // Plushie squish animation
    for (const g of this.plushies) {
      if (g.userData.squish > 0) {
        g.userData.squish = Math.max(0, g.userData.squish - dt * 3.5);
        const s = Math.sin(g.userData.squish * Math.PI);
        g.scale.set(1 + s * 0.35, 1 - s * 0.32, 1 + s * 0.35);
        g.position.y = g.userData.baseY + s * 0.25;
      } else {
        g.scale.set(1, 1, 1);
        g.position.y = g.userData.baseY;
      }
    }
  }
}
