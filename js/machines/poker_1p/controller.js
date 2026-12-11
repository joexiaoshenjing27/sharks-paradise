import * as THREE from 'three';
import { i18n } from '../../i18n.js';
import { MachineBase } from '../machine_base.js';
import {
  evaluatePokerHand,
  dealPokerInitial,
  resolvePokerDraw,
} from './logic.js';
import { buildPoker1PModel } from './model.js';

export class Poker1PController extends MachineBase {
  constructor(opts) {
    super({
      ...opts,
      gameId: 'poker_1p',
      accentHex: 0x3b82f6,
      actionLabelEn: 'DEAL',
      actionLabelZh: '发牌',
      customBody: true,
      betPanelOffset: { x: 1.52, z: 0.58, rotY: -0.36 },
      marqueeY: 2.36,
      marqueeZ: -0.76,
    });

    this.model = buildPoker1PModel();
    this.mechanismMount.add(this.model.group);

    this.held = [false, false, false, false, false];
    this.handState = null; // { phase: 'dealing'|'holding'|'drawing'|'finishing', ... }
    this.cardMeshes = [null, null, null, null, null];
    this.lastResultText = '';

    // Register 5 physical HOLD buttons
    for (const hb of this.model.holdButtons) {
      this.registerControlMesh(hb.mesh, {
        label: () => i18n.pick(
          this.held[hb.index] ? `Unhold Card ${hb.index + 1}` : `Hold Card ${hb.index + 1}`,
          this.held[hb.index] ? `取消保留第 ${hb.index + 1} 张` : `保留第 ${hb.index + 1} 张`
        ),
        onInteract: () => this.sendSyncedAction('HOLD', { index: hb.index }),
      });
    }

    // Register front table physical DRAW button
    this.registerControlMesh(this.model.drawButton.mesh, {
      label: () => i18n.pick('Draw Replacement Cards', '换牌结算'),
      onInteract: () => this.sendSyncedAction('DRAW'),
    });

    this.syncHoldVisuals();
    this.model.payBoard.redraw(null, i18n.pick('PLACE BET & PRESS DEAL', '下注后按发牌开始'));

    i18n.registerCanvasSign(() => {
      const drawReady = this.handState?.phase === 'holding';
      this.model.refreshBilingualTextures(this.held, drawReady);
      this.refreshPaytable();
    });
    this.redrawBetScreen();
  }

  // Allow pressing the main bet panel button during 'holding' to trigger DRAW
  onMidRoundAction() {
    if (this.handState?.phase === 'holding') {
      this.sendSyncedAction('DRAW');
      return true;
    }
    return false;
  }

  toggleHold(index) {
    if (!this.handState || this.handState.phase !== 'holding') {
      this.sound?.playError?.();
      return;
    }
    this.held[index] = !this.held[index];
    this.playMachineTone(this.held[index] ? 880 : 540, 0.04, 'triangle', 0.09);
    // Physical button press-in dip
    const hb = this.model.holdButtons[index];
    if (hb) hb.mesh.position.y = hb.baseY - 0.007;
    this.syncHoldVisuals();
    this.redrawBetScreen();
  }

  syncHoldVisuals() {
    const drawReady = this.handState?.phase === 'holding';
    for (let i = 0; i < 5; i++) {
      const active = this.held[i];
      const hb = this.model.holdButtons[i];
      const lamp = this.model.holdLamps[i];
      hb.mat.map = active ? hb.onTex : hb.offTex;
      hb.mat.emissive.setHex(active ? 0xf59e0b : 0x1e3a8a);
      hb.mat.emissiveIntensity = active ? 0.55 : (drawReady ? 0.25 : 0.08);
      hb.mat.needsUpdate = true;

      lamp.mat.color.setHex(active ? 0xfef08a : 0x334155);
      lamp.mat.emissiveIntensity = active ? 1.2 : 0.0;
    }

    const db = this.model.drawButton;
    db.mat.map = drawReady ? db.onTex : db.offTex;
    db.mat.emissiveIntensity = drawReady ? 0.55 : 0.08;
    db.mat.needsUpdate = true;
  }

