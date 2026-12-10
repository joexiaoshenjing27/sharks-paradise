import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { i18n } from '../i18n.js';
import { SeededRNG } from '../rng.js';
import { MATS, createChipTexture, createRoundedBoxGeometry, createHighResLathe, FONT_STACK } from '../materials.js';
import { BetKeypad } from './keypad.js';

/**
 * Shared Diegetic 3D Machine Base (Host-Authoritative + Physical 4x3 BetKeypad)
 * - 7-state machine: IDLE -> BETTING -> LOCKED -> PLAYING -> RESOLVING -> PAYOUT -> IDLE
 * - 4.0 m walk-away reservation release during BETTING
 * - Unified 4x3 BetKeypad (1-9, CLEAR, 0, CONFIRM) — no legacy +/-/ALL-IN buttons
 * - Host-authoritative BET_REQUEST -> ROUND_START -> ROUND_ACTION/STEP -> ROUND_END
 * - Distance-based idle throttling (>18 m) for 60 fps with 12–18+ machines
 */
export class MachineBase {
  constructor({
    machineId = null,
    copyIndex = 1,
    gameId,
    accentHex = 0xfacc15,
    actionLabelEn = 'SPIN',
    actionLabelZh = '开始',
    floorCfg,
    state,
    sound,
    particles,
    player,
    postfx,
    interact,
    isRoomVisible,
    rng,
    getNet,
    getItems,
    customBody = false,
    betPanelOffset = null,
    marqueeY = 2.28,
    marqueeZ = -0.82,
  }) {
    this.machineId = machineId || `${gameId}_${copyIndex}`;
    this.copyIndex = copyIndex;
    this.gameId = gameId;
    this.accentHex = accentHex;
    this.actionLabelEn = actionLabelEn;
    this.actionLabelZh = actionLabelZh;
    this.floorCfg = floorCfg;
    this.state = state;
    this.sound = sound;
    this.particles = particles;
    this.player = player;
    this.postfx = postfx;
    this.interact = interact;
    this.isRoomVisible = isRoomVisible || (() => true);
    this.rng = rng;
    this.getNet = getNet;
    this.getItems = getItems;
    this.customBody = customBody;
    this.marqueeY = marqueeY;
    this.marqueeZ = marqueeZ;

    this.root = new THREE.Group();
    this.controls = [];
    this.buttonMap = new Map();
    this.registeredMeshes = [];

    // 7-State Machine: IDLE | BETTING | LOCKED | PLAYING | RESOLVING | PAYOUT
    this.machineState = 'IDLE';
    this.reservedPlayerId = null;
    this.reservedPlayerName = '';
    this.activePlayerId = null;
    this.stateTimer = 0;
    this.pendingOutcome = null;

    // Keypad & betting state
    this.typedAmount = 0;
    this.betAmount = floorCfg?.minBet || 50;
    this.betStep = Math.max(10, Math.round((floorCfg?.minBet || 50) / 2));
    this.lastMult = 0;
    this.displayedPayout = 0;
    this.targetPayout = 0;
    this.resultBanner = ''; // '' | 'WIN' | 'LOSE' | 'PUSH'
    this.resultDelta = 0;
    this.limitWarningText = '';
    this.limitWarningTimer = 0;
    this.goldenChipActive = false;
    this.taserBoostActive = false;
    this.lastInputAt = performance.now();

    // Visual & Audio timers
    this.ledMode = 'idle'; // 'idle' | 'playing' | 'win' | 'loss' | 'bigwin'
    this.ledTimer = 0;
    this.attractTime = Math.random() * 10;
    this.idleSoundTimer = 2.5 + Math.random() * 4;
    this._worldPos = new THREE.Vector3();
    this._lodThrottle = 0;

    // LOD wrapper for default cabinet shell
    this.lod = new THREE.LOD();
    this.hiShell = new THREE.Group();
    this.loShell = new THREE.Group();
    this.lod.addLevel(this.hiShell, 0);
    this.lod.addLevel(this.loShell, 12);
    this.root.add(this.lod);

    this.mechanismMount = new THREE.Group();
    this.mechanismMount.position.set(0, customBody ? 0 : 0.90, 0);
    this.root.add(this.mechanismMount);

    if (!customBody) {
      this.buildCabinet();
      this.buildChipStacks();
    }
    this.buildFloorMat();
    this.buildMarqueeWithChasingBulbs(marqueeY, marqueeZ);
    this.buildPhysicalBettingPanel(betPanelOffset);

    i18n.registerCanvasSign(() => {
      this.betKeypad?.refreshLanguage();
      this.redrawBetScreen();
    });
  }

  get roundActive() {
    return (
      this.machineState === 'LOCKED' ||
      this.machineState === 'PLAYING' ||
      this.machineState === 'RESOLVING' ||
      this.machineState === 'PAYOUT'
    );
  }

  getLocalPlayerId() {
    return this.getNet?.()?.localId || 'local';
  }

  getLocalPlayerName() {
    return this.getNet?.()?.localName || i18n.pick('You', '你');
  }

  isLocalActivePlayer() {
    if (!this.activePlayerId) return true;
    return this.activePlayerId === this.getLocalPlayerId();
  }

