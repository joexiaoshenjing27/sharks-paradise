import * as THREE from 'three';
import { i18n } from '../../i18n.js';
import { MATS, createChipTexture } from '../../materials.js';
import { MachineBase } from '../machine_base.js';
import {
  createShuffledShoe,
  evaluateBlackjackHand,
  settleBlackjackOutcome,
} from './logic.js';
import { buildBlackjackModel } from './model.js';

export class BlackjackController extends MachineBase {
  constructor(opts) {
    super({
      ...opts,
      gameId: 'blackjack',
      accentHex: 0x4ade80,
      actionLabelEn: 'DEAL',
      actionLabelZh: '发牌',
      customBody: true,
      betPanelOffset: { x: 1.46, z: 0.62, rotY: -0.38 },
      marqueeY: 2.26,
      marqueeZ: -0.78,
    });

    this.model = buildBlackjackModel();
    this.mechanismMount.add(this.model.group);

    this.shoe = createShuffledShoe(this.rng, 6);
    this.hand = null;
    this.feltChips = [];
    this.lastResultText = '';

    this.chipGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.008, 20);
    this.chipMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
      map: createChipTexture('#dc2626', '#facc15'),
      roughness: 0.45,
    }), false);

    // Clickable betting circle on felt
    this.registerControlMesh(this.model.betCircle, {
      label: () => i18n.pick(`Bet Circle (${i18n.formatMoney(this.betAmount)})`, `下注区 (${i18n.formatMoney(this.betAmount)})`),
      onInteract: () => {
        if (this.roundActive) return;
        this.enterBettingState();
        this.betAmount = this.clampBetWithWarning(this.betAmount + this.betStep);
        this.syncFeltChipStack();
        this.playMachineTone(880, 0.035, 'triangle', 0.09);
        this.redrawBetScreen();
      },
      onSecondary: () => {
        if (this.roundActive) return;
        this.enterBettingState();
        this.betAmount = this.clampBetWithWarning(this.betAmount - this.betStep);
        this.syncFeltChipStack();
        this.playMachineTone(540, 0.035, 'sine', 0.08);
        this.redrawBetScreen();
      },
    });

    // Physical HIT / STAND / DOUBLE buttons on front rail
    this.btnHit = this.addPanelButton(
      'HIT', () => i18n.pick('Hit (Draw Card)', '要牌'), 'HIT', '要牌',
      -0.27, 0, 0.24, 0.11, 0x16a34a, this.model.actionRail, () => this.sendSyncedAction('HIT'), false
    );
    this.btnStand = this.addPanelButton(
      'STAND', () => i18n.pick('Stand (Hold)', '停牌'), 'STAND', '停牌',
      0.0, 0, 0.24, 0.11, 0xd97706, this.model.actionRail, () => this.sendSyncedAction('STAND'), false
    );
    this.btnDouble = this.addPanelButton(
      'DOUBLE', () => i18n.pick('Double Down', '加倍'), 'DBL ×2', '加倍',
      0.27, 0, 0.24, 0.11, 0x2563eb, this.model.actionRail, () => this.sendSyncedAction('DOUBLE'), false
    );

    this.syncFeltChipStack();
    this.refreshScorePlaques();
    this.redrawBetScreen();
    i18n.registerCanvasSign(() => this.refreshScorePlaques());
  }

  drawCard() {
    if (this.shoe.length < 24) this.shoe = createShuffledShoe(this.rng, 6);
    return this.shoe.pop();
  }

  syncFeltChipStack() {
    for (const ch of this.feltChips) this.model.chipLayer.remove(ch);
    this.feltChips = [];
    const count = Math.min(8, Math.max(1, Math.round(this.betAmount / Math.max(15, this.betStep))));
    for (let i = 0; i < count; i++) {
      const ch = new THREE.Mesh(this.chipGeo, this.chipMat);
      ch.position.set(
        this.model.betCirclePos.x,
        this.model.betCirclePos.y + i * 0.0085,
        this.model.betCirclePos.z
      );
      this.model.chipLayer.add(ch);
      this.feltChips.push(ch);
    }
  }

  refreshScorePlaques() {
    if (!this.hand) {
      this.model.dealerPlaque.setText(i18n.pick('DEALER', '庄家'), '—', '#94a3b8');
      this.model.playerPlaque.setText(i18n.pick('PLAYER', '玩家'), '—', '#94a3b8');
      return;
    }
    const pEval = evaluateBlackjackHand(this.hand.playerCards);
    const visibleDealer = this.hand.holeRevealed ? this.hand.dealerCards : this.hand.dealerCards.slice(0, 1);
    const dEval = evaluateBlackjackHand(visibleDealer);
    const dVal = this.hand.holeRevealed ? String(dEval.total) : `${dEval.total} + ?`;
    this.model.dealerPlaque.setText(i18n.pick('DEALER', '庄家'), dVal, '#f87171');
    this.model.playerPlaque.setText(i18n.pick('PLAYER', '玩家'), String(pEval.total), pEval.isBust ? '#ef4444' : '#4ade80');
  }

  spawnAnimatedCard(cardData, targetPos, faceDown = false) {
    const mesh = this.model.createCardMesh(cardData.rank, cardData.suit);
    mesh.position.copy(this.model.shoePos);
    mesh.rotation.set(0, 0, Math.PI); // starts face-down leaving shoe
    this.model.cardLayer.add(mesh);
    const anim = {
      mesh,
      cardData,
      startPos: this.model.shoePos.clone(),
      targetPos: targetPos.clone(),
      t: 0,
      dur: 0.36,
      faceDown,
      flippingReveal: false,
      flipT: 0,
    };
    this.hand.cardAnims.push(anim);
    this.playMachineTone(680, 0.045, 'triangle', 0.08, 420);
    return anim;
  }

  playerCardPos(idx) {
    return new THREE.Vector3(-0.16 + idx * 0.13, 0.906 + idx * 0.002, 0.30);
  }

  dealerCardPos(idx) {
    return new THREE.Vector3(-0.16 + idx * 0.13, 0.906 + idx * 0.002, -0.14);
  }

  startPhysicalRound(wager, isAllIn) {
    this.clearTableCards();
    this.syncFeltChipStack();

    const p1 = this.drawCard();
    const d1 = this.drawCard();
    const p2 = this.drawCard();
    const d2 = this.drawCard();

    this.hand = {
      phase: 'DEALING', // DEALING | PLAYER_TURN | DEALER_REVEAL | DEALER_DRAW | SWEEP
      t: 0,
      dealStep: 0,
      dealQueue: [
        { who: 'player', card: p1, faceDown: false },
        { who: 'dealer', card: d1, faceDown: false },
        { who: 'player', card: p2, faceDown: false },
        { who: 'dealer', card: d2, faceDown: true },
      ],
      playerCards: [],
      dealerCards: [],
      cardAnims: [],
      holeCardAnim: null,
      holeRevealed: false,
      wager,
      isAllIn,
      doubled: false,
      outcome: null,
    };

    this.lastResultText = i18n.pick('DEALING CARDS...', '正在发牌...');
    this.refreshScorePlaques();
    this.redrawBetScreen();
  }

  clearTableCards() {
    while (this.model.cardLayer.children.length > 0) {
      this.model.cardLayer.remove(this.model.cardLayer.children[0]);
    }
  }

  onPlayerHit() {
    if (!this.hand || this.hand.phase !== 'PLAYER_TURN') {
      this.sound?.playError?.();
      return;
    }
    const c = this.drawCard();
    const idx = this.hand.playerCards.length;
    this.hand.playerCards.push(c);
    this.spawnAnimatedCard(c, this.playerCardPos(idx), false);
    this.refreshScorePlaques();

    const ev = evaluateBlackjackHand(this.hand.playerCards);
    if (ev.isBust) {
      this.lastResultText = i18n.pick(`BUST (${ev.total})`, `爆牌 (${ev.total})`);
      this.startDealerReveal();
    } else if (ev.total === 21) {
      this.startDealerReveal();
    }
    this.redrawBetScreen();
  }

  onPlayerStand() {
    if (!this.hand || this.hand.phase !== 'PLAYER_TURN') {
      this.sound?.playError?.();
      return;
    }
    this.startDealerReveal();
  }

  onPlayerDouble() {
    if (!this.hand || this.hand.phase !== 'PLAYER_TURN' || this.hand.playerCards.length !== 2 || this.hand.doubled) {
      this.sound?.playError?.();
      return;
    }
    if (this.state.data.balance < this.hand.wager) {
      this.showLimitWarning(i18n.pick('Insufficient funds to Double', '余额不足，无法加倍'));
      return;
    }
    this.hand.wager *= 2;
    this.hand.doubled = true;
    this.betAmount = this.hand.wager;
    this.syncFeltChipStack();

    const c = this.drawCard();
    const idx = this.hand.playerCards.length;
    this.hand.playerCards.push(c);
    this.spawnAnimatedCard(c, this.playerCardPos(idx), false);
    this.refreshScorePlaques();
    this.startDealerReveal();
    this.redrawBetScreen();
  }

  applySyncedAction(action) {
    if (action === 'HIT') this.onPlayerHit();
    else if (action === 'STAND') this.onPlayerStand();
    else if (action === 'DOUBLE') this.onPlayerDouble();
  }

  startDealerReveal() {
    if (!this.hand) return;
    this.hand.phase = 'DEALER_REVEAL';
    this.hand.t = 0;
    this.hand.holeRevealed = true;
    if (this.hand.holeCardAnim) {
      this.hand.holeCardAnim.flippingReveal = true;
      this.hand.holeCardAnim.flipT = 0;
    }
    this.playMachineTone(780, 0.06, 'sine', 0.09, 920);
    this.refreshScorePlaques();
    this.redrawBetScreen();
  }

  getExtraScreenLine() {
    if (this.hand?.phase === 'PLAYER_TURN') {
      return i18n.pick('HIT · STAND · DOUBLE', '选择：要牌 · 停牌 · 加倍');
    }
    if (this.lastResultText) return this.lastResultText;
    return i18n.pick('CLICK BET CIRCLE OR DEAL', '点击下注区或按发牌');
  }

  updatePhysicalRound(dt) {
    // Highlight HIT/STAND/DOUBLE only during PLAYER_TURN
    const inTurn = this.hand?.phase === 'PLAYER_TURN';
    this.btnHit.selected = inTurn;
    this.btnStand.selected = inTurn;
    this.btnDouble.selected = inTurn && this.hand.playerCards.length === 2 && !this.hand.doubled;

    if (!this.hand) {
      this.model.dealer.dealArmPivot.rotation.x += (0 - this.model.dealer.dealArmPivot.rotation.x) * Math.min(1, dt * 6);
      return;
    }

    const h = this.hand;
    h.t += dt;

    // Animate all flying & flipping 3D cards
    for (const a of h.cardAnims) {
      if (a.t < a.dur) {
        a.t = Math.min(a.dur, a.t + dt);
        const u = a.t / a.dur;
        const ease = 1 - Math.pow(1 - u, 3);
        a.mesh.position.lerpVectors(a.startPos, a.targetPos, ease);
        a.mesh.position.y += Math.sin(u * Math.PI) * 0.14;
        a.mesh.rotation.z = a.faceDown ? Math.PI : Math.PI * (1 - ease);
      } else if (a.flippingReveal) {
        a.flipT = Math.min(1, a.flipT + dt * 3.2);
        a.mesh.position.y = a.targetPos.y + Math.sin(a.flipT * Math.PI) * 0.09;
        a.mesh.rotation.z = Math.PI * (1 - a.flipT);
        if (a.flipT >= 1) {
          a.flippingReveal = false;
          a.faceDown = false;
          a.mesh.position.y = a.targetPos.y;
          a.mesh.rotation.z = 0;
        }
      }
    }

    // Dealer arm dealing gesture
    const dealingNow = h.phase === 'DEALING' || h.phase === 'DEALER_DRAW';
    this.model.dealer.dealArmPivot.rotation.x = dealingNow ? -0.45 + Math.sin(h.t * 10) * 0.22 : 0;

    if (h.phase === 'DEALING') {
      const nextStep = Math.floor(h.t / 0.38);
      while (h.dealStep <= nextStep && h.dealStep < h.dealQueue.length) {
        const item = h.dealQueue[h.dealStep++];
        if (item.who === 'player') {
          const idx = h.playerCards.length;
          h.playerCards.push(item.card);
          this.spawnAnimatedCard(item.card, this.playerCardPos(idx), false);
        } else {
          const idx = h.dealerCards.length;
          h.dealerCards.push(item.card);
          const anim = this.spawnAnimatedCard(item.card, this.dealerCardPos(idx), item.faceDown);
          if (item.faceDown) h.holeCardAnim = anim;
        }
        this.refreshScorePlaques();
      }
      if (h.dealStep >= h.dealQueue.length && h.t >= h.dealQueue.length * 0.38 + 0.35) {
        const pEval = evaluateBlackjackHand(h.playerCards);
        if (pEval.isBlackjack) {
          this.lastResultText = i18n.pick('BLACKJACK! 3:2', '黑杰克！3赔2');
          this.startDealerReveal();
        } else {
          h.phase = 'PLAYER_TURN';
          this.lastResultText = '';
          this.redrawBetScreen();
        }
      }
      return;
    }

    if (h.phase === 'DEALER_REVEAL') {
      if (h.t >= 0.55) {
        const pEval = evaluateBlackjackHand(h.playerCards);
        if (pEval.isBust || pEval.isBlackjack) {
          h.outcome = settleBlackjackOutcome(h.playerCards, h.dealerCards, h.wager);
          h.phase = 'SWEEP';
          h.t = 0;
        } else {
          h.phase = 'DEALER_DRAW';
          h.t = 0;
        }
      }
      return;
    }

    if (h.phase === 'DEALER_DRAW') {
      if (h.t >= 0.48) {
        const dEval = evaluateBlackjackHand(h.dealerCards);
        if (dEval.total < 17) {
          h.t = 0;
          const c = this.drawCard();
          const idx = h.dealerCards.length;
          h.dealerCards.push(c);
          this.spawnAnimatedCard(c, this.dealerCardPos(idx), false);
          this.refreshScorePlaques();
        } else {
          h.outcome = settleBlackjackOutcome(h.playerCards, h.dealerCards, h.wager);
          h.phase = 'SWEEP';
          h.t = 0;
        }
      }
      return;
    }

    if (h.phase === 'SWEEP') {
      if (h.t > 0.75) {
        for (const a of h.cardAnims) {
          a.mesh.position.lerp(this.model.discardPos, dt * 6.5);
        }
      }
      if (h.t >= 1.35) {
        const out = h.outcome;
        const wager = h.wager;
        const isAllIn = h.isAllIn;
        this.lastResultText = i18n.pick(
          `YOU ${out.playerTotal} vs DEALER ${out.dealerTotal}`,
          `玩家 ${out.playerTotal} 点 · 庄家 ${out.dealerTotal} 点`
        );
        this.clearTableCards();
        this.hand = null;
        this.refreshScorePlaques();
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
}
