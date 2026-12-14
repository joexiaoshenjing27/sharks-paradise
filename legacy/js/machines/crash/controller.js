import * as THREE from 'three';
import { i18n } from '../../i18n.js';
import { MachineBase } from '../machine_base.js';
import {
  rollCrashPoint,
  crashMultiplierAtTime,
  settleCrashOutcome,
} from './logic.js';
import { buildCrashModel } from './model.js';

export class CrashController extends MachineBase {
  constructor(opts) {
    super({
      ...opts,
      gameId: 'crash',
      accentHex: 0xf97316,
      actionLabelEn: 'LAUNCH',
      actionLabelZh: '发射',
      customBody: true,
      betPanelOffset: { x: 1.40, z: 0.54, rotY: -0.36 },
      marqueeY: 2.48,
      marqueeZ: -0.18,
    });

    this.model = buildCrashModel();
    this.mechanismMount.add(this.model.group);

    this.flight = null;
    this.lastResultText = '';
    this.screenRedrawAccum = 0;

    // Large physical EJECT / CASH OUT button right on the front control deck
    this.btnEject = this.addPanelButton(
      'CASH_OUT',
      () => i18n.pick('EJECT / CASH OUT NOW!', '立即弹射提现！'),
      'EJECT / CASH OUT',
      '弹射提现',
      0, 0, 0.56, 0.125, 0xdc2626, this.model.ejectDeck,
      () => this.sendSyncedAction('EJECT'),
      false
    );

    this.model.liveScreen.redraw({ mult: 1.0, state: 'IDLE', history: [] });
    i18n.registerCanvasSign(() => {
      if (!this.flight) this.model.liveScreen.redraw({ mult: 1.0, state: 'IDLE', history: [] });
    });
    this.redrawBetScreen();
  }

  startPhysicalRound(wager, isAllIn) {
    const crashPoint = rollCrashPoint(this.rng);
    this.resetDebris();
    this.model.rocket.visible = true;
    this.model.rocket.position.y = this.model.rocketBaseY;
    this.model.plume.visible = true;

    this.flight = {
      t: 0,
      crashPoint,
      liveMult: 1.00,
      cashedOutMult: null,
      crashed: false,
      endTimer: 0,
      history: [1.00],
      wager,
      isAllIn,
      humTimer: 0,
    };

    this.lastResultText = i18n.pick('IGNITION! PRESS EJECT TO CASH OUT', '点火升空！按弹射提现');
    this.playMachineTone(220, 0.16, 'sawtooth', 0.12, 460);
    this.model.liveScreen.redraw({ mult: 1.0, state: 'FLYING', history: [1.0] });
    this.redrawBetScreen();
  }

  applySyncedAction(action) {
    if (action === 'EJECT') this.onCashOutPressed();
  }

  onCashOutPressed() {
    if (!this.flight || this.flight.crashed || this.flight.cashedOutMult !== null) {
      this.sound?.playError?.();
      return;
    }
    this.flight.cashedOutMult = this.flight.liveMult;
    this.flight.endTimer = 0.9;
    this.lastResultText = i18n.pick(
      `EJECTED AT ${this.flight.cashedOutMult.toFixed(2)}×!`,
      `安全弹射 ${this.flight.cashedOutMult.toFixed(2)}倍！`
    );
    this.playMachineTone(880, 0.14, 'triangle', 0.15, 1380);
    this.model.liveScreen.redraw({
      mult: this.flight.cashedOutMult,
      state: 'CASHED',
      history: this.flight.history,
    });
    this.redrawBetScreen();
  }

  triggerExplosion() {
    this.model.rocket.visible = false;
    this.model.plume.visible = false;
    const rx = this.model.rocket.position.x;
    const ry = this.model.rocket.position.y;
    const rz = this.model.rocket.position.z;
    for (const d of this.model.debrisPool) {
      d.active = true;
      d.mesh.visible = true;
      d.mesh.position.set(rx, ry, rz);
      d.vx = (Math.random() - 0.5) * 1.4;
      d.vy = 0.4 + Math.random() * 1.1;
      d.vz = (Math.random() - 0.5) * 1.4;
    }
    this.playMachineTone(140, 0.28, 'sawtooth', 0.16, 48);
  }

  resetDebris() {
    for (const d of this.model.debrisPool) {
      d.active = false;
      d.mesh.visible = false;
    }
  }

