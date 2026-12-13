import * as THREE from 'three';
import { CONFIG } from './config.js';
import { i18n } from './i18n.js';
import { MATS, FONT_STACK, createRoundedBoxGeometry, createHighResLathe, drawLuxuryPlaque } from './materials.js';
import { StylizedCharacter } from './characters.js';
import { MachineBase } from './machines/machine_base.js';
import { RouletteController } from './machines/roulette/controller.js';
import { WheelOfFortuneController } from './machines/wheel_of_fortune/controller.js';
import { SlotsController } from './machines/slots/controller.js';
import { DuckRaceController } from './machines/duck_race/controller.js';
import { BlackjackController } from './machines/blackjack/controller.js';
import { StreetCrapsController } from './machines/street_craps/controller.js';
import { MoneyWheelController } from './machines/money_wheel/controller.js';
import { PenguinCrossController } from './machines/penguin_cross/controller.js';
import { CrashController } from './machines/crash/controller.js';
import { HiLoController } from './machines/hilo/controller.js';
import { KenoController } from './machines/keno/controller.js';
import { PlinkoController } from './machines/plinko/controller.js';
import { BaccaratController } from './machines/baccarat/controller.js';
import { Poker1PController } from './machines/poker_1p/controller.js';
import { DragonTowerController } from './machines/dragon_tower/controller.js';
import { MineSweeperController } from './machines/mine_sweeper/controller.js';
import { SeededRNG } from './rng.js';

