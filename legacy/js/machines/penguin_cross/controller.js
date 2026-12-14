import * as THREE from 'three';
import { i18n } from '../../i18n.js';
import { MachineBase } from '../machine_base.js';
import {
  PENGUIN_STEPS,
  rollPenguinCrossRun,
  evaluatePenguinStep,
} from './logic.js';
import { buildPenguinCrossModel } from './model.js';

export class PenguinCrossController extends MachineBase {
  constructor(opts) {
    super({
      ...opts,
      gameId: 'penguin_cross',
      accentHex: 0x7dd3fc,
      actionLabelEn: 'START',
      actionLabelZh: '开始',
      customBody: true,
      betPanelOffset: { x: 1.66, z: 0.56, rotY: -0.36 },
      marqueeY: 2.26,
      marqueeZ: -0.62,
    });

    this.model = buildPenguinCrossModel();
    this.mechanismMount.add(this.model.group);

    this.run = null;
    this.lastResultText = '';

    // Physical HOP and CASH OUT buttons on front rail
    this.btnHop = this.addPanelButton(
      'HOP',
      () => i18n.pick('Hop Next Ice Floe', '跳向下一块浮冰'),
      'HOP',
      '跳跃',
      -0.20, 0, 0.34, 0.115, 0x0284c7, this.model.actionRail,
      () => this.sendSyncedAction('HOP'),
      false
    );
    this.btnCashOut = this.addPanelButton(
      'CASH_OUT',
      () => i18n.pick('Cash Out Safe Winnings', '见好就收提现'),
      'CASH OUT',
      '提现',
      0.20, 0, 0.34, 0.115, 0x16a34a, this.model.actionRail,
      () => this.sendSyncedAction('CASH_OUT'),
      false
    );

    this.redrawBetScreen();
  }

  resetFloesVisual() {
    for (const f of this.model.floes) {
      f.group.position.y = f.baseY;
      f.group.rotation.set(0, 0, 0);
      f.iceMat.emissive.setHex(0x000000);
      f.iceMat.emissiveIntensity = 0;
    }
  }

  startPhysicalRound(wager, isAllIn) {
    this.resetFloesVisual();
    const { maxSafeSteps } = rollPenguinCrossRun(this.rng);
    this.run = {
      phase: 'HOPPING', // HOPPING | DECISION | SINKING | CELEBRATE
      step: 0,
      maxSafeSteps,
      currentMult: 1.0,
      wager,
      isAllIn,
      hopT: 0,
      hopDur: 0.52,
      fromPos: this.model.startPos.clone(),
      toPos: this.model.floePositions[0].clone(),
      pendingEval: null,
      endTimer: 0,
    };
    this.beginHopToStep(1);
  }

  beginHopToStep(targetStep) {
    if (!this.run) return;
    const ev = evaluatePenguinStep(this.run.maxSafeSteps, targetStep, this.run.wager);
    this.run.phase = 'HOPPING';
    this.run.hopT = 0;
    this.run.fromPos = this.model.penguin.root.position.clone();
    this.run.toPos = this.model.floePositions[targetStep - 1].clone();
    this.run.pendingEval = ev;
    this.lastResultText = i18n.pick(`HOPPING TO #${targetStep}...`, `跳往第 ${targetStep} 块浮冰...`);
    this.playMachineTone(520 + targetStep * 70, 0.08, 'sine', 0.11, 760 + targetStep * 70);
    this.redrawBetScreen();
  }

  applySyncedAction(action) {
    if (action === 'HOP') this.onHopPressed();
    else if (action === 'CASH_OUT') this.onCashOutPressed();
  }

  onHopPressed() {
    if (!this.run || this.run.phase !== 'DECISION') {
      this.sound?.playError?.();
      return;
    }
    if (this.run.step < PENGUIN_STEPS.length) {
      this.beginHopToStep(this.run.step + 1);
    }
  }

  onCashOutPressed() {
    if (!this.run || this.run.phase !== 'DECISION' || this.run.step <= 0) {
      this.sound?.playError?.();
      return;
    }
    this.run.phase = 'CELEBRATE';
    this.run.endTimer = 0.85;
    const payout = Math.round(this.run.wager * this.run.currentMult);
    this.lastResultText = i18n.pick(
      `CASHED OUT ${this.run.currentMult.toFixed(1)}×!`,
      `安全提现 ${this.run.currentMult.toFixed(1)}倍！`
    );
    this.playMachineTone(880, 0.14, 'triangle', 0.14, 1320);
    this.redrawBetScreen();
    this.run.finalPayout = payout;
  }

  getExtraScreenLine() {
    if (this.run?.phase === 'DECISION') {
      return i18n.pick(
        `SAFE ${this.run.currentMult.toFixed(1)}× · HOP OR CASH OUT`,
        `当前 ${this.run.currentMult.toFixed(1)}倍 · 跳跃或提现`
      );
    }
    if (this.lastResultText) return this.lastResultText;
    return i18n.pick('PRESS START TO CROSS ICE', '按开始挑战浮冰过河');
  }

