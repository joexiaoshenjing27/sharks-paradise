import * as THREE from 'three';
import { i18n } from '../../i18n.js';
import { MachineBase } from '../machine_base.js';
import {
  WOF_SEGMENTS,
  resolveWofSpin,
  targetWheelZForSegment,
} from './logic.js';
import { buildWheelOfFortuneModel } from './model.js';

export class WheelOfFortuneController extends MachineBase {
  constructor(opts) {
    super({
      ...opts,
      gameId: 'wheel_of_fortune',
      accentHex: 0xfacc15,
      actionLabelEn: 'SPIN',
      actionLabelZh: '旋转',
      customBody: true,
      betPanelOffset: { x: 1.42, z: 0.56, rotY: -0.36 },
      marqueeY: 2.58,
      marqueeZ: -0.18,
    });

    this.model = buildWheelOfFortuneModel();
    this.mechanismMount.add(this.model.group);

    this.selectedTypeId = 'ALL';
    this.boardButtons = [];
    this.lastResultText = '';
    this.spin = null;
    this.pullDrag = 0;
    this.pendingPullPower = 0.5;
    this.clapperAngle = 0;
    this.clapperVel = 0;
    this.winFlashTimer = 0;
    this.winFlashHex = 0xfacc15;

    // Build lit physical button per segment type on the betting board below
    const types = this.model.boardTypes;
    const spacing = 0.22;
    const startX = -((types.length - 1) * spacing) / 2;
    types.forEach((bt, idx) => {
      const ctrl = this.addPanelButton(
        `WOF_${bt.id}`,
        () => (bt.id === 'ALL'
          ? i18n.pick('Play All Segments', '全盘模式')
          : i18n.pick(`Bet ${bt.en} (${bt.payMult}×)`, `押注 ${bt.zh} (${bt.payMult}倍)`)),
        bt.en,
        bt.zh,
        startX + idx * spacing,
        0,
        0.19,
        0.115,
        bt.hex,
        this.model.boardGroup,
        () => {
          if (!this.canLocalUseKeypad()) return;
          this.enterBettingState();
          this.selectedTypeId = bt.id;
          this.updateBoardSelection();
          this.broadcastKeypadState();
          this.redrawBetScreen();
        },
        true
      );
      ctrl.boardTypeId = bt.id;
      this.boardButtons.push(ctrl);
    });
    this.updateBoardSelection();

    // Register physical rim pull-handle (LMB hold & drag down scales cosmetic revolutions)
    this.registerControlMesh(this.model.pullHandleGroup, {
      label: () => i18n.pick('Hold & Pull Wheel Down', '按住向下拉动转盘'),
      draggable: true,
      onInteract: () => {
        if (!this.roundActive) {
          this.pendingPullPower = 0.55;
          this.handleKeypadConfirm();
        }
      },
      onDragStart: () => {
        if (this.roundActive) return;
        this.enterBettingState();
        this.pullDrag = 0;
      },
      onDrag: (_dx, dy) => {
        if (this.roundActive) return;
        this.pullDrag = THREE.MathUtils.clamp(this.pullDrag + dy * 0.0045, 0, 1);
        this.model.pullHandleGroup.position.y = this.model.pullHandleBaseY - this.pullDrag * 0.28;
        this.model.wheelPivot.rotation.z -= dy * 0.002;
      },
      onDragEnd: () => {
        const power = this.pullDrag;
        this.pullDrag = 0;
        if (!this.roundActive && power > 0.18) {
          this.pendingPullPower = power;
          this.handleKeypadConfirm();
        }
      },
    });

    this.redrawBetScreen();
  }

  updateBoardSelection() {
    for (const c of this.boardButtons) {
      c.selected = c.boardTypeId === this.selectedTypeId;
    }
  }

  hasChoiceSelected() {
    return !!this.selectedTypeId;
  }

  getBetChoice() {
    return { typeId: this.selectedTypeId };
  }

  applyBetChoice(choice) {
    if (choice?.typeId) {
      this.selectedTypeId = choice.typeId;
      this.updateBoardSelection();
    }
  }

  startPhysicalRound(wager, isAllIn) {
    const outcome = resolveWofSpin(wager, this.selectedTypeId, this.rng);
    const startZ = this.model.wheelPivot.rotation.z;
    const baseTargetZ = targetWheelZForSegment(outcome.segmentIndex);

    // Cosmetic revolution count scales with pull strength (4 to 8 full clockwise revolutions -> decreasing rotZ)
    const extraRevs = 4 + Math.round(this.pendingPullPower * 4);
    this.pendingPullPower = 0.5;

    // Find endZ <= startZ - extraRevs * 2π that satisfies endZ ≡ baseTargetZ (mod 2π)
    const twoPi = Math.PI * 2;
    let endZ = baseTargetZ;
    while (endZ > startZ - extraRevs * twoPi) endZ -= twoPi;

    this.spin = {
      t: 0,
      spinDur: 4.1 + extraRevs * 0.18,
      rockDur: 0.65,
      startZ,
      endZ,
      lastPegIdx: Math.floor(startZ / (twoPi / WOF_SEGMENTS.length)),
      outcome,
      wager,
      isAllIn,
    };
    this.lastResultText = i18n.pick('SPINNING...', '旋转中...');
    this.playMachineTone(420, 0.12, 'sawtooth', 0.10, 620);
    this.redrawBetScreen();
  }

