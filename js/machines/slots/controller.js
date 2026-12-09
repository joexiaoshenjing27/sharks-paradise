import * as THREE from 'three';
import { i18n } from '../../i18n.js';
import { MachineBase } from '../machine_base.js';
import {
  resolveSlotsSpin,
  targetReelXForStop,
} from './logic.js';
import { buildSlotsModel } from './model.js';

export class SlotsController extends MachineBase {
  constructor(opts) {
    super({
      ...opts,
      gameId: 'slots',
      accentHex: 0xfde047,
      actionLabelEn: 'SPIN',
      actionLabelZh: '拉杆',
      customBody: true,
      betPanelOffset: { x: 1.24, z: 0.50, rotY: -0.38 },
      marqueeY: 2.28,
      marqueeZ: -0.10,
    });

    this.model = buildSlotsModel();
    this.mechanismMount.add(this.model.group);

    this.spin = null;
    this.leverAngle = 0;
    this.leverDragging = false;
    this.leverTriggered = false;
    this.lastResultText = '';
    this.paylinePulseTimer = 0;
    this.coinPourTimer = 0;
    this.coinSpawnAccum = 0;

    // Initialize reels neatly aligned to Eye / Ankh / Scarab
    for (let i = 0; i < 3; i++) {
      this.model.reels[i].mesh.rotation.x = targetReelXForStop(i);
    }

    // Register draggable side lever (pull past halfway to spin, or click directly)
    this.registerControlMesh(this.model.leverPivot, {
      label: () => i18n.pick('Pull Lever Down', '向下拉动手柄'),
      draggable: true,
      onInteract: () => {
        if (!this.roundActive) {
          this.leverAngle = 1.15;
          this.tryStartRound(this.betAmount, false);
        }
      },
      onDragStart: () => {
        if (this.roundActive) return;
        this.enterBettingState();
        this.leverDragging = true;
        this.leverTriggered = false;
      },
      onDrag: (_dx, dy) => {
        if (this.roundActive || !this.leverDragging) return;
        this.leverAngle = THREE.MathUtils.clamp(this.leverAngle + dy * 0.009, 0, 1.25);
        if (!this.leverTriggered && this.leverAngle >= 0.65) {
          this.leverTriggered = true;
          this.playMachineTone(320, 0.08, 'triangle', 0.14, 180);
          this.tryStartRound(this.betAmount, false);
        }
      },
      onDragEnd: () => {
        this.leverDragging = false;
      },
    });

    this.redrawBetScreen();
  }

  startPhysicalRound(wager, isAllIn) {
    const outcome = resolveSlotsSpin(wager, this.rng);
    const twoPi = Math.PI * 2;
    const stopTimes = [1.55, 1.98, outcome.hasSuspense ? 3.25 : 2.42];

    const reelStates = this.model.reels.map((r, idx) => {
      const startX = r.mesh.rotation.x;
      const baseTarget = targetReelXForStop(outcome.stops[idx]);
      const extraRevs = 4 + idx * 2 + (idx === 2 && outcome.hasSuspense ? 4 : 0);
      let targetX = baseTarget;
      while (targetX < startX + extraRevs * twoPi) targetX += twoPi;
      return {
        startX,
        targetX,
        stopTime: stopTimes[idx],
        stopped: false,
        bounceTimer: 0,
      };
    });

    this.spin = {
      t: 0,
      reelStates,
      outcome,
      wager,
      isAllIn,
      suspenseBeepTimer: 0,
      doneTime: stopTimes[2] + 0.35,
    };

    this.lastResultText = i18n.pick('REELS SPINNING...', '滚轮旋转中...');
    this.playMachineTone(260, 0.12, 'sawtooth', 0.10, 480);
    this.redrawBetScreen();
  }

  spawnCoinPour() {
    this.coinPourTimer = 1.6;
    this.coinSpawnAccum = 0;
  }

  getExtraScreenLine() {
    if (this.lastResultText) return this.lastResultText;
    return i18n.pick('PULL LEVER OR PRESS SPIN', '拉动手柄或按开始');
  }

