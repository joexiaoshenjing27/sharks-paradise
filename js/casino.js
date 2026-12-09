import * as THREE from 'three';
import { CONFIG } from './config.js';
import { i18n } from './i18n.js';
import { MATS, FONT_STACK } from './materials.js';
import { StylizedCharacter } from './characters.js';
import { MachineBase } from './machines/machine_base.js';
import { ALL_GAMES } from './games/floors23.js';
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
  constructor({ scene, interact, state, sound, ui, onStepOntoFloor }) {
    this.scene = scene;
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

    this.interact.register(sketchy, {
      isEnabled: () => this.root.visible,
      label: () => {
        const pending = this.state.data.purchasedForElevator.length;
        if (this.state.data.sketchyCollected) return '[E] Sketchy Guy ("Already gave ya the goods!")';
        return pending > 0 ? `[E] Collect ${pending} Purchased Item(s) from Sketchy Guy` : '[E] Talk to Sketchy Guy (No items bought today)';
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
        return `[E] Open Doors -> Floor ${fc.floor}: ${fc.name} (Starts Timer!)`;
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
  constructor({ scene, interact, state, sound, ui, particles, focusMode, player, postfx, getNet }) {
    this.scene = scene;
    this.interact = interact;
    this.state = state;
    this.sound = sound;
    this.ui = ui;
    this.particles = particles;
    this.focusMode = focusMode;
    this.player = player;
    this.postfx = postfx;
    this.getNet = getNet;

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
      new THREE.MeshBasicMaterial({ map: makeNeonSign('END DAY / SETTLE', '#0f172a', '#4ade80', 'CASH OUT EARLY'), side: THREE.DoubleSide })
    );
    exitSign.position.set(0, 4.2, 15.0);
    this.root.add(exitDoor, exitSign);

    this.interact.register(exitDoor, {
      isEnabled: () => this.root.visible,
      label: () => (this.state.data.balance >= this.state.data.quota
        ? '[E] Quota Met! Cash Out & End Day Early'
        : '[E] End Day Early (Warning: Quota Not Met Yet!)'),
      onInteract: () => {
        this.sound.playElevatorDing();
        this.state.settleDay('early_exit');
      },
    });
  }

  rebuildSeededTables() {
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

    this.state.data.floorTableOrder.slice(0, 6).forEach((gameId, idx) => {
      const slot = slots[idx];
      if (!slot) return;
      const g = this.createTableProp(gameId, fc);
      g.position.set(slot.x, 0, slot.z);
      g.rotation.y = slot.rotY;
      this.tablesGroup.add(g);
      this.tableMeshes.push(g);
      this.tablePositions.push({ gameId, x: slot.x, z: slot.z });
    });
  }

  createTableProp(gameId, floorCfg) {
    const meta = TABLE_VISUALS[gameId] || { title: gameId.toUpperCase(), color: 0x334155, accent: 0xfacc15 };

    const machine = new MachineBase({
      gameId,
      accentHex: meta.accent,
      floorCfg,
      state: this.state,
      sound: this.sound,
      particles: this.particles,
      player: this.player,
      postfx: this.postfx,
      onOpenOptions: () => {
        this.focusMode?.exit();
        this.ui.openTableModal(gameId);
      },
      onPlayRound: (bet, isAllIn) => {
        const game = ALL_GAMES[gameId];
        if (!game || typeof game.play !== 'function') {
          this.focusMode?.exit();
          this.ui.openTableModal(gameId);
          return;
        }
        this.state.addBalance(-bet);
        const res = game.play(bet, {}, this.quickRng);
        const payout = res.payout || 0;
        const won = payout > bet;
        if (payout > 0) this.state.addBalance(payout, i18n.tableName(gameId));
        else this.state.addBalance(0, i18n.tableName(gameId));
        this.state.recordBetOutcome({ gameId, bet, payout, won, isAllIn });
        if (won) this.sound.playWin();
        else if (payout === 0) this.sound.playLose();
        else this.sound.playClick();
        machine.triggerResultFX({ bet, payout, won });
        this.getNet?.()?.sendMachinePlay?.({ gameId, bet, payout, won });
        this.ui.toast(`${i18n.tableName(gameId)}: ${res.summary || (won ? '+' + i18n.formatMoney(payout) : '$0')}`);
        if (this.state.data.balance <= 0) this.state.settleDay('bankrupt');
      },
    });

    const mount = machine.mechanismMount;
    if (gameId === 'roulette' || gameId === 'money_wheel' || gameId === 'wheel_of_fortune') {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.78, 0.18, 24), MATS.gold());
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.34, 16), MATS.chrome());
      wheel.add(hub);
      if (gameId === 'roulette') wheel.position.set(-0.35, 0.14, 0);
      else { wheel.rotation.x = Math.PI / 2; wheel.position.set(0, 0.95, -0.15); }
      mount.add(wheel);
      this.animatedProps[gameId] = wheel;
    } else if (gameId === 'plinko') {
      const board = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.5, 0.18), MATS.lacqueredWood('walnut'));
      board.position.set(0, 0.85, -0.2);
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 1.35), MATS.glass());
      glass.position.set(0, 0.85, -0.09);
      mount.add(board, glass);
    } else if (gameId === 'crash') {
      const rocket = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.95, 12), MATS.neon(0xf97316, 1.2));
      rocket.position.set(0, 0.65, 0);
      mount.add(rocket);
      this.animatedProps.rocket = rocket;
    } else if (gameId === 'dragon_tower') {
      const tower = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.6, 0.95), MATS.marble('#3f1d1d', '#facc15'));
      tower.position.set(0, 0.82, -0.1);
      mount.add(tower);
    } else {
      const prop = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 0.32, 16), MATS.chrome());
      prop.position.set(0, 0.18, 0);
      mount.add(prop);
    }

    this.machines.push(machine);
    this.interact.register(machine.root, {
      isEnabled: () => this.root.visible,
      label: () => i18n.t('prompts.useKeypad', { table: i18n.tableName(gameId) }),
      onInteract: () => {
        if (this.focusMode) {
          this.focusMode.enter(machine);
        } else {
          this.ui.openTableModal(gameId);
        }
      },
    });
    return machine.root;
  }

  triggerRemoteMachineFX(payload) {
    if (!payload) return;
    const m = this.machines.find((x) => x.gameId === payload.gameId);
    if (m) m.triggerResultFX({ bet: payload.bet, payout: payload.payout, won: payload.won });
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
  constructor({ scene, interact, state, sound, ui }) {
    this.scene = scene;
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
      new THREE.MeshBasicMaterial({ map: makeNeonSign('DAY 13 — THE FINAL CHOICE', '#09090b', '#facc15', 'PAY THE DEBT OR DOUBLE OR NOTHING') })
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
      new THREE.MeshBasicMaterial({ map: makeNeonSign('PAY OFF DEBT ATM', '#064e3b', '#6ee7b7', `DEBT: $${(CONFIG.CAMPAIGN.FINAL_DEBT / 1e6).toFixed(0)}M`), side: THREE.DoubleSide })
    );
    atmSign.position.set(0, 4.3, 0);
    atm.add(atmBody, screen, atmSign);
    this.root.add(atm);

    this.interact.register(atm, {
      isEnabled: () => this.root.visible,
      label: `[E] Pay Off Loan Shark Debt ($${(CONFIG.CAMPAIGN.FINAL_DEBT / 1e6).toFixed(0)}M) — Safe Ending`,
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
      new THREE.MeshBasicMaterial({ map: makeNeonSign('DOUBLE OR NOTHING', '#7f1d1d', '#facc15', '50/50 COIN FLIP'), side: THREE.DoubleSide })
    );
    coinSign.position.set(0, 4.1, 0);
    coinPed.add(pillar, this.giantCoin, coinSign);
    this.root.add(coinPed);

    this.interact.register(coinPed, {
      isEnabled: () => this.root.visible,
      label: '[E] Flip the Double-or-Nothing Coin (Win Everything or Lose It All!)',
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