  getEffectiveMaxBet() {
    const baseMax = this.floorCfg?.maxBet || 1000;
    const itemMax = this.getItems?.()?.getTableMaxBet?.(this.gameId, baseMax) ?? baseMax;
    return this.taserBoostActive ? Math.max(itemMax, baseMax * 3) : itemMax;
  }

  getWorldPos() {
    this.root.getWorldPosition(this._worldPos);
    return this._worldPos;
  }

  getListenerPos() {
    return this.player?.camera?.position || null;
  }

  playMachineTone(freq, dur = 0.08, type = 'triangle', vol = 0.12, endFreq = null, delay = 0) {
    this.sound?.playPositionalTone?.(this.getWorldPos(), this.getListenerPos(), freq, dur, type, vol, endFreq, delay);
  }

  disposeInteractions() {
    if (!this.interact) return;
    for (const m of this.registeredMeshes) {
      this.interact.unregister(m);
    }
    this.registeredMeshes = [];
  }

  registerControlMesh(mesh, opts) {
    if (!this.interact) return;
    const entry = this.interact.register(mesh, {
      ...opts,
      isMachineControl: true,
      isEnabled: () => this.isRoomVisible() && (opts.isEnabled ? opts.isEnabled() : true),
    });
    this.registeredMeshes.push(mesh);
    return entry;
  }

  buildFloorMat() {
    const matGeo = createRoundedBoxGeometry(3.55, 0.02, 2.05, 0.008, 2);
    const floorMat = new THREE.Mesh(matGeo, MATS.carpet(this.floorCfg?.floor || 1));
    floorMat.position.set(0, 0.01 + ((this.copyIndex || 1) % 4) * 0.0012, 0.46);
    floorMat.receiveShadow = true;
    this.root.add(floorMat);
  }

