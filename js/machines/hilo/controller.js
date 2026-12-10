import * as THREE from 'three';
import { i18n } from '../../i18n.js';
import { MachineBase } from '../machine_base.js';
import {
  drawHiLoCard,
  getHiLoStepOdds,
  evaluateHiLoGuess,
} from './logic.js';
import { buildHiLoModel } from './model.js';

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
      marqueeY: 2.26,
      marqueeZ: -0.22,
    });

    this.model = buildHiLoModel();
    this.mechanismMount.add(this.model.group);

    this.session = null;
    this.lastResultText = '';

    this.btnHigher = this.addPanelButton(
      'HIGHER', () => i18n.pick('Guess Higher (▲)', '猜更大 (▲)'), '▲ HIGHER', '▲ 更大',
      -0.34, 0, 0.30, 0.115, 0x16a34a, this.model.actionRail, () => this.sendSyncedAction('HIGHER'), false
    );
    this.btnLower = this.addPanelButton(
      'LOWER', () => i18n.pick('Guess Lower (▼)', '猜更小 (▼)'), '▼ LOWER', '▼ 更小',
      0.0, 0, 0.30, 0.115, 0xdc2626, this.model.actionRail, () => this.sendSyncedAction('LOWER'), false
    );
    this.btnCashOut = this.addPanelButton(
      'CASH_OUT', () => i18n.pick('Cash Out Streak', '连胜提现'), 'CASH OUT', '提现',
      0.34, 0, 0.30, 0.115, 0xd97706, this.model.actionRail, () => this.sendSyncedAction('CASH_OUT'), false
    );

    this.model.oddsScreen.redraw({});
    i18n.registerCanvasSign(() => this.refreshOddsScreen());
    this.redrawBetScreen();
  }

  clearCards() {
    while (this.model.cardLayer.children.length > 0) {
      this.model.cardLayer.remove(this.model.cardLayer.children[0]);
    }
  }

  refreshOddsScreen(status = '') {
    if (!this.session || !this.session.currentCard) {
      this.model.oddsScreen.redraw({ status });
      return;
    }
    const odds = getHiLoStepOdds(this.session.currentCard.value);
    this.model.oddsScreen.redraw({
      streakMult: this.session.streakMult,
      higherMult: odds.higherMult,
      lowerMult: odds.lowerMult,
      status,
    });
  }

  startPhysicalRound(wager, isAllIn) {
    this.clearCards();
    const firstCard = drawHiLoCard(this.rng);
    const mesh = this.model.createCardMesh(firstCard.rank, firstCard.suit);
    mesh.position.copy(this.model.shoePos);
    mesh.rotation.z = Math.PI;
    this.model.cardLayer.add(mesh);

    this.session = {
      phase: 'DEAL_FIRST', // DEAL_FIRST | DECISION | DEAL_NEXT | PROMOTE | FAIL
      t: 0,
      wager,
      isAllIn,
      streak: 0,
      streakMult: 1.0,
      currentCard: firstCard,
      currentMesh: mesh,
      nextCard: null,
      nextMesh: null,
      lastEval: null,
    };
    this.lastResultText = i18n.pick('DEALING CARD...', '正在发牌...');
    this.playMachineTone(640, 0.06, 'triangle', 0.09, 440);
    this.refreshOddsScreen();
    this.redrawBetScreen();
  }

  applySyncedAction(action) {
    if (action === 'HIGHER' || action === 'LOWER') this.onGuess(action);
    else if (action === 'CASH_OUT') this.onCashOut();
  }

  onGuess(guess) {
    if (!this.session || this.session.phase !== 'DECISION') {
      this.sound?.playError?.();
      return;
    }
    const nextCard = drawHiLoCard(this.rng);
    const ev = evaluateHiLoGuess(this.session.currentCard, nextCard, guess);
    const mesh = this.model.createCardMesh(nextCard.rank, nextCard.suit);
    mesh.position.copy(this.model.shoePos);
    mesh.rotation.z = Math.PI;
    this.model.cardLayer.add(mesh);

    this.session.nextCard = nextCard;
    this.session.nextMesh = mesh;
    this.session.lastEval = ev;
    this.session.phase = 'DEAL_NEXT';
    this.session.t = 0;
    this.playMachineTone(720, 0.06, 'triangle', 0.10, 480);
  }

  onCashOut() {
    if (!this.session || this.session.phase !== 'DECISION' || this.session.streak <= 0) {
      this.sound?.playError?.();
      return;
    }
    const payout = Math.round(this.session.wager * this.session.streakMult);
    const wager = this.session.wager;
    const isAllIn = this.session.isAllIn;
    const mult = this.session.streakMult;
    this.lastResultText = i18n.pick(`CASHED OUT ${mult.toFixed(2)}×!`, `提现成功 ${mult.toFixed(2)}倍！`);
    this.session = null;
    this.refreshOddsScreen(this.lastResultText);
    this.redrawBetScreen();
    this.enterResolvingPhase({ bet: wager, payout, won: payout > wager, isAllIn, mult });
  }

  getExtraScreenLine() {
    if (this.session?.phase === 'DECISION') {
      return i18n.pick(
        `CARD ${this.session.currentCard.rank}${this.session.currentCard.suit} · ${this.session.streakMult.toFixed(2)}×`,
        `当前 ${this.session.currentCard.rank}${this.session.currentCard.suit} · ${this.session.streakMult.toFixed(2)}倍`
      );
    }
    return this.lastResultText || i18n.pick('GUESS HIGHER OR LOWER', '竞猜下一张更大或更小');
  }

  updatePhysicalRound(dt) {
    const inDec = this.session?.phase === 'DECISION';
    this.btnHigher.selected = inDec;
    this.btnLower.selected = inDec;
    this.btnCashOut.selected = inDec && this.session.streak > 0;

    if (!this.session) return;
    const s = this.session;
    s.t += dt;

    if (s.phase === 'DEAL_FIRST') {
      const u = Math.min(1, s.t / 0.42);
      const ease = 1 - Math.pow(1 - u, 3);
      s.currentMesh.position.lerpVectors(this.model.shoePos, this.model.leftPos, ease);
      s.currentMesh.position.y += Math.sin(u * Math.PI) * 0.12;
      s.currentMesh.rotation.z = Math.PI * (1 - ease);
      if (u >= 1) {
        s.phase = 'DECISION';
        this.refreshOddsScreen();
        this.redrawBetScreen();
      }
      return;
    }

    if (s.phase === 'DEAL_NEXT') {
      const u = Math.min(1, s.t / 0.55);
      const ease = 1 - Math.pow(1 - u, 3);
      s.nextMesh.position.lerpVectors(this.model.shoePos, this.model.rightPos, ease);
      s.nextMesh.position.y += Math.sin(u * Math.PI) * 0.14;
      s.nextMesh.rotation.z = Math.PI * (1 - ease);
      if (u >= 1) {
        if (s.lastEval.won) {
          s.streak++;
          s.streakMult = Math.round(s.streakMult * s.lastEval.stepMult * 100) / 100;
          s.phase = 'PROMOTE';
          s.t = 0;
          this.playMachineTone(820 + s.streak * 90, 0.10, 'triangle', 0.12, 1120);
          this.refreshOddsScreen(i18n.pick(`CORRECT! ${s.streakMult.toFixed(2)}×`, `猜对了！${s.streakMult.toFixed(2)}倍`));
          this.redrawBetScreen();
        } else {
          s.phase = 'FAIL';
          s.t = 0;
          this.lastResultText = i18n.pick(
            `WRONG! DREW ${s.nextCard.rank}${s.nextCard.suit}`,
            `猜错了！开出 ${s.nextCard.rank}${s.nextCard.suit}`
          );
          this.playMachineTone(240, 0.20, 'sawtooth', 0.13, 120);
          this.refreshOddsScreen(this.lastResultText);
          this.redrawBetScreen();
        }
      }
      return;
    }

    if (s.phase === 'PROMOTE') {
      if (s.t >= 0.55) {
        const u = Math.min(1, (s.t - 0.55) / 0.35);
        s.nextMesh.position.lerpVectors(this.model.rightPos, this.model.leftPos, u);
        s.currentMesh.position.y = this.model.leftPos.y - u * 0.02;
        if (u >= 1) {
          this.model.cardLayer.remove(s.currentMesh);
          s.currentMesh = s.nextMesh;
          s.currentCard = s.nextCard;
          s.nextMesh = null;
          s.nextCard = null;
          s.phase = 'DECISION';
          this.refreshOddsScreen();
          this.redrawBetScreen();
        }
      }
      return;
    }

    if (s.phase === 'FAIL') {
      if (s.t >= 0.85) {
        const wager = s.wager;
        const isAllIn = s.isAllIn;
        this.session = null;
        this.enterResolvingPhase({ bet: wager, payout: 0, won: false, isAllIn, mult: 0 });
      }
    }
  }
}
