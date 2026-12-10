import * as THREE from 'three';
import { CONFIG } from './config.js';
import { SeededRNG } from './rng.js';

/**
 * ItemSystem — Implements all 15 items (active & passive), 3D area auras
 * (Holy Statue + Microphone), Drink drunk-wobble effect, Time Machine 60s snapshots,
 * and Stake Holder power scaling.
 */
export class ItemSystem {
  constructor({ scene, state, sound, player, ui, getCasino, getNet }) {
    this.getNet = getNet;
    this.scene = scene;
    this.state = state;
    this.sound = sound;
    this.player = player;
    this.ui = ui;
    this.getCasino = getCasino;

    this.rng = new SeededRNG(state.data.daySeed + '::items');

    // Runtime item timers & buffers
    this.drinkTimer = 0;
    this.micTimer = 0;
    this.micLevel = 0;       // 0..1 detected voice volume (or manual boost)
    this.micManualBoost = 0;
    this.micAnalyser = null;
    this.micData = null;
    this.goldenChipArmed = false;
    this.tasedTables = new Set();

    // Recent win/loss tracking for Angel's Reel, Devil's Reel, Camera
    this.lastLoss = 0;
    this.lastWin = 0;
    this.lastWinAt = 0;

    // Rolling 60s snapshots for Time Machine
    this.snapshots = [];
    this.snapshotAccum = 0;

    // 3D Auras (Holy Statue deployed in casino + Microphone ring around player)
    this.holyStatues = []; // { mesh, pos, radius, charges }
    this.micAuraMesh = this.buildAuraRing(CONFIG.ITEM_TUNING.MIC_RADIUS, 0xf472b6);
    this.micAuraMesh.visible = false;
    this.scene.add(this.micAuraMesh);

    this.state.on('phaseChanged', (ph) => {
      if (ph === 'lobby') this.resetDayEffects();
      if (ph === 'casino') {
        this.rng = new SeededRNG(this.state.data.daySeed + '::items');
        this.snapshots = [];
        this.recordSnapshot();
      }
    });
  }

