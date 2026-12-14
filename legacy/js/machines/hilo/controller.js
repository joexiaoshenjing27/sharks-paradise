import * as THREE from 'three';
import { i18n } from '../../i18n.js';
import { MachineBase } from '../machine_base.js';
import {
  HILO_DEFAULT_DIAL,
  clampHiLoDial,
  getHiLoOdds,
  resolveHiLoRoll,
} from './logic.js';
import { HILO_TRACK_WIDTH, buildHiLoModel } from './model.js';

export class HiLoController extends MachineBase {
  constructor(opts) {
    super({
      ...opts,
      gameId: 'hilo',
      accentHex: 0x818cf8,
      actionLabelEn: 'START',
      actionLabelZh: '开始',
      customBody: true,
      betPanelOffset: { x: 1.38, z: 0.54, rotY: -0.36 },
      marqueeY: 2.28,
      marqueeZ: -0.22,
    });

    this.model = buildHiLoModel();
    this.mechanismMount.add(this.model.group);

    this.dial = HILO_DEFAULT_DIAL; // Default 50% : 50%
    this.side = 'high';            // 'low' (小) | 'high' (大)
    this.rollAnim = null;
    this.lastResultText = '';
    this.lastStatusColor = '#facc15';
    this._draggingDisc = false;
    this._dragDialFloat = this.dial;
    this._lastTickVal = -1;

    // 1. Draggable 3D Disc Puck along the straight line
    this.registerControlMesh(this.model.sliderDisc, {
      label: () => {
        const odds = getHiLoOdds(this.dial);
        return i18n.pick(
          `Drag Disc (${odds.lowChance}% : ${odds.highChance}%)`,
          `拖动圆盘调整比例 (${odds.lowChance}% : ${odds.highChance}%)`
        );
      },
      draggable: true,
      onInteract: () => {
        if (this.roundActive) return;
        // Clicking the disc without dragging resets quickly back to 50% : 50%
        if (this.dial !== HILO_DEFAULT_DIAL) {
          this.setDialLocal(HILO_DEFAULT_DIAL, true);
        }
      },
      onDragStart: () => {
        if (this.roundActive) return;
        this._draggingDisc = true;
        this._dragDialFloat = this.dial;
      },
      onDrag: (dx, _dy) => {
        if (this.roundActive || !this._draggingDisc) return;
        this._dragDialFloat = THREE.MathUtils.clamp(this._dragDialFloat + dx * 0.22, 5, 95);
        const nextDial = clampHiLoDial(this._dragDialFloat);
        if (nextDial !== this.dial) {
          this.setDialLocal(nextDial, false);
        }
      },
      onDragEnd: () => {
        if (!this._draggingDisc) return;
        this._draggingDisc = false;
        this.sendChoiceUpdate();
      },
    });

    // 2. Click anywhere directly on the straight track bar to jump the disc there
    this.registerControlMesh(this.model.trackHitMesh, {
      label: () => i18n.pick('Click Bar to Move Disc', '点击直线快速移动圆盘'),
      onInteract: (hit) => {
        if (this.roundActive || !hit?.point) return;
        const localPt = this.model.sliderStage.worldToLocal(hit.point.clone());
        const t = THREE.MathUtils.clamp((localPt.x + HILO_TRACK_WIDTH * 0.5) / HILO_TRACK_WIDTH, 0.05, 0.95);
        this.setDialLocal(clampHiLoDial(t * 100), true);
      },
    });

    // 3. Fine -5% / +5% rail end-cap buttons
    this.registerControlMesh(this.model.nudgeDownBtn, {
      label: () => i18n.pick('Shift Split −5%', '左移分割线 −5%'),
      onInteract: () => {
        if (this.roundActive) return;
        this.setDialLocal(clampHiLoDial(this.dial - 5), true);
      },
    });
    this.registerControlMesh(this.model.nudgeUpBtn, {
      label: () => i18n.pick('Shift Split +5%', '右移分割线 +5%'),
      onInteract: () => {
        if (this.roundActive) return;
        this.setDialLocal(clampHiLoDial(this.dial + 5), true);
      },
    });

    // 4. Physical LOW (猜小) / HIGH (猜大) side buttons on the front deck
    this.btnLow = this.addPanelButton(
      'HILO_LOW',
      () => {
        const odds = getHiLoOdds(this.dial);
        return i18n.pick(
          `Bet LOW (< ${odds.dial} · ${odds.lowChance}% · ${odds.lowMult.toFixed(2)}×)`,
          `猜小 (< ${odds.dial} · ${odds.lowChance}% · ${odds.lowMult.toFixed(2)}倍)`
        );
      },
      '▼ LOW',
      '▼ 猜小',
      -0.28, 0, 0.46, 0.125, 0x0284c7, this.model.actionRail,
      () => {
        if (this.roundActive) return;
        this.side = 'low';
        this.lastResultText = '';
        this.syncAllVisuals();
        this.playMachineTone(520, 0.05, 'triangle', 0.08, 420);
        this.sendChoiceUpdate();
      },
      true
    );

    this.btnHigh = this.addPanelButton(
      'HILO_HIGH',
      () => {
        const odds = getHiLoOdds(this.dial);
        return i18n.pick(
          `Bet HIGH (> ${odds.dial} · ${odds.highChance}% · ${odds.highMult.toFixed(2)}×)`,
          `猜大 (> ${odds.dial} · ${odds.highChance}% · ${odds.highMult.toFixed(2)}倍)`
        );
      },
      '▲ HIGH',
      '▲ 猜大',
      0.28, 0, 0.46, 0.125, 0xd97706, this.model.actionRail,
      () => {
        if (this.roundActive) return;
        this.side = 'high';
        this.lastResultText = '';
        this.syncAllVisuals();
        this.playMachineTone(580, 0.05, 'triangle', 0.08, 740);
        this.sendChoiceUpdate();
      },
      true
    );

    this.syncAllVisuals();
    this._signDisposers.push(i18n.registerCanvasSign(() => {
      if (!this._disposed) this.refreshOddsScreen();
    }, false));
    this.redrawBetScreen();
  }

