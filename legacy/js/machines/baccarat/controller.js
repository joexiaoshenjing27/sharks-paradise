import * as THREE from 'three';
import { i18n } from '../../i18n.js';
import { MATS, createChipTexture } from '../../materials.js';
import { MachineBase } from '../machine_base.js';
import {
  BAC_SPOTS,
  createBaccaratShoe,
  baccaratHandTotal,
  dealBaccaratHand,
} from './logic.js';
import { buildBaccaratModel } from './model.js';

export class BaccaratController extends MachineBase {
  constructor(opts) {
    super({
      ...opts,
      gameId: 'baccarat',
      accentHex: 0xc084fc,
      actionLabelEn: 'DEAL',
      actionLabelZh: '发牌',
      customBody: true,
      betPanelOffset: { x: 1.54, z: 0.60, rotY: -0.36 },
      marqueeY: 2.26,
      marqueeZ: -0.78,
    });

    this.model = buildBaccaratModel();
    this.mechanismMount.add(this.model.group);

    this.shoe = createBaccaratShoe(this.rng, 8);
    this.selectedSpotId = 'player';
    this.roadHistory = [];
    this.handAnim = null;
    this.feltChips = [];
    this.lastResultText = '';

    this.chipGeo = new THREE.CylinderGeometry(0.026, 0.026, 0.008, 18);
    this.chipMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
      map: createChipTexture('#9333ea', '#facc15'),
      roughness: 0.45,
    }), false);

    for (const spot of this.model.betSpots) {
      this.registerControlMesh(spot.mesh, {
        label: () => i18n.pick(`Select ${spot.en}`, `选择押注 ${spot.zh}`),
        onInteract: () => {
          if (this.roundActive) return;
          this.selectedSpotId = spot.id;
          this.syncSpotChips();
          this.playMachineTone(860, 0.035, 'triangle', 0.09);
          this.sendChoiceUpdate();
        },
      });
    }

    this.syncSpotChips();
    this.refreshPlaques();
    this.model.beadRoad.redraw(this.roadHistory);
    i18n.registerCanvasSign(() => {
      this.refreshPlaques();
      this.model.beadRoad.redraw(this.roadHistory);
    });
    this.redrawBetScreen();
  }

  syncSpotChips(amtOverride = null) {
    for (const ch of this.feltChips) this.model.chipLayer.remove(ch);
    this.feltChips = [];
    const active = this.model.betSpots.find((s) => s.id === this.selectedSpotId);
    for (const s of this.model.betSpots) {
      const sel = s.id === this.selectedSpotId;
      s.mat.emissive.setHex(sel ? 0xfacc15 : 0x000000);
      s.mat.emissiveIntensity = sel ? 0.35 : 0;
    }
    if (active) {
      const amt = amtOverride !== null ? amtOverride : (this.roundActive ? this.betAmount : this.savedBet);
      const count = Math.min(8, Math.max(1, Math.round(amt / Math.max(15, this.betStep))));
      for (let i = 0; i < count; i++) {
        const ch = new THREE.Mesh(this.chipGeo, this.chipMat);
        ch.position.set(active.x, 0.911 + i * 0.0085, active.z);
        this.model.chipLayer.add(ch);
        this.feltChips.push(ch);
      }
    }
  }

  refreshPlaques(pCards = [], bCards = []) {
    const pTxt = pCards.length ? String(baccaratHandTotal(pCards)) : '—';
    const bTxt = bCards.length ? String(baccaratHandTotal(bCards)) : '—';
    this.model.playerPlaque.setText(i18n.pick('PLAYER', '闲家'), pTxt, '#60a5fa');
    this.model.bankerPlaque.setText(i18n.pick('BANKER', '庄家'), bTxt, '#f87171');
  }

  clearCards() {
    while (this.model.cardLayer.children.length > 0) {
      this.model.cardLayer.remove(this.model.cardLayer.children[0]);
    }
  }

  hasChoiceSelected() {
    return !!this.selectedSpotId;
  }

  getBetChoice() {
    return { spotId: this.selectedSpotId };
  }

  applyBetChoice(choice) {
    if (choice?.spotId) {
      this.selectedSpotId = choice.spotId;
      this.syncSpotChips();
    }
  }

  resetSavedChoice() {
    this.selectedSpotId = 'player';
    this.syncSpotChips();
    this.lastResultText = '';
  }

  onSavedBetChanged(newBet) {
    if (!this.roundActive) this.syncSpotChips(newBet);
  }

  startPhysicalRound(wager, isAllIn) {
    this.clearCards();
    // Derive round shoe deterministically from roundSeed so Host & all Guests deal identical cards
    this.shoe = createBaccaratShoe(this.rng, 8);
    this.syncSpotChips();
    const outcome = dealBaccaratHand(this.shoe, this.selectedSpotId, wager, this.rng);
    this.handAnim = {
      t: 0,
      step: 0,
      shownP: [],
      shownB: [],
      anims: [],
      outcome,
      wager,
      isAllIn,
      sweeping: false,
      sweepT: 0,
    };
    this.lastResultText = i18n.pick('DEALING BACCARAT...', '正在发牌...');
    this.refreshPlaques([], []);
    this.redrawBetScreen();
  }

  getExtraScreenLine() {
    if (this.lastResultText) return this.lastResultText;
    const sp = BAC_SPOTS.find((s) => s.id === this.selectedSpotId);
    return i18n.pick(`BET: ${sp?.en || 'PLAYER'}`, `押注：${sp?.zh || '闲家'}`);
  }

  updatePhysicalRound(dt) {
    if (!this.handAnim) {
      this.model.dealer.dealArm.rotation.x += (0 - this.model.dealer.dealArm.rotation.x) * Math.min(1, dt * 6);
      return;
    }

    const h = this.handAnim;
    h.t += dt;
    this.model.dealer.dealArm.rotation.x = !h.sweeping ? -0.45 + Math.sin(h.t * 10) * 0.22 : 0;

    // Deal cards sequentially from shoe (0.44 s apart)
    const targetStep = Math.floor(h.t / 0.44) + 1;
    while (h.step < targetStep && h.step < h.outcome.dealOrder.length) {
      const item = h.outcome.dealOrder[h.step++];
      const mesh = this.model.createCardMesh(item.card.rank, item.card.suit);
      mesh.position.copy(this.model.shoePos);
      mesh.rotation.z = Math.PI;
      this.model.cardLayer.add(mesh);

      let targetPos;
      if (item.who === 'player') {
        const idx = h.shownP.length;
        h.shownP.push(item.card);
        targetPos = new THREE.Vector3(-0.52 + idx * 0.145, 0.906 + idx * 0.002, 0.0);
      } else {
        const idx = h.shownB.length;
        h.shownB.push(item.card);
        targetPos = new THREE.Vector3(0.20 + idx * 0.145, 0.906 + idx * 0.002, 0.0);
      }
      h.anims.push({ mesh, start: this.model.shoePos.clone(), target: targetPos, t: 0, dur: 0.38 });
      this.playMachineTone(680 + h.step * 45, 0.045, 'triangle', 0.09, 440);
      this.refreshPlaques(h.shownP, h.shownB);
    }

    for (const a of h.anims) {
      if (a.t < a.dur) {
        a.t = Math.min(a.dur, a.t + dt);
        const u = a.t / a.dur;
        const ease = 1 - Math.pow(1 - u, 3);
        a.mesh.position.lerpVectors(a.start, a.target, ease);
        a.mesh.position.y += Math.sin(u * Math.PI) * 0.14;
        a.mesh.rotation.z = Math.PI * (1 - ease);
      }
    }

    const dealDoneT = h.outcome.dealOrder.length * 0.44 + 0.65;
    if (!h.sweeping && h.t >= dealDoneT) {
      h.sweeping = true;
      h.sweepT = 0;
      const out = h.outcome;
      this.roadHistory.push(out.winner);
      this.model.beadRoad.redraw(this.roadHistory);
      const wLabel = out.winner === 'player'
        ? i18n.pick('PLAYER WINS', '闲赢')
        : (out.winner === 'banker' ? i18n.pick('BANKER WINS', '庄赢') : i18n.pick('TIE', '和局'));
      this.lastResultText = `${wLabel} (${out.playerTotal} : ${out.bankerTotal})`;
      this.redrawBetScreen();
    }

    if (h.sweeping) {
      h.sweepT += dt;
      if (h.sweepT > 0.45) {
        for (const a of h.anims) a.mesh.position.lerp(this.model.discardPos, dt * 6.5);
      }
      if (h.sweepT >= 1.0) {
        const out = h.outcome;
        const wager = h.wager;
        const isAllIn = h.isAllIn;
        this.clearCards();
        this.handAnim = null;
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