  buildAuraRing(radius, colorHex) {
    const g = new THREE.Group();
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius - 0.25, radius, 40),
      new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.DoubleSide, transparent: true, opacity: 0.75 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.06;
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(radius, 40),
      new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.DoubleSide, transparent: true, opacity: 0.14 })
    );
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = 0.04;
    g.add(ring, disc);
    return g;
  }

  resetDayEffects() {
    this.drinkTimer = 0;
    this.micTimer = 0;
    this.micAuraMesh.visible = false;
    this.goldenChipArmed = false;
    this.tasedTables.clear();
    this.lastLoss = 0;
    this.lastWin = 0;
    this.snapshots = [];
    for (const st of this.holyStatues) this.scene.remove(st.mesh);
    this.holyStatues = [];
    document.getElementById('viewport')?.style.setProperty('filter', 'none');
  }

  countPassive(itemId) {
    return this.state.data.inventory.filter((it) => it.id === itemId).length;
  }

  /** Stake Holder multiplier: 1 + 0.20 * stacks */
  getPowerMultiplier() {
    const stacks = this.countPassive('stake_holder');
    return 1 + stacks * CONFIG.ITEM_TUNING.STAKE_HOLDER_POWER_PER_STACK;
  }

  getActiveItems() {
    return this.state.data.inventory.filter((it) => {
      const def = CONFIG.ITEMS.find((x) => x.id === it.id);
      return def && !def.passive;
    });
  }

  getPassiveSummary() {
    const counts = {};
    for (const it of this.state.data.inventory) {
      const def = CONFIG.ITEMS.find((x) => x.id === it.id);
      if (def?.passive) counts[it.id] = (counts[it.id] || 0) + 1;
    }
    return Object.entries(counts).map(([id, count]) => {
      const def = CONFIG.ITEMS.find((x) => x.id === id);
      return { id, name: def.name, icon: def.icon, count };
    });
  }

  consumeItemByUid(uid) {
    const idx = this.state.data.inventory.findIndex((it) => it.uid === uid);
    if (idx >= 0) {
      this.state.data.inventory.splice(idx, 1);
      if (this.state.data.heldItem?.uid === uid) {
        this.state.setHeldItem(null);
      }
      this.state.emit('stateChanged', this.state.data);
    }
  }

  getTableMaxBet(gameId, baseMaxBet) {
    if (!this.tasedTables.has(gameId)) return baseMaxBet;
    return Math.round(baseMaxBet * CONFIG.ITEM_TUNING.TASER_MAX_BET_MULT * this.getPowerMultiplier());
  }

  /**
   * Applies Golden Chip, Holy Statue aura, Insurance, Gambler's Confidence,
   * Drink, Microphone aura, and Bonus Draw to a completed bet!
   */
  applyBetModifiers({ bet, payout, won }) {
    const T = CONFIG.ITEM_TUNING;
    const power = this.getPowerMultiplier();
    const notes = [];
    let finalPayout = payout;
    let ticketDrops = 0;

    // 1. Loss protections (Golden Chip -> Holy Statue -> Insurance)
    if (payout < bet) {
      const loss = bet - payout;
      if (this.goldenChipArmed) {
        this.goldenChipArmed = false;
        finalPayout = bet;
        notes.push('🪙 Golden Chip protected your All-In!');
      } else {
        const statue = this.findActiveHolyStatueAtPlayer();
        if (statue) {
          statue.charges--;
          finalPayout = bet;
          notes.push(`🗿 Holy Statue blocked loss! (${statue.charges} left)`);
          if (statue.charges <= 0) {
            this.scene.remove(statue.mesh);
            this.holyStatues = this.holyStatues.filter((s) => s !== statue);
          }
        } else {
          const insStacks = this.countPassive('insurance');
          if (insStacks > 0) {
            const pct = Math.min(0.75, T.INSURANCE_LOSS_REDUCTION * insStacks * power);
            const saved = Math.round(loss * pct);
            finalPayout += saved;
            notes.push(`🛡️ Insurance saved $${saved}`);
          }
        }
      }
      const netLoss = Math.max(0, bet - finalPayout);
      if (netLoss > 0) this.lastLoss = netLoss;
    } else if (payout > bet) {
      // 2. Win profit amplifiers (Gambler's Confidence, Drink, Microphone)
      let profit = payout - bet;
      let extraMult = 1.0;

      const confStacks = this.countPassive('gamblers_confidence');
      if (confStacks > 0) {
        const add = T.CONFIDENCE_PROFIT_BONUS * confStacks * power;
        extraMult += add;
        notes.push(`🔥 Confidence +${Math.round(add * 100)}%`);
      }
      if (this.drinkTimer > 0) {
        const add = (T.DRINK_PROFIT_MULT - 1) * power;
        extraMult += add;
        notes.push(`🍺 Drunk Boost +${Math.round(add * 100)}%`);
      }
      if (this.micTimer > 0 && this.state.data.bodyParts.mouth) {
        const level = Math.max(this.micLevel, this.micManualBoost);
        const add = T.MIC_MAX_PROFIT_BONUS * Math.max(0.25, level) * power;
        extraMult += add;
        notes.push(`🎤 Mic Sing +${Math.round(add * 100)}%`);
      }

      const boostedProfit = Math.round(profit * extraMult);
      finalPayout = bet + boostedProfit;
      this.lastWin = boostedProfit;
      this.lastWinAt = performance.now();

      // 3. Bonus Draw Ticket chance
      const bdStacks = this.countPassive('bonus_draw');
      if (bdStacks > 0) {
        const chance = Math.min(0.95, (T.BONUS_DRAW_BASE_CHANCE + (bdStacks - 1) * T.BONUS_DRAW_PER_EXTRA) * power);
        if (this.rng.next() < chance && this.state.isAuthority()) {
          ticketDrops = 1;
          this.state.addTickets(1, 'Bonus Draw');
          notes.push('🎟️ Bonus Draw +1 Ticket!');
        }
      }
    }

    if (this.goldenChipArmed && won) {
      this.goldenChipArmed = false;
    }

    return { finalPayout, notes, ticketDrops };
  }

  findActiveHolyStatueAtPlayer() {
    if (this.state.data.phase !== 'casino') return null;
    const p = this.player.body.position;
    for (const st of this.holyStatues) {
      if (st.charges <= 0) continue;
      const d = Math.hypot(p.x - st.pos.x, p.z - st.pos.z);
      if (d <= st.radius) return st;
    }
    return null;
  }

  /** Use the currently held active item! */
  useHeldItem() {
    const held = this.state.data.heldItem;
    if (!held || held.kind !== 'item') return false;
    const T = CONFIG.ITEM_TUNING;
    const power = this.getPowerMultiplier();

    const markUsed = () => {
      this.consumeItemByUid(held.uid);
      // Check 'item_user' challenge
      if (this.state.isAuthority()) {
        const ch = this.state.data.challenge;
        if (ch && !ch.completed && ch.id === 'item_user' && this.state.data.phase === 'casino') {
          ch.completed = true;
          this.state.addTickets(ch.rewardTickets, 'Challenge');
          this.state.emit('challengeCompleted', ch);
        }
      }
    };

    const net = this.getNet?.();
    if (!this.state.isAuthority() && net) {
      const targetTable = this.getCasino?.()?.findNearestTable(this.player.body.position);
      if (held.id === 'quota_gun') {
        const bp = this.state.data.bodyParts;
        const available = ['eye', 'mouth', 'body'].filter((k) => bp[k]);
        if (available.length === 0) {
          this.sound.playError();
          this.ui.toast('Quota Gun: No body parts left to shoot off!');
          return false;
        }
        this.state.setBodyPart(available[0], false);
        this.sound.playShredder();
      } else if (held.id === 'drink') {
        this.drinkTimer = Math.round(T.DRINK_DURATION_SEC * power);
        this.sound.playSplash();
      } else if (held.id === 'microphone') {
        if (!this.state.data.bodyParts.mouth) {
          this.sound.playError();
          this.ui.toast('🤐 You sold your Mouth! Buy it back at the Body Shredder to use the Microphone.');
          return false;
        }
        this.micTimer = Math.round(T.MIC_DURATION_SEC * power);
        this.micAuraMesh.visible = true;
        this.tryStartMicrophone();
      }
      markUsed();
      net.sendItemUse({
        itemId: held.id,
        target: targetTable?.machineId || targetTable?.gameId || null,
        power,
      });
      return true;
    }

    switch (held.id) {
      case 'angels_reel': {
        if (this.lastLoss <= 0) {
          this.sound.playError();
          this.ui.toast("Angel's Reel: No recent loss to refund yet!");
          return false;
        }
        const chance = Math.min(0.95, T.ANGELS_REEL_CHANCE * power);
        markUsed();
        if (this.rng.next() < chance) {
          this.state.addBalance(this.lastLoss, "Angel's Reel");
          this.sound.playWin();
          this.ui.toast(`😇 Angel's Reel HIT! Refunded $${this.lastLoss.toLocaleString()}!`);
          this.lastLoss = 0;
        } else {
          this.sound.playLose();
          this.ui.toast("😇 Angel's Reel spun empty — no refund.");
        }
        return true;
      }

      case 'devils_reel': {
        if (this.lastWin <= 0) {
          this.sound.playError();
          this.ui.toast("Devil's Reel: Win a bet first before spinning!");
          return false;
        }
        const chance = Math.min(0.90, T.DEVILS_REEL_WIN_CHANCE * power);
        markUsed();
        if (this.rng.next() < chance) {
          const bonus = Math.round(this.lastWin * (T.DEVILS_REEL_MULT - 1) * power);
          this.state.addBalance(bonus, "Devil's Reel 3×");
          this.sound.playWin();
          this.ui.toast(`😈 Devil's Reel TRIPLED your win! +$${bonus.toLocaleString()}!`);
        } else {
          this.state.addBalance(-this.lastWin, "Devil's Reel Bust");
          this.sound.playLose();
          this.ui.toast(`😈 Devil's Reel took your $${this.lastWin.toLocaleString()} win!`);
        }
        this.lastWin = 0;
        return true;
      }

      case 'taser': {
        if (this.state.data.phase !== 'casino') {
          this.sound.playError();
          this.ui.toast('Taser: Use inside the casino near a betting table!');
          return false;
        }
        const nearest = this.getCasino()?.findNearestTable(this.player.body.position);
        if (!nearest || nearest.dist > 7.5) {
          this.sound.playError();
          this.ui.toast('Move closer to a casino table keypad to Tase it!');
          return false;
        }
        this.tasedTables.add(nearest.gameId);
        markUsed();
        this.sound.playCashRegister();
        this.ui.toast(`⚡ Tased ${nearest.gameId.replace('_', ' ').toUpperCase()}! Max bet boosted ${Math.round(T.TASER_MAX_BET_MULT * power)}×!`);
        return true;
      }

      case 'mystery_box': {
        const pool = CONFIG.ITEMS.filter((i) => i.id !== 'mystery_box');
        const prize = this.rng.pick(pool);
        markUsed();
        this.state.grantItem(prize.id);
        this.sound.playWin();
        this.ui.toast(`🎁 Mystery Box opened into: ${prize.icon} ${prize.name}!`);
        return true;
      }

      case 'golden_chip': {
        this.goldenChipArmed = true;
        markUsed();
        this.sound.playCashRegister();
        this.ui.toast('🪙 Golden Chip ARMED! Your next losing bet deducts $0!');
        return true;
      }

      case 'quota_gun': {
        const bp = this.state.data.bodyParts;
        const available = ['eye', 'mouth', 'body'].filter((k) => bp[k]);
        if (available.length === 0) {
          this.sound.playError();
          this.ui.toast('Quota Gun: No body parts left to shoot off!');
          return false;
        }
        const lostPart = available[0];
        this.state.setBodyPart(lostPart, false);
        const payout = Math.round(this.state.data.quota * T.QUOTA_GUN_FRACTION * power);
        this.state.addBalance(payout, 'Quota Gun');
        markUsed();
        this.sound.playShredder();
        this.ui.toast(`🔫 Quota Gun blasted your ${lostPart.toUpperCase()}! +$${payout.toLocaleString()} toward quota!`);
        return true;
      }

      case 'drink': {
        this.drinkTimer = Math.round(T.DRINK_DURATION_SEC * power);
        markUsed();
        this.sound.playSplash();
        this.ui.toast(`🍺 Cheers! Profit boosted for ${this.drinkTimer}s — watch the wobble!`);
        return true;
      }

      case 'time_machine': {
        if (this.snapshots.length === 0) {
          this.sound.playError();
          this.ui.toast('Time Machine: No timeline snapshot recorded yet!');
          return false;
        }
        const snap = this.snapshots[0];
        this.state.data.balance = snap.balance;
        this.state.data.timerRemaining = snap.timerRemaining;
        if (this.state.data.timerRunning) {
          this.state.data.timerEndsAt = Date.now() + snap.timerRemaining * 1000;
        }
        this.state.data.pnlHistory = snap.pnlHistory.slice();
        this.lastLoss = snap.lastLoss;
        this.lastWin = snap.lastWin;
        markUsed();
        this.sound.playElevatorDing();
        this.ui.toast(`⏱️ Time Machine rewound to $${snap.balance.toLocaleString()} (${Math.ceil(snap.timerRemaining)}s left)!`);
        this.state.emit('stateChanged', this.state.data);
        return true;
      }

      case 'camera': {
        const ageSec = (performance.now() - this.lastWinAt) / 1000;
        if (this.lastWin <= 0 || ageSec > T.CAMERA_WINDOW_SEC) {
          this.sound.playError();
          this.ui.toast(`Camera: Win a bet within the last ${T.CAMERA_WINDOW_SEC}s to snap a winning photo!`);
          return false;
        }
        const bonus = Math.round(this.lastWin * T.CAMERA_BONUS_FRACTION * power);
        this.state.addBalance(bonus, 'Camera Photo');
        this.lastWin = 0;
        markUsed();
        this.sound.playCashRegister();
        this.ui.toast(`📸 SNAP! Winning photo earned +$${bonus.toLocaleString()} bonus!`);
        return true;
      }

      case 'microphone': {
        if (!this.state.data.bodyParts.mouth) {
          this.sound.playError();
          this.ui.toast('🤐 You sold your Mouth! Buy it back at the Body Shredder to use the Microphone.');
          return false;
        }
        this.micTimer = Math.round(T.MIC_DURATION_SEC * power);
        this.micAuraMesh.visible = true;
        this.tryStartMicrophone();
        markUsed();
        this.sound.playWin();
        this.ui.toast(`🎤 Microphone ON (${this.micTimer}s)! Sing into your mic (or press V to hum) for profit boost!`);
        return true;
      }

      case 'holy_statue': {
        if (this.state.data.phase !== 'casino') {
          this.sound.playError();
          this.ui.toast('Holy Statue: Deploy this on the casino floor near the tables!');
          return false;
        }
        const p = this.player.body.position;
        const radius = T.HOLY_STATUE_RADIUS * Math.sqrt(power);
        const charges = Math.max(1, Math.round(T.HOLY_STATUE_CHARGES * power));
        const g = new THREE.Group();
        g.position.set(p.x, 0, p.z);
        const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.6, 1.8, 10), new THREE.MeshToonMaterial({ color: 0xfde047 }));
        ped.position.y = 0.9;
        const halo = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.06, 8, 16), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
        halo.position.y = 2.05;
        halo.rotation.x = Math.PI / 2;
        const aura = this.buildAuraRing(radius, 0xfde047);
        g.add(ped, halo, aura);
        this.scene.add(g);
        this.holyStatues.push({ mesh: g, pos: new THREE.Vector3(p.x, 0, p.z), radius, charges });
        markUsed();
        this.sound.playBell();
        this.ui.toast(`🗿 Holy Statue deployed! Losses blocked inside golden aura (${charges} charges).`);
        return true;
      }

      default:
        return false;
    }
  }

  tryStartMicrophone() {
    if (this.micAnalyser || !navigator.mediaDevices?.getUserMedia) return;
    navigator.mediaDevices.getUserMedia({ audio: true }).then((stream) => {
      const ctx = this.sound.ensure();
      if (!ctx) return;
      const src = ctx.createMediaStreamSource(stream);
      this.micAnalyser = ctx.createAnalyser();
      this.micAnalyser.fftSize = 256;
      src.connect(this.micAnalyser);
      this.micData = new Uint8Array(this.micAnalyser.frequencyBinCount);
    }).catch(() => {
      // Fallback: user can press V to hum/boost if mic denied
    });
  }

  recordSnapshot() {
    this.snapshots.push({
      t: performance.now(),
      balance: this.state.data.balance,
      timerRemaining: this.state.data.timerRemaining,
      pnlHistory: this.state.data.pnlHistory.slice(),
      lastLoss: this.lastLoss,
      lastWin: this.lastWin,
    });
    const cutoff = performance.now() - CONFIG.ITEM_TUNING.TIME_MACHINE_REWIND_SEC * 1000;
    while (this.snapshots.length > 2 && this.snapshots[1].t < cutoff) {
      this.snapshots.shift();
    }
  }

  executeHostItemUse(req) {
    if (!this.state.isAuthority()) return;
    const T = CONFIG.ITEM_TUNING;
    const power = req.power || this.getPowerMultiplier();
    const net = this.getNet?.();
    const by = req.playerName || 'Guest';

    const sendRes = (toast, error = false, forceRewind = false) => {
      if (req.replyConn?.open) req.replyConn.send({ type: 'ITEM_EFFECT', toast, error });
      else if (toast) this.ui.toast(toast);
      if (net?.role === 'host') {
        net.broadcast({ type: 'STATE_SNAPSHOT', data: this.state.getSharedSnapshot(), forceRewind, hostName: net.localName });
      }
    };

    switch (req.itemId) {
      case 'angels_reel': {
        if (this.lastLoss <= 0) return sendRes("Angel's Reel: No recent loss to refund yet!", true);
        const chance = Math.min(0.95, T.ANGELS_REEL_CHANCE * power);
        if (this.rng.next() < chance) {
          this.state.addBalance(this.lastLoss, "Angel's Reel", by);
          const refunded = this.lastLoss;
          this.lastLoss = 0;
          return sendRes(`😇 ${by}: Angel's Reel HIT! Refunded $${refunded.toLocaleString()}!`);
        }
        return sendRes(`😇 ${by}: Angel's Reel spun empty.`);
      }
      case 'devils_reel': {
        if (this.lastWin <= 0) return sendRes("Devil's Reel: Win a bet first!", true);
        const chance = Math.min(0.90, T.DEVILS_REEL_WIN_CHANCE * power);
        if (this.rng.next() < chance) {
          const bonus = Math.round(this.lastWin * (T.DEVILS_REEL_MULT - 1) * power);
          this.state.addBalance(bonus, "Devil's Reel 3×", by);
          this.lastWin = 0;
          return sendRes(`😈 ${by}: Devil's Reel TRIPLED win! +$${bonus.toLocaleString()}!`);
        }
        this.state.addBalance(-this.lastWin, "Devil's Reel Bust", by);
        const lost = this.lastWin;
        this.lastWin = 0;
        return sendRes(`😈 ${by}: Devil's Reel took $${lost.toLocaleString()}!`);
      }
      case 'quota_gun': {
        const payout = Math.round(this.state.data.quota * T.QUOTA_GUN_FRACTION * power);
        this.state.addBalance(payout, 'Quota Gun', by);
        return sendRes(`🔫 ${by}: Quota Gun +$${payout.toLocaleString()}!`);
      }
      case 'camera': {
        if (this.lastWin <= 0) return sendRes('Camera: No recent win to snap!', true);
        const bonus = Math.round(this.lastWin * T.CAMERA_BONUS_FRACTION * power);
        this.state.addBalance(bonus, 'Camera Photo', by);
        this.lastWin = 0;
        return sendRes(`📸 ${by}: Camera earned +$${bonus.toLocaleString()}!`);
      }
      case 'golden_chip': {
        const m = this.getCasino?.()?.machineById?.get(req.target);
        if (m) {
          m.goldenChipActive = true;
          m.redrawBetScreen();
        }
        this.goldenChipArmed = true;
        return sendRes(`🪙 ${by} armed Golden Chip!`);
      }
      case 'taser': {
        const m = this.getCasino?.()?.machineById?.get(req.target);
        if (m) {
          m.taserBoostActive = true;
          m.redrawBetScreen();
          this.tasedTables.add(m.gameId);
        } else if (req.target) {
          this.tasedTables.add(req.target);
        }
        return sendRes(`⚡ ${by} Tased keypad! Max bet boosted!`);
      }
      case 'time_machine': {
        if (this.snapshots.length === 0) return sendRes('Time Machine: No snapshot yet!', true);
        const snap = this.snapshots[0];
        this.state.data.balance = snap.balance;
        this.state.data.timerRemaining = snap.timerRemaining;
        if (this.state.data.timerRunning) {
          this.state.data.timerEndsAt = Date.now() + snap.timerRemaining * 1000;
        }
        this.state.data.pnlHistory = snap.pnlHistory.slice();
        this.lastLoss = snap.lastLoss;
        this.lastWin = snap.lastWin;
        this.state.emit('stateChanged', this.state.data);
        return sendRes(`⏱️ ${by} rewound Time Machine to $${snap.balance.toLocaleString()}!`, false, true);
      }
      default:
        return sendRes(null);
    }
  }

  update(dt) {
    // Periodic Time Machine snapshot (every 2s in casino)
    if (this.state.data.phase === 'casino') {
      this.snapshotAccum += dt;
      if (this.snapshotAccum >= 2.0) {
        this.snapshotAccum = 0;
        this.recordSnapshot();
      }
    }

    // Drink wobble & blur
    const vp = document.getElementById('viewport');
    if (this.drinkTimer > 0) {
      this.drinkTimer = Math.max(0, this.drinkTimer - dt);
      const t = performance.now() * 0.004;
      this.player.drunkRoll = Math.sin(t) * 0.14;
      if (vp) vp.style.filter = `blur(${(1.2 + Math.sin(t * 1.3) * 0.6).toFixed(2)}px) saturate(1.35)`;
      if (this.drinkTimer === 0 && vp) {
        this.player.drunkRoll = 0;
        vp.style.filter = 'none';
      }
    } else {
      this.player.drunkRoll = 0;
    }

    // Microphone aura & volume meter
    if (this.micTimer > 0) {
      this.micTimer = Math.max(0, this.micTimer - dt);
      const p = this.player.body.position;
      this.micAuraMesh.position.set(p.x, 0, p.z);
      this.micAuraMesh.visible = true;
      if (this.micAnalyser && this.micData) {
        this.micAnalyser.getByteTimeDomainData(this.micData);
        let sum = 0;
        for (let i = 0; i < this.micData.length; i++) sum += Math.abs(this.micData[i] - 128);
        this.micLevel = Math.min(1, (sum / this.micData.length) / 28);
      }
      this.micManualBoost = Math.max(0, this.micManualBoost - dt * 0.8);
      if (this.micTimer === 0) this.micAuraMesh.visible = false;
    }
  }
}