  getExtraScreenLine() {
    if (this.lastResultText) return this.lastResultText;
    const bt = this.model.boardTypes.find((b) => b.id === this.selectedTypeId);
    const modeLabel = bt ? i18n.pick(bt.en, bt.zh) : 'WHEEL';
    return i18n.pick(`MODE: ${modeLabel} · PULL HANDLE`, `模式：${modeLabel} · 拉动把手`);
  }

  updatePhysicalRound(dt) {
    // Spring pull handle back when not dragging
    if (this.pullDrag === 0) {
      this.model.pullHandleGroup.position.y += (this.model.pullHandleBaseY - this.model.pullHandleGroup.position.y) * Math.min(1, dt * 12);
    }

    // Spring clapper physics
    this.clapperVel += (-this.clapperAngle * 220 - this.clapperVel * 18) * dt;
    this.clapperAngle += this.clapperVel * dt;
    this.model.clapperPivot.rotation.z = THREE.MathUtils.clamp(this.clapperAngle, -0.75, 0.75);

    // Outer bulb ring chase
    const col = new THREE.Color();
    const bulbN = 24;
    const speed = this.winFlashTimer > 0 ? 24 : (this.spin ? 16 : 5);
    const chase = Math.floor(this.attractTime * speed) % bulbN;
    for (let i = 0; i < bulbN; i++) {
      const lit = (i === chase) || ((i + 12) % bulbN === chase);
      col.setHex(this.winFlashTimer > 0 ? (lit ? this.winFlashHex : 0xffffff) : (lit ? 0xfef08a : 0xca8a04));
      this.model.ringBulbs.setColorAt(i, col);
    }
    if (this.model.ringBulbs.instanceColor) this.model.ringBulbs.instanceColor.needsUpdate = true;

    // Winning wedge flash
    if (this.winFlashTimer > 0) {
      this.winFlashTimer = Math.max(0, this.winFlashTimer - dt);
      const pulse = 0.45 + Math.abs(Math.sin(this.attractTime * 16)) * 0.55;
      this.model.winGlowMat.color.setHex(this.winFlashHex);
      this.model.winGlowMat.emissive.setHex(this.winFlashHex);
      this.model.winGlowMat.emissiveIntensity = pulse * 1.4;
      this.model.winGlowMat.opacity = this.winFlashTimer > 0 ? 0.52 : 0;
    } else {
      this.model.winGlowMat.opacity = 0;
    }

    if (!this.spin) {
      if (this.machineState === 'IDLE') {
        this.model.wheelPivot.rotation.z -= dt * 0.22;
      }
      return;
    }

    const s = this.spin;
    s.t += dt;
    const step = (Math.PI * 2) / WOF_SEGMENTS.length;

    if (s.t < s.spinDur) {
      const u = s.t / s.spinDur;
      // Smooth cubic-quartic deceleration with tiny overshoot past the final peg
      const ease = 1 - Math.pow(1 - u, 3.4);
      const overshoot = u > 0.92 ? -Math.sin(((u - 0.92) / 0.08) * Math.PI) * 0.045 : 0;
      const curZ = s.startZ + (s.endZ - s.startZ) * ease + overshoot;
      this.model.wheelPivot.rotation.z = curZ;

      const pegIdx = Math.floor(curZ / step);
      if (pegIdx !== s.lastPegIdx) {
        s.lastPegIdx = pegIdx;
        this.clapperAngle = -0.58;
        this.clapperVel = 6.5;
        this.playMachineTone(880 + (1 - u) * 420, 0.018, 'triangle', 0.09);
      }
      return;
    }

    // Rock-back damped settle onto exact RNG segment
    const rp = Math.min(1, (s.t - s.spinDur) / s.rockDur);
    const rock = Math.sin(rp * Math.PI * 2.0) * Math.exp(-rp * 4.2) * 0.045;
    this.model.wheelPivot.rotation.z = s.endZ + rock;

    if (rp >= 1) {
      this.model.wheelPivot.rotation.z = s.endZ;
      const out = s.outcome;
      this.lastResultText = i18n.pick(
        `LANDED: ${out.segment.labelEn}`,
        `结果：${out.segment.labelZh}`
      );

      // Distinct cyan flash for 0.75× partial refund, gold for win, crimson for 0×
      this.winFlashHex = out.isPartialRefund ? 0x38bdf8 : (out.won ? 0xfacc15 : 0xef4444);
      this.winFlashTimer = 2.4;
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