function makeNeonSign(textOrFn, bg = '#121622', fg = '#d4af37', subOrFn = '') {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 192;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;

  const draw = () => {
    const text = typeof textOrFn === 'function' ? textOrFn() : textOrFn;
    const sub = typeof subOrFn === 'function' ? subOrFn() : subOrFn;
    drawLuxuryPlaque(ctx, c.width, c.height, text, sub, {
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

const TABLE_VISUALS = {
  roulette:         { title: 'ROULETTE',         color: 0x15803d, accent: 0xef4444 },
  wheel_of_fortune: { title: 'WHEEL OF FORTUNE', color: 0x7e22ce, accent: 0xfacc15 },
  duck_race:        { title: 'DUCK RACE',        color: 0x0284c7, accent: 0xfacc15 },
  blackjack:        { title: 'BLACKJACK',        color: 0x166534, accent: 0xf8fafc },
  slots:            { title: 'EGYPTIAN SLOTS',   color: 0xb45309, accent: 0xfde047 },
  street_craps:     { title: 'STREET CRAPS',     color: 0x991b1b, accent: 0x4ade80 },
  penguin_cross:    { title: 'PENGUIN CROSS',    color: 0x0369a1, accent: 0x7dd3fc },
  crash:            { title: 'CRASH',            color: 0x1e293b, accent: 0xf97316 },
  hilo:             { title: 'HILO',             color: 0x4338ca, accent: 0xfacc15 },
  keno:             { title: 'KENO',             color: 0x0f766e, accent: 0x5eead4 },
  plinko:           { title: 'PLINKO',           color: 0xbe185d, accent: 0xfde047 },
  money_wheel:      { title: 'MONEY WHEEL',      color: 0x15803d, accent: 0xfacc15 },
  dragon_tower:     { title: 'DRAGON TOWER',     color: 0x7f1d1d, accent: 0xf59e0b },
  poker_1p:         { title: '1P POKER',         color: 0x1e3a8a, accent: 0xf8fafc },
  mine_sweeper:     { title: 'MINE SWEEPER',     color: 0x3f3f46, accent: 0xef4444 },
  baccarat:         { title: 'BACCARAT',         color: 0x581c87, accent: 0xfacc15 },
};

const DEFAULT_MACHINE_DIMS = { w: 2.40, h: 2.10, d: 1.45, px: 1.56, pz: 0.60, pr: -0.36, backZ: 0.85 };

const MACHINE_DIMS = {
  roulette:         { w: 2.92, h: 1.85, d: 1.55, px: 1.78, pz: 0.56, pr: -0.24, backZ: 0.96 },
  wheel_of_fortune: { w: 1.90, h: 2.35, d: 1.20, px: 1.48, pz: 0.50, pr: -0.24, backZ: 0.88 },
  slots:            { w: 1.54, h: 2.05, d: 1.15, px: 1.34, pz: 0.52, pr: -0.24, backZ: 0.88 },
  duck_race:        { w: 3.10, h: 1.80, d: 1.48, px: 2.06, pz: 0.56, pr: -0.24, backZ: 0.88 },
  blackjack:        { w: 2.35, h: 1.85, d: 1.75, px: 1.66, pz: 0.56, pr: -0.24, backZ: 1.24, hasRearDealer: true },
  street_craps:     { w: 2.40, h: 1.85, d: 1.40, px: 1.70, pz: 0.56, pr: -0.24, backZ: 0.86 },
  money_wheel:      { w: 1.90, h: 2.35, d: 1.20, px: 1.48, pz: 0.50, pr: -0.24, backZ: 0.88 },
  penguin_cross:    { w: 2.75, h: 1.80, d: 1.48, px: 1.88, pz: 0.56, pr: -0.24, backZ: 0.88 },
  crash:            { w: 1.85, h: 2.35, d: 1.18, px: 1.42, pz: 0.52, pr: -0.24, backZ: 0.88 },
  hilo:             { w: 1.78, h: 2.05, d: 1.22, px: 1.38, pz: 0.54, pr: -0.24, backZ: 0.88 },
  keno:             { w: 1.95, h: 2.25, d: 1.22, px: 1.48, pz: 0.52, pr: -0.24, backZ: 0.88 },
  plinko:           { w: 1.85, h: 2.40, d: 1.15, px: 1.44, pz: 0.52, pr: -0.24, backZ: 0.88 },
  dragon_tower:     { w: 2.20, h: 2.40, d: 1.50, px: 1.62, pz: 0.56, pr: -0.24, backZ: 0.88 },
  poker_1p:         { w: 2.55, h: 1.85, d: 1.56, px: 1.80, pz: 0.56, pr: -0.24, backZ: 0.94 },
  mine_sweeper:     { w: 2.30, h: 2.15, d: 1.52, px: 1.68, pz: 0.56, pr: -0.24, backZ: 0.88 },
  baccarat:         { w: 2.44, h: 1.85, d: 1.55, px: 1.74, pz: 0.56, pr: -0.24, backZ: 1.24, hasRearDealer: true },
};

// 6 primary organic non-grid island anchors + 2 spare anchors (min base spacing 14.5m for primary 6)
const POD_ANCHORS = [
  { x: -13.5, z: -13.8, rot:  0.52 },
  { x:  11.8, z: -14.8, rot: -0.68 },
  { x:  -0.8, z:  -4.5, rot:  1.35 },
  { x: -14.2, z:   4.2, rot: -0.44 },
  { x:  14.0, z:   0.8, rot:  1.18 },
  { x:   4.5, z:  11.8, rot: -0.35 },
  { x:  -7.2, z:  12.2, rot:  0.55 },
  { x:  -1.2, z: -16.2, rot: -0.18 },
];

export function computeCasinoPodLayout(layoutList, daySeed) {
  const groupOrder = [];
  const groupsMap = new Map();
  for (const entry of layoutList || []) {
    const gid = entry.gameId;
    if (!groupsMap.has(gid)) {
      groupsMap.set(gid, []);
      groupOrder.push(gid);
    }
    groupsMap.get(gid).push(entry);
  }
  for (const gid of groupOrder) {
    groupsMap.get(gid).sort((a, b) => (a.copyIndex || 0) - (b.copyIndex || 0));
  }

  const layoutRng = new SeededRNG((daySeed || 'seed') + '::pod_layout');
  const mirrorX = layoutRng.next() < 0.5 ? -1 : 1;

  const pods = [];
  const placements = [];

  groupOrder.forEach((gameId, gi) => {
    const copies = groupsMap.get(gameId);
    const anchor = POD_ANCHORS[gi % POD_ANCHORS.length];
    const dx = (layoutRng.next() - 0.5) * 2.2;
    const dz = (layoutRng.next() - 0.5) * 2.2;
    const dRot = (layoutRng.next() - 0.5) * 0.48;
    const cx = Math.max(-17.2, Math.min(17.2, anchor.x * mirrorX + dx));
    const cz = Math.max(-18.0, Math.min(14.2, anchor.z + dz));
    const podRot = anchor.rot * mirrorX + dRot;
    const dims = MACHINE_DIMS[gameId] || DEFAULT_MACHINE_DIMS;
    const maxSide = Math.max(dims.w * 0.5, dims.px + 0.44);

    let ringRadius = Math.max(maxSide, dims.backZ + 0.9) + 0.55;

    if (copies.length === 1) {
      placements.push({ entry: copies[0], x: cx, z: cz, rotY: podRot, dims });
    } else if (copies.length === 2) {
      const halfSep = dims.backZ + (dims.hasRearDealer ? 0.12 : 0.14);
      const fx = Math.sin(podRot);
      const fz = Math.cos(podRot);
      placements.push({ entry: copies[0], x: cx + fx * halfSep, z: cz + fz * halfSep, rotY: podRot, dims });
      placements.push({ entry: copies[1], x: cx - fx * halfSep, z: cz - fz * halfSep, rotY: podRot + Math.PI, dims });
      ringRadius = Math.hypot(maxSide, halfSep + 0.95) + 0.35;
    } else if (copies.length === 3) {
      const rTri = dims.backZ + maxSide / Math.tan(Math.PI / 3) + 0.24;
      for (let i = 0; i < 3; i++) {
        const ang = podRot + i * ((Math.PI * 2) / 3);
        placements.push({
          entry: copies[i],
          x: cx + Math.sin(ang) * rTri,
          z: cz + Math.cos(ang) * rTri,
          rotY: ang,
          dims,
        });
      }
      ringRadius = rTri + 1.35;
    } else {
      const halfSep = dims.backZ + (dims.hasRearDealer ? 0.12 : 0.14);
      const pairCount = Math.ceil(copies.length / 2);
      const stepSide = maxSide * 2 + 0.55;
      const fx = Math.sin(podRot);
      const fz = Math.cos(podRot);
      const rx = Math.cos(podRot);
      const rz = -Math.sin(podRot);
      for (let i = 0; i < copies.length; i++) {
        const pairIdx = Math.floor(i / 2);
        const sideOff = (pairIdx - (pairCount - 1) * 0.5) * stepSide;
        const isBack = (i % 2) === 1;
        const sign = isBack ? -1 : 1;
        placements.push({
          entry: copies[i],
          x: cx + rx * sideOff + fx * halfSep * sign,
          z: cz + rz * sideOff + fz * halfSep * sign,
          rotY: isBack ? podRot + Math.PI : podRot,
          dims,
        });
      }
      ringRadius = Math.hypot((pairCount * 0.5) * stepSide, halfSep + 0.95) + 0.35;
    }

    pods.push({ gameId, cx, cz, rot: podRot, count: copies.length, ringRadius, dims });
  });

  return { pods, placements };
}

/**
 * Elevator Scene (Jeff Booth's Paradise) — updates floor banner dynamically.
 */
export class ElevatorScene {
  constructor({ scene, physics, interact, state, sound, ui, getNet, onStepOntoFloor }) {
    this.scene = scene;
    this.getNet = getNet;
    this.physics = physics;
    this.interact = interact;
    this.state = state;
    this.sound = sound;
    this.ui = ui;
    this.onStepOntoFloor = onStepOntoFloor;

    this.root = new THREE.Group();
    this.root.visible = false;
    this.scene.add(this.root);
    this.build();
  }

  build() {
    const wallMat = MATS.lacqueredWood('mahogany');
    const floorMat = MATS.marble('#161820', '#a08c64');
    const ceilMat = MATS.lacqueredWood('walnut');
    const goldMat = MATS.gold();
    const brassMat = MATS.bronze(0x6e5232);

    // Warm intimate overhead cabin point light
    const cabinLight = new THREE.PointLight(0xffdfb0, 9.5, 11, 1.5);
    cabinLight.position.set(0, 3.65, 0);
    this.root.add(cabinLight);

    const floor = new THREE.Mesh(createRoundedBoxGeometry(7.0, 0.22, 7.0, 0.04, 4), floorMat); floor.position.set(0, -0.11, 0);
    floor.receiveShadow = true;
    const ceil  = new THREE.Mesh(createRoundedBoxGeometry(7.0, 0.22, 7.0, 0.04, 4), ceilMat);  ceil.position.set(0, 4.11, 0);
    const back  = new THREE.Mesh(createRoundedBoxGeometry(7.0, 4.0, 0.22, 0.05, 4), wallMat); back.position.set(0, 2.0, 3.5);
    const left  = new THREE.Mesh(createRoundedBoxGeometry(0.22, 4.0, 7.0, 0.05, 4), wallMat); left.position.set(-3.5, 2.0, 0);
    const right = new THREE.Mesh(createRoundedBoxGeometry(0.22, 4.0, 7.0, 0.05, 4), wallMat); right.position.set(3.5, 2.0, 0);

    // Front elevator wall surrounding the doorway (left/right mahogany pillars + upper transom)
    const frontWallL = new THREE.Mesh(createRoundedBoxGeometry(1.30, 4.0, 0.22, 0.04, 4), wallMat);
    frontWallL.position.set(-2.85, 2.0, -3.50);
    const frontWallR = new THREE.Mesh(createRoundedBoxGeometry(1.30, 4.0, 0.22, 0.04, 4), wallMat);
    frontWallR.position.set(2.85, 2.0, -3.50);
    const frontTransom = new THREE.Mesh(createRoundedBoxGeometry(4.40, 1.00, 0.22, 0.04, 4), wallMat);
    frontTransom.position.set(0, 3.50, -3.50);

    // Recessed dark shaft backing behind the double doors (shows crisp center seam, zero Z-fighting)
    const shaftBacking = new THREE.Mesh(createRoundedBoxGeometry(4.42, 3.04, 0.08, 0.02, 3), MATS.satinMetal(0x090d1a));
    shaftBacking.position.set(0, 1.52, -3.64);

    // 3-piece perimeter brass door surround (jambs + lintel, cleanly clear of the recessed gold leaves)
    const jambGeo = createRoundedBoxGeometry(0.18, 3.02, 0.20, 0.04, 4);
    const jambL = new THREE.Mesh(jambGeo, brassMat);
    jambL.position.set(-2.14, 1.51, -3.38);
    const jambR = new THREE.Mesh(jambGeo, brassMat);
    jambR.position.set(2.14, 1.51, -3.38);
    const lintel = new THREE.Mesh(createRoundedBoxGeometry(4.48, 0.16, 0.22, 0.04, 4), brassMat);
    lintel.position.set(0, 3.06, -3.37);

    // Double brushed-gold sliding doors recessed cleanly between jambs (z in [-3.57, -3.43], zero overlap)
    const doorGeo = createRoundedBoxGeometry(2.00, 2.94, 0.14, 0.04, 4);
    const doorL = new THREE.Mesh(doorGeo, goldMat);
    doorL.position.set(-1.03, 1.48, -3.50);
    const doorR = new THREE.Mesh(doorGeo, goldMat);
    doorR.position.set(1.03, 1.48, -3.50);
    // Subtle decorative vertical brass inlays cleanly offset in front of door face (z = -3.41)
    const inlayGeo = createRoundedBoxGeometry(0.06, 2.48, 0.02, 0.008, 3);
    const inlayL = new THREE.Mesh(inlayGeo, brassMat);
    inlayL.position.set(-1.03, 1.48, -3.41);
    const inlayR = new THREE.Mesh(inlayGeo, brassMat);
    inlayR.position.set(1.03, 1.48, -3.41);

    // Architectural mahogany vertical wall pilasters inside Elevator (eliminates flat stretched wall look)
    const elevTrimGeo = createRoundedBoxGeometry(0.18, 3.85, 0.12, 0.03, 3);
    for (const ez of [-2.2, 0.0, 2.2]) {
      const pL = new THREE.Mesh(elevTrimGeo, brassMat);
      pL.rotation.y = Math.PI / 2;
      pL.position.set(-3.36, 1.98, ez);
      const pR = pL.clone();
      pR.position.x = 3.36;
      this.root.add(pL, pR);
    }

    // Brass handrails along side & back walls + warm ceiling cove ring
    const railSideGeo = new THREE.CylinderGeometry(0.042, 0.042, 6.2, 24);
    for (const sx of [-3.28, 3.28]) {
      const r = new THREE.Mesh(railSideGeo, goldMat);
      r.rotation.x = Math.PI / 2;
      r.position.set(sx, 1.05, 0);
      this.root.add(r);
    }
    const railBack = new THREE.Mesh(railSideGeo, goldMat);
    railBack.rotation.z = Math.PI / 2;
    railBack.position.set(0, 1.05, 3.28);
    const coveLight = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.06, 16, 48), MATS.neon(0xfef08a, 1.4));
    coveLight.rotation.x = Math.PI / 2;
    coveLight.position.set(0, 3.95, 0);

    // Floor indicator banner mounted cleanly on upper transom ABOVE the door lintel (exact 512:192 aspect ratio, zero overlap)
    const bannerFrame = new THREE.Mesh(createRoundedBoxGeometry(2.38, 0.82, 0.10, 0.03, 4), goldMat);
    bannerFrame.position.set(0, 3.56, -3.33);
    this.banner = new THREE.Mesh(
      new THREE.PlaneGeometry(2.08, 0.72),
      new THREE.MeshBasicMaterial({ map: makeNeonSign(() => i18n.t('signs.elevatorTitle'), '#1e1b4b', '#facc15', () => i18n.t('signs.elevatorFloor', { floor: this.state.data.floor, theme: i18n.floorName(this.state.data.floor) })) })
    );
    this.banner.position.set(0, 3.56, -3.25);
    this.root.add(
      floor, ceil, back, left, right,
      frontWallL, frontWallR, frontTransom,
      shaftBacking, jambL, jambR, lintel,
      doorL, doorR, inlayL, inlayR,
      railBack, coveLight, bannerFrame, this.banner
    );

    this.sketchyChar = new StylizedCharacter({ npcRole: 'sketchy_guy', outfitColor: 0x1e293b, skinColor: 0xfde68a });
    const sketchy = this.sketchyChar.root;
    sketchy.position.set(-2.1, 0, -1.6);
    sketchy.rotation.y = 0.65;
    const sSign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.2, 0.75),
      new THREE.MeshBasicMaterial({ map: makeNeonSign(() => i18n.t('signs.sketchyGuy'), '#020617', '#4ade80', () => i18n.t('prompts.talkSketchy')), side: THREE.DoubleSide })
    );
    sSign.position.set(0, 2.55, 0);
    sketchy.add(sSign);
    this.root.add(sketchy);
    if (this.physics) {
      this.physics.addStaticBox(-2.1, 1.0, -1.6, 0.9, 2.2, 0.9, 0.65, 'elevator');
      this.physics.addStaticBox(0, 2.0, -3.5, 7.0, 4.2, 0.3, 0, 'elevator');
      this.physics.addStaticBox(0, 2.0,  3.5, 7.0, 4.2, 0.3, 0, 'elevator');
      this.physics.addStaticBox(-3.5, 2.0, 0, 0.3, 4.2, 7.0, 0, 'elevator');
      this.physics.addStaticBox( 3.5, 2.0, 0, 0.3, 4.2, 7.0, 0, 'elevator');
    }

    this.interact.register(sketchy, {
      isEnabled: () => this.root.visible,
      label: () => {
        const pending = this.state.data.purchasedForElevator.length;
        if (this.state.data.sketchyCollected) return i18n.pick('[E] Sketchy Guy ("Already gave ya the goods!")', '[E] 可疑家伙（“东西都给你啦！”）');
        return pending > 0 ? i18n.pick(`[E] Collect ${pending} Purchased Item(s) from Sketchy Guy`, `[E] 从可疑家伙处领取 ${pending} 件道具`) : i18n.pick('[E] Talk to Sketchy Guy (No items bought today)', '[E] 与可疑家伙交谈（今天未购买道具）');
      },
      onInteract: () => {
        if (this.state.data.sketchyCollected) {
          this.sound.playClick();
          this.ui.toast(i18n.pick('Sketchy Guy: "Pocket is empty, pal. Hit the tables!"', '可疑家伙：“口袋空啦伙计，快去玩牌桌吧！”'));
          return;
        }
        this.getNet?.()?.sendLobbyRequest?.('collect_sketchy');
      },
    });

    const btnGroup = new THREE.Group();
    btnGroup.position.set(2.74, 1.45, -3.34);
    const btnPlate = new THREE.Mesh(createRoundedBoxGeometry(0.54, 0.78, 0.08, 0.03, 4), MATS.gold());
    const btnCap = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.10, 32), MATS.neon(0x22c55e, 1.6));
    btnCap.rotation.x = Math.PI / 2;
    btnCap.position.z = 0.07;
    btnGroup.add(btnPlate, btnCap);
    const btn = btnGroup;
    this.root.add(btn);

    this.interact.register(btn, {
      isEnabled: () => this.root.visible,
      label: () => {
        const fc = this.state.getFloorConfig();
        return i18n.pick(`[E] Open Doors -> Floor ${fc.floor}: ${i18n.floorName(fc.floor)} (Starts Timer!)`, `[E] 打开电梯门 -> 第${fc.floor}层：${i18n.floorName(fc.floor)}（开始计时！）`);
      },
      onInteract: () => {
        this.sound.playElevatorDing();
        this.onStepOntoFloor();
      },
    });
  }

  setActive(active) {
    this.root.visible = active;
    if (active) {
      i18n.redrawAllSigns();
      this.banner.material.needsUpdate = true;
    }
  }

  update(dt) {
    if (this.root.visible && this.sketchyChar) {
      this.sketchyChar.update(dt, 0, false);
    }
  }
}