  setDialLocal(nextDial, broadcastNow = false) {
    const clamped = clampHiLoDial(nextDial);
    this.dial = clamped;
    this.lastResultText = '';
    this.syncAllVisuals();
    this.playMachineTone(420 + clamped * 4.5, 0.025, 'sine', 0.045);
    if (broadcastNow) this.sendChoiceUpdate();
  }

  syncAllVisuals() {
    this.model.syncSliderVisuals(this.dial, this.side);
    this.btnLow.selected = this.side === 'low';
    this.btnHigh.selected = this.side === 'high';
    this.refreshOddsScreen();
    this.redrawBetScreen();
  }

  refreshOddsScreen(status = null, color = null) {
    this.model.oddsScreen.redraw({
      dial: this.dial,
      side: this.side,
      status: status !== null ? status : this.lastResultText,
      statusColor: color || this.lastStatusColor,
    });
  }

  hasChoiceSelected() {
    return this.side === 'low' || this.side === 'high';
  }

  getBetChoice() {
    return { dial: this.dial, side: this.side };
  }

  applyBetChoice(choice) {
    if (!choice || typeof choice !== 'object') return;
    if (choice.dial !== undefined) this.dial = clampHiLoDial(choice.dial);
    if (choice.side === 'low' || choice.side === 'high') this.side = choice.side;
    this.syncAllVisuals();
  }

  resetSavedChoice() {
    this.dial = HILO_DEFAULT_DIAL;
    this.side = 'high';
    this.lastResultText = '';
    this.lastStatusColor = '#facc15';
    this.model.resultMarker.visible = false;
    this.syncAllVisuals();
  }

