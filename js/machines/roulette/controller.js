import * as THREE from 'three';
import { i18n } from '../../i18n.js';
import { MATS, createChipTexture } from '../../materials.js';
import { MachineBase } from '../machine_base.js';
import {
  ROULETTE_WHEEL,
  resolveRouletteSpin,
  targetBallAngleForPocket,
} from './logic.js';
import { buildRouletteModel } from './model.js';

export class RouletteController extends MachineBase {
  constructor(opts) {
    super({
      ...opts,
      gameId: 'roulette',
      accentHex: 0xef4444,
      actionLabelEn: 'SPIN',
      actionLabelZh: '旋转',
      customBody: true,
      betPanelOffset: { x: 1.56, z: 0.62, rotY: -0.38 },
      marqueeY: 2.26,
      marqueeZ: -0.78,
    });

    this.model = buildRouletteModel();
    this.mechanismMount.add(this.model.group);

    // Per-spot bets: Map<spotId, { amount, chips: THREE.Mesh[] }>
    this.feltBets = new Map();
    this.lastBetsSnapshot = new Map([['red', this.betAmount]]);
    this.lastResultText = '';

    // Shared chip geometry & materials
    this.chipGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.007, 18);
    this.chipMats = [
      MATS.registerMaterial(new THREE.MeshStandardMaterial({ map: createChipTexture('#dc2626', '#f8fafc'), roughness: 0.45 }), false),
      MATS.registerMaterial(new THREE.MeshStandardMaterial({ map: createChipTexture('#2563eb', '#facc15'), roughness: 0.45 }), false),
      MATS.registerMaterial(new THREE.MeshStandardMaterial({ map: createChipTexture('#16a34a', '#f8fafc'), roughness: 0.45 }), false),
      MATS.registerMaterial(new THREE.MeshStandardMaterial({ map: createChipTexture('#facc15', '#0f172a'), roughness: 0.45 }), false),
    ];

    // Register every clickable felt spot (LMB add chip, RMB remove top chip)
    for (const spot of this.model.feltSpots) {
      this.registerControlMesh(spot.mesh, {
        label: () => {
          const cur = this.feltBets.get(spot.id)?.amount || 0;
          const name = i18n.pick(spot.enLabel, spot.zhLabel);
          return cur > 0
            ? `${name} (${i18n.formatMoney(cur)})`
            : i18n.pick(`Bet ${name}`, `押注 ${name}`);
        },
        onInteract: () => this.addChipToSpot(spot),
        onSecondary: () => this.removeChipFromSpot(spot),
      });
    }

