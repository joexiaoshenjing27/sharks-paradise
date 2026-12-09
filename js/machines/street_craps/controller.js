import * as THREE from 'three';
import { i18n } from '../../i18n.js';
import { MATS, createChipTexture } from '../../materials.js';
import { MachineBase } from '../machine_base.js';
import {
  CRAPS_BETS,
  DIE_FACE_ROTATIONS,
  resolveCrapsRoll,
} from './logic.js';
import { buildStreetCrapsModel } from './model.js';

export class StreetCrapsController extends MachineBase {
  constructor(opts) {
    super({
      ...opts,
      gameId: 'street_craps',
      accentHex: 0x4ade80,
      actionLabelEn: 'ROLL',
      actionLabelZh: '掷骰',
      customBody: true,
      betPanelOffset: { x: 1.56, z: 0.56, rotY: -0.36 },
      marqueeY: 2.26,
      marqueeZ: -0.68,
    });

    this.model = buildStreetCrapsModel();
    this.mechanismMount.add(this.model.group);

    this.selectedBetId = 'pass';
    this.currentPoint = null;
    this.activeWager = 0;
    this.activeAllIn = false;
    this.rollAnim = null;
    this.awaitingPointRoll = false;
    this.lastResultText = '';
    this.feltChips = [];

    this.chipGeo = new THREE.CylinderGeometry(0.026, 0.026, 0.008, 18);
    this.chipMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
      map: createChipTexture('#16a34a', '#facc15'),
      roughness: 0.45,
    }), false);

    // Register clickable felt zones (LMB selects & stacks chip, RMB removes chip)
    for (const z of this.model.betZones) {
      this.registerControlMesh(z.mesh, {
        label: () => i18n.pick(`Bet ${z.en}`, `押注 ${z.zh}`),
        onInteract: () => {
          if (this.roundActive) {
            this.sound?.playError?.();
            return;
          }
          this.enterBettingState();
          if (this.selectedBetId === z.id) {
            this.betAmount = this.clampBetWithWarning(this.betAmount + this.betStep);
          } else {
            this.selectedBetId = z.id;
          }
          this.syncZoneHighlightAndChips();
          this.playMachineTone(860, 0.035, 'triangle', 0.09);
          this.redrawBetScreen();
        },
        onSecondary: () => {
          if (this.roundActive) return;
          this.enterBettingState();
          this.betAmount = this.clampBetWithWarning(this.betAmount - this.betStep);
          this.syncZoneHighlightAndChips();
          this.playMachineTone(520, 0.035, 'sine', 0.08);
          this.redrawBetScreen();
        },
      });
    }

    // Override PLAY round button so it can also trigger subsequent Point rolls during PLAYING
    const playCtrl = this.buttonMap.get('PLAY');
    if (playCtrl) {
      this.interact.unregister(playCtrl.mesh);
      this.registerControlMesh(playCtrl.mesh, {
        label: () => (this.awaitingPointRoll
          ? i18n.pick(`Roll for Point ${this.currentPoint}`, `继续掷骰 (点数 ${this.currentPoint})`)
          : i18n.pick('Roll Dice', '掷骰')),
        onInteract: () => {
          if (this.awaitingPointRoll && !this.rollAnim) {
            playCtrl.press();
            this.launchDiceRoll();
            return;
          }
          if (this.roundActive) {
            this.sound?.playError?.();
            return;
          }
          playCtrl.press();
          this.handleBetPanelInput('PLAY');
        },
      });
    }

    this.syncZoneHighlightAndChips();
    this.redrawBetScreen();
  }

  syncZoneHighlightAndChips() {
    for (const ch of this.feltChips) this.model.chipLayer.remove(ch);
    this.feltChips = [];
    const activeZone = this.model.betZones.find((z) => z.id === this.selectedBetId);
    for (const z of this.model.betZones) {
      const sel = z.id === this.selectedBetId;
      z.mat.emissive.setHex(sel ? 0xfacc15 : 0x000000);
      z.mat.emissiveIntensity = sel ? 0.35 : 0;
    }
    if (activeZone) {
      const count = Math.min(8, Math.max(1, Math.round(this.betAmount / Math.max(15, this.betStep))));
      for (let i = 0; i < count; i++) {
        const ch = new THREE.Mesh(this.chipGeo, this.chipMat);
        ch.position.set(activeZone.x + 0.28, 0.916 + i * 0.0085, activeZone.z);
        this.model.chipLayer.add(ch);
        this.feltChips.push(ch);
      }
    }
  }

  startPhysicalRound(wager, isAllIn) {
    this.activeWager = wager;
    this.activeAllIn = isAllIn;
    this.currentPoint = null;
    this.awaitingPointRoll = false;
    this.syncZoneHighlightAndChips();
    this.launchDiceRoll();
  }

  launchDiceRoll() {
    this.awaitingPointRoll = false;
    const res = resolveCrapsRoll(this.selectedBetId, this.activeWager, this.currentPoint, this.rng);
    const r1 = DIE_FACE_ROTATIONS[res.d1];
    const r2 = DIE_FACE_ROTATIONS[res.d2];

    const makeDieTrajectory = (idx, targetRot) => {
      const startX = idx === 0 ? -0.45 : 0.45;
      const wallX = idx === 0 ? -0.22 + (Math.random() - 0.5) * 0.14 : 0.22 + (Math.random() - 0.5) * 0.14;
      const endX = idx === 0 ? -0.18 + (Math.random() - 0.5) * 0.12 : 0.18 + (Math.random() - 0.5) * 0.12;
      const endZ = -0.08 + (Math.random() - 0.5) * 0.12;
      const endYaw = (Math.random() - 0.5) * 1.4;
      return {
        start: new THREE.Vector3(startX, 1.18, 0.48),
        wallHit: new THREE.Vector3(wallX, 1.01, -0.45),
        end: new THREE.Vector3(endX, 0.935, endZ),
        targetRx: targetRot.rx,
        targetRz: targetRot.rz,
        targetRy: endYaw,
        spinX: (4 + idx) * Math.PI * 2,
        spinZ: (3 + idx) * Math.PI * 2,
      };
    };

    this.rollAnim = {
      t: 0,
      wallTime: 0.48,
      settleTime: 1.55,
      wallThudPlayed: false,
      bouncesPlayed: 0,
      d1Traj: makeDieTrajectory(0, r1),
      d2Traj: makeDieTrajectory(1, r2),
      res,
    };

    this.lastResultText = i18n.pick('DICE ROLLING...', '骰子滚动中...');
    this.playMachineTone(380, 0.08, 'triangle', 0.10, 520);
    this.redrawBetScreen();
  }

  getExtraScreenLine() {
    if (this.awaitingPointRoll && this.currentPoint) {
      return i18n.pick(`POINT IS ${this.currentPoint} · PRESS ROLL`, `点数 ${this.currentPoint} · 再按掷骰`);
    }
    if (this.lastResultText) return this.lastResultText;
    const meta = CRAPS_BETS.find((b) => b.id === this.selectedBetId);
    return i18n.pick(`BET: ${meta?.en || 'PASS'} · PRESS ROLL`, `押注：${meta?.zh || '过线'} · 按掷骰`);
  }

  updatePhysicalRound(dt) {
    // Smoothly move & flip ON/OFF puck to currentPoint or rest
    const targetPuckPos = this.currentPoint && this.model.pointBoxes.has(this.currentPoint)
      ? new THREE.Vector3(
        this.model.pointBoxes.get(this.currentPoint).x,
        0.922,
        this.model.pointBoxes.get(this.currentPoint).z
      )
      : this.model.puckRestPos;
    const targetPuckRotX = this.currentPoint ? 0 : Math.PI;
    this.model.puck.position.lerp(targetPuckPos, Math.min(1, dt * 7));
    this.model.puck.rotation.x += (targetPuckRotX - this.model.puck.rotation.x) * Math.min(1, dt * 8);

    if (!this.rollAnim) return;

    const a = this.rollAnim;
    a.t += dt;

    const updateDie = (dieMesh, traj) => {
      if (a.t < a.wallTime) {
        // Arc toward pyramid-studded rubber back wall
        const u = a.t / a.wallTime;
        dieMesh.position.lerpVectors(traj.start, traj.wallHit, u);
        dieMesh.position.y += Math.sin(u * Math.PI) * 0.24;
        dieMesh.rotation.set(
          traj.targetRx + (1 - u) * traj.spinX,
          traj.targetRy,
          traj.targetRz + (1 - u) * traj.spinZ
        );
      } else {
        // Rebound off rubber bumper wall -> 3 diminishing felt bounces -> settle flat on exact RNG face
        const bp = Math.min(1, (a.t - a.wallTime) / (a.settleTime - a.wallTime));
        const ease = 1 - Math.pow(1 - bp, 2.4);
        dieMesh.position.lerpVectors(traj.wallHit, traj.end, ease);
        const bounce = Math.abs(Math.sin(bp * Math.PI * 3.0)) * Math.pow(1 - bp, 1.5) * 0.14;
        dieMesh.position.y = 0.935 + bounce;
        const spinRem = Math.pow(1 - bp, 2.2);
        dieMesh.rotation.set(
          traj.targetRx + spinRem * Math.PI * 3,
          traj.targetRy,
          traj.targetRz + spinRem * Math.PI * 2
        );
      }
    };

    updateDie(this.model.die1, a.d1Traj);
    updateDie(this.model.die2, a.d2Traj);

    if (a.t >= a.wallTime && !a.wallThudPlayed) {
      a.wallThudPlayed = true;
      this.playMachineTone(165, 0.06, 'square', 0.11, 95);
    }
    if (a.t > a.wallTime + 0.32 && a.bouncesPlayed === 0) {
      a.bouncesPlayed = 1;
      this.playMachineTone(540, 0.03, 'triangle', 0.08);
    } else if (a.t > a.wallTime + 0.68 && a.bouncesPlayed === 1) {
      a.bouncesPlayed = 2;
      this.playMachineTone(620, 0.025, 'triangle', 0.06);
    }

    if (a.t >= a.settleTime) {
      // Lock dice flat onto exact RNG faces
      this.model.die1.position.copy(a.d1Traj.end);
      this.model.die1.rotation.set(a.d1Traj.targetRx, a.d1Traj.targetRy, a.d1Traj.targetRz);
      this.model.die2.position.copy(a.d2Traj.end);
      this.model.die2.rotation.set(a.d2Traj.targetRx, a.d2Traj.targetRy, a.d2Traj.targetRz);

      const res = a.res;
      this.rollAnim = null;

      if (res.status === 'POINT') {
        this.currentPoint = res.nextPoint;
        this.awaitingPointRoll = true;
        this.lastResultText = i18n.pick(
          `ROLLED ${res.d1}+${res.d2}=${res.sum} · POINT ${this.currentPoint}`,
          `掷出 ${res.d1}+${res.d2}=${res.sum} · 点数 ${this.currentPoint}`
        );
        this.playMachineTone(740, 0.08, 'sine', 0.11, 920);
        this.redrawBetScreen();
      } else {
        this.currentPoint = null;
        this.awaitingPointRoll = false;
        this.lastResultText = i18n.pick(
          `ROLLED ${res.d1}+${res.d2}=${res.sum} (${res.status})`,
          `掷出 ${res.d1}+${res.d2}=${res.sum}`
        );
        this.redrawBetScreen();
        this.enterResolvingPhase({
          bet: this.activeWager,
          payout: res.payout,
          won: res.won,
          isAllIn: this.activeAllIn,
          mult: res.mult,
        });
      }
    }
  }
}