  startPhysicalRound(wager, isAllIn) {
    const outcome = resolveHiLoRoll(wager, this.dial, this.side, this.rng);
    this.model.resultMarker.visible = true;
    this._lastTickVal = -1;

    this.rollAnim = {
      t: 0,
      dur: 1.48,
      holdDur: 0.35,
      settled: false,
      outcome,
      wager,
      isAllIn,
      startPos: this.dial,
    };

    const sideText = this.side === 'high' ? i18n.pick('HIGH', '大') : i18n.pick('LOW', '小');
    this.lastResultText = i18n.pick(
      `ROLLING (${sideText} · ${outcome.activeMult.toFixed(2)}×)...`,
      `滚动判定中（猜${sideText} · ${outcome.activeMult.toFixed(2)}倍）...`
    );
    this.lastStatusColor = '#facc15';
    this.refreshOddsScreen();
    this.playMachineTone(520, 0.08, 'triangle', 0.10, 780);
    this.redrawBetScreen();
  }

  getExtraScreenLine() {
    if (this.lastResultText) return this.lastResultText;
    const odds = getHiLoOdds(this.dial);
    const activePct = this.side === 'low' ? odds.lowChance : odds.highChance;
    const activeMult = this.side === 'low' ? odds.lowMult : odds.highMult;
    return this.side === 'low'
      ? i18n.pick(`LOW < ${odds.dial} (${activePct}% · ${activeMult.toFixed(2)}×)`, `猜小 < ${odds.dial} (${activePct}% · ${activeMult.toFixed(2)}倍)`)
      : i18n.pick(`HIGH > ${odds.dial} (${activePct}% · ${activeMult.toFixed(2)}×)`, `猜大 > ${odds.dial} (${activePct}% · ${activeMult.toFixed(2)}倍)`);
  }

  updatePhysicalRound(dt) {
    if (!this.rollAnim) return;
    const anim = this.rollAnim;
    anim.t += dt;

    if (anim.t < anim.dur) {
      const u = anim.t / anim.dur;
      // Exciting damped oscillation sweeping across the straight bar before locking onto outcome.roll
      const ease = 1 - Math.pow(1 - u, 3);
      const sweep = Math.sin(u * Math.PI * 5.0) * Math.pow(1 - u, 1.85) * 44;
      const curVal = THREE.MathUtils.clamp(
        anim.startPos + (anim.outcome.roll - anim.startPos) * ease + sweep,
        0,
        99.99
      );
      this.model.setMarkerValue(curVal, 'rolling');

      const bucket = Math.floor(curVal / 8);
      if (bucket !== this._lastTickVal) {
        this._lastTickVal = bucket;
        this.playMachineTone(420 + curVal * 5, 0.022, 'sine', 0.045);
      }
      return;
    }

    if (!anim.settled) {
      anim.settled = true;
      const out = anim.outcome;
      this.model.setMarkerValue(out.roll, out.won ? 'win' : 'lose');
      if (out.won) {
        this.lastResultText = i18n.pick(
          `LANDED ${out.roll.toFixed(1)} — WIN ${out.mult.toFixed(2)}×!`,
          `落点 ${out.roll.toFixed(1)} — 猜中！${out.mult.toFixed(2)}倍`
        );
        this.lastStatusColor = '#4ade80';
        this.playMachineTone(880, 0.14, 'triangle', 0.13, 1320);
      } else {
        this.lastResultText = i18n.pick(
          `LANDED ${out.roll.toFixed(1)} — MISSED`,
          `落点 ${out.roll.toFixed(1)} — 未猜中`
        );
        this.lastStatusColor = '#f87171';
        this.playMachineTone(240, 0.18, 'sawtooth', 0.12, 130);
      }
      this.refreshOddsScreen();
      this.redrawBetScreen();
    }

    if (anim.t >= anim.dur + anim.holdDur) {
      const { wager, isAllIn, outcome } = anim;
      this.rollAnim = null;
      this.enterResolvingPhase({
        bet: wager,
        payout: outcome.payout,
        won: outcome.won,
        isAllIn,
        mult: outcome.mult,
      });
    }
  }
}