/**
 * Multi-Floor Casino Scene (Floors 1–4) with distinct per-floor color palettes
 * and seeded placement of any of the 16 casino games.
 */
export class CasinoFloorScene {
  constructor({ scene, physics, interact, state, sound, ui, particles, player, postfx, getNet, getItems }) {
    this.scene = scene;
    this.physics = physics;
    this.interact = interact;
    this.state = state;
    this.sound = sound;
    this.ui = ui;
    this.particles = particles;
    this.player = player;
    this.postfx = postfx;
    this.getNet = getNet;
    this.getItems = getItems;

    this.root = new THREE.Group();
    this.root.visible = false;
    this.scene.add(this.root);

    this.tablesGroup = new THREE.Group();
    this.root.add(this.tablesGroup);

    this.podDecorGroup = new THREE.Group();
    this.root.add(this.podDecorGroup);

    this.tableMeshes = [];
    this.machines = [];
    this.machineById = new Map();
    this.tablePositions = [];
    this.animatedProps = {};
    this.quickRng = new SeededRNG(state.data.daySeed + '::quick_keypad');
    this.roundSeq = 0;
    this.animTime = 0;
    this._frustum = new THREE.Frustum();
    this._projMatrix = new THREE.Matrix4();
    this._boundSphere = new THREE.Sphere(new THREE.Vector3(), 3.2);

    this.state.on('layoutChanged', () => {
      if (this.root.visible) this.rebuildSeededTables();
    });
    this.state.on('machineModifiersChanged', () => {
      this.syncMachineModifiersFromState();
    });
    this.state.on('machineStatesChanged', () => {
      this.syncMachineStatesFromState();
    });
    this.state.on('machineStatesReset', () => {
      this.resetAllMachinesForNewDay();
    });

    this.buildRoom();
  }

