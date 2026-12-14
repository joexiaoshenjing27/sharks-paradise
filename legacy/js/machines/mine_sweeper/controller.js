import { i18n } from '../../i18n.js';
import { MachineBase } from '../machine_base.js';
import {
  MS_TOTAL_TILES,
  calcMinesMultiplier,
  generateMinesBoard,
} from './logic.js';
import { buildMineSweeperModel } from './model.js';

export class MineSweeperController extends MachineBase {
  constructor(opts) {
    super({
      ...opts,
      gameId: 'mine_sweeper',
      accentHex: 0x10b981,
      actionLabelEn: 'START',
      actionLabelZh: '开始',
      customBody: true,
      betPanelOffset: { x: 1.48, z: 0.56, rotY: -0.36 },
      marqueeY: 2.38,
      marqueeZ: -0.62,
    });

    this.model = buildMineSweeperModel();
    this.mechanismMount.add(this.model.group);

    this.mineCount = 5;
    this.runState = null; // { board, gems, mult, wager, isAllIn, ending, endT, won }
    this.lastResultText = '';

    // Register 3 physical mine-count buttons
    for (const mb of this.model.mineButtons) {
      this.registerControlMesh(mb.mesh, {
        label: () => i18n.pick(`Set ${mb.count} Mines`, `设置 ${mb.count} 颗地雷`),
        onInteract: () => {
          if (this.roundActive) return;
          this.mineCount = mb.count;
          mb.mesh.position.y = mb.baseY - 0.007;
          this.playMachineTone(740, 0.04, 'triangle', 0.09);
          this.resetBoardVisuals();
          this.syncControlsVisual();
          this.refreshHud();
          this.sendChoiceUpdate();
        },
      });
    }

    // Register physical CASH OUT button
    this.registerControlMesh(this.model.cashoutButton.mesh, {
      label: () => i18n.pick('Cash Out Gems', '兑现当前宝石奖励'),
      onInteract: () => this.sendSyncedAction('CASH_OUT'),
    });

    // Register 25 physical pressure-plate tiles
    for (const tile of this.model.tiles) {
      this.registerControlMesh(tile.plate, {
        label: () => i18n.pick(`Uncover Tile ${tile.index + 1}`, `翻开第 ${tile.index + 1} 格`),
        onInteract: () => this.sendSyncedAction('PICK', { idx: tile.index }),
      });
    }

    this.resetBoardVisuals();
    this.syncControlsVisual();
    this.refreshHud();
    i18n.registerCanvasSign(() => {
      const canCo = Boolean(this.runState && !this.runState.ending && this.runState.gems > 0);
      this.model.refreshBilingualTextures(this.mineCount, canCo);
      this.refreshHud();
    });
    this.redrawBetScreen();
  }

  onMidRoundAction() {
    if (this.runState && !this.runState.ending && this.runState.gems > 0) {
      this.sendSyncedAction('CASH_OUT');
      return true;
    }
    return false;
  }

  resetBoardVisuals() {
    for (const t of this.model.tiles) {
      t.revealed = false;
      t.openAnim = 0;
      t.plate.position.y = 0.015;
      t.plate.scale.set(1, 1, 1);
      t.plateMat.color.setHex(0x334155);
      t.plateMat.emissive.setHex(0x0f172a);
      t.plateMat.emissiveIntensity = 0.15;
      t.gem.visible = false;
      t.mine.visible = false;
    }
  }

  syncControlsVisual() {
    const canCo = Boolean(this.runState && !this.runState.ending && this.runState.gems > 0);
    for (const mb of this.model.mineButtons) {
      const sel = mb.count === this.mineCount;
      mb.mat.map = sel ? mb.onTex : mb.offTex;
      mb.mat.emissiveIntensity = sel ? 0.55 : 0.06;
      mb.mat.needsUpdate = true;
    }
    const co = this.model.cashoutButton;
    co.mat.map = canCo ? co.onTex : co.offTex;
    co.mat.emissiveIntensity = canCo ? 0.65 : 0.06;
    co.mat.needsUpdate = true;
  }

  refreshHud() {
    const s = this.runState;
    const mCount = s ? s.board.mineCount : this.mineCount;
    const gems = s ? s.gems : 0;
    const mult = s ? s.mult : 0;
    const maxSafe = MS_TOTAL_TILES - mCount;
    const nextMult = gems < maxSafe ? calcMinesMultiplier(gems + 1, mCount) : mult;
    this.model.hudBoard.redraw({
      mineCount: mCount,
      gems,
      mult,
      nextMult,
      status: this.lastResultText || i18n.pick('SELECT MINES & PRESS START', '选择雷数后按开始'),
    });
  }

  getBetChoice() { return { mineCount: this.mineCount }; }
  applyBetChoice(choice) {
    if (choice?.mineCount) {
      this.mineCount = choice.mineCount;
      this.resetBoardVisuals();
      this.syncControlsVisual();
      this.refreshHud();
    }
  }
  resetSavedChoice() {
    this.mineCount = 5;
    this.resetBoardVisuals();
    this.syncControlsVisual();
    this.lastResultText = '';
    this.refreshHud();
  }
  applySyncedAction(action, data) {
    if (action === 'PICK' && data) this.handleTileClick(data.idx);
    else if (action === 'CASH_OUT') this.triggerCashOut();
  }