  buildCabinet() {
    const loBody = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.84, 2.05), MATS.lacqueredWood('mahogany'));
    loBody.position.y = 0.44;
    const loTop = new THREE.Mesh(new THREE.BoxGeometry(3.05, 0.06, 1.85), MATS.felt('#0f6a3b'));
    loTop.position.y = 0.88;
    const loMarquee = new THREE.Mesh(new THREE.BoxGeometry(3.15, 0.78, 0.2), MATS.lacqueredWood('walnut'));
    loMarquee.position.set(0, this.marqueeY, this.marqueeZ);
    this.loShell.add(loBody, loTop, loMarquee);

    const footProfile = [
      [0.14, 0.0], [0.15, 0.03], [0.11, 0.06], [0.12, 0.11], [0.10, 0.14],
    ];
    const footGeo = createHighResLathe(footProfile, 48);
    const footRingGeo = new THREE.TorusGeometry(0.118, 0.014, 12, 48);
    for (const sx of [-1.42, 1.42]) {
      for (const sz of [-0.88, 0.88]) {
        const foot = new THREE.Mesh(footGeo, MATS.brushedSteel());
        foot.position.set(sx, 0, sz);
        const ring = new THREE.Mesh(footRingGeo, MATS.gold());
        ring.rotation.x = Math.PI / 2;
        ring.position.set(sx, 0.08, sz);
        this.hiShell.add(foot, ring);
      }
    }

    const plinth = new THREE.Mesh(createRoundedBoxGeometry(3.48, 0.14, 2.28, 0.03, 4), MATS.brushedSteel());
    plinth.position.y = 0.14;
    plinth.castShadow = true;
    plinth.receiveShadow = true;

    const body = new THREE.Mesh(createRoundedBoxGeometry(3.22, 0.60, 2.02, 0.048, 4), MATS.lacqueredWood('mahogany'));
    body.position.y = 0.51;
    body.castShadow = true;
    body.receiveShadow = true;

    const goldRim = new THREE.Mesh(createRoundedBoxGeometry(3.34, 0.075, 2.14, 0.022, 4), MATS.gold());
    goldRim.position.y = 0.84;

    const leatherMat = MATS.leather('#2b1610');
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 3.16, 48), leatherMat);
    rail.rotation.z = Math.PI / 2;
    rail.position.set(0, 0.87, 1.05);
    const capGeo = new THREE.SphereGeometry(0.062, 32, 20);
    const capL = new THREE.Mesh(capGeo, MATS.gold()); capL.position.set(-1.58, 0.87, 1.05);
    const capR = new THREE.Mesh(capGeo, MATS.gold()); capR.position.set(1.58, 0.87, 1.05);

    const feltTop = new THREE.Mesh(createRoundedBoxGeometry(3.04, 0.045, 1.84, 0.016, 3), MATS.felt('#0f6a3b'));
    feltTop.position.y = 0.88;
    feltTop.receiveShadow = true;

    const pillarProfile = [
      [0.13, 0.0], [0.12, 0.06], [0.085, 0.12], [0.078, 0.68],
      [0.095, 0.74], [0.078, 0.80], [0.078, 1.34], [0.11, 1.42], [0.12, 1.48],
    ];
    const pillarGeo = createHighResLathe(pillarProfile, 56);
    const pL = new THREE.Mesh(pillarGeo, MATS.chrome());
    pL.position.set(-1.35, 0.84, -0.82);
    const pR = new THREE.Mesh(pillarGeo, MATS.chrome());
    pR.position.set(1.35, 0.84, -0.82);

    this.hiShell.add(plinth, body, goldRim, rail, capL, capR, feltTop, pL, pR);
  }

  buildMarqueeWithChasingBulbs(my = 2.28, mz = -0.82) {
    const frame = new THREE.Mesh(createRoundedBoxGeometry(2.68, 0.76, 0.20, 0.036, 4), MATS.lacqueredWood('walnut'));
    frame.position.set(0, my, mz);
    const goldBezel = new THREE.Mesh(createRoundedBoxGeometry(2.56, 0.66, 0.06, 0.02, 3), MATS.gold());
    goldBezel.position.set(0, my, mz + 0.10);
    this.root.add(frame, goldBezel);

    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 160;
    const ctx = canvas.getContext('2d');
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;

    const accentStr = '#' + this.accentHex.toString(16).padStart(6, '0');
    i18n.registerCanvasSign(() => {
      const title = `${i18n.tableName(this.gameId)} #${this.copyIndex}`;
      const sub = `${i18n.formatMoney(this.floorCfg.minBet)} – ${i18n.formatMoney(this.getEffectiveMaxBet())}`;
      ctx.fillStyle = '#090d1a';
      ctx.fillRect(0, 0, 512, 160);
      ctx.strokeStyle = accentStr;
      ctx.lineWidth = 8;
      ctx.strokeRect(8, 8, 496, 144);
      ctx.fillStyle = accentStr;
      const fs = title.length > 18 ? 30 : 38;
      ctx.font = `900 ${fs}px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(title, 256, 62, 464);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = `700 22px ${FONT_STACK}`;
      ctx.fillText(sub, 256, 118, 464);
      tex.needsUpdate = true;
    });

    const faceMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: new THREE.Color(0xe2e8f0),
      emissiveIntensity: CONFIG.RENDER.EMISSIVE_INTENSITY_SIGN,
      roughness: CONFIG.RENDER.ROUGHNESS.plastic,
      metalness: 0.0,
    }), false);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(2.44, 0.58), faceMat);
    face.position.set(0, my, mz + 0.135);
    this.root.add(face);

    const bulbPositions = [];
    const bw = 1.24, bh = 0.32, bz = mz + 0.13;
    for (let i = 0; i < 9; i++) bulbPositions.push([-bw + i * (bw * 2 / 8), my + bh, bz]);
    for (let i = 0; i < 9; i++) bulbPositions.push([bw - i * (bw * 2 / 8), my - bh, bz]);
    for (let i = 1; i < 3; i++) bulbPositions.push([-bw, my - bh + i * (bh * 2 / 3), bz]);
    for (let i = 1; i < 3; i++) bulbPositions.push([bw, my + bh - i * (bh * 2 / 3), bz]);

    this.bulbPositions = bulbPositions;
    this.bulbMesh = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.032, 16, 12),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xffffff,
        emissiveIntensity: CONFIG.RENDER.EMISSIVE_INTENSITY_BULB,
        roughness: 0.35,
        metalness: 0.0,
      }),
      bulbPositions.length
    );
    const dummy = new THREE.Object3D();
    const col = new THREE.Color(this.accentHex);
    bulbPositions.forEach((p, i) => {
      dummy.position.set(p[0], p[1], p[2]);
      dummy.updateMatrix();
      this.bulbMesh.setMatrixAt(i, dummy.matrix);
      this.bulbMesh.setColorAt(i, col);
    });
    this.root.add(this.bulbMesh);
  }

  buildChipStacks() {
    const chipGeo = new THREE.CylinderGeometry(0.075, 0.075, 0.02, 36);
    const colors = [['#dc2626', '#f8fafc'], ['#2563eb', '#facc15'], ['#16a34a', '#f8fafc']];
    colors.forEach(([c1, c2], idx) => {
      const mat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
        map: createChipTexture(c1, c2),
        roughness: CONFIG.RENDER.ROUGHNESS.plastic,
        metalness: 0.0,
      }), false);
      const count = 4 + (idx % 3);
      for (let h = 0; h < count; h++) {
        const chip = new THREE.Mesh(chipGeo, mat);
        chip.position.set(-1.32 + idx * 0.17, 0.91 + h * 0.021, 0.78);
        this.hiShell.add(chip);
      }
    });
  }

  /**
   * Unified Physical 4x3 Betting Keypad Console (Part 5) + Optional Game Sidecar Rail
   */
  buildPhysicalBettingPanel(offset = null) {
    const px = offset ? offset.x : 1.78;
    const pz = offset ? offset.z : 0.72;
    const rotY = offset?.rotY !== undefined ? offset.rotY : -0.32;

    this.keypadGroup = new THREE.Group();
    this.keypadGroup.position.set(px, 0, pz);
    this.keypadGroup.rotation.y = rotY;
    this.root.add(this.keypadGroup);

    this.betKeypad = new BetKeypad({
      machineId: this.machineId,
      gameNameFn: () => i18n.tableName(this.gameId),
      copyIndex: this.copyIndex,
      minBet: this.floorCfg?.minBet || 50,
      maxBet: this.floorCfg?.maxBet || 1000,
      accentHex: this.accentHex,
      registerControl: (mesh, opts) => this.registerControlMesh(mesh, opts),
      onKeyDigit: (d) => this.handleKeypadDigit(d),
      onClear: () => this.handleKeypadClear(),
      onConfirm: () => this.handleKeypadConfirm(),
      onKeypadItemUse: () => this.handleKeypadItemInteract(),
    });
    this.keypadGroup.add(this.betKeypad.group);
    this.ledMat = this.betKeypad.ledMat;

    // Optional sidecar consoleHead for game-specific choice/mid-round buttons (hidden unless a subclass adds buttons to it)
    this.consoleHead = new THREE.Group();
    this.consoleHead.position.set(-0.56, 0.96, 0.06);
    this.consoleHead.rotation.x = -0.52;
    this.consoleHead.visible = false;
    const sideHousing = new THREE.Mesh(createRoundedBoxGeometry(0.56, 0.56, 0.08, 0.02, 3), MATS.painted(0x111827));
    sideHousing.castShadow = true;
    this.consoleHead.add(sideHousing);
    this.keypadGroup.add(this.consoleHead);
  }

  addPanelButton(id, hoverLabelFn, enCap, zhCap, x, y, w, h, hex, parentGroup = this.consoleHead, onClickOverride = null, isBetButton = false) {
    if (parentGroup === this.consoleHead) {
      this.consoleHead.visible = true;
    }
    const c = document.createElement('canvas');
    c.width = 160; c.height = 72;
    const ctx = c.getContext('2d');
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;

    const drawCap = () => {
      const txt = i18n.getLang() === 'zh-CN' ? zhCap : enCap;
      ctx.fillStyle = '#' + hex.toString(16).padStart(6, '0');
      ctx.fillRect(0, 0, 160, 72);
      ctx.strokeStyle = 'rgba(255,255,255,0.34)';
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, 156, 68);
      ctx.fillStyle = '#f8fafc';
      ctx.font = `900 ${txt.length > 5 ? 24 : 32}px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(txt, 80, 38, 140);
      tex.needsUpdate = true;
    };
    i18n.registerCanvasSign(drawCap);

    const rim = new THREE.Mesh(createRoundedBoxGeometry(w + 0.014, h + 0.014, 0.02, 0.006, 2), MATS.brushedSteel());
    rim.position.set(x, y, 0.056);
    parentGroup.add(rim);

    const capMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
      color: hex,
      roughness: CONFIG.RENDER.ROUGHNESS.plastic,
      metalness: 0.0,
      emissive: new THREE.Color(0x000000),
      emissiveIntensity: 0,
    }), false);
    const labelMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: new THREE.Color(0xe2e8f0),
      emissiveIntensity: 0.22,
      roughness: CONFIG.RENDER.ROUGHNESS.plastic,
      metalness: 0.0,
    }), false);

    const btnGroup = new THREE.Group();
    const capMesh = new THREE.Mesh(createRoundedBoxGeometry(w, h, 0.032, 0.009, 3), capMat);
    const facePlane = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.88, h * 0.84), labelMat);
    facePlane.position.z = 0.017;
    btnGroup.add(capMesh, facePlane);
    btnGroup.position.set(x, y, 0.068);
    parentGroup.add(btnGroup);

    const ctrl = {
      id,
      mesh: btnGroup,
      capMat,
      labelMat,
      baseZ: 0.068,
      baseEmissive: 0,
      pressAnim: 0,
      flashAnim: 0,
      selected: false,
      isBetButton,
      press: () => { ctrl.pressAnim = 1.0; ctrl.flashAnim = 1.0; },
    };

    const midRoundAllowedIds = ['CASH_OUT', 'HIT', 'STAND', 'DOUBLE', 'HOP', 'HIGHER', 'LOWER', 'DRAW', 'ROLL', 'HOLD_0', 'HOLD_1', 'HOLD_2', 'HOLD_3', 'HOLD_4'];
    this.registerControlMesh(btnGroup, {
      label: hoverLabelFn,
      onInteract: () => {
        if (this.roundActive) {
          if (!midRoundAllowedIds.includes(id) || !this.isLocalActivePlayer()) {
            this.sound?.playError?.();
            return;
          }
        }
        ctrl.press();
        if (onClickOverride) onClickOverride(ctrl);
      },
    });

    this.controls.push(ctrl);
    this.buttonMap.set(id, ctrl);
    return ctrl;
  }

  // ---- Choice & Item Hooks (subclasses may override) ----
  hasChoiceSelected() {
    return true;
  }

  getBetChoice() {
    return null;
  }

  applyBetChoice(_choice) {
    // Subclasses can restore choice state when ROUND_START arrives
  }

  handleKeypadItemInteract() {
    const held = this.state?.data?.heldItem;
    if (!held) return;
    if (held.id === 'golden_chip' || held.id === 'taser') {
      this.getItems?.()?.useHeldItemOnMachine?.(this.machineId);
    }
  }

  // ---- Keypad Input Handling ----
  canLocalUseKeypad() {
    if (this.roundActive) {
      this.showLimitWarning(i18n.pick(`In use by ${this.reservedPlayerName || 'Player'}`, `使用中：${this.reservedPlayerName || '玩家'}`));
      return false;
    }
    const localId = this.getLocalPlayerId();
    if (this.reservedPlayerId && this.reservedPlayerId !== localId) {
      this.showLimitWarning(i18n.pick(`In use by ${this.reservedPlayerName}`, `使用中：${this.reservedPlayerName}`));
      return false;
    }
    return true;
  }

  enterBettingState() {
    const localId = this.getLocalPlayerId();
    if (this.machineState === 'IDLE' || (this.machineState === 'BETTING' && this.reservedPlayerId === localId)) {
      this.machineState = 'BETTING';
      this.reservedPlayerId = localId;
      this.reservedPlayerName = this.getLocalPlayerName();
      this.lastInputAt = performance.now();
      this.redrawBetScreen();
    }
  }

  getKeypadSyncPayload() {
    return {
      machineId: this.machineId,
      reservedBy: this.reservedPlayerId,
      reservedName: this.reservedPlayerName,
      typedAmount: this.typedAmount,
      statusKind: this.roundActive ? 'playing' : (this.machineState === 'BETTING' ? 'betting' : 'available'),
      taserBoosted: this.taserBoostActive,
      goldenChipFree: this.goldenChipActive,
    };
  }

  handleKeypadDigit(digit) {
    if (!this.canLocalUseKeypad()) return;
    this.enterBettingState();
    const next = this.typedAmount * 10 + digit;
    if (next <= 999999999) {
      this.typedAmount = next;
      this.betAmount = next;
    }
    this.playMachineTone(520 + digit * 28, 0.045, 'triangle', 0.09);
    this.broadcastKeypadState();
    this.redrawBetScreen();
  }

  handleKeypadClear() {
    if (!this.canLocalUseKeypad()) return;
    this.enterBettingState();
    this.typedAmount = 0;
    this.betAmount = 0;
    this.playMachineTone(340, 0.06, 'sine', 0.08, 240);
    this.broadcastKeypadState();
    this.redrawBetScreen();
  }

  handleKeypadConfirm() {
    if (!this.canLocalUseKeypad()) return;
    this.enterBettingState();

    if (!this.hasChoiceSelected()) {
      this.showLimitWarning(i18n.pick('Pick a choice on the machine first', '请先在机台上选择玩法选项'));
      return;
    }

    const bal = this.state.data.balance;
    const minB = this.floorCfg?.minBet || 50;
    const maxB = this.getEffectiveMaxBet();
    const wager = Math.round(this.typedAmount);

    if (!this.goldenChipActive) {
      if (wager <= 0 || wager < Math.min(minB, bal)) {
        this.showLimitWarning(i18n.pick('Below minimum', '低于最小下注额'));
        return;
      }
      if (wager > maxB) {
        this.showLimitWarning(i18n.pick('Above maximum', '超过最大下注额'));
        return;
      }
      if (wager > bal) {
        this.showLimitWarning(i18n.pick('Not enough money in the bank', '账户余额不足'));
        return;
      }
    } else if (wager <= 0) {
      this.typedAmount = maxB;
      this.betAmount = maxB;
    }

    this.machineState = 'LOCKED';
    this.betKeypad.setState({
      statusKind: 'confirming',
      locked: true,
      typedAmount: this.betAmount,
      reservedName: this.getLocalPlayerName(),
    });
    this.playMachineTone(780, 0.08, 'triangle', 0.12, 980);

    const requestId = `req_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    this.getNet?.()?.sendBetRequest({
      requestId,
      machineId: this.machineId,
      amount: this.betAmount,
      choice: this.getBetChoice(),
      goldenChip: !!this.goldenChipActive,
    });
  }

  broadcastKeypadState() {
    this.getNet?.()?.sendKeypadState(this.getKeypadSyncPayload());
  }

  applyRemoteKeypadState(msg) {
    if (this.roundActive) return;
    if (typeof msg.taserBoosted === 'boolean') this.taserBoostActive = msg.taserBoosted;
    if (typeof msg.goldenChipFree === 'boolean') this.goldenChipActive = msg.goldenChipFree;
    if (msg.reservedBy === null) {
      this.machineState = 'IDLE';
      this.reservedPlayerId = null;
      this.reservedPlayerName = '';
      this.typedAmount = 0;
    } else if (msg.reservedBy !== undefined) {
      this.machineState = 'BETTING';
      this.reservedPlayerId = msg.reservedBy;
      this.reservedPlayerName = msg.reservedName || 'Guest';
      this.lastInputAt = performance.now();
      if (typeof msg.typedAmount === 'number') {
        this.typedAmount = msg.typedAmount;
        this.betAmount = msg.typedAmount;
      }
    } else if (typeof msg.typedAmount === 'number') {
      this.typedAmount = msg.typedAmount;
      this.betAmount = msg.typedAmount;
    }
    this.redrawBetScreen();
  }

  showBetRejected(reason, midRound = false) {
    this.sound?.playError?.();
    if (midRound || this.machineState === 'PLAYING' || this.machineState === 'RESOLVING') {
      this.betKeypad.showError(reason || i18n.pick('Action rejected', '操作被拒绝'));
      return;
    }
    this.machineState = 'BETTING';
    this.lastInputAt = performance.now();
    this.betKeypad.setState({ locked: false, statusKind: 'betting' });
    this.betKeypad.showError(reason || i18n.pick('Bet rejected', '下注被拒绝'));
  }

  showLimitWarning(msg) {
    this.limitWarningText = msg;
    this.limitWarningTimer = 2.0;
    this.sound?.playError?.();
    this.betKeypad?.showError(msg);
  }

  clampBetWithWarning(raw) {
    const bal = this.state.data.balance;
    const minB = Math.min(this.floorCfg.minBet, bal);
    const maxB = Math.min(this.getEffectiveMaxBet(), bal);
    const v = Math.round(raw);
    if (v < minB) {
      this.showLimitWarning(i18n.pick(`Min bet ${i18n.formatMoney(minB)}`, `最小下注 ${i18n.formatMoney(minB)}`));
      return minB;
    }
    if (v > maxB) {
      this.showLimitWarning(i18n.pick(`Max bet ${i18n.formatMoney(maxB)}`, `最大下注 ${i18n.formatMoney(maxB)}`));
      return maxB;
    }
    return v;
  }

  /**
   * Called on EVERY player (host & guests) when ROUND_START is received.
   */
  beginSyncedRound({ playerId, playerName, amount, choice, roundSeed, goldenChip }) {
    if (roundSeed) this.rng = new SeededRNG(roundSeed);
    if (choice !== undefined && choice !== null) this.applyBetChoice(choice);

    this.activePlayerId = playerId;
    this.reservedPlayerId = playerId;
    this.reservedPlayerName = playerName || 'Player';
    this.betAmount = amount;
    this.typedAmount = amount;
    this.goldenChipActive = !!goldenChip;

    this.machineState = 'PLAYING';
    this.resultBanner = '';
    this.resultDelta = 0;
    this.displayedPayout = 0;
    this.targetPayout = 0;
    this.ledMode = 'playing';
    this.ledTimer = 0;

    this.redrawBetScreen();
    this.startPhysicalRound(amount, amount >= this.state.data.balance);
  }

  /**
   * Sends a mid-round action (Hit, Stand, Double, Eject, Hop, Cash Out, Tile) through Host authority.
   */
  sendSyncedAction(action, data = {}) {
    if (!this.roundActive || !this.isLocalActivePlayer()) {
      this.sound?.playError?.();
      return false;
    }
    this.getNet?.()?.sendRoundAction({
      machineId: this.machineId,
      action,
      data,
    });
    return true;
  }

  applySyncedAction(_action, _data) {
    // Subclasses override to handle synchronized mid-round steps
  }

  /** Subclasses call this when physical motion settles -> holds RESOLVING for 1.0 s before PAYOUT */
  enterResolvingPhase(outcome) {
    this.machineState = 'RESOLVING';
    this.stateTimer = 1.0;
    this.pendingOutcome = outcome;
    this.redrawBetScreen();
  }

  /** Subclasses override this to run their physical 3D round */
  startPhysicalRound(wager, isAllIn) {
    this._fallbackTimer = 1.6;
    this._fallbackWager = wager;
    this._fallbackAllIn = isAllIn;
  }

  /** Executes PAYOUT state: bank + HUD update (host/offline ONLY), win/big-win/loss FX, then IDLE */
  finishPhysicalRound({ bet, payout, won, isAllIn = false, mult = null }) {
    this.machineState = 'PAYOUT';
    this.stateTimer = 1.6;

    const isAuth = this.state.isAuthority();
    const mod = isAuth
      ? (this.getItems?.()?.applyBetModifiers?.({ bet, payout, won }) || { finalPayout: payout, notes: [] })
      : { finalPayout: payout, notes: [] };
    const finalPayout = Math.round(mod.finalPayout);
    const finalMult = mult !== null ? (bet > 0 ? finalPayout / bet : mult) : (bet > 0 ? finalPayout / bet : 0);
    const finalWon = finalPayout > bet;

    this.lastMult = finalMult;
    this.displayedPayout = 0;
    this.targetPayout = finalPayout;
    this.resultDelta = finalPayout - bet;
    this.resultBanner = finalWon ? 'WIN' : (finalPayout > 0 ? 'PUSH' : 'LOSE');

    // ONLY authority (host or offline) mutates shared bank & records outcome
    if (isAuth) {
      if (finalPayout > 0) {
        this.state.addBalance(finalPayout, i18n.tableName(this.gameId), this.reservedPlayerName);
      }
      this.state.recordBetOutcome({
        gameId: this.gameId,
        bet,
        payout: finalPayout,
        won: finalWon,
        isAllIn,
      });
      const net = this.getNet?.();
      if (net?.role === 'host') {
        net.broadcastBankEvent(finalPayout, i18n.tableName(this.gameId), this.reservedPlayerName);
        net.broadcast({
          type: 'ROUND_END',
          machineId: this.machineId,
          bet,
          payout: finalPayout,
          won: finalWon,
          mult: finalMult,
          bank: this.state.data.balance,
          tickets: this.state.data.tickets,
          notes: mod.notes || [],
        });
      }
      if (this.state.data.balance <= 0) {
        setTimeout(() => {
          if (this.state.isAuthority() && this.state.data.balance <= 0 && this.state.data.phase === 'casino') {
            this.state.settleDay('bankrupt');
            const n = this.getNet?.();
            if (n?.role === 'host') n.broadcastPhase(this.state.data.phase);
          }
        }, 900);
      }
    }

    this.goldenChipActive = false;

    const worldPos = this.getWorldPos().clone();
    worldPos.y += 1.45;
    const listener = this.getListenerPos();
    const dist = listener ? worldPos.distanceTo(listener) : 99;

    if (finalMult >= 10) {
      this.ledMode = 'bigwin';
      this.ledTimer = 3.2;
      this.sound?.playPositionalWin?.(worldPos, listener, true);
      this.particles?.emitCoins(worldPos, 44);
      this.particles?.emitConfetti(worldPos, 76);
      if (dist < 8.5) this.player?.addShake?.(0.24, 0.58);
      this.postfx?.triggerFlash?.(0.55);
    } else if (finalWon) {
      this.ledMode = 'win';
      this.ledTimer = 2.2;
      this.sound?.playPositionalWin?.(worldPos, listener, false);
      this.particles?.emitCoins(worldPos, 24);
    } else {
      this.ledMode = 'loss';
      this.ledTimer = 1.4;
      this.sound?.playPositionalLose?.(worldPos, listener);
    }
    this.redrawBetScreen();
  }

  applyAuthoritativeRoundEnd(msg) {
    if (this.state.isAuthority()) return;
    const bet = typeof msg.bet === 'number' ? msg.bet : this.betAmount;
    const finalPayout = Math.round(msg.payout || 0);
    this.targetPayout = finalPayout;
    this.displayedPayout = finalPayout;
    this.lastMult = typeof msg.mult === 'number' ? msg.mult : (bet > 0 ? finalPayout / bet : 0);
    this.resultDelta = finalPayout - bet;
    this.resultBanner = msg.won ? 'WIN' : (finalPayout > 0 ? 'PUSH' : 'LOSE');
    this.goldenChipActive = false;
    this.redrawBetScreen();
  }

  getExtraScreenLine() {
    return '';
  }

  redrawBetScreen() {
    if (!this.betKeypad) return;
    let statusKind = 'available';
    let statusDetail = '';
    if (this.machineState === 'BETTING') {
      statusKind = 'betting';
    } else if (this.machineState === 'LOCKED') {
      statusKind = 'confirming';
    } else if (this.machineState === 'PLAYING' || this.machineState === 'RESOLVING') {
      statusKind = 'playing';
    } else if (this.resultBanner === 'WIN') {
      statusKind = 'win';
      statusDetail = `${i18n.pick('WIN', '赢')} +${i18n.formatMoney(this.displayedPayout || this.targetPayout)} (${this.lastMult.toFixed(1)}×)`;
    } else if (this.resultBanner === 'PUSH') {
      statusKind = 'win';
      statusDetail = `${i18n.pick('RETURN', '返还')} ${i18n.formatMoney(this.displayedPayout || this.targetPayout)}`;
    } else if (this.resultBanner === 'LOSE') {
      statusKind = 'lose';
      statusDetail = `${i18n.pick('LOSE', '输')} -${i18n.formatMoney(Math.abs(this.resultDelta))}`;
    }

    this.betKeypad.setState({
      typedAmount: this.typedAmount,
      reservedBy: this.reservedPlayerId,
      reservedName: this.reservedPlayerName,
      statusKind,
      statusDetail,
      taserBoosted: this.taserBoostActive,
      goldenChipFree: this.goldenChipActive,
      locked: this.roundActive,
      minBet: this.floorCfg?.minBet || 50,
      maxBet: this.floorCfg?.maxBet || 1000,
      effectiveMaxBet: this.getEffectiveMaxBet(),
    });
  }

  updatePhysicalRound(dt) {
    if (this._fallbackTimer > 0) {
      this._fallbackTimer -= dt;
      if (this._fallbackTimer <= 0) {
        const won = this.rng ? this.rng.next() < 0.48 : Math.random() < 0.48;
        const payout = won ? Math.round(this._fallbackWager * 2) : 0;
        this.enterResolvingPhase({ bet: this._fallbackWager, payout, won, isAllIn: this._fallbackAllIn });
      }
    }
  }

  update(dt, isOffScreen = false) {
    const lp = this.getListenerPos();
    const dist = lp ? this.getWorldPos().distanceTo(lp) : 0;

    // 4.0 m walk-away OR 20s idle reservation release during BETTING for local player
    if (this.machineState === 'BETTING' && this.reservedPlayerId === this.getLocalPlayerId()) {
      const idleExpired = (performance.now() - this.lastInputAt) >= 20000;
      if ((lp && dist > 4.0) || idleExpired) {
        this.machineState = 'IDLE';
        this.reservedPlayerId = null;
        this.reservedPlayerName = '';
        this.getNet?.()?.sendKeypadState({
          machineId: this.machineId,
          reservedBy: null,
          reservedName: '',
          typedAmount: 0,
          statusKind: 'available',
        });
        this.redrawBetScreen();
      }
    }

    // Pause idle animations for off-screen machines (Part 4 performance)
    if (isOffScreen && this.machineState === 'IDLE') {
      return;
    }

    this.attractTime += dt;

    // Throttle distant idle machines (>18m) to maintain 60 fps with 12-18+ machines
    if (dist > 18 && this.machineState === 'IDLE') {
      this._lodThrottle += dt;
      if (this._lodThrottle < 0.25) return;
      this._lodThrottle = 0;
    }

    // Subtle positional idle attract sound
    if (this.machineState === 'IDLE' && dist < 14) {
      this.idleSoundTimer -= dt;
      if (this.idleSoundTimer <= 0) {
        this.idleSoundTimer = 4.5 + Math.random() * 4.5;
        this.sound?.playPositionalIdle?.(this.getWorldPos(), lp);
      }
    }

    // RESOLVING -> PAYOUT -> IDLE transitions
    if (this.machineState === 'RESOLVING') {
      this.stateTimer -= dt;
      if (this.stateTimer <= 0 && this.pendingOutcome) {
        const out = this.pendingOutcome;
        this.pendingOutcome = null;
        this.finishPhysicalRound(out);
      }
    } else if (this.machineState === 'PAYOUT') {
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) {
        this.machineState = 'IDLE';
        this.reservedPlayerId = null;
        this.reservedPlayerName = '';
        this.activePlayerId = null;
        this.redrawBetScreen();
      }
    }

    if (this.limitWarningTimer > 0) {
      this.limitWarningTimer -= dt;
      if (this.limitWarningTimer <= 0) this.limitWarningText = '';
    }

    this.betKeypad?.update(dt);

    // Chasing marquee bulbs (slow on IDLE, fast gold on WIN)
    const col = new THREE.Color();
    const n = this.bulbPositions.length;
    const speed = (this.ledMode === 'win' || this.ledMode === 'bigwin') ? 22 : (this.roundActive ? 14 : 6);
    const chaseIdx = Math.floor(this.attractTime * speed) % n;
    for (let i = 0; i < n; i++) {
      const lit = (i === chaseIdx) || ((i + Math.floor(n / 2)) % n === chaseIdx) || (this.ledMode === 'bigwin' && Math.floor(this.attractTime * 18) % 2 === 0);
      if (this.ledMode === 'win' || this.ledMode === 'bigwin') {
        col.setHex(lit ? 0xfef08a : 0xeab308);
      } else if (this.ledMode === 'loss') {
        col.setHex(lit ? 0xef4444 : 0x7f1d1d);
      } else {
        col.setHex(lit ? 0xfde047 : this.accentHex);
      }
      this.bulbMesh.setColorAt(i, col);
    }
    if (this.bulbMesh.instanceColor) this.bulbMesh.instanceColor.needsUpdate = true;

    // LED strip state
    if (this.ledTimer > 0) {
      this.ledTimer -= dt;
      const pulse = 1.0 + Math.abs(Math.sin(this.attractTime * 14)) * 0.9;
      const hex = this.ledMode === 'loss' ? 0xef4444 : 0xfacc15;
      this.ledMat.color.setHex(hex);
      this.ledMat.emissive.setHex(hex);
      this.ledMat.emissiveIntensity = pulse;
      if (this.ledTimer <= 0) {
        this.ledMode = 'idle';
        this.ledMat.color.setHex(this.accentHex);
        this.ledMat.emissive.setHex(this.accentHex);
        this.ledMat.emissiveIntensity = CONFIG.RENDER.EMISSIVE_INTENSITY_NEON;
      }
    }

    // Payout count-up on 3D screen
    if (this.displayedPayout < this.targetPayout) {
      this.displayedPayout = Math.min(this.targetPayout, this.displayedPayout + Math.max(10, this.targetPayout * dt * 2.6));
      this.redrawBetScreen();
    }

    // Button 7mm press-in (~80ms) & spring-back + dim bet buttons while LOCKED/PLAYING
    const lockedDim = this.roundActive;
    for (const c of this.controls) {
      if (c.pressAnim > 0) c.pressAnim = Math.max(0, c.pressAnim - dt * 12.5);
      if (c.flashAnim > 0) c.flashAnim = Math.max(0, c.flashAnim - dt * 6.0);

      if (lockedDim && c.isBetButton) {
        c.capMat.emissiveIntensity = 0;
        c.labelMat.emissiveIntensity = 0.04;
      } else if (c.flashAnim > 0) {
        c.capMat.emissive.setHex(c.selected ? 0x38bdf8 : 0xfde047);
        c.capMat.emissiveIntensity = Math.max(c.baseEmissive, c.flashAnim * 1.15);
        c.labelMat.emissiveIntensity = 0.35;
      } else if (c.selected) {
        c.capMat.emissive.setHex(0x38bdf8);
        c.capMat.emissiveIntensity = 0.65;
        c.labelMat.emissiveIntensity = 0.35;
      } else {
        c.capMat.emissiveIntensity = c.baseEmissive;
        c.labelMat.emissiveIntensity = c.baseEmissive > 0 ? 0.35 : 0.22;
      }
      const targetZ = c.baseZ - Math.sin(c.pressAnim * Math.PI) * 0.008;
      c.mesh.position.z += (targetZ - c.mesh.position.z) * Math.min(1, dt * 32);
    }

    this.updatePhysicalRound(dt);
  }
}