  refreshPaytable() {
    if (!this.handState) {
      this.model.payBoard.redraw(null, i18n.pick('PLACE BET & PRESS DEAL', '下注后按发牌开始'));
      return;
    }
    if (this.handState.phase === 'holding') {
      const ev = evaluatePokerHand(this.handState.initialCards);
      const hi = ev.mult > 0 ? ev.id : null;
      const note = ev.mult > 0
        ? i18n.pick(`CURRENT: ${ev.en} (${ev.mult}×) — HOLD & DRAW`, `当前牌型：${ev.zh} (${ev.mult}×) — 选保留后换牌`)
        : i18n.pick('SELECT CARDS TO HOLD, THEN PRESS DRAW', '选择要保留的牌，然后按换牌');
      this.model.payBoard.redraw(hi, note);
    } else if (this.handState.finalOutcome) {
      const ev = this.handState.finalOutcome.evalResult;
      const hi = ev.mult > 0 ? ev.id : null;
      const note = ev.mult > 0
        ? i18n.pick(`WIN: ${ev.en} (${ev.mult}×)!`, `中奖：${ev.zh} (${ev.mult}×)！`)
        : i18n.pick('NO WINNING HAND', '未中奖牌型');
      this.model.payBoard.redraw(hi, note);
    }
  }

  clearCards() {
    for (let i = 0; i < 5; i++) {
      if (this.cardMeshes[i]) {
        const cm = this.cardMeshes[i];
        this.interact?.unregister(cm);
        this.registeredMeshes = this.registeredMeshes.filter((x) => x !== cm);
        this.model.cardLayer.remove(cm);
        this.cardMeshes[i] = null;
      }
    }
    while (this.model.cardLayer.children.length > 0) {
      const ch = this.model.cardLayer.children[0];
      this.interact?.unregister(ch);
      this.registeredMeshes = this.registeredMeshes.filter((x) => x !== ch);
      this.model.cardLayer.remove(ch);
    }
  }

  applySyncedAction(action, data) {
    if (action === 'HOLD' && data) this.toggleHold(data.index);
    else if (action === 'DRAW') this.triggerDraw();
  }

  startPhysicalRound(wager, isAllIn) {
    this.clearCards();
    this.held = [false, false, false, false, false];
    const deal = dealPokerInitial(this.rng);
    this.handState = {
      phase: 'dealing',
      t: 0,
      dealtCount: 0,
      initialCards: deal.initialCards,
      replacementCards: deal.replacementCards,
      wager,
      isAllIn,
      anims: [],
      discardAnims: [],
      finalOutcome: null,
      finishT: 0,
    };
    this.lastResultText = i18n.pick('DEALING 5 CARDS...', '正在发五张牌...');
    this.syncHoldVisuals();
    this.model.payBoard.redraw(null, i18n.pick('DEALING...', '发牌中...'));
    this.redrawBetScreen();
  }

  triggerDraw() {
    if (!this.handState || this.handState.phase !== 'holding') {
      this.sound?.playError?.();
      return;
    }
    const h = this.handState;
    h.phase = 'drawing';
    h.t = 0;
    h.drawQueue = [];
    h.discardAnims = [];
    this.model.drawButton.mesh.position.y = this.model.drawButton.baseY - 0.007;
    this.playMachineTone(740, 0.05, 'triangle', 0.1);

    const outcome = resolvePokerDraw(h.initialCards, h.replacementCards, this.held, h.wager);
    h.finalOutcome = outcome;

    for (let i = 0; i < 5; i++) {
      if (!this.held[i]) {
        const oldMesh = this.cardMeshes[i];
        if (oldMesh) {
          h.discardAnims.push({
            mesh: oldMesh,
            start: oldMesh.position.clone(),
            target: this.model.discardPos.clone(),
            t: 0,
            dur: 0.34,
          });
          this.cardMeshes[i] = null;
        }
        h.drawQueue.push({ index: i, card: h.replacementCards[i] });
      }
    }
    h.drawnIdx = 0;
    this.lastResultText = i18n.pick('DRAWING...', '换牌中...');
    this.syncHoldVisuals();
    this.redrawBetScreen();
  }

  getExtraScreenLine() {
    if (this.lastResultText) return this.lastResultText;
    return i18n.pick('JACKS OR BETTER (1×–250×)', '杰克或以上 (1×–250×)');
  }

