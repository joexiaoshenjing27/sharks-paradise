import { i18n } from '../../i18n.js';
import { MachineBase } from '../machine_base.js';
import {
  DT_DIFFICULTIES,
  generateDragonTowerGrid,
  stepDragonTower,
} from './logic.js';
import { buildDragonTowerModel } from './model.js';

export class DragonTowerController extends MachineBase {
  constructor(opts) {
    super({
      ...opts,
      gameId: 'dragon_tower',
      accentHex: 0xef4444,
      actionLabelEn: 'START',
      actionLabelZh: '开始',
      customBody: true,
      betPanelOffset: { x: 1.44, z: 0.56, rotY: -0.36 },
      marqueeY: 2.48,
      marqueeZ: -0.58,
    });

    this.model = buildDragonTowerModel();
    this.mechanismMount.add(this.model.group);

    this.difficultyId = 'medium';
    this.runState = null; // { grid, currentRow, clearedRows, currentMult, wager, isAllIn, ending, endT, won }
    this.lastResultText = '';

    // Register 3 physical difficulty buttons
    for (const db of this.model.diffButtons) {
      this.registerControlMesh(db.mesh, {
        label: () => i18n.pick(`Difficulty: ${db.en}`, `难度：${db.zh}`),
        onInteract: () => {
          if (this.roundActive) return;
          this.difficultyId = db.id;
          db.mesh.position.y = db.baseY - 0.007;
          this.playMachineTone(780, 0.04, 'triangle', 0.09);
          this.resetBoardVisuals();
          this.syncControlsVisual();
          this.sendChoiceUpdate();
        },
      });
    }

    // Register physical CASH OUT button
    this.registerControlMesh(this.model.cashoutButton.mesh, {
      label: () => i18n.pick('Cash Out Current Multiplier', '立即兑现当前倍率'),
      onInteract: () => this.sendSyncedAction('CASH_OUT'),
    });

    // Register all 6x4 stone tiles
    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < 4; c++) {
        const tile = this.model.tiles[r][c];
        this.registerControlMesh(tile.cover, {
          label: () => i18n.pick(`Open Row ${r + 1} Tile ${c + 1}`, `翻开第 ${r + 1} 层第 ${c + 1} 格`),
          onInteract: () => this.sendSyncedAction('PICK', { r, c }),
        });
      }
    }

    this.resetBoardVisuals();
    this.syncControlsVisual();
    i18n.registerCanvasSign(() => {
      const canCo = Boolean(this.runState && !this.runState.ending && this.runState.clearedRows > 0);
      this.model.refreshBilingualTextures(this.difficultyId, canCo);
      this.refreshLadder();
    });
    this.redrawBetScreen();
  }

  onMidRoundAction() {
    if (this.runState && !this.runState.ending && this.runState.clearedRows > 0) {
      this.sendSyncedAction('CASH_OUT');
      return true;
    }
    return false;
  }

  resetBoardVisuals() {
    const cfg = DT_DIFFICULTIES[this.difficultyId] || DT_DIFFICULTIES.medium;
    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < 4; c++) {
        const t = this.model.tiles[r][c];
        t.sealed = c >= cfg.cols;
        t.openProgress = 0;
        t.targetOpen = 0;
        t.revealedType = null;
        t.egg.visible = false;
        t.bomb.visible = false;
        t.cover.position.set(0, 0, 0.02);
        t.cover.scale.set(1, 1, 1);
        t.coverMat.color.setHex(t.sealed ? 0x111015 : 0x3f2e3e);
        t.coverMat.emissive.setHex(0x000000);
        t.coverMat.emissiveIntensity = 0;
      }
    }
    this.refreshLadder();
  }

  syncControlsVisual() {
    const canCo = Boolean(this.runState && !this.runState.ending && this.runState.clearedRows > 0);
    for (const db of this.model.diffButtons) {
      const sel = db.id === this.difficultyId;
      db.mat.map = sel ? db.onTex : db.offTex;
      db.mat.emissiveIntensity = sel ? 0.55 : 0.06;
      db.mat.needsUpdate = true;
    }
    const co = this.model.cashoutButton;
    co.mat.map = canCo ? co.onTex : co.offTex;
    co.mat.emissiveIntensity = canCo ? 0.65 : 0.06;
    co.mat.needsUpdate = true;
  }

  refreshLadder() {
    if (!this.runState) {
      this.model.ladder.redraw(this.difficultyId, 0, -1, false);
    } else {
      this.model.ladder.redraw(
        this.runState.grid.difficultyId,
        this.runState.clearedRows,
        this.runState.currentRow,
        Boolean(this.runState.ending && !this.runState.won)
      );
    }
  }

  getBetChoice() { return { difficultyId: this.difficultyId }; }
  applyBetChoice(choice) {
    if (choice?.difficultyId) {
      this.difficultyId = choice.difficultyId;
      this.resetBoardVisuals();
      this.syncControlsVisual();
    }
  }
  resetSavedChoice() {
    this.difficultyId = 'medium';
    this.resetBoardVisuals();
    this.syncControlsVisual();
    this.lastResultText = '';
  }
  applySyncedAction(action, data) {
    if (action === 'PICK' && data) this.handleTilePick(data.r, data.c);
    else if (action === 'CASH_OUT') this.triggerCashOut();
  }

  startPhysicalRound(wager, isAllIn) {
    this.resetBoardVisuals();
    const grid = generateDragonTowerGrid(this.rng, this.difficultyId);
    this.runState = {
      grid,
      currentRow: 0,
      clearedRows: 0,
      currentMult: 0,
      wager,
      isAllIn,
      ending: false,
      endT: 0,
      won: false,
      pulseT: 0,
    };
    this.lastResultText = i18n.pick('PICK A TILE ON FLOOR 1', '请选择第 1 层的石砖');
    this.syncControlsVisual();
    this.refreshLadder();
    this.redrawBetScreen();
  }

  revealFullBoard() {
    if (!this.runState) return;
    const { grid } = this.runState;
    for (let r = 0; r < grid.cfg.rows; r++) {
      for (let c = 0; c < grid.cfg.cols; c++) {
        const t = this.model.tiles[r][c];
        t.targetOpen = 1;
        t.revealedType = grid.rows[r][c];
        t.egg.visible = t.revealedType === 'egg';
        t.bomb.visible = t.revealedType === 'bomb';
      }
    }
  }

  handleTilePick(r, c) {
    if (!this.runState || this.runState.ending) {
      this.sound?.playError?.();
      return;
    }
    const s = this.runState;
    if (r !== s.currentRow || c >= s.grid.cfg.cols) {
      this.sound?.playError?.();
      return;
    }

    const res = stepDragonTower(s.grid, r, c);
    const tile = this.model.tiles[r][c];
    tile.targetOpen = 1;
    tile.revealedType = res.cell;
    tile.egg.visible = res.safe;
    tile.bomb.visible = !res.safe;

    if (res.safe) {
      s.clearedRows = r + 1;
      s.currentMult = res.mult;
      this.playMachineTone(560 + r * 95, 0.08, 'triangle', 0.12, 880 + r * 95);
      if (res.isTop) {
        s.ending = true;
        s.endT = 0;
        s.won = true;
        this.lastResultText = i18n.pick(`TOP REACHED! ${s.currentMult.toFixed(2)}×`, `登顶成功！${s.currentMult.toFixed(2)}×`);
        this.revealFullBoard();
      } else {
        s.currentRow = r + 1;
        this.lastResultText = i18n.pick(
          `SAFE! ${s.currentMult.toFixed(2)}× — CLIMB OR CASH OUT`,
          `安全！${s.currentMult.toFixed(2)}× — 继续攀登或兑现`
        );
      }
    } else {
      s.ending = true;
      s.endT = 0;
      s.won = false;
      s.currentMult = 0;
      this.playMachineTone(180, 0.25, 'sawtooth', 0.16, 95);
      this.lastResultText = i18n.pick('DRAGON TRAP! BUST', '触发龙焰陷阱！爆裂');
      this.revealFullBoard();
    }

    this.syncControlsVisual();
    this.refreshLadder();
    this.redrawBetScreen();
  }

  triggerCashOut() {
    if (!this.runState || this.runState.ending || this.runState.clearedRows <= 0) {
      this.sound?.playError?.();
      return;
    }
    const s = this.runState;
    s.ending = true;
    s.endT = 0;
    s.won = true;
    this.model.cashoutButton.mesh.position.y = this.model.cashoutButton.baseY - 0.007;
    this.playMachineTone(920, 0.12, 'triangle', 0.14, 1280);
    this.lastResultText = i18n.pick(`CASHED OUT ${s.currentMult.toFixed(2)}×!`, `成功兑现 ${s.currentMult.toFixed(2)}×！`);
    this.revealFullBoard();
    this.syncControlsVisual();
    this.refreshLadder();
    this.redrawBetScreen();
  }

  getExtraScreenLine() {
    if (this.lastResultText) return this.lastResultText;
    const cfg = DT_DIFFICULTIES[this.difficultyId] || DT_DIFFICULTIES.medium;
    return i18n.pick(`MODE: ${cfg.en} (UP TO ${cfg.mults[5]}×)`, `模式：${cfg.zh} (最高 ${cfg.mults[5]}×)`);
  }

  updatePhysicalRound(dt) {
    // Spring buttons back
    for (const db of this.model.diffButtons) {
      db.mesh.position.y += (db.baseY - db.mesh.position.y) * Math.min(1, dt * 18);
    }
    const co = this.model.cashoutButton;
    co.mesh.position.y += (co.baseY - co.mesh.position.y) * Math.min(1, dt * 18);

    // Animate stone doors sliding open & egg/bomb idle motion
    const tNow = performance.now() * 0.004;
    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < 4; c++) {
        const tile = this.model.tiles[r][c];
        tile.openProgress += (tile.targetOpen - tile.openProgress) * Math.min(1, dt * 10);
        tile.cover.position.y = tile.openProgress * 0.11;
        tile.cover.scale.y = Math.max(0.05, 1 - tile.openProgress * 0.92);
        if (tile.egg.visible) {
          tile.egg.rotation.y = tNow;
          tile.egg.position.z = -0.01 + tile.openProgress * 0.035;
        }
        if (tile.bomb.visible) {
          tile.bomb.rotation.y = -tNow * 1.5;
          tile.bomb.position.z = -0.01 + tile.openProgress * 0.035;
        }

        // Highlight active row tiles in gold
        if (this.runState && !this.runState.ending && !tile.sealed && r === this.runState.currentRow) {
          tile.coverMat.emissive.setHex(0xf59e0b);
          tile.coverMat.emissiveIntensity = 0.25 + Math.sin(tNow * 2.5) * 0.15;
        } else if (!tile.sealed) {
          tile.coverMat.emissive.setHex(0x000000);
          tile.coverMat.emissiveIntensity = 0;
        }
      }
    }

    if (!this.runState) return;
    const s = this.runState;
    if (s.ending) {
      s.endT += dt;
      if (s.endT >= 1.15) {
        const payout = s.won ? Math.round(s.wager * s.currentMult) : 0;
        const wager = s.wager;
        const isAllIn = s.isAllIn;
        const won = s.won;
        const mult = s.currentMult;
        const clearedRows = s.clearedRows;
        this.runState = null;
        this.syncControlsVisual();
        this.enterResolvingPhase({
          bet: wager,
          payout,
          won,
          isAllIn,
          mult,
          extra: { clearedRows },
        });
      }
    }
  }
}
