import * as THREE from 'three';
import { i18n } from '../../i18n.js';
import { MachineBase } from '../machine_base.js';
import {
  KENO_POOL_SIZE,
  KENO_MAX_PICKS,
  resolveKenoRound,
} from './logic.js';
import { buildKenoModel } from './model.js';

export class KenoController extends MachineBase {
  constructor(opts) {
    super({
      ...opts,
      gameId: 'keno',
      accentHex: 0x5eead4,
      actionLabelEn: 'DRAW',
      actionLabelZh: '开奖',
      customBody: true,
      betPanelOffset: { x: 1.48, z: 0.56, rotY: -0.36 },
      marqueeY: 2.38,
      marqueeZ: -0.22,
    });

    this.model = buildKenoModel();
    this.mechanismMount.add(this.model.group);

    this.picks = new Set();
    this.tileButtons = new Map();
    this.drawAnim = null;
    this.lastResultText = '';

    // Build 20 individual clickable 3D backlit number tiles (4 rows × 5 cols)
    for (let i = 0; i < KENO_POOL_SIZE; i++) {
      const num = i + 1;
      const col = i % 5;
      const row = Math.floor(i / 5);
      const x = -0.42 + col * 0.21;
      const y = 0.21 - row * 0.14;
      const ctrl = this.addPanelButton(
        `KENO_${num}`,
        () => (this.picks.has(num)
          ? i18n.pick(`Remove #${num}`, `取消 ${num}号`)
          : i18n.pick(`Pick #${num}`, `选择 ${num}号`)),
        String(num),
        String(num),
        x, y, 0.185, 0.115, 0x0f766e, this.model.keypadBoard,
        () => this.togglePick(num),
        true
      );
      this.tileButtons.set(num, ctrl);
    }

    this.syncTileSelections();
    this.model.payoutScreen.redraw(this.picks.size, [], 0);
    i18n.registerCanvasSign(() => {
      if (!this.drawAnim) this.model.payoutScreen.redraw(this.picks.size, [], 0);
    });
    this.redrawBetScreen();
  }

  togglePick(num) {
    if (this.roundActive) return;
    if (this.picks.has(num)) {
      this.picks.delete(num);
      this.playMachineTone(480, 0.04, 'sine', 0.08);
    } else {
      if (this.picks.size >= KENO_MAX_PICKS) {
        this.showLimitWarning(i18n.pick('Max 5 picks', '最多选 5 个号码'));
        return;
      }
      this.picks.add(num);
      this.playMachineTone(780 + num * 18, 0.045, 'triangle', 0.09);
    }
    this.syncTileSelections();
    this.model.payoutScreen.redraw(this.picks.size, [], 0);
    this.sendChoiceUpdate();
  }

  hasChoiceSelected() {
    return this.picks.size > 0;
  }

  getBetChoice() {
    return { picks: Array.from(this.picks) };
  }

  applyBetChoice(choice) {
    if (choice === null) {
      this.picks.clear();
      this.syncTileSelections();
      this.model.payoutScreen.redraw(0, [], 0);
    } else if (Array.isArray(choice?.picks)) {
      this.picks = new Set(choice.picks);
      this.syncTileSelections();
      this.model.payoutScreen.redraw(this.picks.size, [], 0);
    }
  }

  resetSavedChoice() {
    this.picks.clear();
    this.syncTileSelections();
    this.model.payoutScreen.redraw(0, [], 0);
    this.lastResultText = '';
  }

  syncTileSelections() {
    for (const [num, ctrl] of this.tileButtons.entries()) {
      ctrl.selected = this.picks.has(num);
    }
  }

  clearDrawnBalls() {
    while (this.model.drawnBallLayer.children.length > 0) {
      this.model.drawnBallLayer.remove(this.model.drawnBallLayer.children[0]);
    }
  }

