import * as THREE from 'three';
import { i18n } from '../../i18n.js';
import { MachineBase } from '../machine_base.js';
import {
  PLINKO_ROWS,
  PLINKO_RISK_MODES,
  getPlinkoMode,
  resolvePlinkoDrop,
} from './logic.js';
import { buildPlinkoModel } from './model.js';

export class PlinkoController extends MachineBase {
  constructor(opts) {
    super({
      ...opts,
      gameId: 'plinko',
      accentHex: 0xf472b6,
      actionLabelEn: 'DROP',
      actionLabelZh: '落球',
      customBody: true,
      betPanelOffset: { x: 1.42, z: 0.54, rotY: -0.36 },
      marqueeY: 2.54,
      marqueeZ: -0.10,
    });

    this.model = buildPlinkoModel();
    this.mechanismMount.add(this.model.group);

    this.riskId = 'MED';
    this.riskButtons = [];
    this.drop = null;
    this.lastResultText = '';

    // 3 physical risk-level buttons on front rail
    PLINKO_RISK_MODES.forEach((rm, idx) => {
      const ctrl = this.addPanelButton(
        `PLINKO_${rm.id}`,
        () => i18n.pick(`Risk: ${rm.en} (Max ${rm.mults[0]}×)`, `风险：${rm.zh} (最高 ${rm.mults[0]}倍)`),
        rm.en,
        rm.zh,
        -0.30 + idx * 0.30, 0, 0.26, 0.11, rm.hex, this.model.riskRail,
        () => {
          if (this.roundActive) return;
          this.riskId = rm.id;
          this.syncRiskVisuals();
          this.sendChoiceUpdate();
        },
        true
      );
      ctrl.riskId = rm.id;
      this.riskButtons.push(ctrl);
    });

    this.syncRiskVisuals();
    this.redrawBetScreen();
  }

  syncRiskVisuals() {
    const mode = getPlinkoMode(this.riskId);
    for (const b of this.riskButtons) b.selected = b.riskId === this.riskId;
    mode.mults.forEach((m, idx) => {
      const bg = m >= 10 ? '#ca8a04' : (m >= 2 ? '#be185d' : (m >= 1 ? '#1d4ed8' : '#334155'));
      this.model.bins[idx].lbl.draw(m, bg);
    });
  }

  hasChoiceSelected() {
    return !!this.riskId;
  }

  getBetChoice() {
    return { riskId: this.riskId };
  }

  applyBetChoice(choice) {
    if (choice?.riskId) {
      this.riskId = choice.riskId;
      this.syncRiskVisuals();
    }
  }

  resetSavedChoice() {
    this.riskId = 'MED';
    this.syncRiskVisuals();
    this.lastResultText = '';
  }

  startPhysicalRound(wager, isAllIn) {
    const outcome = resolvePlinkoDrop(wager, this.riskId, this.rng);

    // Precompute exact 3D waypoint coordinates for each of the 8 peg collisions -> final bin
    const waypoints = [new THREE.Vector3(0, 2.12, 0.105)];
    let colOffset = 0; // tracks horizontal units in steps of ±0.5
    for (let r = 0; r < PLINKO_ROWS; r++) {
      // Ball strikes peg at (colOffset, row r), then bounces by outcome.path[r] * 0.5
      const pegX = colOffset * this.model.pegSpacingX;
      const pegY = this.model.topPegY - r * this.model.rowStepY + 0.036;
      waypoints.push(new THREE.Vector3(pegX, pegY, 0.105));
      colOffset += outcome.path[r] * 0.5;
    }
    const finalBin = this.model.bins[outcome.binIndex];
    waypoints.push(new THREE.Vector3(finalBin.x, this.model.binY + 0.04, 0.105));

    this.drop = {
      t: 0,
      segDur: 0.24,
      segIdx: 0,
      waypoints,
      outcome,
      wager,
      isAllIn,
      settledTimer: 0,
    };
    this.lastResultText = i18n.pick('BALL DROPPING...', '弹珠下落中...');
    this.playMachineTone(620, 0.06, 'sine', 0.10, 480);
    this.redrawBetScreen();
  }

  getExtraScreenLine() {
    if (this.lastResultText) return this.lastResultText;
    const mode = getPlinkoMode(this.riskId);
    return i18n.pick(
      `RISK: ${mode.en} (MAX ${mode.mults[0]}×)`,
      `风险：${mode.zh} (最高 ${mode.mults[0]}倍)`
    );
  }

  updatePhysicalRound(dt) {
    // Decay peg & bin flashes
    for (const row of this.model.pegRows) {
      for (const peg of row) {
        if (peg.flash > 0) {
          peg.flash = Math.max(0, peg.flash - dt * 3.5);
          peg.mat.emissive.setHex(0xfde047);
          peg.mat.emissiveIntensity = peg.flash * 1.4;
        }
      }
    }
    for (const bin of this.model.bins) {
      if (bin.flash > 0) {
        bin.flash = Math.max(0, bin.flash - dt * 1.2);
        bin.mat.emissiveIntensity = 0.35 + bin.flash * 1.4;
      }
    }

    if (!this.drop) {
      // Gentle dropper carriage patrol when idle
      const patrolX = Math.sin(this.attractTime * 1.4) * 0.14;
      this.model.dropper.position.x = patrolX;
      this.model.ball.position.set(patrolX, 2.09, 0.105);
      return;
    }

    const d = this.drop;
    this.model.dropper.position.x += (0 - this.model.dropper.position.x) * Math.min(1, dt * 12);

    const totalSegs = d.waypoints.length - 1;
    if (d.segIdx < totalSegs) {
      d.t += dt;
      const u = Math.min(1, d.t / d.segDur);
      const p0 = d.waypoints[d.segIdx];
      const p1 = d.waypoints[d.segIdx + 1];
      this.model.ball.position.lerpVectors(p0, p1, u);
      // Parabolic bounce arc between pegs
      this.model.ball.position.y += Math.sin(u * Math.PI) * 0.048;

      if (u >= 1) {
        d.t = 0;
        // Flash nearest struck peg & play rising xylophone peg ping
        if (d.segIdx < PLINKO_ROWS) {
          const row = this.model.pegRows[d.segIdx];
          let nearest = row[0];
          let bestDist = Infinity;
          for (const p of row) {
            const dist = Math.abs(p.x - p1.x);
            if (dist < bestDist) { bestDist = dist; nearest = p; }
          }
          if (nearest) nearest.flash = 1.0;
          this.playMachineTone(540 + d.segIdx * 75, 0.04, 'triangle', 0.09);
        } else {
          // Landed in final payout bin!
          const bin = this.model.bins[d.outcome.binIndex];
          if (bin) bin.flash = 1.4;
          this.lastResultText = i18n.pick(
            `LANDED IN ${d.outcome.mult}× BIN!`,
            `落入 ${d.outcome.mult}倍 槽位！`
          );
          this.playMachineTone(d.outcome.won ? 980 : 320, 0.14, 'triangle', 0.13);
          this.redrawBetScreen();
        }
        d.segIdx++;
      }
      return;
    }

    d.settledTimer += dt;
    if (d.settledTimer >= 0.45) {
      const out = d.outcome;
      const wager = d.wager;
      const isAllIn = d.isAllIn;
      this.drop = null;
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