  updatePhysicalRound(dt) {
    // Lever spring-back
    if (!this.leverDragging && this.leverAngle > 0.001) {
      this.leverAngle = Math.max(0, this.leverAngle - dt * 5.2);
    }
    this.model.leverPivot.rotation.x = this.leverAngle;

    // Payline pulse
    if (this.paylinePulseTimer > 0) {
      this.paylinePulseTimer = Math.max(0, this.paylinePulseTimer - dt);
      this.model.paylineMat.emissiveIntensity = 0.8 + Math.abs(Math.sin(this.attractTime * 18)) * 1.4;
    } else {
      this.model.paylineMat.emissiveIntensity = 0.6;
    }

    // 3D Coin tray pour physics
    if (this.coinPourTimer > 0) {
      this.coinPourTimer = Math.max(0, this.coinPourTimer - dt);
      this.coinSpawnAccum += dt;
      if (this.coinSpawnAccum >= 0.065) {
        this.coinSpawnAccum = 0;
        const c = this.model.coinPool.find((x) => !x.active);
        if (c) {
          c.active = true;
          c.mesh.visible = true;
          c.mesh.position.set((Math.random() - 0.5) * 0.32, 0.72, 0.42);
          c.vx = (Math.random() - 0.5) * 0.45;
          c.vy = 0.25 + Math.random() * 0.35;
          c.vz = 0.25 + Math.random() * 0.22;
          c.rotSpeed = 6 + Math.random() * 8;
          this.playMachineTone(2100 + Math.random() * 500, 0.03, 'sine', 0.05);
        }
      }
    }
    for (const c of this.model.coinPool) {
      if (!c.active) continue;
      c.vy -= 5.8 * dt;
      c.mesh.position.x = THREE.MathUtils.clamp(c.mesh.position.x + c.vx * dt, -0.36, 0.36);
      c.mesh.position.y += c.vy * dt;
      c.mesh.position.z = THREE.MathUtils.clamp(c.mesh.position.z + c.vz * dt, 0.38, 0.56);
      c.mesh.rotation.x += c.rotSpeed * dt;
      if (c.mesh.position.y <= 0.48) {
        c.mesh.position.y = 0.48;
        c.vy = -c.vy * 0.32;
        c.vx *= 0.6;
        c.vz *= 0.6;
        c.rotSpeed *= 0.5;
        if (Math.abs(c.vy) < 0.08 && this.coinPourTimer <= 0) {
          c.mesh.rotation.x = 0;
          c.active = false;
        }
      }
    }

    if (!this.spin) return;

    const s = this.spin;
    s.t += dt;

    // Reel-3 suspense rising tone after reel 2 stops when reels 1 & 2 match
    if (s.outcome.hasSuspense && s.t > s.reelStates[1].stopTime && !s.reelStates[2].stopped) {
      s.suspenseBeepTimer -= dt;
      if (s.suspenseBeepTimer <= 0) {
        s.suspenseBeepTimer = 0.14;
        const p = (s.t - s.reelStates[1].stopTime) / (s.reelStates[2].stopTime - s.reelStates[1].stopTime);
        this.playMachineTone(420 + p * 540, 0.06, 'triangle', 0.09);
      }
    }

    for (let i = 0; i < 3; i++) {
      const rs = s.reelStates[i];
      const reelObj = this.model.reels[i];

      if (!rs.stopped) {
        const u = Math.min(1, s.t / rs.stopTime);
        // Fast spin uses motion-blur texture while velocity is high (u < 0.72)
        const wantBlur = u > 0.08 && u < 0.74;
        const desiredMap = wantBlur ? reelObj.blurTex : reelObj.sharpTex;
        if (reelObj.mat.map !== desiredMap) {
          reelObj.mat.map = desiredMap;
          reelObj.mat.needsUpdate = true;
        }

        const ease = 1 - Math.pow(1 - u, 2.5);
        reelObj.mesh.rotation.x = rs.startX + (rs.targetX - rs.startX) * ease;

        if (u >= 1) {
          rs.stopped = true;
          rs.bounceTimer = 0.24;
          reelObj.mat.map = reelObj.sharpTex;
          reelObj.mat.needsUpdate = true;
          this.playMachineTone(165 + i * 25, 0.07, 'square', 0.12, 95);
        }
      } else if (rs.bounceTimer > 0) {
        rs.bounceTimer = Math.max(0, rs.bounceTimer - dt);
        const bp = 1 - rs.bounceTimer / 0.24;
        const overshoot = Math.sin(bp * Math.PI * 2) * (1 - bp) * 0.10;
        reelObj.mesh.rotation.x = rs.targetX + overshoot;
        if (rs.bounceTimer === 0) reelObj.mesh.rotation.x = rs.targetX;
      }
    }

    if (s.t >= s.doneTime) {
      for (let i = 0; i < 3; i++) {
        this.model.reels[i].mesh.rotation.x = s.reelStates[i].targetX;
      }
      const out = s.outcome;
      const icons = out.symbols.map((sym) => sym.icon).join(' ');
      this.lastResultText = out.mult > 0
        ? `${icons}  ${out.mult.toFixed(1)}×`
        : `${icons}  ${i18n.pick('NO MATCH', '未中奖')}`;

      if (out.mult > 0) {
        this.paylinePulseTimer = 2.4;
        this.spawnCoinPour();
      }
      this.redrawBetScreen();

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