  getExtraScreenLine() {
    if (this.flight && !this.flight.crashed && this.flight.cashedOutMult === null) {
      return i18n.pick(
        `LIVE: ${this.flight.liveMult.toFixed(2)}× · PRESS EJECT`,
        `实时：${this.flight.liveMult.toFixed(2)}倍 · 按弹射`
      );
    }
    if (this.lastResultText) return this.lastResultText;
    return i18n.pick('PRESS LAUNCH · EJECT BEFORE CRASH', '按发射 · 坠毁前弹射');
  }

  updatePhysicalRound(dt) {
    // Update explosion debris shards
    for (const d of this.model.debrisPool) {
      if (!d.active) continue;
      d.vy -= 4.2 * dt;
      d.mesh.position.x += d.vx * dt;
      d.mesh.position.y += d.vy * dt;
      d.mesh.position.z += d.vz * dt;
      d.mesh.rotation.x += dt * 7;
      d.mesh.rotation.y += dt * 5;
      if (d.mesh.position.y < 0.88) {
        d.mesh.position.y = 0.88;
        d.vy = -d.vy * 0.25;
        d.vx *= 0.6;
        d.vz *= 0.6;
      }
    }

    const canEject = !!(this.flight && !this.flight.crashed && this.flight.cashedOutMult === null);
    this.btnEject.selected = canEject;

    if (!this.flight) {
      this.model.beaconMat.emissive.setHex(0x38bdf8);
      this.model.beaconMat.emissiveIntensity = 0.4;
      this.model.rocket.visible = true;
      this.model.plume.visible = false;
      this.model.rocket.position.y += (this.model.rocketBaseY - this.model.rocket.position.y) * Math.min(1, dt * 6);
      return;
    }

    const f = this.flight;

    if (f.cashedOutMult !== null || f.crashed) {
      f.endTimer -= dt;
      this.model.beaconMat.emissive.setHex(f.crashed ? 0xef4444 : 0x4ade80);
      this.model.beaconMat.emissiveIntensity = 1.6;
      if (f.endTimer <= 0) {
        const out = settleCrashOutcome(f.wager, f.crashPoint, f.cashedOutMult);
        const wager = f.wager;
        const isAllIn = f.isAllIn;
        this.flight = null;
        this.resetDebris();
        this.model.rocket.visible = true;
        this.model.rocket.position.y = this.model.rocketBaseY;
        this.enterResolvingPhase({
          bet: wager,
          payout: out.payout,
          won: out.won,
          isAllIn,
          mult: out.mult,
        });
      }
      return;
    }

    // Active rocket ascent
    f.t += dt;
    f.liveMult = crashMultiplierAtTime(f.t);
    f.history.push(f.liveMult);
    if (f.history.length > 160) f.history.shift();

    // Climb physically up the vertical launch rail
    const normAlt = Math.min(1, Math.log(f.liveMult) / Math.log(12));
    this.model.rocket.position.y = THREE.MathUtils.lerp(this.model.rocketBaseY, this.model.rocketTopY, normAlt);
    this.model.rocket.position.x = this.model.tubeX + (Math.random() - 0.5) * 0.008;
    this.model.plume.scale.set(1, 0.8 + Math.random() * 0.5, 1);

    this.model.beaconMat.emissive.setHex(0xf97316);
    this.model.beaconMat.emissiveIntensity = 0.8 + Math.abs(Math.sin(f.t * 12)) * 0.9;

    f.humTimer -= dt;
    if (f.humTimer <= 0) {
      f.humTimer = 0.22;
      this.playMachineTone(240 + normAlt * 460, 0.12, 'triangle', 0.06);
    }

    this.screenRedrawAccum += dt;
    if (this.screenRedrawAccum >= 0.05) {
      this.screenRedrawAccum = 0;
      this.model.liveScreen.redraw({ mult: f.liveMult, state: 'FLYING', history: f.history });
      this.redrawBetScreen();
    }

    // Check crash point
    if (f.liveMult >= f.crashPoint) {
      f.crashed = true;
      f.endTimer = 1.05;
      this.triggerExplosion();
      this.lastResultText = i18n.pick(
        `CRASHED @ ${f.crashPoint.toFixed(2)}×!`,
        `坠毁于 ${f.crashPoint.toFixed(2)}倍！`
      );
      this.model.liveScreen.redraw({
        mult: f.crashPoint,
        state: 'CRASHED',
        history: f.history,
        crashPoint: f.crashPoint,
      });
      this.redrawBetScreen();
    }
  }
}
