import * as THREE from 'three';
import { i18n } from '../../i18n.js';
import { MachineBase } from '../machine_base.js';
import {
  MW_SEGMENTS,
  MW_COLORS,
  resolveMoneyWheelSpin,
  targetMoneyWheelZForSegment,
} from './logic.js';
import { buildMoneyWheelModel } from './model.js';

export class MoneyWheelController extends MachineBase {
  constructor(opts) {
    super({
      ...opts,
      gameId: 'money_wheel',
      accentHex: 0x4ade80,
      actionLabelEn: 'SPIN',
      actionLabelZh: '旋转',
      customBody: true,
      betPanelOffset: { x: 1.42, z: 0.56, rotY: -0.36 },
      marqueeY: 2.58,
      marqueeZ: -0.18,
    });

    this.model = buildMoneyWheelModel();
    this.mechanismMount.add(this.model.group);

    this.selectedColorId = null;
    this.colorButtons = [];
    this.spin = null;
    this.pullDrag = 0;
    this.pendingPullPower = 0.5;
    this.clapperAngle = 0;
    this.clapperVel = 0;
    this.winFlashTimer = 0;
    this.winFlashHex = 0x4ade80;
    this.lastResultText = '';

    const spacing = 0.31;
    const x0 = -((MW_COLORS.length - 1) * spacing) / 2;
    MW_COLORS.forEach((colMeta, idx) => {
      const ctrl = this.addPanelButton(
        `MW_${colMeta.id}`,
        () => i18n.pick(`Bet ${colMeta.en} (${colMeta.mult}×)`, `押注 ${colMeta.zh} (${colMeta.mult}倍)`),
        `${colMeta.en} ${colMeta.mult}×`,
        `${colMeta.zh}${colMeta.mult}倍`,
        x0 + idx * spacing,
        0,
        0.27,
        0.115,
        colMeta.hex,
        this.model.boardGroup,
        () => {
          if (this.roundActive) return;
          this.selectedColorId = colMeta.id;
          this.updateColorSelection();
          this.sendChoiceUpdate();
        },
        true
      );
      ctrl.colorId = colMeta.id;
      this.colorButtons.push(ctrl);
    });
    this.updateColorSelection();

    this.registerControlMesh(this.model.pullHandleGroup, {
      label: () => i18n.pick('Hold & Pull Wheel Down', '按住向下拉动转盘'),
      draggable: true,
      onInteract: () => {
        if (!this.roundActive) {
          this.pendingPullPower = 0.55;
          this.pressBetButton();
        }
      },
      onDragStart: () => {
        if (this.roundActive) return;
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
          this.pressBetButton();
        }
      },
    });