  buildRoom() {
    this.floorMat = MATS.carpet(1);
    this.wallMat = MATS.wallPanel(1);
    this.stripMat = MATS.neon(0xd4a853, 1.05);
    const goldMat = MATS.gold();
    const bronzeMat = MATS.bronze(0x5c442a);
    const walnutMat = MATS.lacqueredWood('walnut');
    const marbleColMat = MATS.marble('#222633', '#8b7b5c');

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(46, 48), this.floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.floorMesh = floor;
    this.root.add(floor);

    // Coffered Dark Mahogany Architectural Ceiling with subtle warm bronze cove trim (no blown-out office grey)
    const ceilingSlab = new THREE.Mesh(
      new THREE.PlaneGeometry(46, 48),
      MATS.painted(0x1f191d)
    );
    ceilingSlab.rotation.x = Math.PI / 2;
    ceilingSlab.position.set(0, 8.05, 0);
    this.root.add(ceilingSlab);

    const beamMat = MATS.lacqueredWood('mahogany');
    const beamXGeo = createRoundedBoxGeometry(45.2, 0.36, 0.46, 0.04, 3);
    const coveXGeo = createRoundedBoxGeometry(44.8, 0.045, 0.055, 0.015, 2);
    const warmCoveMat = MATS.neon(0xe5b968, 0.82);
    for (const bz of [-16, -8, 0, 8, 16]) {
      const beam = new THREE.Mesh(beamXGeo, beamMat);
      beam.position.set(0, 7.88, bz);
      const cove = new THREE.Mesh(coveXGeo, warmCoveMat);
      cove.position.set(0, 7.70, bz + 0.25);
      this.root.add(beam, cove);
    }
    const beamZGeo = createRoundedBoxGeometry(0.46, 0.36, 47.2, 0.04, 3);
    for (const bx of [-15, -5, 5, 15]) {
      const beam = new THREE.Mesh(beamZGeo, beamMat);
      beam.position.set(bx, 7.88, 0);
      this.root.add(beam);
    }

    // 6 Ornate Tiered Crystal & Brass Casino Chandeliers + Real Warm PointLight Pools
    this.chandelierLights = [];
    const rodGeo = new THREE.CylinderGeometry(0.045, 0.045, 1.15, 16);
    const upperRingGeo = new THREE.TorusGeometry(1.18, 0.055, 14, 44);
    const lowerRingGeo = new THREE.TorusGeometry(0.72, 0.045, 14, 36);
    const crystalGeo = new THREE.OctahedronGeometry(0.10, 0);
    const crystalMat = MATS.neon(0xffe7b8, 1.38);
    const chandelierCoords = [
      [-11, -12], [11, -12],
      [-11,   0], [11,   0],
      [-11,  12], [11,  12],
    ];
    for (const [cx, cz] of chandelierCoords) {
      const chand = new THREE.Group();
      chand.position.set(cx, 8.0, cz);
      const canopy = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.16, 0.18, 24), goldMat);
      canopy.position.y = -0.10;
      const rod = new THREE.Mesh(rodGeo, bronzeMat);
      rod.position.y = -0.68;
      const ring1 = new THREE.Mesh(upperRingGeo, goldMat);
      ring1.rotation.x = Math.PI / 2;
      ring1.position.y = -1.15;
      const ring2 = new THREE.Mesh(lowerRingGeo, goldMat);
      ring2.rotation.x = Math.PI / 2;
      ring2.position.y = -1.52;
      chand.add(canopy, rod, ring1, ring2);
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2;
        const cr = new THREE.Mesh(crystalGeo, crystalMat);
        cr.scale.set(0.65, 1.85, 0.65);
        cr.position.set(Math.cos(a) * 1.18, -1.28, Math.sin(a) * 1.18);
        chand.add(cr);
      }
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        const cr = new THREE.Mesh(crystalGeo, crystalMat);
        cr.scale.set(0.60, 1.65, 0.60);
        cr.position.set(Math.cos(a) * 0.72, -1.64, Math.sin(a) * 0.72);
        chand.add(cr);
      }
      const pt = new THREE.PointLight(0xffe5b8, 56, 36, 1.32);
      pt.position.set(0, -1.9, 0);
      chand.add(pt);
      this.chandelierLights.push(pt);
      this.root.add(chand);
    }

    const addFloorStrip = (w, l, x, z) => {
      const brassBed = new THREE.Mesh(createRoundedBoxGeometry(w + 0.08, 0.014, l + 0.08, 0.004, 2), bronzeMat);
      brassBed.position.set(x, 0.007, z);
      const strip = new THREE.Mesh(createRoundedBoxGeometry(w, 0.018, l, 0.005, 2), this.stripMat);
      strip.position.set(x, 0.012, z);
      this.root.add(brassBed, strip);
    };
    // Subtle recessed champagne-brass architectural floor inlay border
    addFloorStrip(42.5, 0.14, 0, -22.1);
    addFloorStrip(42.5, 0.14, 0,  22.1);
    addFloorStrip(0.14, 44.5, -21.1, 0);
    addFloorStrip(0.14, 44.5,  21.1, 0);
    addFloorStrip(0.24, 5.4, 0, 19.6);

    const makeWall = (w, h, d, x, y, z) => {
      const m = new THREE.Mesh(createRoundedBoxGeometry(w, h, d, 0.08, 3), this.wallMat);
      m.position.set(x, y, z);
      m.receiveShadow = true;
      this.root.add(m);
      return m;
    };
    this.wallMeshes = [
      makeWall(46, 8, 0.6, 0, 4, -23.5),
      makeWall(46, 8, 0.6, 0, 4, 23.5),
      makeWall(0.6, 8, 48, -22.5, 4, 0),
      makeWall(0.6, 8, 48, 22.5, 4, 0),
    ];

    // Fluted Marble Architectural Wall Pilasters + Warm Art-Deco Wall Sconces
    const pilasterGeo = createRoundedBoxGeometry(0.76, 7.6, 0.56, 0.06, 4);
    const pilasterCapGeo = createRoundedBoxGeometry(0.96, 0.28, 0.72, 0.04, 3);
    const sconceBodyGeo = new THREE.CylinderGeometry(0.06, 0.04, 0.44, 16);
    const sconceMat = MATS.neon(0xffe7b8, 1.35);
    const addPilaster = (px, pz, rotY) => {
      const pg = new THREE.Group();
      pg.position.set(px, 0, pz);
      pg.rotation.y = rotY;
      const shaft = new THREE.Mesh(pilasterGeo, marbleColMat);
      shaft.position.y = 3.9;
      const base = new THREE.Mesh(pilasterCapGeo, goldMat);
      base.position.y = 0.14;
      const cap = new THREE.Mesh(pilasterCapGeo, goldMat);
      cap.position.y = 7.75;
      const sconce = new THREE.Mesh(sconceBodyGeo, sconceMat);
      sconce.position.set(0, 3.65, 0.34);
      const sconceBracket = new THREE.Mesh(createRoundedBoxGeometry(0.18, 0.10, 0.12, 0.02, 2), goldMat);
      sconceBracket.position.set(0, 3.40, 0.30);
      pg.add(shaft, base, cap, sconce, sconceBracket);
      this.root.add(pg);
    };
    for (const px of [-16, -8, 8, 16]) {
      addPilaster(px, -23.12, 0);
      addPilaster(px,  23.12, Math.PI);
    }
    for (const pz of [-16, -6, 6, 16]) {
      addPilaster(-22.12, pz, Math.PI / 2);
      addPilaster( 22.12, pz, -Math.PI / 2);
    }

    // Architectural brass dado rail & recessed warm cove molding around all 4 hall walls
    for (const [w, d, x, z] of [
      [45.2, 0.14, 0, -23.13],
      [19.8, 0.14, -12.4, 23.13],
      [19.8, 0.14,  12.4, 23.13],
      [0.14, 47.2, -22.13, 0],
      [0.14, 47.2,  22.13, 0],
    ]) {
      const dado = new THREE.Mesh(createRoundedBoxGeometry(w, 0.14, d, 0.03, 3), goldMat);
      dado.position.set(x, 2.28, z);
      this.root.add(dado);
    }
    for (const [w, d, x, z] of [[45.2, 0.14, 0, -23.13], [45.2, 0.14, 0, 23.13], [0.14, 47.2, -22.13, 0], [0.14, 47.2, 22.13, 0]]) {
      const corniceMold = new THREE.Mesh(createRoundedBoxGeometry(w, 0.22, d + 0.08, 0.04, 3), bronzeMat);
      corniceMold.position.set(x, 7.62, z);
      const neonCornice = new THREE.Mesh(createRoundedBoxGeometry(w, 0.09, d, 0.03, 3), this.stripMat);
      neonCornice.position.set(x, 7.42, z);
      this.root.add(corniceMold, neonCornice);
    }

    const marqueeFrame = new THREE.Mesh(createRoundedBoxGeometry(13.8, 2.65, 0.22, 0.08, 4), goldMat);
    marqueeFrame.position.set(0, 5.8, -23.18);
    this.marquee = new THREE.Mesh(
      new THREE.PlaneGeometry(13.5, 2.4),
      new THREE.MeshBasicMaterial({ map: makeNeonSign(() => i18n.t('signs.elevatorTitle'), '#0f172a', '#facc15', () => i18n.t('signs.elevatorFloor', { floor: this.state.data.floor, theme: i18n.floorName(this.state.data.floor) })) })
    );
    this.marquee.position.set(0, 5.8, -23.04);
    this.root.add(marqueeFrame, this.marquee);

    // Grand bevelled double brass casino exit elevator doors (3-piece perimeter frame + recessed leaves, zero Z-fighting)
    const exitDoor = new THREE.Group();
    exitDoor.position.set(0, 0, 23.02);
    const exBronzeMat = MATS.satinMetal(0x78350f);
    const exShaftBack = new THREE.Mesh(createRoundedBoxGeometry(3.56, 3.64, 0.08, 0.02, 3), MATS.satinMetal(0x090d1a));
    exShaftBack.position.set(0, 1.82, 0.11);
    const exJambGeo = createRoundedBoxGeometry(0.24, 3.76, 0.28, 0.05, 4);
    const exJambL = new THREE.Mesh(exJambGeo, exBronzeMat);
    exJambL.position.set(-1.84, 1.88, -0.02);
    const exJambR = new THREE.Mesh(exJambGeo, exBronzeMat);
    exJambR.position.set(1.84, 1.88, -0.02);
    const exLintel = new THREE.Mesh(createRoundedBoxGeometry(3.92, 0.24, 0.30, 0.05, 4), exBronzeMat);
    exLintel.position.set(0, 3.84, -0.02);
    exitDoor.add(exShaftBack, exJambL, exJambR, exLintel);

    for (const sx of [-1, 1]) {
      const leaf = new THREE.Mesh(createRoundedBoxGeometry(1.64, 3.60, 0.14, 0.04, 4), goldMat);
      leaf.position.set(sx * 0.85, 1.81, -0.01);
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 1.22, 20), MATS.chrome());
      bar.rotation.z = Math.PI / 2;
      bar.position.set(sx * 0.85, 1.32, -0.14);
      exitDoor.add(leaf, bar);
    }
    const exitSignFrame = new THREE.Mesh(createRoundedBoxGeometry(3.84, 1.06, 0.10, 0.03, 4), goldMat);
    exitSignFrame.position.set(0, 4.58, 23.12);
    const exitSign = new THREE.Mesh(
      new THREE.PlaneGeometry(3.6, 0.86),
      new THREE.MeshBasicMaterial({ map: makeNeonSign(() => i18n.pick('END DAY / SETTLE', '结束本日 / 结算'), '#0f172a', '#4ade80', () => i18n.pick('CASH OUT EARLY', '提前提现离场')) })
    );
    exitSign.rotation.y = Math.PI;
    exitSign.position.set(0, 4.58, 23.02);
    this.root.add(exitDoor, exitSignFrame, exitSign);

    this.interact.register(exitDoor, {
      isEnabled: () => this.root.visible,
      label: () => (this.state.data.balance >= this.state.data.quota
        ? i18n.pick('[E] Quota Met! Cash Out & End Day Early', '[E] 配额已达标！提前提现并结束本日')
        : i18n.pick('[E] End Day Early (Warning: Quota Not Met Yet!)', '[E] 提前结束本日（警告：尚未达到配额！）')),
      onInteract: () => {
        if (!this.state.isAuthority()) {
          this.sound.playError();
          this.ui.toast(i18n.pick('Only the host can end the day early.', '只有房主可以提前结束本日。'));
          return;
        }
        this.sound.playElevatorDing();
        this.state.settleDay('early_exit');
        const net = this.getNet?.();
        if (net?.role === 'host') net.broadcastPhase(this.state.data.phase);
      },
    });
  }

  rebuildSeededTables() {
    for (const mach of this.machines) {
      mach.disposeInteractions?.();
    }
    for (const m of this.tableMeshes) {
      this.interact.unregister(m);
      this.tablesGroup.remove(m);
    }
    this.podDecorGroup.clear();
    this.tableMeshes = [];
    this.machines = [];
    this.machineById = new Map();
    this.tablePositions = [];
    this.animatedProps = {};
    this.quickRng = new SeededRNG((this.state.data.daySeed || 'seed') + '::quick_keypad');

    const fc = this.state.getFloorConfig();
    if (this.floorMesh) this.floorMesh.material = MATS.carpet(fc.floor);
    const nextWallMat = MATS.wallPanel(fc.floor);
    this.wallMat = nextWallMat;
    if (this.wallMeshes) {
      for (const wm of this.wallMeshes) wm.material = nextWallMat;
    }
    if (this.chandelierLights) {
      const lightHex = fc.floor === 2 ? 0xd2ecff : (fc.floor === 3 ? 0xffd59e : 0xffe3b3);
      for (const pt of this.chandelierLights) pt.color.setHex(lightHex);
    }
    this.stripMat.color.setHex(fc.accentHex);
    if (this.stripMat.emissive) this.stripMat.emissive.setHex(fc.accentHex);
    i18n.redrawAllSigns();

    if (this.physics) {
      this.physics.clearGroup('casino');
      // Solid room walls (46 x 48)
      this.physics.addStaticBox(0, 4, -23.5, 46, 8, 0.8, 0, 'casino');
      this.physics.addStaticBox(0, 4,  23.5, 46, 8, 0.8, 0, 'casino');
      this.physics.addStaticBox(-22.5, 4, 0, 0.8, 8, 48, 0, 'casino');
      this.physics.addStaticBox( 22.5, 4, 0, 0.8, 8, 48, 0, 'casino');
    }

    const layoutList = (this.state.data.floorLayout && this.state.data.floorLayout.length)
      ? this.state.data.floorLayout
      : (this.state.data.floorTableOrder || []).map((gid, i) => ({ machineId: `${gid}_${i + 1}`, gameId: gid, copyIndex: i + 1 }));

    const { pods, placements } = computeCasinoPodLayout(layoutList, this.state.data.daySeed);

    for (const pod of pods) {
      const accent = (TABLE_VISUALS[pod.gameId]?.accent) || fc.accentHex;
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(Math.max(0.5, pod.ringRadius - 0.11), pod.ringRadius, 56),
        new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.36 })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(pod.cx, 0.016, pod.cz);
      this.podDecorGroup.add(ring);

      if (pod.count === 2 && !pod.dims.hasRearDealer) {
        const spineW = Math.min(pod.dims.w * 0.68, 1.65);
        const spineGroup = new THREE.Group();
        spineGroup.position.set(pod.cx, 0, pod.cz);
        spineGroup.rotation.y = pod.rot;
        // Low-profile luxury mahogany & brass banquette divider (preserves open casino sightlines!)
        const body = new THREE.Mesh(createRoundedBoxGeometry(spineW, 0.88, 0.22, 0.04, 4), MATS.lacqueredWood('mahogany'));
        body.position.y = 0.44;
        const topCap = new THREE.Mesh(
          createRoundedBoxGeometry(spineW + 0.06, 0.07, 0.26, 0.025, 4),
          MATS.gold()
        );
        topCap.position.y = 0.91;
        const baseTrim = new THREE.Mesh(createRoundedBoxGeometry(spineW + 0.08, 0.10, 0.28, 0.03, 4), MATS.bronze(0x5c442a));
        baseTrim.position.y = 0.05;
        spineGroup.add(body, topCap, baseTrim);
        this.podDecorGroup.add(spineGroup);
        if (this.physics) {
          this.physics.addStaticBox(pod.cx, 0.48, pod.cz, spineW, 0.96, 0.24, pod.rot, 'casino');
        }
      } else if (pod.count === 3) {
        const pillarGroup = new THREE.Group();
        pillarGroup.position.set(pod.cx, 0, pod.cz);
        const col = new THREE.Mesh(
          createHighResLathe([[0.42, 0], [0.40, 0.14], [0.34, 0.24], [0.30, 2.08], [0.38, 2.22], [0.01, 2.25]], 36),
          MATS.marble('#1e293b', '#64748b')
        );
        const collar = new THREE.Mesh(
          new THREE.TorusGeometry(0.35, 0.045, 16, 40),
          MATS.neon(accent, 1.45)
        );
        collar.rotation.x = Math.PI / 2;
        collar.position.y = 2.18;
        const baseRing = new THREE.Mesh(new THREE.TorusGeometry(0.40, 0.04, 16, 40), MATS.gold());
        baseRing.rotation.x = Math.PI / 2;
        baseRing.position.y = 0.14;
        pillarGroup.add(col, collar, baseRing);
        this.podDecorGroup.add(pillarGroup);
        if (this.physics) {
          this.physics.addStaticBox(pod.cx, 1.12, pod.cz, 0.78, 2.25, 0.78, 0, 'casino');
        }
      }
    }

    for (const p of placements) {
      const entry = p.entry;
      const gameId = entry.gameId;
      const dims = p.dims;
      const g = this.createTableProp(entry, fc);
      g.position.set(p.x, 0, p.z);
      g.rotation.y = p.rotY;
      this.tablesGroup.add(g);
      this.tableMeshes.push(g);
      this.tablePositions.push({ machineId: entry.machineId, gameId, x: p.x, z: p.z });

      if (this.physics) {
        this.physics.addStaticBox(p.x, dims.h * 0.5, p.z, dims.w, dims.h, dims.d, p.rotY, 'casino');
        const cosR = Math.cos(p.rotY);
        const sinR = Math.sin(p.rotY);
        const kx = p.x + dims.px * cosR + dims.pz * sinR;
        const kz = p.z - dims.px * sinR + dims.pz * cosR;
        this.physics.addStaticBox(kx, 0.72, kz, 0.76, 1.45, 0.68, p.rotY + dims.pr, 'casino');
      }
    }
    this.syncMachineModifiersFromState();
    this.syncMachineStatesFromState();
  }

  resetAllMachinesForNewDay() {
    const minBet = this.state.getFloorConfig()?.minBet || 50;
    for (const m of this.machines) {
      m.resetForNewDay(minBet);
    }
  }

  syncMachineStatesFromState() {
    const map = this.state.data.machineStates || {};
    const minBet = this.state.getFloorConfig()?.minBet || 50;
    for (const m of this.machines) {
      const st = map[m.machineId];
      if (st) {
        m.applyMachineState({
          savedBet: typeof st.savedBet === 'number' ? st.savedBet : minBet,
          choice: st.choice !== undefined ? st.choice : null,
        });
      } else {
        m.applyMachineState({ savedBet: minBet, choice: null });
      }
    }
  }

  syncMachineModifiersFromState() {
    const tased = this.state.data.taserMachines || [];
    const goldId = this.state.data.goldenChipMachine || null;
    for (const m of this.machines) {
      const nextTaser = tased.includes(m.machineId) || tased.includes(m.gameId);
      const nextGold = goldId === m.machineId;
      if (m.taserBoostActive !== nextTaser || m.goldenChipActive !== nextGold) {
        m.taserBoostActive = nextTaser;
        m.goldenChipActive = nextGold;
        m.redrawMarqueeSign?.();
        m.redrawBetScreen();
      }
    }
  }

  createTableProp(entry, floorCfg) {
    const gameId = typeof entry === 'string' ? entry : entry.gameId;
    const machineId = typeof entry === 'string' ? `${gameId}_1` : entry.machineId;
    const copyIndex = typeof entry === 'string' ? 1 : (entry.copyIndex || 1);
    const meta = TABLE_VISUALS[gameId] || { title: gameId.toUpperCase(), color: 0x334155, accent: 0xfacc15 };
    const commonOpts = {
      machineId,
      copyIndex,
      gameId,
      accentHex: meta.accent,
      floorCfg,
      state: this.state,
      sound: this.sound,
      particles: this.particles,
      player: this.player,
      postfx: this.postfx,
      interact: this.interact,
      isRoomVisible: () => this.root.visible,
      rng: this.quickRng,
      getNet: this.getNet,
      getItems: this.getItems,
    };

    let machine;
    if (gameId === 'roulette') {
      machine = new RouletteController(commonOpts);
    } else if (gameId === 'wheel_of_fortune') {
      machine = new WheelOfFortuneController(commonOpts);
    } else if (gameId === 'slots') {
      machine = new SlotsController(commonOpts);
    } else if (gameId === 'duck_race') {
      machine = new DuckRaceController(commonOpts);
    } else if (gameId === 'blackjack') {
      machine = new BlackjackController(commonOpts);
    } else if (gameId === 'street_craps') {
      machine = new StreetCrapsController(commonOpts);
    } else if (gameId === 'money_wheel') {
      machine = new MoneyWheelController(commonOpts);
    } else if (gameId === 'penguin_cross') {
      machine = new PenguinCrossController(commonOpts);
    } else if (gameId === 'crash') {
      machine = new CrashController(commonOpts);
    } else if (gameId === 'hilo') {
      machine = new HiLoController(commonOpts);
    } else if (gameId === 'keno') {
      machine = new KenoController(commonOpts);
    } else if (gameId === 'plinko') {
      machine = new PlinkoController(commonOpts);
    } else if (gameId === 'baccarat') {
      machine = new BaccaratController(commonOpts);
    } else if (gameId === 'poker_1p') {
      machine = new Poker1PController(commonOpts);
    } else if (gameId === 'dragon_tower') {
      machine = new DragonTowerController(commonOpts);
    } else if (gameId === 'mine_sweeper') {
      machine = new MineSweeperController(commonOpts);
    } else {
      machine = new MachineBase(commonOpts);
      const mount = machine.mechanismMount;
      if (gameId === 'plinko') {
        const board = new THREE.Mesh(createRoundedBoxGeometry(1.9, 1.5, 0.18, 0.04, 4), MATS.lacqueredWood('walnut'));
        board.position.set(0, 0.85, -0.2);
        const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 1.35), MATS.glass());
        glass.position.set(0, 0.85, -0.09);
        mount.add(board, glass);
      } else if (gameId === 'crash') {
        const rocket = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.95, 32), MATS.neon(0xf97316, 1.2));
        rocket.position.set(0, 0.65, 0);
        mount.add(rocket);
        this.animatedProps.rocket = rocket;
      } else if (gameId === 'dragon_tower') {
        const tower = new THREE.Mesh(createRoundedBoxGeometry(0.95, 1.6, 0.95, 0.06, 4), MATS.marble('#3f1d1d', '#facc15'));
        tower.position.set(0, 0.82, -0.1);
        mount.add(tower);
      } else {
        const prop = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 0.32, 36), MATS.chrome());
        prop.position.set(0, 0.18, 0);
        mount.add(prop);
      }
    }

    this.machines.push(machine);
    this.machineById.set(machineId, machine);
    return machine.root;
  }

  // ---- Host-Authoritative Machine & Round Sync (savedBet + Persistent Choices) ----
  handleHostSetBet(req) {
    if (!this.state.isAuthority()) return;
    const machine = this.machineById.get(req.machineId);
    if (!machine) return;

    const fc = this.state.getFloorConfig();
    const minB = fc.minBet || 50;
    const maxB = machine.getEffectiveMaxBet();
    const bank = Math.max(0, Math.round(this.state.data.balance || 0));

    const reject = (reason) => {
      if (req.replyConn?.open) {
        req.replyConn.send({ type: 'BET_REJECTED', machineId: req.machineId, reason });
      } else {
        machine.showBetRejected(reason);
      }
    };

    let nextBet = 0;
    let notice = null;

    if (req.preset) {
      if (req.preset === 'min') {
        nextBet = minB;
      } else if (req.preset === 'quarter' || req.preset === 'half' || req.preset === 'all_in') {
        if (bank < minB) {
          return reject(i18n.pick('Not enough money in the bank', '账户余额不足'));
        }
        const frac = req.preset === 'quarter' ? 0.25 : (req.preset === 'half' ? 0.5 : 1.0);
        const raw = Math.floor(bank * frac);
        if (raw < minB) {
          nextBet = minB;
          notice = 'min';
        } else if (raw > maxB) {
          nextBet = maxB;
          notice = 'max';
        } else {
          nextBet = raw;
        }
      } else {
        nextBet = minB;
      }
    } else if (req.mode === 'clear') {
      nextBet = 0;
    } else if (req.mode === 'typing') {
      const raw = Math.max(0, Math.round(Number(req.amount) || 0));
      if (raw > maxB) {
        nextBet = maxB;
        notice = 'max';
      } else {
        nextBet = raw;
      }
    } else {
      const raw = Math.max(0, Math.round(Number(req.amount) || 0));
      if (raw < minB) {
        nextBet = minB;
        notice = 'min';
      } else if (raw > maxB) {
        nextBet = maxB;
        notice = 'max';
      } else {
        nextBet = raw;
      }
    }

    this.state.setMachineSavedBet(req.machineId, nextBet);
    const msg = {
      type: 'MACHINE_STATE',
      machineId: req.machineId,
      savedBet: nextBet,
      choice: machine.getBetChoice(),
      roundState: machine.roundActive ? 'PLAYING' : 'IDLE',
      notice,
    };
    const net = this.getNet?.();
    if (net?.role === 'host') {
      net.broadcast(msg);
    }
    this.handleClientMachineState(msg);
  }

  handleHostSetChoice(req) {
    if (!this.state.isAuthority()) return;
    const machine = this.machineById.get(req.machineId);
    if (!machine || machine.roundActive) return;

    if (req.choice === null) machine.resetSavedChoice();
    else machine.applyBetChoice(req.choice);
    const canonicalChoice = machine.getBetChoice();
    this.state.setMachineChoice(req.machineId, canonicalChoice);

    const msg = {
      type: 'MACHINE_STATE',
      machineId: req.machineId,
      savedBet: machine.savedBet,
      choice: canonicalChoice,
      roundState: 'IDLE',
      notice: null,
    };
    const net = this.getNet?.();
    if (net?.role === 'host') {
      net.broadcast(msg);
    }
    machine.redrawBetScreen();
  }

  handleHostPressBet(req) {
    if (!this.state.isAuthority()) return;
    const machine = this.machineById.get(req.machineId);
    const reject = (reason) => {
      if (req.replyConn?.open) {
        req.replyConn.send({ type: 'BET_REJECTED', machineId: req.machineId, reason });
      } else {
        machine?.showBetRejected(reason);
      }
    };
    if (!machine || machine.roundActive) return; // dimmed & silent while round is already playing

    if (!machine.hasChoiceSelected()) {
      return reject(i18n.pick('Pick a choice on the machine first', '请先在机台上选择玩法选项'));
    }

    const fc = this.state.getFloorConfig();
    const minB = fc.minBet || 50;
    const maxB = machine.getEffectiveMaxBet();
    const isGolden = !!(machine.goldenChipActive || this.state.data.goldenChipMachine === req.machineId);
    let wager = Math.max(0, Math.round(machine.savedBet || 0));
    if (isGolden && wager < minB) wager = maxB;
    let actualDeducted = 0;

    if (!isGolden) {
      if (wager < minB) {
        return reject(i18n.pick('Below minimum', '低于最小下注额'));
      }
      if (wager > maxB) {
        return reject(i18n.pick('Above maximum', '超过最大下注额'));
      }
      if (this.state.data.balance < wager) {
        return reject(i18n.pick('Not enough money in the bank', '账户余额不足'));
      }
      actualDeducted = wager;
      this.state.addBalance(-wager, null, req.playerName);
    } else {
      if (this.state.data.goldenChipMachine === req.machineId) {
        this.state.data.goldenChipMachine = null;
      }
      machine.goldenChipActive = false;
    }

    this.state.recordPlayerWager(req.playerId, req.playerName, actualDeducted, { isNewBet: true });

    const roundSeed = `${this.state.data.daySeed}::${req.machineId}::${++this.roundSeq}`;
    const payload = {
      type: 'ROUND_START',
      machineId: req.machineId,
      playerId: req.playerId,
      playerName: req.playerName,
      amount: wager,
      actualDeducted,
      choice: machine.getBetChoice(),
      roundSeed,
      goldenChip: isGolden,
      bank: this.state.data.balance,
      tickets: this.state.data.tickets,
      playerStats: this.state.data.playerStats,
    };

    const net = this.getNet?.();
    if (net?.role === 'host') {
      net.broadcastBankEvent(-actualDeducted, i18n.tableName(machine.gameId), req.playerName);
      net.broadcast(payload);
      net.broadcast({
        type: 'MACHINE_STATE',
        machineId: req.machineId,
        savedBet: machine.savedBet,
        choice: machine.getBetChoice(),
        roundState: 'PLAYING',
      });
    }
    this.handleClientRoundStart(payload);
  }

  handleHostRoundAction(req) {
    if (!this.state.isAuthority()) return;
    const machine = this.machineById.get(req.machineId);
    // Any player can press mid-round actions; round remains credited to machine.creditedPlayerId
    if (!machine || !machine.roundActive) return;

    let extraDeducted = 0;
    if (req.action === 'DOUBLE' && machine.hand) {
      if (machine.hand.phase !== 'PLAYER_TURN' || machine.hand.playerCards.length !== 2 || machine.hand.doubled) {
        return;
      }
      if (this.state.data.balance < machine.hand.wager) {
        const reason = i18n.pick('Not enough money in the bank', '账户余额不足');
        if (req.replyConn?.open) {
          req.replyConn.send({ type: 'BET_REJECTED', machineId: req.machineId, reason });
        } else {
          machine.showBetRejected(reason);
        }
        return;
      }
      extraDeducted = machine.hand.wager;
      this.state.addBalance(-extraDeducted, null, machine.creditedPlayerName || req.playerName);
      this.state.recordPlayerWager(
        machine.creditedPlayerId,
        machine.creditedPlayerName || req.playerName,
        extraDeducted,
        { isNewBet: false }
      );
    }

    const stepMsg = {
      type: 'ROUND_STEP',
      machineId: req.machineId,
      action: req.action,
      data: req.data || {},
      bank: this.state.data.balance,
      tickets: this.state.data.tickets,
      playerStats: this.state.data.playerStats,
    };
    const net = this.getNet?.();
    if (net?.role === 'host') {
      if (extraDeducted > 0) {
        net.broadcastBankEvent(-extraDeducted, i18n.tableName(machine.gameId), machine.creditedPlayerName || req.playerName);
      }
      net.broadcast(stepMsg);
    }
    this.handleClientRoundStep(stepMsg);
  }

  handleClientRoundStart(msg) {
    if (!this.state.isAuthority() && msg.playerStats) {
      this.state.applyAuthoritativePlayerStats(msg.playerStats);
    }
    const machine = this.machineById.get(msg.machineId);
    if (!machine) return;
    machine.beginSyncedRound(msg);
  }

  handleClientRoundStep(msg) {
    if (!this.state.isAuthority() && msg.playerStats) {
      this.state.applyAuthoritativePlayerStats(msg.playerStats);
    }
    const machine = this.machineById.get(msg.machineId);
    if (!machine) return;
    machine.applySyncedAction(msg.action, msg.data);
  }

  handleClientRoundEnd(msg) {
    const machine = this.machineById.get(msg.machineId);
    if (!machine) return;
    machine.applyAuthoritativeRoundEnd?.(msg);
  }

  handleClientBetRejected(msg) {
    const machine = this.machineById.get(msg.machineId);
    machine?.showBetRejected(msg.reason);
  }

  handleClientMachineState(msg) {
    if (!this.state.isAuthority() && msg.machineId) {
      if (!this.state.data.machineStates || typeof this.state.data.machineStates !== 'object') {
        this.state.data.machineStates = {};
      }
      this.state.data.machineStates[msg.machineId] = {
        savedBet: msg.savedBet,
        choice: msg.choice ?? null,
      };
    }
    const machine = this.machineById.get(msg.machineId);
    machine?.applyMachineState(msg);
  }

  findNearestTable(pos) {
    let best = null;
    for (const t of this.tablePositions) {
      const dist = Math.hypot(pos.x - t.x, pos.z - t.z);
      if (!best || dist < best.dist) best = { machineId: t.machineId, gameId: t.gameId, dist };
    }
    return best;
  }

  setActive(active) {
    this.root.visible = active;
    if (active) this.rebuildSeededTables();
  }

  update(dt) {
    if (!this.root.visible) return;
    const cam = this.player?.camera;
    let frustumReady = false;
    if (cam) {
      this._projMatrix.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
      this._frustum.setFromProjectionMatrix(this._projMatrix);
      frustumReady = true;
    }
    for (const m of this.machines) {
      let isOffScreen = false;
      if (frustumReady) {
        this._boundSphere.center.copy(m.getWorldPos());
        this._boundSphere.center.y += 1.2;
        isOffScreen = !this._frustum.intersectsSphere(this._boundSphere);
      }
      m.update(dt, isOffScreen);
    }
    this.animTime += dt;
    if (this.animatedProps.roulette) this.animatedProps.roulette.rotation.y += dt * 1.4;
    if (this.animatedProps.wheel_of_fortune) this.animatedProps.wheel_of_fortune.rotation.y += dt * 0.9;
    if (this.animatedProps.money_wheel) this.animatedProps.money_wheel.rotation.y += dt * 1.0;
    if (this.animatedProps.rocket) this.animatedProps.rocket.position.y = 1.7 + Math.sin(this.animTime * 3) * 0.25;
  }
}

