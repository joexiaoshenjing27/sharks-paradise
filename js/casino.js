import * as THREE from 'three';
import { CONFIG } from './config.js';
import { i18n } from './i18n.js';
import { MATS, FONT_STACK } from './materials.js';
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

function makeNeonSign(textOrFn, bg = '#0f172a', fg = '#facc15', subOrFn = '') {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 192;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

  const draw = () => {
    const text = typeof textOrFn === 'function' ? textOrFn() : textOrFn;
    const sub = typeof subOrFn === 'function' ? subOrFn() : subOrFn;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.strokeStyle = fg;
    ctx.lineWidth = 12;
    ctx.strokeRect(10, 10, c.width - 20, c.height - 20);
    ctx.fillStyle = fg;
    const fontSize = text.length > 18 ? 30 : 38;
    ctx.font = `900 ${fontSize}px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, c.width / 2, sub ? 74 : 96, c.width - 44);
    if (sub) {
      ctx.fillStyle = '#ffffff';
      ctx.font = `700 22px ${FONT_STACK}`;
      ctx.fillText(sub, c.width / 2, 138, c.width - 44);
    }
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

/**
 * Elevator Scene (Jeff Booth's Paradise) — updates floor banner dynamically.
 */
export class ElevatorScene {
  constructor({ scene, physics, interact, state, sound, ui, onStepOntoFloor }) {
    this.scene = scene;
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
    const wallMat = new THREE.MeshToonMaterial({ color: 0x3b0764 });
    const floorMat = new THREE.MeshToonMaterial({ color: 0x1e1b4b });
    const goldMat = new THREE.MeshToonMaterial({ color: 0xfacc15 });

    const floor = new THREE.Mesh(new THREE.BoxGeometry(7, 0.2, 7), floorMat); floor.position.set(0, -0.1, 0);
    const ceil  = new THREE.Mesh(new THREE.BoxGeometry(7, 0.2, 7), wallMat);  ceil.position.set(0, 4.1, 0);
    const back  = new THREE.Mesh(new THREE.BoxGeometry(7, 4.2, 0.2), wallMat); back.position.set(0, 2, 3.5);
    const left  = new THREE.Mesh(new THREE.BoxGeometry(0.2, 4.2, 7), wallMat); left.position.set(-3.5, 2, 0);
    const right = new THREE.Mesh(new THREE.BoxGeometry(0.2, 4.2, 7), wallMat); right.position.set(3.5, 2, 0);
    const door  = new THREE.Mesh(new THREE.BoxGeometry(4.4, 3.6, 0.2), goldMat); door.position.set(0, 1.8, -3.45);

    this.banner = new THREE.Mesh(
      new THREE.PlaneGeometry(4.6, 1.2),
      new THREE.MeshBasicMaterial({ map: makeNeonSign(() => i18n.t('signs.elevatorTitle'), '#1e1b4b', '#facc15', () => i18n.t('signs.elevatorFloor', { floor: this.state.data.floor, theme: i18n.floorName(this.state.data.floor) })) })
    );
    this.banner.position.set(0, 3.2, -3.32);
    this.root.add(floor, ceil, back, left, right, door, this.banner);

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
          this.ui.toast('Sketchy Guy: "Pocket is empty, pal. Hit the tables!"');
          return;
        }
        const items = this.state.collectFromSketchy();
        if (items.length > 0) {
          this.sound.playCashRegister();
          this.ui.toast(`Sketchy Guy handed over: ${items.map(i => i.name).join(', ')}!`);
        } else {
          this.sound.playClick();
          this.ui.toast('Sketchy Guy: "No gear today? Good luck out there."');
        }
      },
    });

    const btn = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.65, 0.16), new THREE.MeshBasicMaterial({ color: 0x22c55e }));
    btn.position.set(2.45, 1.45, -3.32);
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

    this.tableMeshes = [];
    this.machines = [];
    this.tablePositions = [];
    this.animatedProps = {};
    this.quickRng = new SeededRNG(state.data.daySeed + '::quick_keypad');
    this.animTime = 0;

    this.buildRoom();
  }

  buildRoom() {
    this.floorMat = new THREE.MeshToonMaterial({ color: 0x311042 });
    this.wallMat = new THREE.MeshToonMaterial({ color: 0x1e1b4b });
    this.stripMat = new THREE.MeshBasicMaterial({ color: 0xec4899 });

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(36, 32), this.floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.root.add(floor);

    for (const z of [-10, 0, 10]) {
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(32, 0.35), this.stripMat);
      strip.rotation.x = -Math.PI / 2;
      strip.position.set(0, 0.02, z);
      this.root.add(strip);
    }

    const makeWall = (w, h, d, x, y, z) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), this.wallMat);
      m.position.set(x, y, z);
      this.root.add(m);
    };
    makeWall(36, 8, 0.6, 0, 4, -15.5);
    makeWall(36, 8, 0.6, 0, 4, 15.5);
    makeWall(0.6, 8, 32, -17.5, 4, 0);
    makeWall(0.6, 8, 32, 17.5, 4, 0);

    this.marquee = new THREE.Mesh(
      new THREE.PlaneGeometry(11.5, 2.2),
      new THREE.MeshBasicMaterial({ map: makeNeonSign(() => i18n.t('signs.elevatorTitle'), '#0f172a', '#facc15', () => i18n.t('signs.elevatorFloor', { floor: this.state.data.floor, theme: i18n.floorName(this.state.data.floor) })) })
    );
    this.marquee.position.set(0, 5.8, -15.1);
    this.root.add(this.marquee);

    const exitDoor = new THREE.Mesh(new THREE.BoxGeometry(3.4, 3.6, 0.3), new THREE.MeshToonMaterial({ color: 0xfacc15 }));
    exitDoor.position.set(0, 1.8, 15.1);
    const exitSign = new THREE.Mesh(
      new THREE.PlaneGeometry(3.6, 0.9),
      new THREE.MeshBasicMaterial({ map: makeNeonSign(() => i18n.pick('END DAY / SETTLE', '结束本日 / 结算'), '#0f172a', '#4ade80', () => i18n.pick('CASH OUT EARLY', '提前提现离场')), side: THREE.DoubleSide })
    );
    exitSign.position.set(0, 4.2, 15.0);
    this.root.add(exitDoor, exitSign);

    this.interact.register(exitDoor, {
      isEnabled: () => this.root.visible,
      label: () => (this.state.data.balance >= this.state.data.quota
        ? i18n.pick('[E] Quota Met! Cash Out & End Day Early', '[E] 配额已达标！提前提现并结束本日')
        : i18n.pick('[E] End Day Early (Warning: Quota Not Met Yet!)', '[E] 提前结束本日（警告：尚未达到配额！）')),
      onInteract: () => {
        this.sound.playElevatorDing();
        this.state.settleDay('early_exit');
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
    this.tableMeshes = [];
    this.machines = [];
    this.tablePositions = [];
    this.animatedProps = {};

    const fc = this.state.getFloorConfig();
    if (this.floorMesh) this.floorMesh.material = MATS.carpet(fc.floor);
    this.wallMat.color.setHex(fc.wallHex);
    this.stripMat.color.setHex(fc.accentHex);
    i18n.redrawAllSigns();

    const slots = [
      { x: -10.5, z: -7.5, rotY: 0.35 },
      { x:   0.0, z: -9.0, rotY: 0.0 },
      { x:  10.5, z: -7.5, rotY: -0.35 },
      { x: -10.5, z:  4.5, rotY: 0.35 },
      { x:   0.0, z:  4.5, rotY: 0.0 },
      { x:  10.5, z:  4.5, rotY: -0.35 },
    ];

    if (this.physics) {
      this.physics.clearGroup('casino');
      // Solid room walls
      this.physics.addStaticBox(0, 4, -15.5, 36, 8, 0.8, 0, 'casino');
      this.physics.addStaticBox(0, 4,  15.5, 36, 8, 0.8, 0, 'casino');
      this.physics.addStaticBox(-17.5, 4, 0, 0.8, 8, 32, 0, 'casino');
      this.physics.addStaticBox( 17.5, 4, 0, 0.8, 8, 32, 0, 'casino');
    }

    this.state.data.floorTableOrder.slice(0, 6).forEach((gameId, idx) => {
      const slot = slots[idx];
      if (!slot) return;
      const g = this.createTableProp(gameId, fc);
      g.position.set(slot.x, 0, slot.z);
      g.rotation.y = slot.rotY;
      this.tablesGroup.add(g);
      this.tableMeshes.push(g);
      this.tablePositions.push({ gameId, x: slot.x, z: slot.z });

      if (this.physics) {
        const dimsMap = {
          roulette:         { w: 2.65, h: 1.85, d: 1.55, px: 1.56, pz: 0.62, pr: -0.38 },
          wheel_of_fortune: { w: 1.90, h: 2.35, d: 1.20, px: 1.42, pz: 0.56, pr: -0.36 },
          slots:            { w: 1.50, h: 2.05, d: 1.10, px: 1.24, pz: 0.50, pr: -0.38 },
          duck_race:        { w: 3.10, h: 1.80, d: 1.45, px: 1.78, pz: 0.56, pr: -0.36 },
          blackjack:        { w: 2.35, h: 1.85, d: 1.45, px: 1.46, pz: 0.62, pr: -0.38 },
          street_craps:     { w: 2.40, h: 1.85, d: 1.40, px: 1.56, pz: 0.56, pr: -0.36 },
          money_wheel:      { w: 1.90, h: 2.35, d: 1.20, px: 1.42, pz: 0.56, pr: -0.36 },
          penguin_cross:    { w: 2.75, h: 1.80, d: 1.42, px: 1.66, pz: 0.56, pr: -0.36 },
          crash:            { w: 1.85, h: 2.35, d: 1.15, px: 1.40, pz: 0.54, pr: -0.36 },
          hilo:             { w: 1.78, h: 2.05, d: 1.15, px: 1.38, pz: 0.54, pr: -0.36 },
          keno:             { w: 1.95, h: 2.25, d: 1.22, px: 1.48, pz: 0.56, pr: -0.36 },
          plinko:           { w: 1.85, h: 2.40, d: 1.12, px: 1.42, pz: 0.54, pr: -0.36 },
        };
        const dims = dimsMap[gameId] || { w: 3.55, h: 2.60, d: 2.35, px: 1.72, pz: 0.68, pr: -0.32 };
        this.physics.addStaticBox(slot.x, dims.h * 0.5, slot.z, dims.w, dims.h, dims.d, slot.rotY, 'casino');
        const cosR = Math.cos(slot.rotY);
        const sinR = Math.sin(slot.rotY);
        const kx = slot.x + dims.px * cosR + dims.pz * sinR;
        const kz = slot.z - dims.px * sinR + dims.pz * cosR;
        this.physics.addStaticBox(kx, 0.72, kz, 0.76, 1.45, 0.68, slot.rotY + dims.pr, 'casino');
      }
    });
  }

  createTableProp(gameId, floorCfg) {
    const meta = TABLE_VISUALS[gameId] || { title: gameId.toUpperCase(), color: 0x334155, accent: 0xfacc15 };
    const commonOpts = {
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
        const board = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.5, 0.18), MATS.lacqueredWood('walnut'));
        board.position.set(0, 0.85, -0.2);
        const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 1.35), MATS.glass());
        glass.position.set(0, 0.85, -0.09);
        mount.add(board, glass);
      } else if (gameId === 'crash') {
        const rocket = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.95, 24), MATS.neon(0xf97316, 1.2));
        rocket.position.set(0, 0.65, 0);
        mount.add(rocket);
        this.animatedProps.rocket = rocket;
      } else if (gameId === 'dragon_tower') {
        const tower = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.6, 0.95), MATS.marble('#3f1d1d', '#facc15'));
        tower.position.set(0, 0.82, -0.1);
        mount.add(tower);
      } else {
        const prop = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 0.32, 32), MATS.chrome());
        prop.position.set(0, 0.18, 0);
        mount.add(prop);
      }
    }

    this.machines.push(machine);
    return machine.root;
  }

  triggerRemoteMachineFX(payload) {
    if (!payload) return;
    const m = this.machines.find((x) => x.gameId === payload.gameId);
    if (m) m.triggerRemoteMachineFX(payload);
  }

  findNearestTable(pos) {
    let best = null;
    for (const t of this.tablePositions) {
      const dist = Math.hypot(pos.x - t.x, pos.z - t.z);
      if (!best || dist < best.dist) best = { gameId: t.gameId, dist };
    }
    return best;
  }

  setActive(active) {
    this.root.visible = active;
    if (active) this.rebuildSeededTables();
  }

  update(dt) {
    if (!this.root.visible) return;
    for (const m of this.machines) m.update(dt);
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
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(28, 28), new THREE.MeshToonMaterial({ color: 0x09090b }));
    floor.rotation.x = -Math.PI / 2;
    this.root.add(floor);

    const carpet = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 22), new THREE.MeshBasicMaterial({ color: 0x991b1b }));
    carpet.rotation.x = -Math.PI / 2;
    carpet.position.set(0, 0.02, 0);
    this.root.add(carpet);

    const banner = new THREE.Mesh(
      new THREE.PlaneGeometry(11, 2.2),
      new THREE.MeshBasicMaterial({ map: makeNeonSign(() => i18n.pick('DAY 13 — THE FINAL CHOICE', '第13天 — 终极抉择'), '#09090b', '#facc15', () => i18n.pick('PAY THE DEBT OR DOUBLE OR NOTHING', '还清债务 或 孤注一掷')) })
    );
    banner.position.set(0, 5.5, -11.5);
    this.root.add(banner);

    // Center ATM
    const atm = new THREE.Group();
    atm.position.set(0, 0, -6.5);
    const atmBody = new THREE.Mesh(new THREE.BoxGeometry(2.4, 3.4, 1.4), new THREE.MeshToonMaterial({ color: 0x10b981 }));
    atmBody.position.y = 1.7;
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.0), new THREE.MeshBasicMaterial({ color: 0xd1fae5 }));
    screen.position.set(0, 2.2, 0.72);
    const atmSign = new THREE.Mesh(
      new THREE.PlaneGeometry(4.2, 1.1),
      new THREE.MeshBasicMaterial({ map: makeNeonSign(() => i18n.pick('PAY OFF DEBT ATM', '还债提款机'), '#064e3b', '#6ee7b7', () => i18n.pick(`DEBT: $${(CONFIG.CAMPAIGN.FINAL_DEBT / 1e6).toFixed(0)}M`, `债务：$${(CONFIG.CAMPAIGN.FINAL_DEBT / 1e6).toFixed(0)}M`)), side: THREE.DoubleSide })
    );
    atmSign.position.set(0, 4.3, 0);
    atm.add(atmBody, screen, atmSign);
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

    // Left Double-or-Nothing Coin Flip Pedestal
    const coinPed = new THREE.Group();
    coinPed.position.set(-7.5, 0, -2.5);
    coinPed.rotation.y = 0.45;
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, 1.3, 12), new THREE.MeshToonMaterial({ color: 0x7f1d1d }));
    pillar.position.y = 0.65;
    this.giantCoin = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.16, 20), new THREE.MeshToonMaterial({ color: 0xfacc15 }));
    this.giantCoin.rotation.x = Math.PI / 2;
    this.giantCoin.position.y = 2.45;
    const coinSign = new THREE.Mesh(
      new THREE.PlaneGeometry(4.4, 1.1),
      new THREE.MeshBasicMaterial({ map: makeNeonSign(() => i18n.pick('DOUBLE OR NOTHING', '孤注一掷'), '#7f1d1d', '#facc15', () => i18n.pick('50/50 COIN FLIP', '50/50 抛硬币')), side: THREE.DoubleSide })
    );
    coinSign.position.set(0, 4.1, 0);
    coinPed.add(pillar, this.giantCoin, coinSign);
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