    this.redrawBetScreen();
  }

  updateColorSelection() {
    for (const b of this.colorButtons) {
      b.selected = b.colorId === this.selectedColorId;
    }
  }

  hasChoiceSelected() {
    return !!this.selectedColorId;
  }

  getBetChoice() {
    return { colorId: this.selectedColorId };
  }

  applyBetChoice(choice) {
    if (choice === null || choice?.colorId === null) {
      this.selectedColorId = null;
      this.updateColorSelection();
    } else if (choice?.colorId) {
      this.selectedColorId = choice.colorId;
      this.updateColorSelection();
    }
  }

  resetSavedChoice() {
    this.selectedColorId = null;
    this.updateColorSelection();
    this.lastResultText = '';
  }

  startPhysicalRound(wager, isAllIn) {
    const outcome = resolveMoneyWheelSpin(wager, this.selectedColorId || 'green', this.rng);
    const startZ = this.model.wheelPivot.rotation.z;
    const baseTargetZ = targetMoneyWheelZForSegment(outcome.segmentIndex);
    const extraRevs = 4 + Math.round(this.pendingPullPower * 4);
    this.pendingPullPower = 0.5;

    const twoPi = Math.PI * 2;
    let endZ = baseTargetZ;
    while (endZ > startZ - extraRevs * twoPi) endZ -= twoPi;

    this.spin = {
      t: 0,
      spinDur: 4.0 + extraRevs * 0.18,
      rockDur: 0.60,
      startZ,
      endZ,
      lastPegIdx: Math.floor(startZ / (twoPi / MW_SEGMENTS.length)),
      outcome,
      wager,
      isAllIn,
    };
    this.lastResultText = i18n.pick('SPINNING...', '旋转中...');
    this.playMachineTone(440, 0.12, 'sawtooth', 0.10, 640);
    this.redrawBetScreen();
  }

  getExtraScreenLine() {
    if (this.lastResultText) return this.lastResultText;
    if (!this.selectedColorId) {
      return i18n.pick('PICK A WHEEL COLOR FIRST', '请先在机台选择转盘颜色');
    }
    const colMeta = MW_COLORS.find((c) => c.id === this.selectedColorId) || MW_COLORS[0];
    return i18n.pick(`PICK: ${colMeta.en} (${colMeta.mult}×)`, `已选：${colMeta.zh} (${colMeta.mult}倍)`);
  }

  updatePhysicalRound(dt) {
    if (this.pullDrag === 0) {
      this.model.pullHandleGroup.position.y += (this.model.pullHandleBaseY - this.model.pullHandleGroup.position.y) * Math.min(1, dt * 12);
    }

    this.clapperVel += (-this.clapperAngle * 220 - this.clapperVel * 18) * dt;
    this.clapperAngle += this.clapperVel * dt;
    this.model.clapperPivot.rotation.z = THREE.MathUtils.clamp(this.clapperAngle, -0.75, 0.75);

    const col = new THREE.Color();
    const speed = this.winFlashTimer > 0 ? 22 : (this.spin ? 16 : 5);
    const chase = Math.floor(this.attractTime * speed) % 24;
    for (let i = 0; i < 24; i++) {
      const lit = (i === chase) || ((i + 12) % 24 === chase);
      col.setHex(this.winFlashTimer > 0 ? (lit ? this.winFlashHex : 0xfef08a) : (lit ? 0x4ade80 : 0x15803d));
      this.model.ringBulbs.setColorAt(i, col);
    }
    if (this.model.ringBulbs.instanceColor) this.model.ringBulbs.instanceColor.needsUpdate = true;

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
      if (this.machineState === 'IDLE') this.model.wheelPivot.rotation.z -= dt * 0.22;
      return;
    }

    const s = this.spin;
    s.t += dt;
    const step = (Math.PI * 2) / MW_SEGMENTS.length;

    if (s.t < s.spinDur) {
      const u = s.t / s.spinDur;
      const ease = 1 - Math.pow(1 - u, 3.4);
      const overshoot = u > 0.92 ? -Math.sin(((u - 0.92) / 0.08) * Math.PI) * 0.045 : 0;
      const curZ = s.startZ + (s.endZ - s.startZ) * ease + overshoot;
      this.model.wheelPivot.rotation.z = curZ;

      const pegIdx = Math.floor(curZ / step);
      if (pegIdx !== s.lastPegIdx) {
        s.lastPegIdx = pegIdx;
        this.clapperAngle = -0.58;
        this.clapperVel = 6.5;
        this.playMachineTone(860 + (1 - u) * 420, 0.018, 'triangle', 0.09);
      }
      return;
    }

    const rp = Math.min(1, (s.t - s.spinDur) / s.rockDur);
    const rock = Math.sin(rp * Math.PI * 2.0) * Math.exp(-rp * 4.2) * 0.045;
    this.model.wheelPivot.rotation.z = s.endZ + rock;

    if (rp >= 1) {
      this.model.wheelPivot.rotation.z = s.endZ;
      const out = s.outcome;
      this.lastResultText = i18n.pick(
        `LANDED: ${out.segment.en} (${out.segment.mult}×)`,
        `结果：${out.segment.zh} (${out.segment.mult}倍)`
      );
      this.winFlashHex = out.segment.hex;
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