/**
 * Day 13 Final Penthouse — No tables!
 * Center: Giant Golden ATM (Pay off debt -> Ending 1).
 * Left: Double-or-Nothing Coin Flip Pedestal (Heads -> Ending 2, Tails -> Ending 3).
 */
export class Day13Scene {
  constructor({ scene, physics, interact, state, sound, ui }) {
    this.scene = scene;
    this.physics = physics;
    this.interact = interact;
    this.state = state;
    this.sound = sound;
    this.ui = ui;

    this.root = new THREE.Group();
    this.root.visible = false;
    this.scene.add(this.root);
    this.animTime = 0;

    this.build();
  }

  build() {
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(34, 34), MATS.marble('#18181b', '#ca8a04'));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.root.add(floor);

    // Velvet red carpet runner with gold border trim
    const carpet = new THREE.Mesh(createRoundedBoxGeometry(4.5, 0.03, 22, 0.015, 3), MATS.felt('#7f1d1d'));
    carpet.position.set(0, 0.015, 0);
    const goldEdgeL = new THREE.Mesh(createRoundedBoxGeometry(0.14, 0.035, 22.1, 0.015, 3), MATS.gold());
    goldEdgeL.position.set(-2.28, 0.018, 0);
    const goldEdgeR = goldEdgeL.clone();
    goldEdgeR.position.x = 2.28;
    this.root.add(carpet, goldEdgeL, goldEdgeR);