  startPhysicalRound(wager, isAllIn) {
    if (this.picks.size === 0) {
      [2, 6, 10, 14, 18].forEach((n) => this.picks.add(n));
      this.syncTileSelections();
    }
    this.clearDrawnBalls();
    const outcome = resolveKenoRound(Array.from(this.picks), wager, this.rng);
    this.drawAnim = {
      t: 0,
      revealedCount: 0,
      revealedNums: [],
      revealedHits: 0,
      balls: [],
      outcome,
      wager,
      isAllIn,
    };
    this.lastResultText = i18n.pick('BLOWER MIXING BALLS...', '摇球机搅拌中...');
    this.playMachineTone(320, 0.14, 'sawtooth', 0.08, 480);
    this.model.payoutScreen.redraw(this.picks.size, [], 0);
    this.redrawBetScreen();
  }

  getExtraScreenLine() {
    if (this.lastResultText) return this.lastResultText;
    if (!this.picks || this.picks.size === 0) return i18n.pick('PICK 1–5 NUMBERS ON BOARD', '请先在面板选择 1–5 个号码');
    return i18n.pick(
      `PICKS (${this.picks.size}/5): ${Array.from(this.picks).sort((a, b) => a - b).join(',')}`,
      `已选 (${this.picks.size}/5)：${Array.from(this.picks).sort((a, b) => a - b).join(',')}`
    );
  }

  updatePhysicalRound(dt) {
    // Animate 20 balls tumbling inside glass blower dome (fast during draw, gentle idle)
    const swirlSpeed = this.drawAnim ? 5.2 : 0.9;
    const c = this.model.blowerCenter;
    for (const b of this.model.cageBalls) {
      const a = this.attractTime * b.speed * (this.drawAnim ? 2.4 : 0.6) + b.phase;
      const lift = this.drawAnim ? Math.sin(a * 1.7) * 0.16 : -0.14 + Math.abs(Math.sin(a * 0.5)) * 0.04;
      b.mesh.position.set(
        c.x + Math.cos(a) * b.radius,
        c.y + lift,
        c.z + Math.sin(a * 1.1) * b.radius
      );
      b.mesh.rotation.x += dt * swirlSpeed;
    }

    if (!this.drawAnim) return;
    const d = this.drawAnim;
    d.t += dt;

    // Eject 5 numbered 3D balls one by one (0.58 s apart) into the extraction tube
    const targetReveal = Math.min(5, Math.floor((d.t - 0.55) / 0.58) + 1);
    while (d.revealedCount < targetReveal && d.t >= 0.55) {
      const idx = d.revealedCount++;
      const num = d.outcome.drawn[idx];
      d.revealedNums.push(num);
      const isHit = this.picks.has(num);
      if (isHit) d.revealedHits++;

      const ballMesh = this.model.createDrawnBallMesh(num);
      ballMesh.position.copy(this.model.blowerCenter);
      this.model.drawnBallLayer.add(ballMesh);
      d.balls.push({
        mesh: ballMesh,
        target: this.model.rackSlotPos(idx),
        t: 0,
      });

      const tile = this.tileButtons.get(num);
      if (tile) tile.flashAnim = 1.4;
      if (isHit) {
        this.playMachineTone(880 + d.revealedHits * 110, 0.10, 'triangle', 0.14, 1240);
      } else {
        this.playMachineTone(380, 0.06, 'sine', 0.08);
      }
      this.model.payoutScreen.redraw(this.picks.size, d.revealedNums, d.revealedHits);
      this.lastResultText = i18n.pick(
        `BALL #${num} · HITS: ${d.revealedHits}`,
        `开出 ${num}号 · 命中 ${d.revealedHits}`
      );
      this.redrawBetScreen();
    }

    // Slide ejected balls smoothly into display rack slots
    for (const b of d.balls) {
      b.t = Math.min(1, b.t + dt * 3.8);
      b.mesh.position.lerp(b.target, Math.min(1, dt * 8));
    }

    if (d.revealedCount >= 5 && d.t >= 0.55 + 5 * 0.58 + 0.55) {
      const out = d.outcome;
      const wager = d.wager;
      const isAllIn = d.isAllIn;
      this.drawAnim = null;
      this.lastResultText = i18n.pick(
        `${out.hits}/${out.picks.length} HITS (${out.mult}×)`,
        `命中 ${out.hits}/${out.picks.length} (${out.mult}倍)`
      );
      this.redrawBetScreen();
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
