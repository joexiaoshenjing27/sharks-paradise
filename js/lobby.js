import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { CONFIG } from './config.js';
import { i18n } from './i18n.js';
import { MATS, FONT_STACK, createRoundedBoxGeometry } from './materials.js';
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

  addBoxMesh(w, h, d, color, x, y, z, collide = true, rotY = 0) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshToonMaterial({ color })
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
    const plaza = new THREE.Mesh(
      new THREE.BoxGeometry(5.4, 0.04, 16.5),
      MATS.marble('#cbd5e1', '#94a3b8')
    );
    plaza.position.set(0, 0.02, 2.5);
    plaza.receiveShadow = true;
    this.root.add(plaza);

    const lampCoords = [[-3.4, 8.5], [3.4, 8.5], [-3.4, 1.5], [3.4, 1.5], [-9.5, -2.5], [9.5, -2.5]];
    const poleGeo = new THREE.CylinderGeometry(0.08, 0.11, 3.8, 10);
    const bulbGeo = new THREE.SphereGeometry(0.24, 12, 12);
    const bulbMat = MATS.neon(0xfef08a, 2.2);
    for (const [lx, lz] of lampCoords) {
      const lamp = new THREE.Group();
      lamp.position.set(lx, 0, lz);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.25, 10), MATS.brushedSteel());
      base.position.y = 0.125;
      const pole = new THREE.Mesh(poleGeo, MATS.brushedSteel());
      pole.position.y = 1.9;
      pole.castShadow = true;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.24, 8), MATS.gold());
      cap.position.y = 4.08;
      const bulb = new THREE.Mesh(bulbGeo, bulbMat);
      bulb.position.y = 3.82;
      lamp.add(base, pole, bulb, cap);
      this.root.add(lamp);
    }

    const treeCoords = [[-19, 13], [-18, -11], [19, 12], [18, -12], [-15, 15], [14, 15]];
    const trunkMat = MATS.lacqueredWood('walnut');
    const leafMat1 = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.78 });
    const leafMat2 = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.72 });
    for (const [tx, tz] of treeCoords) {
      const tree = new THREE.Group();
      tree.position.set(tx, 0, tz);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.36, 2.2, 10), trunkMat);
      trunk.position.y = 1.1;
      trunk.castShadow = true;
      const c1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.45, 1), leafMat1);
      c1.position.y = 2.8;
      c1.castShadow = true;
      const c2 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.05, 1), leafMat2);
      c2.position.set(0.35, 3.65, 0.2);
      tree.add(trunk, c1, c2);
      this.root.add(tree);
    }

    this.vendorChar = new StylizedCharacter({ npcRole: 'goatee_vendor', outfitColor: 0x15803d, skinColor: 0xfed7aa });
    this.vendorChar.root.position.set(-10.2, 0, -4.6);
    this.vendorChar.root.rotation.y = 0.55;
    this.root.add(this.vendorChar.root);
  }

  buildEnvironment() {
    // Grass yard
    const grass = new THREE.Mesh(
      new THREE.PlaneGeometry(110, 110),
      new THREE.MeshToonMaterial({ color: 0x4ade80 })
    );
    grass.rotation.x = -Math.PI / 2;
    grass.receiveShadow = true;
    this.root.add(grass);

    // Asphalt street for the limo
    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(110, 9),
      new THREE.MeshToonMaterial({ color: 0x334155 })
    );
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0.02, -16);
    road.receiveShadow = true;
    this.root.add(road);

    // Yellow road dashes
    for (let x = -40; x <= 40; x += 6) {
      const dash = new THREE.Mesh(
        new THREE.PlaneGeometry(3, 0.35),
        new THREE.MeshBasicMaterial({ color: 0xfacc15 })
      );
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(x, 0.03, -16);
      this.root.add(dash);
    }

    // Sidewalk path from spawn to shark statue to limo
    const walk = new THREE.Mesh(
      new THREE.PlaneGeometry(4.2, 24),
      new THREE.MeshToonMaterial({ color: 0xd6d3d1 })
    );
    walk.rotation.x = -Math.PI / 2;
    walk.position.set(0, 0.025, 0);
    walk.receiveShadow = true;
    this.root.add(walk);

    // Cartoon neighborhood fence around the yard
    const fenceColor = 0xfef3c7;
    this.addBoxMesh(60, 1.8, 0.4, fenceColor, 0, 0.9, 24, true);
    this.addBoxMesh(0.4, 1.8, 46, fenceColor, -29, 0.9, 1, true);
    this.addBoxMesh(0.4, 1.8, 46, fenceColor, 29, 0.9, 1, true);

    // Stylized cartoon trees & houses in the background
    const treePositions = [[-25, 12], [22, 17], [-24, -8], [23, -10], [18, 20], [-25, 22]];
    for (const [tx, tz] of treePositions) {
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.35, 0.48, 2.6, 8),
        new THREE.MeshToonMaterial({ color: 0x92400e })
      );
      trunk.position.set(tx, 1.3, tz);
      trunk.castShadow = true;
      const leaves = new THREE.Mesh(
        new THREE.DodecahedronGeometry(2.0, 0),
        new THREE.MeshToonMaterial({ color: 0x22c55e })
      );
      leaves.position.set(tx, 3.6, tz);
      leaves.castShadow = true;
      this.root.add(trunk, leaves);
      this.physics.addStaticBox(tx, 1.3, tz, 0.9, 2.6, 0.9);
    }

    // Cheerful cartoon background houses across the street
    const houseColors = [0xfda4af, 0x93c5fd, 0xfde047];
    [-18, 0, 18].forEach((hx, i) => {
      this.addBoxMesh(8, 5, 6, houseColors[i], hx, 2.5, -26, true);
      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(6.2, 3.2, 4),
        new THREE.MeshToonMaterial({ color: 0xdc2626 })
      );
      roof.position.set(hx, 6.6, -26);
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = true;
      this.root.add(roof);
    });
  }

  buildCardboardBox() {
    const boxGroup = new THREE.Group();
    boxGroup.position.set(0, 0, 10);
    const mat = new THREE.MeshToonMaterial({ color: 0xc28e5c, side: THREE.DoubleSide });

    const wallGeo = new THREE.BoxGeometry(1.5, 1.2, 0.08);
    const front = new THREE.Mesh(wallGeo, mat); front.position.set(0, 0.6, -0.75);
    const back  = new THREE.Mesh(wallGeo, mat); back.position.set(0, 0.6, 0.75);
    const sideGeo = new THREE.BoxGeometry(0.08, 1.2, 1.5);
    const left  = new THREE.Mesh(sideGeo, mat); left.position.set(-0.75, 0.6, 0);
    const right = new THREE.Mesh(sideGeo, mat); right.position.set(0.75, 0.6, 0);

    // Flaps splayed outward
    const flapGeo = new THREE.BoxGeometry(1.5, 0.06, 0.45);
    const flapF = new THREE.Mesh(flapGeo, mat); flapF.position.set(0, 1.28, -0.92); flapF.rotation.x = 0.55;
    const flapB = new THREE.Mesh(flapGeo, mat); flapB.position.set(0, 1.28, 0.92);  flapB.rotation.x = -0.55;

    boxGroup.add(front, back, left, right, flapF, flapB);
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

    // Stone pedestal
    const ped = new THREE.Mesh(
      new THREE.CylinderGeometry(1.4, 1.7, 1.1, 10),
      new THREE.MeshToonMaterial({ color: 0x94a3b8 })
    );
    ped.position.y = 0.55;
    ped.castShadow = true;
    ped.receiveShadow = true;
    group.add(ped);

    // Stylized cartoon Shark torso rising out of pedestal
    const sharkMat = new THREE.MeshToonMaterial({ color: 0x0284c7 });
    const bellyMat = new THREE.MeshToonMaterial({ color: 0xe0f2fe });
    const sharkBody = new THREE.Mesh(new THREE.ConeGeometry(1.05, 3.2, 10), sharkMat);
    sharkBody.position.set(0, 2.5, 0);
    sharkBody.rotation.x = 0.15;
    sharkBody.castShadow = true;
    group.add(sharkBody);

    // Dorsal fin
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.1, 4), sharkMat);
    fin.position.set(0, 2.7, -0.75);
    fin.rotation.x = -0.65;
    group.add(fin);

    // Snout & goofy grin
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.68, 10, 10), bellyMat);
    belly.position.set(0, 2.2, 0.42);
    belly.scale.set(0.85, 1.3, 0.65);
    group.add(belly);

    // Red Loan Shark Phone mounted on pedestal front
    const phoneBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.78, 0.32),
      new THREE.MeshToonMaterial({ color: 0xef4444 })
    );
    phoneBox.position.set(0, 1.25, 1.25);
    phoneBox.castShadow = true;
    group.add(phoneBox);

    this.phoneLight = new THREE.Mesh(
      new THREE.SphereGeometry(0.12, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    this.phoneLight.position.set(0, 1.72, 1.25);
    group.add(this.phoneLight);

    // Floating sign above statue
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 1.1),
      new THREE.MeshBasicMaterial({ map: makeSignTexture(() => i18n.pick('LOAN SHARK', '高利贷鲨鱼'), '#0f172a', '#38bdf8', () => i18n.pick('ANSWER PHONE', '接听电话')), side: THREE.DoubleSide })
    );
    sign.position.set(0, 4.7, 0);
    group.add(sign);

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

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(1.7, 2.1, 1.4),
      new THREE.MeshToonMaterial({ map: makeHazardTexture() })
    );
    body.position.y = 1.05;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    // Dark hopper funnel on top
    const hopper = new THREE.Mesh(
      new THREE.CylinderGeometry(0.75, 0.45, 0.65, 8),
      new THREE.MeshToonMaterial({ color: 0x334155 })
    );
    hopper.position.y = 2.38;
    group.add(hopper);

    // Sign
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.2, 0.85),
      new THREE.MeshBasicMaterial({ map: makeSignTexture(() => i18n.pick('BODY SHREDDER', '身体粉碎机'), '#7f1d1d', '#facc15', () => i18n.pick('PARTS FOR TICKETS', '器官换奖券')), side: THREE.DoubleSide })
    );
    sign.position.set(0, 3.25, 0);
    group.add(sign);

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

    // Trailer hull
    const hull = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 3.4, 3.8),
      new THREE.MeshToonMaterial({ color: 0xf8fafc })
    );
    hull.position.set(0, 2.0, 0);
    hull.castShadow = true;
    hull.receiveShadow = true;
    group.add(hull);

    // Red stripe & awning
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(7.3, 0.6, 3.9),
      new THREE.MeshToonMaterial({ color: 0xef4444 })
    );
    stripe.position.set(0, 1.1, 0);
    group.add(stripe);

    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(6.8, 0.16, 1.8),
      new THREE.MeshToonMaterial({ color: 0xdc2626 })
    );
    awning.position.set(0, 3.35, 2.5);
    awning.rotation.x = 0.22;
    awning.castShadow = true;
    group.add(awning);

    // Counter
    const counter = new THREE.Mesh(
      new THREE.BoxGeometry(6.4, 1.1, 0.9),
      new THREE.MeshToonMaterial({ color: 0xb45309 })
    );
    counter.position.set(0, 0.55, 2.25);
    counter.castShadow = true;
    group.add(counter);

    // Goatee Shopkeeper NPC behind the counter
    const npc = new THREE.Group();
    npc.position.set(0, 1.1, 1.55);
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.85, 0.4), new THREE.MeshToonMaterial({ color: 0x16a34a }));
    torso.position.y = 0.45;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 12), new THREE.MeshToonMaterial({ color: 0xffd6a5 }));
    head.position.y = 1.12;
    const goatee = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.22, 6), new THREE.MeshToonMaterial({ color: 0x3f2e21 }));
    goatee.position.set(0, 0.9, 0.28);
    goatee.rotation.x = Math.PI;
    npc.add(torso, head, goatee);
    group.add(npc);

    // Trailer Sign
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(5.2, 1.4),
      new THREE.MeshBasicMaterial({ map: makeSignTexture(() => i18n.pick('ITEM TRAILER', '道具拖车店'), '#1e1b4b', '#facc15', () => i18n.pick('PICK -> BOX -> BUY', '拿取 → 装箱 → 购买')), side: THREE.DoubleSide })
    );
    sign.position.set(0, 4.45, 1.95);
    group.add(sign);

    // Hollow Open-Top Checkout Crate next to register (so dropped items sit cleanly inside)
    const crateGroup = new THREE.Group();
    crateGroup.position.set(2.45, 1.10, 2.22);
    const crateWoodMat = MATS.lacqueredWood('walnut');
    const crateTrimMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.55, metalness: 0.08 });
    const crateW = 1.10, crateH = 0.36, crateD = 0.84, wallT = 0.05;
    const crateFloor = new THREE.Mesh(new THREE.BoxGeometry(crateW, 0.05, crateD), crateWoodMat);
    crateFloor.position.y = 0.025;
    const wallF = new THREE.Mesh(new THREE.BoxGeometry(crateW, crateH, wallT), crateTrimMat);
    wallF.position.set(0, crateH / 2, crateD / 2 - wallT / 2);
    const wallB = new THREE.Mesh(new THREE.BoxGeometry(crateW, crateH, wallT), crateTrimMat);
    wallB.position.set(0, crateH / 2, -crateD / 2 + wallT / 2);
    const wallL = new THREE.Mesh(new THREE.BoxGeometry(wallT, crateH, crateD - wallT * 2), crateTrimMat);
    wallL.position.set(-crateW / 2 + wallT / 2, crateH / 2, 0);
    const wallR = new THREE.Mesh(new THREE.BoxGeometry(wallT, crateH, crateD - wallT * 2), crateTrimMat);
    wallR.position.set(crateW / 2 - wallT / 2, crateH / 2, 0);
    const crateBadge = new THREE.Mesh(
      new THREE.PlaneGeometry(0.84, 0.24),
      new THREE.MeshBasicMaterial({ map: makeSignTexture(() => i18n.pick('CHECKOUT', '结账箱'), '#78350f', '#fef08a', '') })
    );
    crateBadge.position.set(0, crateH * 0.52, crateD / 2 + 0.004);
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

    const booth = new THREE.Mesh(
      new THREE.BoxGeometry(5.5, 3.6, 4.2),
      new THREE.MeshToonMaterial({ color: 0xf9a8d4 })
    );
    booth.position.y = 1.8;
    booth.castShadow = true;
    booth.receiveShadow = true;
    group.add(booth);

    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(4.4, 1.3),
      new THREE.MeshBasicMaterial({ map: makeSignTexture(() => i18n.pick('THRIFT & WARDROBE', '二手店与衣柜'), '#831843', '#fef08a', () => i18n.pick('COSMETICS SHOP', '外观商店')), side: THREE.DoubleSide })
    );
    sign.position.set(0, 4.3, 2.15);
    group.add(sign);

    // Wardrobe closet door in front
    const wardrobe = new THREE.Mesh(
      new THREE.BoxGeometry(1.7, 2.4, 0.8),
      new THREE.MeshToonMaterial({ color: 0x92400e })
    );
    wardrobe.position.set(0, 1.2, 2.5);
    wardrobe.castShadow = true;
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

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(9.2, 1.35, 2.4),
      new THREE.MeshToonMaterial({ color: 0x0f172a })
    );
    body.position.y = 1.05;
    body.castShadow = true;
    group.add(body);

    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(6.4, 0.95, 2.1),
      new THREE.MeshToonMaterial({ color: 0x1e293b })
    );
    cabin.position.set(-0.3, 2.1, 0);
    cabin.castShadow = true;
    group.add(cabin);

    // Gold trim & headlights
    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(9.3, 0.14, 2.46),
      new THREE.MeshBasicMaterial({ color: 0xfacc15 })
    );
    trim.position.y = 0.72;
    group.add(trim);

    [-3.1, 3.1].forEach((wx) => {
      [-1.22, 1.22].forEach((wz) => {
        const wheel = new THREE.Mesh(
          new THREE.CylinderGeometry(0.46, 0.46, 0.3, 12),
          new THREE.MeshToonMaterial({ color: 0x111827 })
        );
        wheel.rotation.x = Math.PI / 2;
        wheel.position.set(wx, 0.46, wz);
        group.add(wheel);
      });
    });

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
    sign.position.set(0, 3.6, 0);
    group.add(sign);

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
    // Wooden deck surround
    this.addBoxMesh(5.2, 1.35, 0.45, 0x92400e, cx, 0.675, cz - 2.4, true);
    this.addBoxMesh(5.2, 1.35, 0.45, 0x92400e, cx, 0.675, cz + 2.4, true);
    this.addBoxMesh(0.45, 1.35, 4.4, 0x92400e, cx - 2.4, 0.675, cz, true);
    this.addBoxMesh(0.45, 1.35, 4.4, 0x92400e, cx + 2.4, 0.675, cz, true);

    // Water surface
    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(4.4, 4.4),
      new THREE.MeshToonMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.85 })
    );
    water.rotation.x = -Math.PI / 2;
    water.position.set(cx, 1.05, cz);
    this.root.add(water);

    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 0.95),
      new THREE.MeshBasicMaterial({ map: makeSignTexture(() => i18n.pick('HOT TUB', '热水浴缸'), '#0e7490', '#fef08a', () => i18n.pick('DOUBLE-JUMP IN!', '二段跳入水！')), side: THREE.DoubleSide })
    );
    sign.position.set(cx, 2.4, cz - 2.7);
    this.root.add(sign);

    // Rising steam spheres
    const steamMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 });
    for (let i = 0; i < 8; i++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), steamMat);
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
      new THREE.PlaneGeometry(11, 13),
      new THREE.MeshToonMaterial({ color: 0x2563eb })
    );
    court.rotation.x = -Math.PI / 2;
    court.position.set(cx, 0.03, cz);
    court.receiveShadow = true;
    this.root.add(court);

    // Paint key
    const key = new THREE.Mesh(
      new THREE.PlaneGeometry(4.2, 5.0),
      new THREE.MeshToonMaterial({ color: 0xf97316 })
    );
    key.rotation.x = -Math.PI / 2;
    key.position.set(cx, 0.04, cz + 3.6);
    this.root.add(key);

    // Pole, backboard, rim at (cx, _, cz + 5.8)
    this.addBoxMesh(0.26, 4.1, 0.26, 0x334155, cx, 2.05, cz + 6.1, true);
    this.addBoxMesh(2.4, 1.5, 0.14, 0xf8fafc, cx, 3.85, cz + 5.7, true);
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(0.46, 0.05, 8, 18),
      new THREE.MeshToonMaterial({ color: 0xea580c })
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.set(cx, 3.35, cz + 5.15);
    this.root.add(rim);
    this.hoopSensorPos = new THREE.Vector3(cx, 3.25, cz + 5.15);

    // Physics Basketball
    this.ballMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 18, 18),
      new THREE.MeshToonMaterial({ color: 0xf97316 })
    );
    this.ballMesh.castShadow = true;
    this.root.add(this.ballMesh);
    this.ballBody = this.physics.addDynamicSphere(this.ballMesh, 0.24, 0.65, new THREE.Vector3(cx, 0.8, cz + 1.2));
    this.ballBody.addEventListener('collide', (e) => {
      const speed = Math.abs(e.contact.getImpactVelocityAlongNormal());
      if (speed > 2.2) this.sound.playBounce(speed);
    });

    this.ballHomePos = new THREE.Vector3(cx, 1.0, cz + 1.2);

    // 3D Ball Finder Beacon (floating glowing arrow + ground ring hovering over loose basketball)
    this.ballBeacon = new THREE.Group();
    const arrowMat = MATS.neon(0xf97316, 1.4);
    const arrowCone = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.36, 16), arrowMat);
    arrowCone.rotation.x = Math.PI;
    arrowCone.position.y = 0.85;
    const beaconRing = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.032, 12, 32), MATS.neon(0xfacc15, 1.2));
    beaconRing.rotation.x = Math.PI / 2;
    beaconRing.position.y = 0.05;
    this.ballBeacon.add(arrowCone, beaconRing);
    this.root.add(this.ballBeacon);

    // Physical Ball Return Button on the hoop pole
    const returnBtn = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.36, 0.14),
      MATS.neon(0xf97316, 1.1)
    );
    returnBtn.position.set(cx, 1.35, cz + 5.90);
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
    // Free Baseball Bat resting on a small rack
    const batMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.03, 1.15, 10),
      new THREE.MeshToonMaterial({ color: 0xd97706 })
    );
    batMesh.position.set(-5.8, 0.65, 8.8);
    batMesh.rotation.z = 0.25;
    batMesh.castShadow = true;
    this.root.add(batMesh);
    this.worldBatMesh = batMesh;

    this.interact.register(batMesh, {
      label: () => i18n.pick('[E] Pick up Free Baseball Bat (Whacks Ragdolls!)', '[E] 捡起免费棒球棍（击飞假人！）'),
      onInteract: () => {
        this.restorePreviousHeldProp(this.state.data.heldItem);
        this.state.setHeldItem({ kind: 'bat', name: i18n.pick('Baseball Bat', '棒球棍') });
        batMesh.visible = false;
        this.sound.playClick();
        this.ui.toast(i18n.pick('Equipped Baseball Bat! Left Click to whack, or press [Q] to put down.', '已装备棒球棍！按左键挥击，或按 [Q] 放下。'));
      },
    });

    // Articulated cannon-es Ragdoll Test Dummy
    this.testRagdoll = this.physics.createRagdoll(THREE, this.root, new THREE.Vector3(-4.2, 0.05, 8.5), 0xf43f5e);
  }

  buildBoardGameTable() {
    const tx = 6.5, tz = 12.5;
    this.addBoxMesh(2.0, 0.9, 2.0, 0x78350f, tx, 0.45, tz, true);
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 0.08, 1.4),
      new THREE.MeshToonMaterial({ map: makeCheckerTexture() })
    );
    board.position.set(tx, 0.94, tz);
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
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(4.0, 1.1),
      new THREE.MeshBasicMaterial({ map: makeSignTexture(() => i18n.pick('OBSTACLE COURSE', '跑酷障碍赛'), '#581c87', '#facc15', () => i18n.pick('JUMP TO THE BELL!', '跳上终点敲钟！')), side: THREE.DoubleSide })
    );
    sign.position.set(ox + 2.5, 2.6, oz + 3.2);
    this.root.add(sign);

    // Stepping pads
    this.addBoxMesh(2.6, 0.5, 2.6, 0xec4899, ox, 0.65, oz, true);
    this.addBoxMesh(2.4, 0.5, 2.4, 0xa855f7, ox - 3.6, 1.55, oz, true);

    // Moving platform (kinematic)
    this.movingPlatMesh = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.45, 2.6),
      new THREE.MeshToonMaterial({ color: 0x06b6d4 })
    );
    this.movingPlatMesh.castShadow = true;
    this.root.add(this.movingPlatMesh);
    this.movingPlatBody = this.physics.addKinematicBox(ox - 7.5, 2.45, oz, 2.6, 0.45, 2.6);

    // Balance beam + summit platform
    this.addBoxMesh(0.75, 0.35, 5.2, 0xfacc15, ox - 7.5, 3.1, oz - 4.2, true);
    this.addBoxMesh(3.4, 0.6, 3.4, 0x22c55e, ox - 7.5, 3.55, oz - 8.2, true);

    // Golden finish bell
    const bell = new THREE.Mesh(
      new THREE.ConeGeometry(0.45, 0.75, 12),
      new THREE.MeshToonMaterial({ color: 0xfacc15 })
    );
    bell.position.set(ox - 7.5, 4.6, oz - 8.2);
    bell.castShadow = true;
    this.root.add(bell);

    this.interact.register(bell, {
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

    for (const d of defs) {
      const g = new THREE.Group();
      g.position.set(...d.pos);
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 12), new THREE.MeshToonMaterial({ color: d.color }));
      const earL = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.22, 6), new THREE.MeshToonMaterial({ color: d.color }));
      earL.position.set(-0.18, 0.28, 0);
      const earR = earL.clone();
      earR.position.x = 0.18;
      const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), new THREE.MeshBasicMaterial({ color: 0x0f172a }));
      eyeL.position.set(-0.1, 0.06, 0.28);
      const eyeR = eyeL.clone();
      eyeR.position.x = 0.1;
      g.add(body, earL, earR, eyeL, eyeR);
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