    const bannerFrame = new THREE.Mesh(createRoundedBoxGeometry(11.3, 2.45, 0.18, 0.06, 4), MATS.gold());
    bannerFrame.position.set(0, 5.5, -11.62);
    const banner = new THREE.Mesh(
      new THREE.PlaneGeometry(11, 2.2),
      new THREE.MeshBasicMaterial({ map: makeNeonSign(() => i18n.pick('DAY 13 — THE FINAL CHOICE', '第13天 — 终极抉择'), '#09090b', '#facc15', () => i18n.pick('PAY THE DEBT OR DOUBLE OR NOTHING', '还清债务 或 孤注一掷')) })
    );
    banner.position.set(0, 5.5, -11.5);
    this.root.add(bannerFrame, banner);

    // Center Luxury Sculpted Emerald & Gold Debt ATM
    const atm = new THREE.Group();
    atm.position.set(0, 0, -6.5);
    const atmPlinth = new THREE.Mesh(createRoundedBoxGeometry(2.72, 0.24, 1.72, 0.06, 4), MATS.gold());
    atmPlinth.position.y = 0.12;
    const atmBody = new THREE.Mesh(createRoundedBoxGeometry(2.44, 3.24, 1.44, 0.14, 5), MATS.carPaint(0x059669));
    atmBody.position.y = 1.82;
    atmBody.castShadow = true;
    const atmHood = new THREE.Mesh(createRoundedBoxGeometry(2.58, 0.26, 1.62, 0.08, 4), MATS.gold());
    atmHood.position.set(0, 3.46, 0.06);
    const screenBezel = new THREE.Mesh(createRoundedBoxGeometry(1.88, 1.18, 0.12, 0.04, 4), MATS.satinMetal(0x0f172a));
    screenBezel.position.set(0, 2.28, 0.70);
    const screen = new THREE.Mesh(createRoundedBoxGeometry(1.70, 1.00, 0.04, 0.02, 3), MATS.neon(0x6ee7b7, 1.25));
    screen.position.set(0, 2.28, 0.76);
    const slotTray = new THREE.Mesh(createRoundedBoxGeometry(1.45, 0.16, 0.28, 0.04, 4), MATS.chrome());
    slotTray.position.set(0, 1.38, 0.78);
    const atmSign = new THREE.Mesh(
      new THREE.PlaneGeometry(4.2, 1.1),
      new THREE.MeshBasicMaterial({ map: makeNeonSign(() => i18n.pick('PAY OFF DEBT ATM', '还债提款机'), '#064e3b', '#6ee7b7', () => i18n.pick(`DEBT: $${(CONFIG.CAMPAIGN.FINAL_DEBT / 1e6).toFixed(0)}M`, `债务：$${(CONFIG.CAMPAIGN.FINAL_DEBT / 1e6).toFixed(0)}M`)), side: THREE.DoubleSide })
    );
    atmSign.position.set(0, 4.35, 0);
    atm.add(atmPlinth, atmBody, atmHood, screenBezel, screen, slotTray, atmSign);
    this.root.add(atm);
    this.physics?.addStaticBox(0, 1.7, -6.5, 2.5, 3.4, 1.5, 0, 'day13');

