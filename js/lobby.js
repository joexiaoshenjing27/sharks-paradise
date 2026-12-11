import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { CONFIG } from './config.js';
import { i18n } from './i18n.js';
import { MATS, FONT_STACK, createRoundedBoxGeometry, createHighResLathe } from './materials.js';
import { StylizedCharacter } from './characters.js';
import { createItemModel, updateItemModel } from './item_models.js';

const LOBBY_SIGN_MAP = {
  'ITEM TRAILER': 'signs.itemTrailer',
  'SHARK PHONE': 'signs.sharkPhone',
  'BODY SHREDDER': 'signs.bodyShredder',
  'SECOND-HAND SHOP': 'signs.wardrobe',
  'OBSTACLE COURSE': 'signs.obstacle',
};

function makeSignTexture(textOrFn, bg = '#1e293b', fg = '#facc15', subOrFn = '') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

  const draw = () => {
    const rawText = typeof textOrFn === 'function' ? textOrFn() : textOrFn;
    const key = typeof textOrFn === 'string' ? LOBBY_SIGN_MAP[String(rawText).toUpperCase()] : null;
    const mainLabel = key ? i18n.t(key) : rawText;
    const subLabel = typeof subOrFn === 'function' ? subOrFn() : subOrFn;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.strokeStyle = fg;
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, c.width - 20, c.height - 20);
    ctx.fillStyle = fg;
    ctx.font = `900 40px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(mainLabel, c.width / 2, subLabel ? 76 : 96, c.width - 40);
    if (subLabel) {
      ctx.fillStyle = '#ffffff';
      ctx.font = `700 24px ${FONT_STACK}`;
      ctx.fillText(subLabel, c.width / 2, 138, c.width - 40);
    }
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

  buildNeighborhoodDressing() {
    // Bevelled veined marble central plaza with gold inlay curb
    const plaza = new THREE.Mesh(
      createRoundedBoxGeometry(5.4, 0.06, 16.5, 0.025, 4),
      MATS.marble('#dce3ec', '#8b9ab0')
    );
    plaza.position.set(0, 0.03, 2.5);
    plaza.receiveShadow = true;
    this.root.add(plaza);

    // Ornate lathe-turned street lamps (32 segments) with glass lantern globes
    const lampCoords = [[-3.4, 8.5], [3.4, 8.5], [-3.4, 1.5], [3.4, 1.5], [-9.5, -2.5], [9.5, -2.5]];
    const lampPostGeo = createHighResLathe([
      [0.32, 0.0], [0.30, 0.14], [0.22, 0.24], [0.14, 0.42],
      [0.10, 1.2], [0.08, 3.35], [0.16, 3.50], [0.12, 3.58],
    ], 32);
    const bulbGeo = new THREE.SphereGeometry(0.18, 24, 18);
    const globeGeo = new THREE.SphereGeometry(0.28, 28, 22);
    const capGeo = createHighResLathe([
      [0.34, 0.0], [0.28, 0.08], [0.14, 0.20], [0.04, 0.30], [0.004, 0.34],
    ], 32);
    const bulbMat = MATS.neon(0xfef08a, 1.85);
    const castIronMat = MATS.satinMetal(0x334155);
    for (const [lx, lz] of lampCoords) {
      const lamp = new THREE.Group();
      lamp.position.set(lx, 0, lz);
      const pole = new THREE.Mesh(lampPostGeo, castIronMat);
      pole.castShadow = true;
      const bulb = new THREE.Mesh(bulbGeo, bulbMat);
      bulb.position.y = 3.80;
      const globe = new THREE.Mesh(globeGeo, MATS.glass());
      globe.position.y = 3.80;
      const cap = new THREE.Mesh(capGeo, MATS.gold());
      cap.position.y = 4.02;
      lamp.add(pole, bulb, globe, cap);
      this.root.add(lamp);
    }

    // Lush sculpted trees with smooth walnut trunks & high-subdivision multi-lobed foliage
    const treeCoords = [[-19, 13], [-18, -11], [19, 12], [18, -12], [-15, 15], [14, 15]];
    const trunkMat = MATS.lacqueredWood('walnut');
    const leafMat1 = MATS.foliage(0x15803d);
    const leafMat2 = MATS.foliage(0x22c55e);
    const leafMat3 = MATS.foliage(0x16a34a);
    const trunkGeo = createHighResLathe([
      [0.44, 0.0], [0.34, 0.35], [0.28, 1.1], [0.23, 2.0], [0.18, 2.45],
    ], 28);
    const canopyGeo1 = new THREE.IcosahedronGeometry(1.42, 3);
    const canopyGeo2 = new THREE.IcosahedronGeometry(1.06, 3);
    const canopyGeo3 = new THREE.IcosahedronGeometry(0.92, 3);
    for (const [tx, tz] of treeCoords) {
      const tree = new THREE.Group();
      tree.position.set(tx, 0, tz);
      const trunk = new THREE.Mesh(trunkGeo, trunkMat);
      trunk.castShadow = true;
      const c1 = new THREE.Mesh(canopyGeo1, leafMat1);
      c1.position.set(0, 2.85, 0);
      c1.scale.set(1.08, 0.88, 1.04);
      c1.castShadow = true;
      const c2 = new THREE.Mesh(canopyGeo2, leafMat2);
      c2.position.set(0.45, 3.62, 0.25);
      c2.castShadow = true;
      const c3 = new THREE.Mesh(canopyGeo3, leafMat3);
      c3.position.set(-0.52, 3.32, -0.28);
      tree.add(trunk, c1, c2, c3);
      this.root.add(tree);
    }

    this.vendorChar = new StylizedCharacter({ npcRole: 'goatee_vendor', outfitColor: 0x15803d, skinColor: 0xfed7aa });
    this.vendorChar.root.position.set(-10.2, 0, -4.6);
    this.vendorChar.root.rotation.y = 0.55;
    this.root.add(this.vendorChar.root);
  }

  buildEnvironment() {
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

    // Sculpted neighborhood picket fence (bevelled rails + rounded posts with finials)
    const fenceMat = MATS.stucco(0xfef3c7);
    const postGeo = new THREE.CylinderGeometry(0.11, 0.13, 1.85, 20);
    const finialGeo = new THREE.SphereGeometry(0.13, 20, 16);
    const buildFenceRun = (x0, z0, x1, z1, collideCenter, collideSize) => {
      const len = Math.hypot(x1 - x0, z1 - z0);
      const angle = Math.atan2(x1 - x0, z1 - z0);
      const railGroup = new THREE.Group();
      railGroup.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2);
      railGroup.rotation.y = angle;
      // Lower plinth + two smooth bevelled rails + top cap rail
      for (const [ry, rh, rw] of [[0.22, 0.36, 0.24], [0.85, 0.18, 0.16], [1.42, 0.18, 0.16], [1.72, 0.12, 0.26]]) {
        const rail = new THREE.Mesh(createRoundedBoxGeometry(rw, rh, len, 0.04, 4), fenceMat);
        rail.position.y = ry;
        rail.castShadow = true;
        rail.receiveShadow = true;
        railGroup.add(rail);
      }
      const steps = Math.max(4, Math.round(len / 3.2));
      for (let i = 0; i <= steps; i++) {
        const zOff = -len / 2 + (i / steps) * len;
        const post = new THREE.Mesh(postGeo, fenceMat);
        post.position.set(0, 0.925, zOff);
        post.castShadow = true;
        const cap = new THREE.Mesh(finialGeo, MATS.gold());
        cap.position.set(0, 1.90, zOff);
        railGroup.add(post, cap);
      }
      this.root.add(railGroup);
      this.physics.addStaticBox(collideCenter[0], 0.9, collideCenter[1], collideSize[0], 1.8, collideSize[1]);
    };
    buildFenceRun(-29, 24, 29, 24, [0, 24], [60, 0.4]);
    buildFenceRun(-29, -22, -29, 24, [-29, 1], [0.4, 46]);
    buildFenceRun(29, -22, 29, 24, [29, 1], [0.4, 46]);

    // Sculpted perimeter trees (lathe trunks + multi-sphere smooth foliage)
    const treePositions = [[-25, 12], [22, 17], [-24, -8], [23, -10], [18, 20], [-25, 22]];
    const bigTrunkGeo = createHighResLathe([
      [0.54, 0.0], [0.42, 0.5], [0.36, 1.6], [0.28, 2.7],
    ], 28);
    const bigLeafGeo = new THREE.IcosahedronGeometry(1.95, 3);
    const subLeafGeo = new THREE.IcosahedronGeometry(1.35, 3);
    const barkMat = MATS.lacqueredWood('walnut');
    const leafA = MATS.foliage(0x16a34a);
    const leafB = MATS.foliage(0x22c55e);
    for (const [tx, tz] of treePositions) {
      const trunk = new THREE.Mesh(bigTrunkGeo, barkMat);
      trunk.position.set(tx, 0, tz);
      trunk.castShadow = true;
      const l1 = new THREE.Mesh(bigLeafGeo, leafA);
      l1.position.set(tx, 3.6, tz);
      l1.scale.set(1.1, 0.92, 1.05);
      l1.castShadow = true;
      const l2 = new THREE.Mesh(subLeafGeo, leafB);
      l2.position.set(tx + 0.75, 4.45, tz + 0.45);
      this.root.add(trunk, l1, l2);
      this.physics.addStaticBox(tx, 1.3, tz, 0.9, 2.6, 0.9);
    }

    // Sculpted neighborhood houses across the street (bevelled stucco, gable roof, windows, door, chimney)
    const houseColors = [0xfda4af, 0x93c5fd, 0xfde047];
    const roofColors = [0xb91c1c, 0x1d4ed8, 0x92400e];
    [-18, 0, 18].forEach((hx, i) => {
      const hGroup = new THREE.Group();
      hGroup.position.set(hx, 0, -26);
      // Foundation plinth
      const plinth = new THREE.Mesh(createRoundedBoxGeometry(8.4, 0.55, 6.4, 0.08, 4), MATS.concrete(0x94a3b8));
      plinth.position.y = 0.275;
      plinth.receiveShadow = true;
      // Stucco main walls
      const walls = new THREE.Mesh(createRoundedBoxGeometry(8.0, 4.7, 6.0, 0.14, 5), MATS.stucco(houseColors[i]));
      walls.position.y = 2.85;
      walls.castShadow = true;
      walls.receiveShadow = true;
      // Pitched extruded gable roof with eaves overhang
      const roofShape = new THREE.Shape();
      roofShape.moveTo(-4.6, 0);
      roofShape.lineTo(0, 2.8);
      roofShape.lineTo(4.6, 0);
      roofShape.closePath();
      const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
        depth: 6.7, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 4,
      });
      roofGeo.center();
      const roof = new THREE.Mesh(roofGeo, MATS.painted(roofColors[i]));
      roof.position.set(0, 6.45, 0);
      roof.castShadow = true;
      // Chimney
      const chimney = new THREE.Mesh(createRoundedBoxGeometry(0.95, 2.2, 0.95, 0.06, 4), MATS.stucco(0x7c2d12));
      chimney.position.set(2.3, 6.8, -1.2);
      // Rounded door + brass knob
      const door = new THREE.Mesh(createRoundedBoxGeometry(1.35, 2.4, 0.16, 0.06, 4), MATS.lacqueredWood('mahogany'));
      door.position.set(0, 1.72, 3.02);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.08, 18, 14), MATS.gold());
      knob.position.set(0.42, 1.65, 3.14);
      // Warm lit framed windows
      const winFrameMat = MATS.stucco(0xffffff);
      const winGlassMat = MATS.neon(0xfef3c7, 0.85);
      for (const wx of [-2.4, 2.4]) {
        const wf = new THREE.Mesh(createRoundedBoxGeometry(1.45, 1.35, 0.16, 0.05, 4), winFrameMat);
        wf.position.set(wx, 3.1, 3.01);
        const wg = new THREE.Mesh(createRoundedBoxGeometry(1.18, 1.08, 0.08, 0.03, 3), winGlassMat);
        wg.position.set(wx, 3.1, 3.07);
        hGroup.add(wf, wg);
      }
      hGroup.add(plinth, walls, roof, chimney, door, knob);
      this.root.add(hGroup);
      this.physics.addStaticBox(hx, 2.5, -26, 8, 5, 6);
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

    // Stepped 40-seg veined marble monument pedestal with gold molding rings
    const pedGeo = createHighResLathe([
      [1.82, 0.0], [1.80, 0.16], [1.66, 0.24], [1.56, 0.34],
      [1.46, 0.88], [1.52, 0.98], [1.44, 1.10], [0.01, 1.10],
    ], 40);
    const ped = new THREE.Mesh(pedGeo, MATS.marble('#cbd5e1', '#64748b'));
    ped.castShadow = true;
    ped.receiveShadow = true;
    group.add(ped);

    const pedGold1 = new THREE.Mesh(new THREE.TorusGeometry(1.62, 0.045, 16, 48), MATS.gold());
    pedGold1.rotation.x = Math.PI / 2;
    pedGold1.position.y = 0.24;
    const pedGold2 = new THREE.Mesh(new THREE.TorusGeometry(1.48, 0.045, 16, 48), MATS.gold());
    pedGold2.rotation.x = Math.PI / 2;
    pedGold2.position.y = 1.04;
    group.add(pedGold1, pedGold2);

    // Smooth sculpted glossy clearcoat Shark sculpture rising from marble plinth
    const sharkMat = MATS.carPaint(0x0284c7);
    const bellyMat = MATS.ceramic(0xe0f2fe);
    const sharkBodyGeo = createHighResLathe([
      [0.01, 0.0], [0.95, 0.05], [1.04, 0.45], [0.98, 1.15],
      [0.86, 1.85], [0.68, 2.45], [0.42, 2.88], [0.16, 3.12], [0.004, 3.18],
    ], 44);
    const sharkBody = new THREE.Mesh(sharkBodyGeo, sharkMat);
    sharkBody.position.set(0, 0.98, -0.04);
    sharkBody.rotation.x = 0.16;
    sharkBody.castShadow = true;
    group.add(sharkBody);

    // Swept sculpted dorsal fin + twin pectoral fins using ExtrudeGeometry
    const finShape = new THREE.Shape();
    finShape.moveTo(0, 0);
    finShape.quadraticCurveTo(0.32, 0.55, 0.05, 1.12);
    finShape.quadraticCurveTo(-0.34, 0.65, -0.45, 0);
    finShape.closePath();
    const finGeo = new THREE.ExtrudeGeometry(finShape, {
      depth: 0.10, bevelEnabled: true, bevelSize: 0.035, bevelThickness: 0.035, bevelSegments: 4, curveSegments: 16,
    });
    finGeo.center();
    const dorsalFin = new THREE.Mesh(finGeo, sharkMat);
    dorsalFin.rotation.y = Math.PI / 2;
    dorsalFin.position.set(0, 2.65, -0.78);
    dorsalFin.rotation.x = -0.35;
    dorsalFin.castShadow = true;
    group.add(dorsalFin);

    for (const sx of [-1, 1]) {
      const pec = new THREE.Mesh(finGeo, sharkMat);
      pec.scale.set(0.68, 0.68, 0.85);
      pec.position.set(sx * 0.92, 1.92, 0.10);
      pec.rotation.set(0.18, sx * 0.4, -sx * 1.12);
      pec.castShadow = true;
      group.add(pec);
    }

    // Smooth belly, expressive glossy eyes, and toothy shark grin parented cleanly onto sharkBody
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.68, 32, 24), bellyMat);
    belly.position.set(0, 1.15, 0.56);
    belly.scale.set(0.84, 1.24, 0.62);
    sharkBody.add(belly);

    for (const sx of [-1, 1]) {
      const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.145, 24, 18), MATS.ceramic(0xffffff));
      sclera.position.set(sx * 0.42, 2.02, 0.64);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.088, 22, 16), MATS.glossyPlastic(0x09090b));
      eye.position.set(sx * 0.45, 2.02, 0.74);
      const glint = new THREE.Mesh(new THREE.SphereGeometry(0.028, 16, 12), MATS.ceramic(0xffffff));
      glint.position.set(sx * 0.43, 2.06, 0.81);
      sharkBody.add(sclera, eye, glint);
    }
    // Curved jaw & ivory teeth
    const mouthCavity = new THREE.Mesh(new THREE.SphereGeometry(0.42, 24, 18), MATS.painted(0x7f1d1d));
    mouthCavity.scale.set(1.18, 0.40, 0.55);
    mouthCavity.position.set(0, 1.62, 0.76);
    sharkBody.add(mouthCavity);
    const toothGeo = new THREE.ConeGeometry(0.048, 0.13, 18);
    const toothMat = MATS.ceramic(0xfffbeb);
    for (let i = -3; i <= 3; i++) {
      const t = new THREE.Mesh(toothGeo, toothMat);
      t.rotation.x = Math.PI;
      t.position.set(i * 0.105, 1.70, 0.94 - Math.abs(i) * 0.036);
      sharkBody.add(t);
    }

    // Glossy red bevelled retro Payphone mounted on pedestal front
    const phoneBox = new THREE.Mesh(
      createRoundedBoxGeometry(0.58, 0.82, 0.34, 0.06, 5),
      MATS.carPaint(0xdc2626)
    );
    phoneBox.position.set(0, 1.26, 1.30);
    phoneBox.castShadow = true;
    const faceplate = new THREE.Mesh(
      createRoundedBoxGeometry(0.42, 0.60, 0.06, 0.02, 4),
      MATS.brushedSteel()
    );
    faceplate.position.set(0, 1.26, 1.46);
    const handsetBar = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.34, 12, 24), MATS.glossyPlastic(0x18181b));
    handsetBar.position.set(-0.20, 1.28, 1.47);
    const earCupTop = new THREE.Mesh(new THREE.SphereGeometry(0.072, 20, 16), MATS.glossyPlastic(0x18181b));
    earCupTop.position.set(-0.20, 1.48, 1.48);
    const earCupBot = earCupTop.clone();
    earCupBot.position.y = 1.08;
    group.add(phoneBox, faceplate, handsetBar, earCupTop, earCupBot);

    this.phoneLight = new THREE.Mesh(
      new THREE.SphereGeometry(0.13, 24, 18),
      MATS.neon(0xfef08a, 1.9)
    );
    this.phoneLight.position.set(0, 1.76, 1.30);
    const beaconRim = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.06, 28), MATS.chrome());
    beaconRim.position.set(0, 1.68, 1.30);
    group.add(this.phoneLight, beaconRim);

    // Floating bevelled neon sign above statue
    const signFrame = new THREE.Mesh(
      createRoundedBoxGeometry(3.32, 1.22, 0.14, 0.04, 4),
      MATS.satinMetal(0x1e293b)
    );
    signFrame.position.set(0, 4.72, -0.05);
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 1.1),
      new THREE.MeshBasicMaterial({ map: makeSignTexture(() => i18n.pick('LOAN SHARK', '高利贷鲨鱼'), '#0f172a', '#38bdf8', () => i18n.pick('ANSWER PHONE', '接听电话')), side: THREE.DoubleSide })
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

    // Streamlined retro Airstream/trailer hull recessed slightly behind shopkeeper bay
    const hull = new THREE.Mesh(
      createRoundedBoxGeometry(7.2, 3.25, 2.6, 0.34, 6),
      MATS.carPaint(0xf1f5f9)
    );
    hull.position.set(0, 2.08, -0.35);
    hull.castShadow = true;
    hull.receiveShadow = true;
    group.add(hull);

    // Glossy crimson accent band + chrome beltline
    const stripe = new THREE.Mesh(
      createRoundedBoxGeometry(7.28, 0.56, 2.68, 0.14, 5),
      MATS.carPaint(0xdc2626)
    );
    stripe.position.set(0, 1.24, -0.35);
    const chromeBelt = new THREE.Mesh(
      createRoundedBoxGeometry(7.32, 0.08, 2.72, 0.03, 4),
      MATS.chrome()
    );
    chromeBelt.position.set(0, 1.56, -0.35);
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

    // Crisp red-and-cream striped awning with compact rounded valance + chrome support poles
    const awningGroup = new THREE.Group();
    awningGroup.position.set(0, 3.42, 1.85);
    awningGroup.rotation.x = 0.22;
    const stripeW = 6.8 / 9;
    for (let i = 0; i < 9; i++) {
      const mat = i % 2 === 0 ? MATS.fabric(0xdc2626) : MATS.fabric(0xfef3c7);
      const seg = new THREE.Mesh(createRoundedBoxGeometry(stripeW - 0.015, 0.14, 2.25, 0.04, 4), mat);
      seg.position.x = -3.4 + stripeW * (i + 0.5);
      seg.castShadow = true;
      awningGroup.add(seg);
      const valance = new THREE.Mesh(createRoundedBoxGeometry(stripeW - 0.03, 0.20, 0.06, 0.025, 4), mat);
      valance.position.set(seg.position.x, -0.10, 1.12);
      awningGroup.add(valance);
    }
    group.add(awningGroup);
    for (const sx of [-3.1, 3.1]) {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 2.20, 20), MATS.chrome());
      strut.position.set(sx, 2.15, 2.62);
      group.add(strut);
    }

    // Bevelled lacquered mahogany counter with brass trim lip
    const counterBase = new THREE.Mesh(
      createRoundedBoxGeometry(6.3, 1.02, 0.84, 0.07, 4),
      MATS.lacqueredWood('walnut')
    );
    counterBase.position.set(0, 0.51, 2.25);
    counterBase.castShadow = true;
    counterBase.receiveShadow = true;
    const counterTop = new THREE.Mesh(
      createRoundedBoxGeometry(6.52, 0.12, 0.98, 0.04, 5),
      MATS.lacqueredWood('mahogany')
    );
    counterTop.position.set(0, 1.05, 2.25);
    counterTop.castShadow = true;
    counterTop.receiveShadow = true;
    group.add(counterBase, counterTop);

    // Smooth Stylized Shopkeeper standing cleanly behind the mahogany counter
    this.trailerKeeperChar = new StylizedCharacter({ npcRole: 'goatee_vendor', outfitColor: 0x16a34a, skinColor: 0xffd6a5 });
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

    // Bevelled pastel boutique facade with cornice & stone base
    const basePlinth = new THREE.Mesh(createRoundedBoxGeometry(5.7, 0.35, 4.4, 0.06, 4), MATS.marble('#e2e8f0', '#94a3b8'));
    basePlinth.position.y = 0.175;
    const booth = new THREE.Mesh(
      createRoundedBoxGeometry(5.5, 3.45, 4.2, 0.18, 5),
      MATS.stucco(0xf9a8d4)
    );
    booth.position.y = 1.90;
    booth.castShadow = true;
    booth.receiveShadow = true;
    const roofCap = new THREE.Mesh(createRoundedBoxGeometry(5.85, 0.28, 4.55, 0.08, 4), MATS.painted(0x831843));
    roofCap.position.y = 3.68;
    group.add(basePlinth, booth, roofCap);

    // Boutique canopy & gilded display window
    const canopy = new THREE.Mesh(createRoundedBoxGeometry(4.8, 0.14, 1.25, 0.05, 4), MATS.fabric(0xbe185d));
    canopy.position.set(0, 3.15, 2.55);
    canopy.rotation.x = 0.24;
    const winFrame = new THREE.Mesh(createRoundedBoxGeometry(1.4, 1.35, 0.14, 0.04, 4), MATS.gold());
    winFrame.position.set(1.75, 1.95, 2.12);
    const winGlass = new THREE.Mesh(createRoundedBoxGeometry(1.22, 1.18, 0.06, 0.02, 3), MATS.glass());
    winGlass.position.set(1.75, 1.95, 2.17);
    group.add(canopy, winFrame, winGlass);

    const signFrame = new THREE.Mesh(createRoundedBoxGeometry(4.56, 1.44, 0.14, 0.05, 4), MATS.gold());
    signFrame.position.set(0, 4.35, 2.08);
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(4.4, 1.3),
      new THREE.MeshBasicMaterial({ map: makeSignTexture(() => i18n.pick('THRIFT & WARDROBE', '二手店与衣柜'), '#831843', '#fef08a', () => i18n.pick('COSMETICS SHOP', '外观商店')), side: THREE.DoubleSide })
    );
    sign.position.set(0, 4.35, 2.17);
    group.add(signFrame, sign);

    // Sculpted bevelled walnut double-door wardrobe cabinet with brass handles
    const wardrobe = new THREE.Group();
    wardrobe.position.set(0, 0, 2.5);
    const cabBody = new THREE.Mesh(createRoundedBoxGeometry(1.72, 2.38, 0.80, 0.08, 5), MATS.lacqueredWood('walnut'));
    cabBody.position.y = 1.19;
    cabBody.castShadow = true;
    const cabCrown = new THREE.Mesh(createRoundedBoxGeometry(1.86, 0.14, 0.90, 0.05, 4), MATS.lacqueredWood('mahogany'));
    cabCrown.position.y = 2.42;
    for (const sx of [-1, 1]) {
      const doorPanel = new THREE.Mesh(createRoundedBoxGeometry(0.72, 1.96, 0.06, 0.02, 4), MATS.lacqueredWood('mahogany'));
      doorPanel.position.set(sx * 0.40, 1.22, 0.41);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.055, 20, 16), MATS.gold());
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

    const obsidianPaint = MATS.carPaint(0x0f172a);
    const goldMat = MATS.gold();
    const chromeMat = MATS.chrome();

    // Sculpted lower stretch chassis with rounded fenders & bumpers
    const body = new THREE.Mesh(createRoundedBoxGeometry(9.2, 1.18, 2.38, 0.24, 6), obsidianPaint);
    body.position.y = 1.02;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    // Aerodynamic rounded upper greenhouse + tinted glass windows
    const cabin = new THREE.Mesh(createRoundedBoxGeometry(6.1, 0.92, 2.06, 0.24, 6), obsidianPaint);
    cabin.position.set(-0.25, 1.96, 0);
    cabin.castShadow = true;
    group.add(cabin);

    const sideWin = new THREE.Mesh(createRoundedBoxGeometry(5.35, 0.56, 2.12, 0.10, 4), MATS.glass());
    sideWin.position.set(-0.25, 1.98, 0);
    const windshields = new THREE.Mesh(createRoundedBoxGeometry(6.18, 0.56, 1.66, 0.10, 4), MATS.glass());
    windshields.position.set(-0.25, 1.98, 0);
    group.add(sideWin, windshields);

    // Gold beltline molding, front radiator grille, chrome bumpers
    const trim = new THREE.Mesh(createRoundedBoxGeometry(9.32, 0.12, 2.44, 0.04, 4), goldMat);
    trim.position.y = 0.78;
    const frontBumper = new THREE.Mesh(createRoundedBoxGeometry(0.28, 0.28, 2.42, 0.08, 4), chromeMat);
    frontBumper.position.set(4.62, 0.62, 0);
    const rearBumper = frontBumper.clone();
    rearBumper.position.x = -4.62;
    const grille = new THREE.Mesh(createRoundedBoxGeometry(0.14, 0.52, 1.12, 0.04, 4), goldMat);
    grille.position.set(4.60, 1.08, 0);
    group.add(trim, frontBumper, rearBumper, grille);

    // Glowing twin headlights & crimson taillights
    const hlGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.10, 24);
    for (const lz of [-0.78, 0.78]) {
      const hl = new THREE.Mesh(hlGeo, MATS.neon(0xfef08a, 1.8));
      hl.rotation.z = Math.PI / 2;
      hl.position.set(4.62, 1.08, lz);
      const tl = new THREE.Mesh(createRoundedBoxGeometry(0.10, 0.22, 0.44, 0.04, 3), MATS.neon(0xef4444, 1.6));
      tl.position.set(-4.62, 1.08, lz);
      group.add(hl, tl);
    }

    // 36-seg rubber tires with gold 5-spoke alloy rims
    const tireGeo = new THREE.TorusGeometry(0.36, 0.14, 16, 36);
    const rimGeo = new THREE.CylinderGeometry(0.26, 0.26, 0.28, 28);
    [-3.1, 3.1].forEach((wx) => {
      [-1.16, 1.16].forEach((wz) => {
        const tire = new THREE.Mesh(tireGeo, MATS.painted(0x111827));
        tire.position.set(wx, 0.50, wz);
        const rim = new THREE.Mesh(rimGeo, goldMat);
        rim.rotation.x = Math.PI / 2;
        rim.position.set(wx, 0.50, wz);
        group.add(tire, rim);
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
      MATS.painted(0x2563eb)
    );
    court.position.set(cx, 0.025, cz);
    court.receiveShadow = true;
    this.root.add(court);

    // Paint key
    const key = new THREE.Mesh(
      createRoundedBoxGeometry(4.2, 0.02, 5.0, 0.01, 2),
      MATS.painted(0xf97316)
    );
    key.position.set(cx, 0.052, cz + 3.6);
    this.root.add(key);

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

    // Glossy bevelled stepping pads
    this.addBoxMesh(2.6, 0.5, 2.6, 0xec4899, ox, 0.65, oz, true, 0, MATS.glossyPlastic(0xec4899), 0.12);
    this.addBoxMesh(2.4, 0.5, 2.4, 0xa855f7, ox - 3.6, 1.55, oz, true, 0, MATS.glossyPlastic(0xa855f7), 0.12);

    // Bevelled glossy moving platform (kinematic)
    this.movingPlatMesh = new THREE.Mesh(
      createRoundedBoxGeometry(2.6, 0.45, 2.6, 0.10, 5),
      MATS.glossyPlastic(0x06b6d4)
    );
    this.movingPlatMesh.castShadow = true;
    this.root.add(this.movingPlatMesh);
    this.movingPlatBody = this.physics.addKinematicBox(ox - 7.5, 2.45, oz, 2.6, 0.45, 2.6);

    // Bevelled golden balance beam + summit platform
    this.addBoxMesh(0.75, 0.35, 5.2, 0xfacc15, ox - 7.5, 3.1, oz - 4.2, true, 0, MATS.gold(), 0.08);
    this.addBoxMesh(3.4, 0.6, 3.4, 0x22c55e, ox - 7.5, 3.55, oz - 8.2, true, 0, MATS.glossyPlastic(0x22c55e), 0.14);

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