    // Physical animation state
    this.spin = null;
    this.winningSpotMesh = null;
    this.redrawBetScreen();
  }

  getTotalFeltBet() {
    let sum = 0;
    for (const v of this.feltBets.values()) sum += v.amount;
    return sum;
  }

  addChipToSpot(spot) {
    if (this.roundActive) {
      this.sound?.playError?.();
      return;
    }
    this.enterBettingState();
    const step = this.betStep;
    const totalAfter = this.getTotalFeltBet() + step;
    const maxAllowed = Math.min(this.getEffectiveMaxBet(), this.state.data.balance);
    if (totalAfter > maxAllowed) {
      this.showLimitWarning(i18n.pick(`Max bet ${i18n.formatMoney(maxAllowed)}`, `最大下注 ${i18n.formatMoney(maxAllowed)}`));
      return;
    }

    let rec = this.feltBets.get(spot.id);
    if (!rec) {
      rec = { amount: 0, chips: [], spot };
      this.feltBets.set(spot.id, rec);
    }
    rec.amount += step;

    const mat = this.chipMats[rec.chips.length % this.chipMats.length];
    const chip = new THREE.Mesh(this.chipGeo, mat);
    chip.position.set(
      spot.x + (Math.random() - 0.5) * 0.004,
      0.909 + rec.chips.length * 0.0075,
      spot.z + (Math.random() - 0.5) * 0.004
    );
    this.model.chipLayer.add(chip);
    rec.chips.push(chip);

    this.betAmount = this.getTotalFeltBet();
    this.playMachineTone(920 + rec.chips.length * 45, 0.035, 'triangle', 0.10);
    this.redrawBetScreen();
  }

  removeChipFromSpot(spot) {
    if (this.roundActive) {
      this.sound?.playError?.();
      return;
    }
    const rec = this.feltBets.get(spot.id);
    if (!rec || rec.chips.length === 0) return;
    const chip = rec.chips.pop();
    this.model.chipLayer.remove(chip);
    rec.amount = Math.max(0, rec.amount - this.betStep);
    if (rec.chips.length === 0 || rec.amount <= 0) {
      this.feltBets.delete(spot.id);
    }
    const tot = this.getTotalFeltBet();
    if (tot > 0) this.betAmount = tot;
    this.playMachineTone(520, 0.035, 'sine', 0.08);
    this.redrawBetScreen();
  }

  clearAllFeltChips() {
    for (const rec of this.feltBets.values()) {
      for (const ch of rec.chips) this.model.chipLayer.remove(ch);
    }
    this.feltBets.clear();
  }

  ensureFeltChipsForQuickSpin(wager) {
    if (this.getTotalFeltBet() > 0) return;
    // Auto-place player's bet on Red (or previous spot) so SPIN button always works physically
    const fallbackId = this.lastBetsSnapshot.keys().next().value || 'red';
    const spot = this.model.feltSpots.find((s) => s.id === fallbackId) || this.model.feltSpots.find((s) => s.id === 'red');
    if (!spot) return;
    const chips = [];
    const stackCount = Math.min(8, Math.max(1, Math.round(wager / Math.max(10, this.betStep))));
    for (let i = 0; i < stackCount; i++) {
      const chip = new THREE.Mesh(this.chipGeo, this.chipMats[i % this.chipMats.length]);
      chip.position.set(spot.x, 0.909 + i * 0.0075, spot.z);
      this.model.chipLayer.add(chip);
      chips.push(chip);
    }
    this.feltBets.set(spot.id, { amount: wager, chips, spot });
  }

  getBetChoice() {
    const entries = [];
    for (const [id, rec] of this.feltBets.entries()) entries.push([id, rec.amount]);
    return { felt: entries };
  }
  applyBetChoice(choice) {
    if (!choice?.felt || !choice.felt.length) return;
    this.clearAllFeltChips();
    for (const [id, amt] of choice.felt) {
      const spot = this.model.feltSpots.find((s) => s.id === id);
      if (!spot) continue;
      const chips = [];
      const stackCount = Math.min(8, Math.max(1, Math.round(amt / Math.max(10, this.betStep))));
      for (let i = 0; i < stackCount; i++) {
        const chip = new THREE.Mesh(this.chipGeo, this.chipMats[i % this.chipMats.length]);
        chip.position.set(spot.x, 0.909 + i * 0.0075, spot.z);
        this.model.chipLayer.add(chip);
        chips.push(chip);
      }
      this.feltBets.set(id, { amount: amt, chips, spot });
    }
  }

  startPhysicalRound(wager, isAllIn) {
    this.ensureFeltChipsForQuickSpin(wager);
    const betMap = new Map();
    for (const [id, rec] of this.feltBets.entries()) betMap.set(id, rec.amount);
    this.lastBetsSnapshot = new Map(betMap);

    // Determine outcome before animation starts
    const outcome = resolveRouletteSpin(betMap, this.rng);
    const startWheelY = this.model.rotor.rotation.y;
    const wheelTurns = 3.2 + (this.rng ? this.rng.range(0, 1.2) : 0.6);
    const endWheelY = startWheelY - wheelTurns * Math.PI * 2; // counterclockwise

    const targetBallAngle = targetBallAngleForPocket(outcome.pocketIndex, endWheelY);
    // Ball orbits clockwise (+angle) 7 to 9 full revolutions before settling into exact targetBallAngle
    const extraRevs = 7 + (this.rng ? this.rng.int(0, 2) : 1);
    const startBallAngle = targetBallAngle - extraRevs * Math.PI * 2;

    const winSpot = this.model.feltSpots.find((s) => s.id === `num:${outcome.number}`);
    this.spin = {
      t: 0,
      waveEnd: 0.65,
      trackEnd: 3.15,
      bounceEnd: 4.15,
      settleEnd: 5.55,
      startWheelY,
      endWheelY,
      startBallAngle,
      targetBallAngle,
      lastTickSector: -1,
      deflectorHitsDone: 0,
      outcome,
      wager,
      isAllIn,
      winSpot,
      payoutChipsSpawned: false,
      payoutChips: [],
      sweepStarted: false,
    };

    this.lastResultText = i18n.pick('NO MORE BETS', '停止下注');
    this.playMachineTone(520, 0.09, 'sine', 0.12, 680);
    this.redrawBetScreen();
  }

  getExtraScreenLine() {
    if (this.lastResultText) return this.lastResultText;
    const tot = this.getTotalFeltBet();
    if (tot > 0) {
      return i18n.pick(`CHIPS ON FELT: ${i18n.formatMoney(tot)}`, `台面筹码：${i18n.formatMoney(tot)}`);
    }
    return i18n.pick('CLICK FELT OR PRESS SPIN', '点击赌桌下注或按旋转');
  }

  updatePhysicalRound(dt) {
    // Gentle idle wheel rotation
    if (!this.spin) {
      this.model.rotor.rotation.y -= dt * 0.45;
      const idleA = -this.model.rotor.rotation.y;
      this.model.ball.position.set(Math.cos(idleA) * 0.175, 0.088, Math.sin(idleA) * 0.175);
      // Reset dealer arms softly
      this.model.dealer.rightArmPivot.rotation.x += (0 - this.model.dealer.rightArmPivot.rotation.x) * Math.min(1, dt * 6);
      this.model.dealer.leftArmPivot.rotation.x += (0 - this.model.dealer.leftArmPivot.rotation.x) * Math.min(1, dt * 6);
      this.model.dealer.rakeGroup.visible = false;
      return;
    }

    const s = this.spin;
    s.t += dt;

    // Phase 1: Dealer waves hand ("No more bets") & flicks ball
    if (s.t < s.waveEnd) {
      const p = s.t / s.waveEnd;
      this.model.dealer.rightArmPivot.rotation.z = Math.sin(p * Math.PI * 3) * 0.55;
      this.model.dealer.rightArmPivot.rotation.x = -0.55;
      this.model.rotor.rotation.y -= dt * 3.0;
      const a = s.startBallAngle;
      this.model.ball.position.set(Math.cos(a) * 0.352, 0.145, Math.sin(a) * 0.352);
      return;
    }

    // Phase 2 & 3: Wheel counterclockwise + Ball clockwise orbit -> deflector bounces -> pocket settle
    if (s.t < s.bounceEnd) {
      this.model.dealer.rightArmPivot.rotation.z *= 0.88;
      this.model.dealer.rightArmPivot.rotation.x *= 0.88;

      const u = Math.min(1, (s.t - s.waveEnd) / (s.bounceEnd - s.waveEnd));
      const easeOut = 1 - Math.pow(1 - u, 3);
      this.model.rotor.rotation.y = s.startWheelY + (s.endWheelY - s.startWheelY) * easeOut;

      const ballEase = 1 - Math.pow(1 - u, 2.6);
      const ballAngle = s.startBallAngle + (s.targetBallAngle - s.startBallAngle) * ballEase;

      let radius = 0.352;
      let y = 0.145;
      if (s.t < s.trackEnd) {
        // High rim orbit
        const trackP = (s.t - s.waveEnd) / (s.trackEnd - s.waveEnd);
        radius = 0.352 - Math.max(0, trackP - 0.78) * 0.14;
        y = 0.145 - Math.max(0, trackP - 0.78) * 0.08;
        const sector = Math.floor(Math.abs(ballAngle) / 0.85);
        if (sector !== s.lastTickSector) {
          s.lastTickSector = sector;
          this.playMachineTone(1250 - trackP * 320, 0.015, 'triangle', 0.045);
        }
      } else {
        // Drop onto diamond deflectors, hop across frets, settle into exact RNG pocket
        const bp = (s.t - s.trackEnd) / (s.bounceEnd - s.trackEnd);
        radius = THREE.MathUtils.lerp(0.322, 0.175, Math.min(1, bp * 1.15));
        const hop = Math.abs(Math.sin(bp * Math.PI * 4.5)) * (1 - bp) * 0.042;
        y = THREE.MathUtils.lerp(0.118, 0.086, bp) + hop;

        if (bp > 0.12 && s.deflectorHitsDone === 0) {
          s.deflectorHitsDone = 1;
          this.playMachineTone(1800, 0.035, 'square', 0.09, 1100);
        } else if (bp > 0.42 && s.deflectorHitsDone === 1) {
          s.deflectorHitsDone = 2;
          this.playMachineTone(1450, 0.03, 'triangle', 0.08, 900);
        } else if (bp > 0.75 && s.deflectorHitsDone === 2) {
          s.deflectorHitsDone = 3;
          this.playMachineTone(920, 0.04, 'sine', 0.08);
        }
      }

      this.model.ball.position.set(Math.cos(ballAngle) * radius, y, Math.sin(ballAngle) * radius);
      return;
    }

    // Lock wheel & ball to exact RNG pocket
    this.model.rotor.rotation.y = s.endWheelY;
    this.model.ball.position.set(
      Math.cos(s.targetBallAngle) * 0.175,
      0.086,
      Math.sin(s.targetBallAngle) * 0.175
    );

    // Phase 4: Dealer places clear glass dolly on winning number, rakes losing chips, slides winnings to player rack
    const sp = Math.min(1, (s.t - s.bounceEnd) / (s.settleEnd - s.bounceEnd));
    if (!s.sweepStarted) {
      s.sweepStarted = true;
      const colTxt = s.outcome.color === 'green'
        ? i18n.pick('GREEN', '绿')
        : (s.outcome.color === 'red' ? i18n.pick('RED', '红') : i18n.pick('BLACK', '黑'));
      this.lastResultText = `#${s.outcome.number} ${colTxt}`;
      this.redrawBetScreen();
    }

    // Move clear glass dolly onto winning spot
    if (s.winSpot) {
      this.model.dolly.position.lerpVectors(
        this.model.dollyRestPos,
        new THREE.Vector3(s.winSpot.x, 0.905, s.winSpot.z),
        Math.min(1, sp * 2.2)
      );
      s.winSpot.mat.emissive.setHex(0xfacc15);
      s.winSpot.mat.emissiveIntensity = 0.65;
    }

    // Dealer uses rake to sweep losing chips away
    this.model.dealer.rakeGroup.visible = true;
    this.model.dealer.leftArmPivot.rotation.x = -0.35;
    this.model.dealer.leftArmPivot.rotation.y = Math.sin(sp * Math.PI * 2) * 0.45;

    for (const spotId of s.outcome.losingSpotIds) {
      const rec = this.feltBets.get(spotId);
      if (!rec) continue;
      for (const ch of rec.chips) {
        ch.position.x = THREE.MathUtils.lerp(ch.position.x, -0.35, dt * 3.8);
        ch.position.z = THREE.MathUtils.lerp(ch.position.z, -0.45, dt * 3.8);
      }
    }

    // Slide winning chips toward player's chip rack
    if (s.outcome.payout > 0) {
      if (!s.payoutChipsSpawned) {
        s.payoutChipsSpawned = true;
        const winCount = Math.min(10, Math.max(2, Math.round(s.outcome.payout / Math.max(25, this.betStep))));
        for (let i = 0; i < winCount; i++) {
          const ch = new THREE.Mesh(this.chipGeo, this.chipMats[3]);
          ch.position.set(s.winSpot ? s.winSpot.x : 0.2, 0.91 + i * 0.0075, s.winSpot ? s.winSpot.z : 0.1);
          this.model.chipLayer.add(ch);
          s.payoutChips.push(ch);
        }
      }
      for (let i = 0; i < s.payoutChips.length; i++) {
        const ch = s.payoutChips[i];
        ch.position.x = THREE.MathUtils.lerp(ch.position.x, this.model.chipRackPos.x, dt * 3.2);
        ch.position.z = THREE.MathUtils.lerp(ch.position.z, this.model.chipRackPos.z, dt * 3.2);
      }
    }

    if (s.t >= s.settleEnd) {
      // Clean up table chips & enter RESOLVING (1.0 s hold before PAYOUT)
      for (const ch of s.payoutChips) this.model.chipLayer.remove(ch);
      this.clearAllFeltChips();
      if (s.winSpot) {
        s.winSpot.mat.emissive.setHex(0x000000);
        s.winSpot.mat.emissiveIntensity = 0;
      }
      this.model.dolly.position.copy(this.model.dollyRestPos);
      this.model.dealer.rakeGroup.visible = false;

      const out = s.outcome;
      const wager = s.wager;
      const isAllIn = s.isAllIn;
      this.spin = null;
      this.enterResolvingPhase({
        bet: wager,
        payout: out.payout,
        won: out.won,
        isAllIn,
        mult: out.mult,
      });
    }
  }
}