  updatePhysicalRound(dt) {
    // Spring buttons back smoothly
    for (const hb of this.model.holdButtons) {
      hb.mesh.position.y += (hb.baseY - hb.mesh.position.y) * Math.min(1, dt * 20);
    }
    const db = this.model.drawButton;
    db.mesh.position.y += (db.baseY - db.mesh.position.y) * Math.min(1, dt * 20);

    if (!this.handState) return;
    const h = this.handState;
    h.t += dt;

    // Gentle card hover lift when held during 'holding'
    if (h.phase === 'holding') {
      for (let i = 0; i < 5; i++) {
        const m = this.cardMeshes[i];
        if (m) {
          const ty = this.held[i] ? 0.968 : 0.953;
          m.position.y += (ty - m.position.y) * Math.min(1, dt * 14);
        }
      }
    }

    // Animate flying cards
    for (const a of h.anims) {
      if (a.t < a.dur) {
        a.t = Math.min(a.dur, a.t + dt);
        const u = a.t / a.dur;
        const ease = 1 - Math.pow(1 - u, 3);
        a.mesh.position.lerpVectors(a.start, a.target, ease);
        a.mesh.position.y += Math.sin(u * Math.PI) * 0.13;
        a.mesh.rotation.z = Math.PI * (1 - ease);
      }
    }

    // Animate discarded cards
    for (const d of h.discardAnims) {
      if (d.t < d.dur) {
        d.t = Math.min(d.dur, d.t + dt);
        const u = d.t / d.dur;
        d.mesh.position.lerpVectors(d.start, d.target, u);
        d.mesh.position.y += Math.sin(u * Math.PI) * 0.10;
        if (d.t >= d.dur) this.model.cardLayer.remove(d.mesh);
      }
    }

    if (h.phase === 'dealing') {
      const targetCount = Math.floor(h.t / 0.19) + 1;
      while (h.dealtCount < targetCount && h.dealtCount < 5) {
        const idx = h.dealtCount++;
        const card = h.initialCards[idx];
        const mesh = this.model.createCardMesh(card.rank, card.suit);
        mesh.position.copy(this.model.shoePos);
        mesh.rotation.z = Math.PI;
        this.model.cardLayer.add(mesh);
        this.cardMeshes[idx] = mesh;

        // Clicking the card itself also toggles HOLD through Host authority
        this.registerControlMesh(mesh, {
          label: () => i18n.pick(
            this.held[idx] ? `Unhold ${card.rank}${card.suit}` : `Hold ${card.rank}${card.suit}`,
            this.held[idx] ? `取消保留 ${card.rank}${card.suit}` : `保留 ${card.rank}${card.suit}`
          ),
          onInteract: () => this.sendSyncedAction('HOLD', { index: idx }),
        });

        const targetPos = new THREE.Vector3(this.model.slotXs[idx], 0.953, 0.04);
        h.anims.push({ mesh, start: this.model.shoePos.clone(), target: targetPos, t: 0, dur: 0.30 });
        this.playMachineTone(620 + idx * 55, 0.04, 'triangle', 0.085, 420);
      }

      if (h.t >= 5 * 0.19 + 0.35) {
        h.phase = 'holding';
        h.t = 0;
        this.lastResultText = i18n.pick('HOLD CARDS & PRESS DRAW', '选择保留牌后按换牌');
        this.syncHoldVisuals();
        this.refreshPaytable();
        this.redrawBetScreen();
      }
      return;
    }

    if (h.phase === 'drawing') {
      const startDelay = h.discardAnims.length ? 0.28 : 0.05;
      if (h.t >= startDelay) {
        const qTarget = Math.floor((h.t - startDelay) / 0.19) + 1;
        while (h.drawnIdx < qTarget && h.drawnIdx < h.drawQueue.length) {
          const item = h.drawQueue[h.drawnIdx++];
          const mesh = this.model.createCardMesh(item.card.rank, item.card.suit);
          mesh.position.copy(this.model.shoePos);
          mesh.rotation.z = Math.PI;
          this.model.cardLayer.add(mesh);
          this.cardMeshes[item.index] = mesh;
          const targetPos = new THREE.Vector3(this.model.slotXs[item.index], 0.953, 0.04);
          h.anims.push({ mesh, start: this.model.shoePos.clone(), target: targetPos, t: 0, dur: 0.30 });
          this.playMachineTone(700 + h.drawnIdx * 65, 0.045, 'triangle', 0.09, 460);
        }
      }

      const drawDoneT = startDelay + h.drawQueue.length * 0.19 + 0.42;
      if (h.t >= drawDoneT) {
        h.phase = 'finishing';
        h.finishT = 0;
        const ev = h.finalOutcome.evalResult;
        this.lastResultText = ev.mult > 0
          ? i18n.pick(`${ev.en} (${ev.mult}×)`, `${ev.zh} (${ev.mult}×)`)
          : i18n.pick('NO WIN', '未中奖');
        this.refreshPaytable();
        this.redrawBetScreen();
      }
      return;
    }

    if (h.phase === 'finishing') {
      h.finishT += dt;
      if (h.finishT >= 1.15) {
        const out = h.finalOutcome;
        const wager = h.wager;
        const isAllIn = h.isAllIn;
        this.held = [false, false, false, false, false];
        this.handState = null;
        this.syncHoldVisuals();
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