  startPhysicalRound(wager, isAllIn) {
    this.resetBoardVisuals();
    const board = generateMinesBoard(this.rng, this.mineCount);
    this.runState = {
      board,
      gems: 0,
      mult: 0,
      wager,
      isAllIn,
      ending: false,
      endT: 0,
      won: false,
    };
    this.lastResultText = i18n.pick('TAP TILES TO FIND GEMS', '点击格板寻找翡翠宝石');
    this.syncControlsVisual();
    this.refreshHud();
    this.redrawBetScreen();
  }

  revealAllMines() {
    if (!this.runState) return;
    const cells = this.runState.board.cells;
    for (let i = 0; i < MS_TOTAL_TILES; i++) {
      const t = this.model.tiles[i];
      if (!t.revealed && cells[i] === 'mine') {
        t.revealed = true;
        t.mine.visible = true;
        t.plateMat.color.setHex(0x7f1d1d);
        t.plateMat.emissive.setHex(0xdc2626);
        t.plateMat.emissiveIntensity = 0.55;
      }
    }
  }

  handleTileClick(idx) {
    if (!this.runState || this.runState.ending) {
      this.sound?.playError?.();
      return;
    }
    const tile = this.model.tiles[idx];
    if (!tile || tile.revealed) {
      this.sound?.playError?.();
      return;
    }

    const s = this.runState;
    tile.revealed = true;
    const cell = s.board.cells[idx];
    if (cell === 'gem') {
      tile.gem.visible = true;
      tile.plateMat.color.setHex(0x065f46);
      tile.plateMat.emissive.setHex(0x10b981);
      tile.plateMat.emissiveIntensity = 0.45;
      s.gems++;
      s.mult = calcMinesMultiplier(s.gems, s.board.mineCount);
      this.playMachineTone(600 + s.gems * 55, 0.075, 'triangle', 0.11, 900 + s.gems * 55);

      const maxSafe = MS_TOTAL_TILES - s.board.mineCount;
      if (s.gems >= maxSafe) {
        s.ending = true;
        s.endT = 0;
        s.won = true;
        this.lastResultText = i18n.pick(`BOARD CLEARED! ${s.mult.toFixed(2)}×`, `全清通关！${s.mult.toFixed(2)}×`);
        this.revealAllMines();
      } else {
        this.lastResultText = i18n.pick(
          `GEM! ${s.mult.toFixed(2)}× — PICK MORE OR CASH OUT`,
          `找到宝石！${s.mult.toFixed(2)}× — 继续或兑现`
        );
      }
    } else {
      tile.mine.visible = true;
      tile.plateMat.color.setHex(0x991b1b);
      tile.plateMat.emissive.setHex(0xef4444);
      tile.plateMat.emissiveIntensity = 0.9;
      s.ending = true;
      s.endT = 0;
      s.won = false;
      s.mult = 0;
      this.playMachineTone(165, 0.28, 'sawtooth', 0.16, 85);
      this.lastResultText = i18n.pick('BOOM! HIT A MINE', '轰！踩到地雷了');
      this.revealAllMines();
    }

    this.syncControlsVisual();
    this.refreshHud();
    this.redrawBetScreen();
  }

  triggerCashOut() {
    if (!this.runState || this.runState.ending || this.runState.gems <= 0) {
      this.sound?.playError?.();
      return;
    }
    const s = this.runState;
    s.ending = true;
    s.endT = 0;
    s.won = true;
    this.model.cashoutButton.mesh.position.y = this.model.cashoutButton.baseY - 0.007;
    this.playMachineTone(940, 0.12, 'triangle', 0.14, 1320);
    this.lastResultText = i18n.pick(`CASHED OUT ${s.mult.toFixed(2)}×!`, `成功兑现 ${s.mult.toFixed(2)}×！`);
    this.revealAllMines();
    this.syncControlsVisual();
    this.refreshHud();
    this.redrawBetScreen();
  }

  getExtraScreenLine() {
    if (this.lastResultText) return this.lastResultText;
    return i18n.pick(`5×5 MINES (${this.mineCount} MINES)`, `5×5 扫雷 (${this.mineCount} 颗雷)`);
  }

  updatePhysicalRound(dt) {
    // Spring buttons back
    for (const mb of this.model.mineButtons) {
      mb.mesh.position.y += (mb.baseY - mb.mesh.position.y) * Math.min(1, dt * 18);
    }
    const co = this.model.cashoutButton;
    co.mesh.position.y += (co.baseY - co.mesh.position.y) * Math.min(1, dt * 18);

    const tNow = performance.now() * 0.0035;
    for (const t of this.model.tiles) {
      const target = t.revealed ? 1 : 0;
      t.openAnim += (target - t.openAnim) * Math.min(1, dt * 12);
      t.plate.position.y = 0.015 - t.openAnim * 0.012;
      if (t.gem.visible) {
        t.gem.rotation.y = tNow * 1.4;
        t.gem.position.y = 0.045 + Math.sin(tNow * 2 + t.index) * 0.008;
      }
      if (t.mine.visible) {
        t.mine.rotation.y = -tNow;
        t.mine.rotation.x = tNow * 0.7;
      }
    }

    if (!this.runState) return;
    const s = this.runState;
    if (s.ending) {
      s.endT += dt;
      if (s.endT >= 1.15) {
        const payout = s.won ? Math.round(s.wager * s.mult) : 0;
        const wager = s.wager;
        const isAllIn = s.isAllIn;
        const won = s.won;
        const mult = s.mult;
        this.runState = null;
        this.syncControlsVisual();
        this.enterResolvingPhase({
          bet: wager,
          payout,
          won,
          isAllIn,
          mult,
        });
      }
    }
  }
}
