import * as THREE from 'three';
import { i18n } from '../../i18n.js';
import { MachineBase } from '../machine_base.js';
import {
  DUCK_LANES,
  DUCK_RACE_PAYOUT_MULT,
  resolveDuckRace,
  evaluateDuckProgress,
} from './logic.js';
import { buildDuckRaceModel } from './model.js';

export class DuckRaceController extends MachineBase {
  constructor(opts) {
    super({
      ...opts,
      gameId: 'duck_race',
      accentHex: 0x38bdf8,
      actionLabelEn: 'RACE',
      actionLabelZh: '开赛',
      customBody: true,
      betPanelOffset: { x: 1.78, z: 0.56, rotY: -0.36 },
      marqueeY: 2.26,
      marqueeZ: -0.62,
    });

    this.model = buildDuckRaceModel();
    this.mechanismMount.add(this.model.group);

    this.selectedLane = null;
    this.laneButtons = [];
    this.race = null;
    this.lastResultText = '';
    this.strobeTimer = 0;

    // 4 lit physical lane-selection buttons along front rail
    const spacing = 0.31;
    const x0 = -((DUCK_LANES.length - 1) * spacing) / 2;
    DUCK_LANES.forEach((lane, idx) => {
      const ctrl = this.addPanelButton(
        `DUCK_${idx}`,
        () => i18n.pick(`Pick #${idx + 1} ${lane.en} (${DUCK_RACE_PAYOUT_MULT}×)`, `选择 ${idx + 1}号 ${lane.zh} (${DUCK_RACE_PAYOUT_MULT}倍)`),
        `#${idx + 1} ${lane.en.split(' ')[0]}`,
        `${idx + 1}号${lane.zh}`,
        x0 + idx * spacing,
        0,
        0.27,
        0.115,
        lane.hex,
        this.model.laneBoard,
        () => {
          if (this.roundActive) return;
          this.selectedLane = idx;
          this.updateLaneSelection();
          this.playMachineTone(540 + idx * 75, 0.06, 'triangle', 0.11, 680 + idx * 75);
          this.sendChoiceUpdate();
        },
        true
      );
      ctrl.laneIdx = idx;
      this.laneButtons.push(ctrl);
    });
    this.updateLaneSelection();
    this.redrawBetScreen();
  }

  updateLaneSelection() {
    for (const b of this.laneButtons) {
      b.selected = b.laneIdx === this.selectedLane;
    }
  }

  hasChoiceSelected() {
    return typeof this.selectedLane === 'number' && this.selectedLane >= 0 && this.selectedLane < DUCK_LANES.length;
  }

  getBetChoice() {
    return { lane: this.selectedLane };
  }

  applyBetChoice(choice) {
    if (choice === null || choice?.lane === null) {
      this.selectedLane = null;
      this.updateLaneSelection();
    } else if (typeof choice?.lane === 'number') {
      this.selectedLane = choice.lane;
      this.updateLaneSelection();
    }
  }

  resetSavedChoice() {
    this.selectedLane = null;
    this.updateLaneSelection();
    this.lastResultText = '';
  }

  startPhysicalRound(wager, isAllIn) {
    const laneIdx = typeof this.selectedLane === 'number' ? this.selectedLane : 0;
    const plan = resolveDuckRace(wager, laneIdx, this.rng);
    this.race = {
      t: 0,
      gateEnd: 0.45,
      raceEnd: 0.45 + plan.raceDuration + 0.55,
      resetEnd: 0.45 + plan.raceDuration + 1.45,
      plan,
      wager,
      isAllIn,
      gateOpened: false,
      photoFlashed: false,
      quackTimer: 0.4,
    };
    this.lastResultText = i18n.pick('GATES OPENING...', '闸门开启中...');
    this.playMachineTone(880, 0.14, 'sine', 0.14, 1180);
    this.redrawBetScreen();
  }

  getExtraScreenLine() {
    if (this.lastResultText) return this.lastResultText;
    if (typeof this.selectedLane !== 'number' || !DUCK_LANES[this.selectedLane]) {
      return i18n.pick('PICK A DUCK LANE (#1–#4)', '请先在机台选择赛鸭 (#1–#4)');
    }
    const lane = DUCK_LANES[this.selectedLane];
    return i18n.pick(
      `LANE #${this.selectedLane + 1}: ${lane.en} (${DUCK_RACE_PAYOUT_MULT}×)`,
      `赛道 #${this.selectedLane + 1}：${lane.zh} (${DUCK_RACE_PAYOUT_MULT}倍)`
    );
  }