    this.interact.register(atm, {
      isEnabled: () => this.root.visible,
      label: () => i18n.pick(`[E] Pay Off Loan Shark Debt ($${(CONFIG.CAMPAIGN.FINAL_DEBT / 1e6).toFixed(0)}M) — Safe Ending`, `[E] 还清高利贷债务 ($${(CONFIG.CAMPAIGN.FINAL_DEBT / 1e6).toFixed(0)}M) — 安全结局`),
      onInteract: () => {
        if (this.state.data.balance < CONFIG.CAMPAIGN.FINAL_DEBT) {
          this.sound.playError();
          this.ui.toast(`Need $${CONFIG.CAMPAIGN.FINAL_DEBT.toLocaleString()} to pay off the debt! Walk left for Double-or-Nothing!`);
          return;
        }
        this.sound.playWin();
        this.ui.openEndingModal('debt_paid');
      },
    });

    // Left Double-or-Nothing Coin Flip Pedestal (44-seg marble column + 56-seg milled gold coin)
    const coinPed = new THREE.Group();
    coinPed.position.set(-7.5, 0, -2.5);
    coinPed.rotation.y = 0.45;
    const pillar = new THREE.Mesh(
      createHighResLathe([[1.42, 0], [1.38, 0.18], [1.22, 0.30], [1.12, 1.12], [1.26, 1.24], [1.22, 1.36], [0.01, 1.36]], 44),
      MATS.marble('#7f1d1d', '#facc15')
    );
    pillar.castShadow = true;
    const pedRing = new THREE.Mesh(new THREE.TorusGeometry(1.24, 0.045, 16, 48), MATS.gold());
    pedRing.rotation.x = Math.PI / 2;
    pedRing.position.y = 1.28;