  updatePhysicalRound(dt) {
    // Ambient trophy spin & circling shark fin
    this.model.trophy.rotation.y += dt * 1.8;
    const sharkAngle = this.attractTime * 1.35;
    this.model.sharkFin.position.set(
      Math.cos(sharkAngle) * 0.88,
      0.955,
      Math.sin(sharkAngle) * 0.36
    );
    this.model.sharkFin.rotation.y = -sharkAngle;

    const inDecision = this.run?.phase === 'DECISION';
    this.btnHop.selected = inDecision;
    this.btnCashOut.selected = inDecision;

    if (!this.run) {
      // Idle penguin bob on snowbank
      this.model.penguin.root.position.lerp(this.model.startPos, Math.min(1, dt * 6));
      this.model.penguin.root.rotation.set(0, 0, Math.sin(this.attractTime * 3.0) * 0.06);
      this.model.penguin.flipL.rotation.x = Math.sin(this.attractTime * 4.0) * 0.15;
      this.model.penguin.flipR.rotation.x = -this.model.penguin.flipL.rotation.x;
      return;
    }

    const r = this.run;

    if (r.phase === 'HOPPING') {
      r.hopT = Math.min(r.hopDur, r.hopT + dt);
      const u = r.hopT / r.hopDur;
      this.model.penguin.root.position.lerpVectors(r.fromPos, r.toPos, u);
      this.model.penguin.root.position.y += Math.sin(u * Math.PI) * 0.24;
      this.model.penguin.flipL.rotation.x = 0.65;
      this.model.penguin.flipR.rotation.x = -0.65;

      if (u >= 1) {
        const ev = r.pendingEval;
        r.step = ev.step;
        const floe = this.model.floes[ev.step - 1];
        if (ev.safe) {
          r.currentMult = ev.mult;
          floe.iceMat.emissive.setHex(0x10b981);
          floe.iceMat.emissiveIntensity = 0.65;
          this.playMachineTone(720 + ev.step * 80, 0.08, 'triangle', 0.12);
          if (ev.reachedGoal) {
            r.phase = 'CELEBRATE';
            r.endTimer = 0.95;
            r.finalPayout = ev.currentValue;
            this.lastResultText = i18n.pick(`MAX CROSS! ${ev.mult}×!`, `通关大奖！${ev.mult}倍！`);
          } else {
            r.phase = 'DECISION';
          }
          this.redrawBetScreen();
        } else {
          // Ice cracks & sinks!
          r.phase = 'SINKING';
          r.endTimer = 1.05;
          floe.iceMat.emissive.setHex(0xef4444);
          floe.iceMat.emissiveIntensity = 0.85;
          this.lastResultText = i18n.pick('ICE CRACKED! SPLASH!', '浮冰碎裂！落水！');
          this.playMachineTone(240, 0.22, 'sawtooth', 0.14, 75);
          this.redrawBetScreen();
        }
      }
      return;
    }

    if (r.phase === 'DECISION') {
      this.model.penguin.flipL.rotation.x = Math.sin(this.attractTime * 8) * 0.25;
      this.model.penguin.flipR.rotation.x = -this.model.penguin.flipL.rotation.x;
      return;
    }

    if (r.phase === 'SINKING') {
      r.endTimer -= dt;
      const floe = this.model.floes[r.step - 1];
      if (floe) {
        floe.group.position.y -= dt * 0.24;
        floe.group.rotation.z += dt * 1.4;
      }
      this.model.penguin.root.position.y -= dt * 0.28;
      this.model.penguin.root.rotation.z += dt * 2.2;
      if (r.endTimer <= 0) {
        const wager = r.wager;
        const isAllIn = r.isAllIn;
        this.run = null;
        this.resetFloesVisual();
        this.model.penguin.root.position.copy(this.model.startPos);
        this.model.penguin.root.rotation.set(0, 0, 0);
        this.enterResolvingPhase({ bet: wager, payout: 0, won: false, isAllIn, mult: 0 });
      }
      return;
    }

    if (r.phase === 'CELEBRATE') {
      r.endTimer -= dt;
      this.model.penguin.root.position.y = this.model.floePositions[r.step - 1].y + Math.abs(Math.sin(this.attractTime * 14)) * 0.10;
      this.model.penguin.flipL.rotation.x = Math.sin(this.attractTime * 18) * 0.7;
      this.model.penguin.flipR.rotation.x = -this.model.penguin.flipL.rotation.x;
      if (r.endTimer <= 0) {
        const wager = r.wager;
        const isAllIn = r.isAllIn;
        const payout = r.finalPayout || Math.round(wager * r.currentMult);
        const mult = r.currentMult;
        this.run = null;
        this.resetFloesVisual();
        this.model.penguin.root.position.copy(this.model.startPos);
        this.enterResolvingPhase({ bet: wager, payout, won: payout > wager, isAllIn, mult });
      }
    }
  }
}