  updatePhysicalRound(dt) {
    // Photo-finish strobe decay
    if (this.strobeTimer > 0) {
      this.strobeTimer = Math.max(0, this.strobeTimer - dt);
      this.model.strobeMat.emissiveIntensity = 0.2 + this.strobeTimer * 3.5;
    } else {
      this.model.strobeMat.emissiveIntensity = 0.1;
    }

    if (!this.race) {
      // Gentle water bobbing at starting gate
      this.model.gatePivot.rotation.z += (0 - this.model.gatePivot.rotation.z) * Math.min(1, dt * 8);
      this.model.ducks.forEach((d, idx) => {
        const bob = Math.sin(this.attractTime * 3.2 + idx * 1.4) * 0.012;
        d.root.position.set(this.model.startX, 0.945 + bob, this.model.laneZ[idx]);
        d.root.rotation.set(0, 0, Math.sin(this.attractTime * 2.4 + idx) * 0.05);
        d.wingLPivot.rotation.x = Math.sin(this.attractTime * 4 + idx) * 0.12;
        d.wingRPivot.rotation.x = -d.wingLPivot.rotation.x;
        d.wake.scale.setScalar(1.0 + Math.sin(this.attractTime * 3 + idx) * 0.08);
      });
      return;
    }

    const r = this.race;
    r.t += dt;

    // Phase 1: Flip starting gate up + quack chorus
    if (r.t < r.gateEnd) {
      const p = r.t / r.gateEnd;
      this.model.gatePivot.rotation.z = -p * 1.45;
      if (!r.gateOpened && p > 0.35) {
        r.gateOpened = true;
        this.playMachineTone(620, 0.09, 'sawtooth', 0.11, 440);
        this.playMachineTone(700, 0.09, 'sawtooth', 0.09, 500, 0.08);
      }
      return;
    }

    // Phase 2: Full physical 4-duck water race
    const raceT = r.t - r.gateEnd;
    if (r.t < r.raceEnd) {
      this.model.gatePivot.rotation.z = -1.45;
      r.quackTimer -= dt;
      if (r.quackTimer <= 0 && raceT < r.plan.raceDuration) {
        r.quackTimer = 0.55 + Math.random() * 0.45;
        this.playMachineTone(580 + Math.random() * 160, 0.07, 'sawtooth', 0.06, 420);
      }

      const span = this.model.finishX - this.model.startX;
      let winnerCrossed = false;
      this.model.ducks.forEach((d, idx) => {
        const prog = evaluateDuckProgress(r.plan.profiles[idx], raceT);
        const x = this.model.startX + Math.min(1.08, prog) * span;
        const flap = Math.sin(raceT * 24 + idx * 1.7);
        const waddle = Math.sin(raceT * 14 + idx * 2.1);

        let hopY = 0;
        if (idx === r.plan.winnerIndex && prog >= 1.0) {
          winnerCrossed = true;
          hopY = Math.abs(Math.sin(raceT * 14)) * 0.11;
          d.root.rotation.y = Math.sin(raceT * 10) * 0.35;
        } else {
          d.root.rotation.y = 0;
        }
        d.root.position.set(x, 0.945 + Math.abs(waddle) * 0.018 + hopY, this.model.laneZ[idx]);
        d.root.rotation.z = waddle * 0.09;
        d.wingLPivot.rotation.x = 0.2 + flap * 0.55;
        d.wingRPivot.rotation.x = -0.2 - flap * 0.55;
        const wakeScale = 1.0 + ((raceT * 2.4 + idx * 0.3) % 0.75);
        d.wake.scale.set(wakeScale * 1.25, wakeScale, 1);
        d.wakeMat.opacity = 0.55 * (1.75 - wakeScale);
      });

      if (winnerCrossed && !r.photoFlashed) {
        r.photoFlashed = true;
        this.strobeTimer = 0.85;
        const winMeta = DUCK_LANES[r.plan.winnerIndex];
        this.lastResultText = i18n.pick(
          `WINNER: #${r.plan.winnerIndex + 1} ${winMeta.en}`,
          `冠军：${r.plan.winnerIndex + 1}号 ${winMeta.zh}`
        );
        this.playMachineTone(1046, 0.14, 'triangle', 0.14, 1318);
        this.redrawBetScreen();
      }
      return;
    }

    // Phase 3: Return ducks smoothly to starting gate & close gate
    const rp = Math.min(1, (r.t - r.raceEnd) / (r.resetEnd - r.raceEnd));
    this.model.gatePivot.rotation.z = -1.45 * (1 - rp);
    this.model.ducks.forEach((d, idx) => {
      d.root.position.x = THREE.MathUtils.lerp(d.root.position.x, this.model.startX, dt * 4.5);
      d.root.position.y = 0.945;
      d.root.rotation.set(0, 0, 0);
    });

    if (r.t >= r.resetEnd) {
      const plan = r.plan;
      const wager = r.wager;
      const isAllIn = r.isAllIn;
      this.race = null;
      this.enterResolvingPhase({
        bet: wager,
        payout: plan.payout,
        won: plan.won,
        isAllIn,
        mult: plan.mult,
      });
    }
  }
}