    const coinGroup = new THREE.Group();
    const coinDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.16, 56), MATS.gold());
    coinDisc.castShadow = true;
    const coinRim = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.08, 16, 56), MATS.gold());
    coinRim.rotation.x = Math.PI / 2;
    const coinInlay = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.032, 14, 48), MATS.chrome());
    coinInlay.rotation.x = Math.PI / 2;
    coinInlay.position.y = 0.08;
    const coinInlayB = coinInlay.clone();
    coinInlayB.position.y = -0.08;
    coinGroup.add(coinDisc, coinRim, coinInlay, coinInlayB);
    coinGroup.rotation.x = Math.PI / 2;
    coinGroup.position.y = 2.48;
    this.giantCoin = coinGroup;

    const coinSign = new THREE.Mesh(
      new THREE.PlaneGeometry(4.4, 1.1),
      new THREE.MeshBasicMaterial({ map: makeNeonSign(() => i18n.pick('DOUBLE OR NOTHING', '孤注一掷'), '#7f1d1d', '#facc15', () => i18n.pick('50/50 COIN FLIP', '50/50 抛硬币')), side: THREE.DoubleSide })
    );
    coinSign.position.set(0, 4.15, 0);
    coinPed.add(pillar, pedRing, this.giantCoin, coinSign);
    this.root.add(coinPed);
    this.physics?.addStaticBox(-7.5, 1.3, -2.5, 2.3, 2.6, 2.3, 0.45, 'day13');

    this.interact.register(coinPed, {
      isEnabled: () => this.root.visible,
      label: () => i18n.pick('[E] Flip the Double-or-Nothing Coin (Win Everything or Lose It All!)', '[E] 抛掷孤注一掷硬币（赢走一切或倾家荡产！）'),
      onInteract: () => {
        const won = this.state.flipFinalCoin();
        if (won) this.sound.playWin();
        else this.sound.playPunishment();
        this.ui.openEndingModal(won ? 'coin_won' : 'coin_lost');
      },
    });
  }

  setActive(active) {
    this.root.visible = active;
  }

  update(dt) {
    if (!this.root.visible) return;
    this.animTime += dt;
    if (this.giantCoin) {
      this.giantCoin.rotation.z += dt * 2.2;
      this.giantCoin.position.y = 2.45 + Math.sin(this.animTime * 2.5) * 0.18;
    }
  }
}
