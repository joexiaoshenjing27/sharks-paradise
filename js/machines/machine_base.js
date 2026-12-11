import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { i18n } from '../i18n.js';
import { SeededRNG } from '../rng.js';
import { MATS, createChipTexture, createRoundedBoxGeometry, createHighResLathe, FONT_STACK } from '../materials.js';
import { BetKeypad } from './keypad.js';

const MACHINE_BUTTON_FOOTPRINTS = {
  roulette:         { minX: -1.67, maxX: 1.24, minZ: -0.69, maxZ: 0.69, en: 'SPIN',  zh: '旋转' },
  wheel_of_fortune: { minX: -0.89, maxX: 0.94, minZ: -0.52, maxZ: 0.54, en: 'SPIN',  zh: '旋转' },
  slots:            { minX: -0.69, maxX: 0.79, minZ: -0.48, maxZ: 0.62, en: 'SPIN',  zh: '旋转' },
  duck_race:        { minX: -1.51, maxX: 1.51, minZ: -0.66, maxZ: 0.76, en: 'START', zh: '开始' },
  blackjack:        { minX: -1.12, maxX: 1.12, minZ: -1.13, maxZ: 1.18, en: 'DEAL',  zh: '发牌' },
  street_craps:     { minX: -1.15, maxX: 1.15, minZ: -0.65, maxZ: 0.65, en: 'START', zh: '开始' },
  money_wheel:      { minX: -0.89, maxX: 0.94, minZ: -0.52, maxZ: 0.54, en: 'SPIN',  zh: '旋转' },
  penguin_cross:    { minX: -1.34, maxX: 1.34, minZ: -0.66, maxZ: 0.76, en: 'START', zh: '开始' },
  crash:            { minX: -0.88, maxX: 0.88, minZ: -0.53, maxZ: 0.60, en: 'START', zh: '开始' },
  hilo:             { minX: -0.84, maxX: 0.84, minZ: -0.53, maxZ: 0.64, en: 'START', zh: '开始' },
  keno:             { minX: -0.93, maxX: 0.93, minZ: -0.56, maxZ: 0.59, en: 'START', zh: '开始' },
  plinko:           { minX: -0.89, maxX: 0.89, minZ: -0.51, maxZ: 0.58, en: 'DROP',  zh: '落球' },
  dragon_tower:     { minX: -1.08, maxX: 1.08, minZ: -0.73, maxZ: 0.73, en: 'START', zh: '开始' },
  poker_1p:         { minX: -1.25, maxX: 1.25, minZ: -0.77, maxZ: 0.77, en: 'DEAL',  zh: '发牌' },
  mine_sweeper:     { minX: -1.13, maxX: 1.13, minZ: -0.75, maxZ: 0.75, en: 'START', zh: '开始' },
  baccarat:         { minX: -1.20, maxX: 1.20, minZ: -1.13, maxZ: 0.68, en: 'DEAL',  zh: '发牌' },
};

const TYPING_CONTINUATION_SEC = 3.0;

/**
 * Shared Diegetic 3D Machine Base (Host-Authoritative + Machine-Owned savedBet)
 * - No reservations: each machine owns one persistent savedBet (defaults to floor MIN on new day).
 * - Keypad edits savedBet (15s auto-discard if unconfirmed; CONFIRM clamps to [MIN, MAX]).
 * - Dedicated physical 3D Bet Button (SPIN / DEAL / DROP / START) on every machine places 1 bet of savedBet.
 * - Any player can press the bet button or mid-round buttons; round P&L is credited to the player who pressed bet.
 * - Spawns a rising 3D floating result text ("<name> +$1,200" / "<name> −$500") above the machine after each round.
 */
export class MachineBase {
  constructor({
    machineId = null,
    copyIndex = 1,
    gameId,
    accentHex = 0xfacc15,
    actionLabelEn = null,
    actionLabelZh = null,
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
    const fp = MACHINE_BUTTON_FOOTPRINTS[gameId] || { minX: -1.1, maxX: 1.1, minZ: -0.7, maxZ: 0.7, en: 'START', zh: '开始' };
    this.machineId = machineId || `${gameId}_${copyIndex}`;
    this.copyIndex = copyIndex;
    this.gameId = gameId;
    this.accentHex = accentHex;
    this.actionLabelEn = fp.en || actionLabelEn || 'START';
    this.actionLabelZh = fp.zh || actionLabelZh || '开始';
    this.footprint = fp;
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
    this.floatingPopups = [];
    this.lastFloatingText = '';
    this._signDisposers = [];
    this._disposed = false;

    // Machine round state: 'IDLE' | 'PLAYING' | 'RESOLVING'
    this.machineState = 'IDLE';
    this.creditedPlayerId = null;
    this.creditedPlayerName = '';
    this.activeRoundWager = 0;
    this.roundResultSettled = false;
    this.stateTimer = 0;
    this.pendingOutcome = null;

    // Machine-owned savedBet + live multi-digit entry continuation state
    const initialMin = floorCfg?.minBet || 50;
    this.savedBet = initialMin;
    this.betAmount = initialMin; // alias for visual chip-stack helpers
    this.betStep = Math.max(10, Math.round(initialMin / 2));
    this._activelyTyping = false;
    this._pendingTypedBet = initialMin;
    this._typingIdleTimer = 0;

    // Result display & modifier flags
    this.lastMult = 0;
    this.displayedPayout = 0;
    this.targetPayout = 0;
    this.resultBanner = ''; // '' | 'WIN' | 'LOSE' | 'PUSH'
    this.resultDelta = 0;
    this.resultBannerTimer = 0;
    this.limitWarningText = '';
    this.limitWarningTimer = 0;
    this.goldenChipActive = false;
    this.taserBoostActive = false;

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
    this.buildPhysicalMachineBetButton();

    this._signDisposers.push(i18n.registerCanvasSign(() => {
      if (this._disposed) return;
      this.betKeypad?.refreshLanguage();
      this.refreshMachineBetButtonTexture();
      this.redrawBetScreen();
    }, false));
    queueMicrotask(() => {
      if (!this._disposed) this.redrawBetScreen();
    });
  }

  get roundActive() {
    return this.machineState === 'PLAYING' || this.machineState === 'RESOLVING';
  }

  getLocalPlayerId() {
    return this.getNet?.()?.localId || 'local';
  }

  getLocalPlayerName() {
    return this.getNet?.()?.localName || i18n.pick('You', '你');
  }

  getEffectiveMaxBet() {
    const baseMax = this.floorCfg?.maxBet || 1000;
    const itemMax = this.getItems?.()?.getTableMaxBet?.(this.gameId, baseMax) ?? baseMax;
    return this.taserBoostActive ? Math.max(itemMax, baseMax * 5) : itemMax;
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
    this._disposed = true;
    for (const unreg of this._signDisposers) {
      try { unreg(); } catch {}
    }
    this._signDisposers = [];
    if (!this.interact) return;
    for (const m of this.registeredMeshes) {
      this.interact.unregister(m);
    }
    this.registeredMeshes = [];
    for (const p of this.floatingPopups) {
      this.root.remove(p.sprite);
      p.tex?.dispose?.();
      p.mat?.dispose?.();
    }
    this.floatingPopups = [];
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
    const loBody = new THREE.Mesh(createRoundedBoxGeometry(3.3, 0.84, 2.05, 0.06, 3), MATS.lacqueredWood('mahogany'));
    loBody.position.y = 0.44;
    const loTop = new THREE.Mesh(createRoundedBoxGeometry(3.05, 0.06, 1.85, 0.02, 2), MATS.felt('#0f6a3b'));
    loTop.position.y = 0.88;
    const loMarquee = new THREE.Mesh(createRoundedBoxGeometry(3.15, 0.78, 0.2, 0.04, 3), MATS.lacqueredWood('walnut'));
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
    this.redrawMarqueeSign = () => {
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
    };
    i18n.registerCanvasSign(this.redrawMarqueeSign);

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
    const colors = [['#dc2662', '#f8fafc'], ['#2563eb', '#facc15'], ['#16a34a', '#f8fafc']];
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
   * Unified Physical Betting Terminal Console (Reference Redesign: 4×3 Numpad + Scanline Screen + 4×1 Presets)
   * Positioned dynamically outside each machine's exact bounding box (zero clipping).
   */
  buildPhysicalBettingPanel(offset = null) {
    const fp = this.footprint;
    const px = Math.max(fp.maxX + 0.54, offset?.x ?? 0);
    const pz = Math.min(0.56, fp.maxZ - 0.04);
    const rotY = -0.24;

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
      onTripleZero: () => this.handleKeypadTripleZero(),
      onClear: () => this.handleKeypadClear(),
      onPreset: (preset) => this.handleKeypadPreset(preset),
      onKeypadItemUse: () => this.handleKeypadItemInteract(),
    });
    this.keypadGroup.add(this.betKeypad.group);
    this.ledMat = this.betKeypad.ledMat;

    // Optional front-left sidecar pedestal for game-specific mid-round buttons (e.g. Street Craps ROLL)
    // Placed completely clear of mechanismMount, betBtnPod, and betKeypad (zero clipping)
    this.consolePod = new THREE.Group();
    this.consolePod.position.set(fp.minX + 0.34, 0, fp.maxZ + 0.24);
    this.consolePod.visible = false;
    const podFoot = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.155, 0.03, 18), MATS.painted(0x0f172a));
    podFoot.position.y = 0.015;
    const podPost = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.046, 0.90, 14), MATS.brushedSteel());
    podPost.position.y = 0.46;
    this.consolePod.add(podFoot, podPost);

    this.consoleHead = new THREE.Group();
    this.consoleHead.position.set(0, 0.93, 0.01);
    this.consoleHead.rotation.x = -0.50;
    const sideHousing = new THREE.Mesh(createRoundedBoxGeometry(0.46, 0.26, 0.085, 0.018, 3), MATS.painted(0x111827));
    sideHousing.castShadow = true;
    this.consoleHead.add(sideHousing);
    this.consolePod.add(this.consoleHead);
    this.root.add(this.consolePod);
  }

  /**
   * Dedicated Physical 3D Bet Button mounted cleanly in front of every machine (SPIN / DEAL / DROP / START)
   * Places one bet of savedBet on every press; dims and does nothing while a round is active.
   */
  buildPhysicalMachineBetButton() {
    const fp = this.footprint;
    const bx = fp.maxX - 0.24;
    const bz = fp.maxZ + 0.24;

    this.betBtnPod = new THREE.Group();
    this.betBtnPod.position.set(bx, 0, bz);
    this.root.add(this.betBtnPod);

    const darkSteel = MATS.painted(0x0f172a);
    const steel = MATS.brushedSteel();
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.155, 0.03, 20), darkSteel);
    foot.position.y = 0.015;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.046, 0.90, 16), steel);
    post.position.y = 0.46;
    this.betBtnPod.add(foot, post);

    const head = new THREE.Group();
    head.position.set(0, 0.93, 0.01);
    head.rotation.x = -0.50;
    this.betBtnPod.add(head);

    const housing = new THREE.Mesh(createRoundedBoxGeometry(0.36, 0.23, 0.085, 0.018, 3), steel);
    housing.castShadow = true;
    const bezel = new THREE.Mesh(createRoundedBoxGeometry(0.31, 0.18, 0.022, 0.012, 2), MATS.gold());
    bezel.position.z = 0.040;
    head.add(housing, bezel);

    this.betBtnCanvas = document.createElement('canvas');
    this.betBtnCanvas.width = 256;
    this.betBtnCanvas.height = 144;
    this.betBtnTex = new THREE.CanvasTexture(this.betBtnCanvas);
    this.betBtnTex.colorSpace = THREE.SRGBColorSpace;
    this.betBtnTex.anisotropy = 4;

    this.betBtnCapMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
      color: 0x16a34a,
      emissive: 0x16a34a,
      emissiveIntensity: 0.28,
      roughness: 0.28,
      metalness: 0.08,
    }), false);
    this.betBtnLabelMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
      map: this.betBtnTex,
      emissiveMap: this.betBtnTex,
      emissive: 0xffffff,
      emissiveIntensity: 0.52,
      roughness: 0.24,
      metalness: 0.0,
    }), false);

    this.betBtnCapGroup = new THREE.Group();
    this.betBtnBaseZ = 0.060;
    this.betBtnCapGroup.position.z = this.betBtnBaseZ;
    const capMesh = new THREE.Mesh(createRoundedBoxGeometry(0.28, 0.15, 0.036, 0.010, 3), this.betBtnCapMat);
    const labelPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.252, 0.126), this.betBtnLabelMat);
    labelPlane.position.z = 0.0188;
    this.betBtnCapGroup.add(capMesh, labelPlane);
    head.add(this.betBtnCapGroup);

    this.betBtnPressAnim = 0;
    this.betBtnFlashAnim = 0;
    this.refreshMachineBetButtonTexture();

    this.registerControlMesh(this.betBtnCapGroup, {
      label: () => {
        const act = i18n.pick(this.actionLabelEn, this.actionLabelZh);
        if (this.roundActive) {
          return i18n.pick(`${act} (Round in progress)`, `${act}（本局进行中）`);
        }
        return i18n.pick(
          `${act} — Bet ${i18n.formatMoney(this.savedBet)}`,
          `${act} — 下注 ${i18n.formatMoney(this.savedBet)}`
        );
      },
      onInteract: () => {
        if (this.roundActive) return; // dimmed & silent while round is playing
        this.betBtnPressAnim = 1.0;
        this.betBtnFlashAnim = 1.0;
        this.pressBetButton();
      },
    });
  }

  refreshMachineBetButtonTexture() {
    if (!this.betBtnCanvas) return;
    const ctx = this.betBtnCanvas.getContext('2d');
    const w = 256, h = 144;
    ctx.fillStyle = '#15803d';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.85)';
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, w - 12, h - 12);

    const act = i18n.pick(this.actionLabelEn, this.actionLabelZh);
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${act.length > 5 ? 42 : 52}px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(act, w * 0.5, 58, w - 28);

    ctx.fillStyle = '#fef08a';
    ctx.font = `900 28px ${FONT_STACK}`;
    ctx.fillText(`$${Math.round(this.savedBet || 0).toLocaleString('en-US')}`, w * 0.5, 108, w - 28);
    this.betBtnTex.needsUpdate = true;
  }

  addPanelButton(id, hoverLabelFn, enCap, zhCap, x, y, w, h, hex, parentGroup = this.consoleHead, onClickOverride = null, isChoiceButton = false) {
    if (parentGroup === this.consoleHead && this.consolePod) {
      this.consolePod.visible = true;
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
      isBetButton: isChoiceButton,
      press: () => { ctrl.pressAnim = 1.0; ctrl.flashAnim = 1.0; },
    };

    const midRoundAllowedIds = ['CASH_OUT', 'EJECT', 'HIT', 'STAND', 'DOUBLE', 'HOP', 'HIGHER', 'LOWER', 'DRAW', 'ROLL', 'HOLD_0', 'HOLD_1', 'HOLD_2', 'HOLD_3', 'HOLD_4'];
    this.registerControlMesh(btnGroup, {
      label: hoverLabelFn,
      onInteract: () => {
        // Any player can press mid-round buttons; pre-round choice buttons wait while round is running
        if (this.roundActive && !midRoundAllowedIds.includes(id)) {
          this.sound?.playError?.();
          return;
        }
        ctrl.press();
        if (onClickOverride) onClickOverride(ctrl);
      },
    });

    this.controls.push(ctrl);
    this.buttonMap.set(id, ctrl);
    return ctrl;
  }

  // ---- Choice, Reset & Item Hooks (subclasses override) ----
  hasChoiceSelected() {
    return true;
  }

  getBetChoice() {
    return null;
  }

  applyBetChoice(_choice) {
    // Subclasses restore choice state
  }

  resetSavedChoice() {
    // Subclasses clear saved choice on New Day
  }

  onSavedBetChanged(_newBet) {
    // Subclasses with felt chip stacks can update visual stack height
  }

  sendChoiceUpdate() {
    if (this.roundActive) return;
    this.getNet?.()?.sendSetChoice({
      machineId: this.machineId,
      choice: this.getBetChoice(),
    });
    this.redrawBetScreen();
  }

  resetForNewDay(minBet) {
    const nextMin = minBet || this.floorCfg?.minBet || 50;
    this.savedBet = nextMin;
    this.betAmount = nextMin;
    this._activelyTyping = false;
    this._pendingTypedBet = nextMin;
    this._typingIdleTimer = 0;
    this.taserBoostActive = false;
    this.goldenChipActive = false;
    this.resultBanner = '';
    this.resultBannerTimer = 0;
    this.resetSavedChoice();
    this.onSavedBetChanged(this.savedBet);
    this.refreshMachineBetButtonTexture();
    this.redrawBetScreen();
  }

  handleKeypadItemInteract() {
    const held = this.state?.data?.heldItem;
    if (!held) return;
    if (held.id === 'golden_chip' || held.id === 'taser') {
      this.getItems?.()?.useHeldItemOnMachine?.(this.machineId);
    }
  }

  // ---- Live Keypad Input (Immediate Host-Authoritative savedBet, Zero Reservation) ----
  handleKeypadDigit(digit) {
    const base = this._activelyTyping ? this._pendingTypedBet : 0;
    const next = base === 0 ? digit : Math.min(999999999, base * 10 + digit);
    this._activelyTyping = true;
    this._pendingTypedBet = next;
    this._typingIdleTimer = 0;
    this.playMachineTone(520 + digit * 28, 0.045, 'triangle', 0.09);
    this.getNet?.()?.sendSetBet({
      machineId: this.machineId,
      amount: next,
      mode: 'typing',
    });
  }

  handleKeypadTripleZero() {
    const cur = this._activelyTyping ? this._pendingTypedBet : (this.savedBet || 0);
    if (cur <= 0) {
      this.playMachineTone(380, 0.04, 'triangle', 0.07);
      return;
    }
    const next = Math.min(999999999, cur * 1000);
    this._activelyTyping = true;
    this._pendingTypedBet = next;
    this._typingIdleTimer = 0;
    this.playMachineTone(640, 0.055, 'triangle', 0.10, 760);
    this.getNet?.()?.sendSetBet({
      machineId: this.machineId,
      amount: next,
      mode: 'typing',
    });
  }

  handleKeypadClear() {
    this._activelyTyping = true;
    this._pendingTypedBet = 0;
    this._typingIdleTimer = 0;
    this.playMachineTone(340, 0.06, 'sine', 0.08, 240);
    this.getNet?.()?.sendSetBet({
      machineId: this.machineId,
      amount: 0,
      mode: 'clear',
    });
  }

  handleKeypadPreset(preset) {
    this._activelyTyping = false;
    this._typingIdleTimer = 0;
    this.playMachineTone(760, 0.07, 'triangle', 0.11, 940);
    this.getNet?.()?.sendSetBet({
      machineId: this.machineId,
      preset,
      mode: 'preset',
    });
  }

  // ---- Physical Bet Button (Places 1 Bet of savedBet) ----
  pressBetButton() {
    if (this.roundActive) return;
    this._activelyTyping = false;
    this._typingIdleTimer = 0;
    this.playMachineTone(680, 0.07, 'triangle', 0.12, 920);
    this.getNet?.()?.sendPressBet({
      machineId: this.machineId,
    });
  }

  applyMachineState(msg = {}) {
    if (typeof msg.taserBoosted === 'boolean') {
      this.taserBoostActive = msg.taserBoosted;
      this.redrawMarqueeSign?.();
    }
    if (typeof msg.goldenChipFree === 'boolean') {
      this.goldenChipActive = msg.goldenChipFree;
    }
    if (typeof msg.savedBet === 'number') {
      this.savedBet = Math.max(0, Math.round(msg.savedBet));
      if (!this._activelyTyping || msg.notice === 'max') {
        this._pendingTypedBet = this.savedBet;
      }
      if (!this.roundActive) this.betAmount = this.savedBet;
      this.onSavedBetChanged(this.savedBet);
      this.refreshMachineBetButtonTexture();
    }
    if ('choice' in msg) {
      if (msg.choice === null) this.resetSavedChoice();
      else this.applyBetChoice(msg.choice);
    }
    if (msg.notice === 'min') {
      this.betKeypad?.showNotice(i18n.pick('Set to minimum', '已设为最小下注额'), 2.0);
    } else if (msg.notice === 'max') {
      this.betKeypad?.showNotice(i18n.pick('Set to maximum', '已设为最大下注额'), 2.0);
    }
    this.redrawBetScreen();
  }

  showBetRejected(reason) {
    this.sound?.playError?.();
    this.betKeypad?.showError(reason || i18n.pick('Bet rejected', '下注被拒绝'), 2.4);
  }

  showLimitWarning(msg) {
    this.limitWarningText = msg;
    this.limitWarningTimer = 2.0;
    this.sound?.playError?.();
    this.betKeypad?.showError(msg, 2.0);
  }

  /**
   * Called on EVERY player (host & guests) when ROUND_START is received.
   */
  beginSyncedRound({ playerId, playerName, amount, actualDeducted, choice, roundSeed, goldenChip }) {
    if (roundSeed) this.rng = new SeededRNG(roundSeed);
    if (choice !== undefined && choice !== null) this.applyBetChoice(choice);

    this.creditedPlayerId = playerId || 'host';
    this.creditedPlayerName = playerName || 'Player';
    this.betAmount = amount;
    this.activeRoundWager = typeof actualDeducted === 'number' ? actualDeducted : (goldenChip ? 0 : amount);
    this.goldenChipActive = !!goldenChip;
    this.roundResultSettled = false;

    this.machineState = 'PLAYING';
    this.resultBanner = '';
    this.resultBannerTimer = 0;
    this.resultDelta = 0;
    this.displayedPayout = 0;
    this.targetPayout = 0;
    this.ledMode = 'playing';
    this.ledTimer = 0;

    this.redrawBetScreen();
    this.startPhysicalRound(amount, amount >= this.state.data.balance + this.activeRoundWager);
  }

  /**
   * Sends a mid-round action (Hit, Stand, Double, Eject, Hop, Cash Out, Tile) through Host authority.
   * Any player can press mid-round controls — round remains credited to the player who pressed Bet.
   */
  sendSyncedAction(action, data = {}) {
    if (!this.roundActive) {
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

  /** Subclasses call this when physical motion settles -> brief 0.45s hold before immediate settlement & unlock */
  enterResolvingPhase(outcome) {
    this.machineState = 'RESOLVING';
    this.stateTimer = 0.45;
    this.pendingOutcome = outcome;
    this.redrawBetScreen();
  }

  /** Subclasses override this to run their physical 3D round */
  startPhysicalRound(wager, isAllIn) {
    this._fallbackTimer = 1.4;
    this._fallbackWager = wager;
    this._fallbackAllIn = isAllIn;
  }

  /** Spawns rising 3D floating text above the machine: "<name> +$1,200" or "<name> −$500" */
  spawnFloatingResultText(playerName, netDelta) {
    const who = playerName || 'Player';
    const rounded = Math.round(netDelta || 0);
    let text;
    let fg;
    let border;
    if (rounded > 0) {
      text = `${who} +$${rounded.toLocaleString('en-US')}`;
      fg = '#4ade80';
      border = 'rgba(74, 222, 128, 0.85)';
    } else if (rounded < 0) {
      text = `${who} −$${Math.abs(rounded).toLocaleString('en-US')}`;
      fg = '#f87171';
      border = 'rgba(248, 113, 113, 0.85)';
    } else {
      text = `${who} +$0`;
      fg = '#fde047';
      border = 'rgba(250, 204, 21, 0.85)';
    }
    this.lastFloatingText = text;

    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 112;
    const ctx = c.getContext('2d');
    ctx.fillStyle = 'rgba(2, 6, 23, 0.88)';
    ctx.strokeStyle = border;
    ctx.lineWidth = 6;
    const r = 26;
    ctx.beginPath();
    ctx.moveTo(r + 6, 8);
    ctx.lineTo(506 - r, 8);
    ctx.quadraticCurveTo(506, 8, 506, 8 + r);
    ctx.lineTo(506, 104 - r);
    ctx.quadraticCurveTo(506, 104, 506 - r, 104);
    ctx.lineTo(r + 6, 104);
    ctx.quadraticCurveTo(6, 104, 6, 104 - r);
    ctx.lineTo(6, 8 + r);
    ctx.quadraticCurveTo(6, 8, r + 6, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = fg;
    ctx.font = `900 38px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 58, 470);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.renderOrder = 950;
    const startY = (this.marqueeY || 2.28) + 0.56;
    sprite.position.set(0, startY, 0);
    sprite.scale.set(1.95, 0.43, 1);
    this.root.add(sprite);
    this.floatingPopups.push({ sprite, mat, tex, t: 0, dur: 2.4, startY });
  }

  /** Settles round, updates shared bank & per-player P&L (host/offline ONLY), spawns floating text, and immediately unlocks IDLE */
  finishPhysicalRound({ bet, payout, won, isAllIn = false, mult = null, extra = null }) {
    // Immediately return machineState to IDLE so the bet button lights right back up!
    this.machineState = 'IDLE';
    this.betAmount = this.savedBet;
    this.onSavedBetChanged(this.savedBet);

    const isAuth = this.state.isAuthority();
    if (!isAuth) {
      // Guest waits for (or already applied) authoritative ROUND_END from Host
      this.goldenChipActive = false;
      this.redrawBetScreen();
      return;
    }

    const prevTickets = this.state.data.tickets;
    const mod = this.getItems?.()?.applyBetModifiers?.({ bet, payout, won }) || { finalPayout: payout, notes: [] };
    const finalPayout = Math.round(mod.finalPayout);
    const finalMult = bet > 0 ? finalPayout / bet : (mult ?? 0);
    const finalWon = finalPayout > this.activeRoundWager;
    const netDelta = finalPayout - this.activeRoundWager;

    this.lastMult = finalMult;
    this.displayedPayout = 0;
    this.targetPayout = finalPayout;
    this.resultDelta = netDelta;
    this.resultBanner = netDelta > 0 ? 'WIN' : (netDelta === 0 ? 'PUSH' : 'LOSE');
    this.resultBannerTimer = 2.6;
    this.roundResultSettled = true;

    if (finalPayout > 0) {
      this.state.addBalance(finalPayout, i18n.tableName(this.gameId), this.creditedPlayerName);
    }
    this.state.recordPlayerPayout?.(this.creditedPlayerId, this.creditedPlayerName, finalPayout);
    this.state.recordBetOutcome({
      gameId: this.gameId,
      bet,
      payout: finalPayout,
      won: finalWon,
      isAllIn,
      mult: mult ?? finalMult,
      extra,
    });

    const ticketDelta = this.state.data.tickets - prevTickets;
    const net = this.getNet?.();
    if (net?.role === 'host') {
      net.broadcastBankEvent(finalPayout, i18n.tableName(this.gameId), this.creditedPlayerName, ticketDelta);
      net.broadcast({
        type: 'ROUND_END',
        machineId: this.machineId,
        playerId: this.creditedPlayerId,
        playerName: this.creditedPlayerName,
        bet,
        actualWager: this.activeRoundWager,
        payout: finalPayout,
        netDelta,
        won: finalWon,
        mult: finalMult,
        bank: this.state.data.balance,
        tickets: this.state.data.tickets,
        playerStats: this.state.data.playerStats,
        notes: mod.notes || [],
      });
      net.broadcast({
        type: 'MACHINE_STATE',
        machineId: this.machineId,
        savedBet: this.savedBet,
        choice: this.getBetChoice(),
        roundState: 'IDLE',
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

    this.goldenChipActive = false;
    this.spawnFloatingResultText(this.creditedPlayerName, netDelta);
    this.triggerRoundEndFX(finalMult, finalWon);
    this.redrawBetScreen();
  }

  triggerRoundEndFX(finalMult, finalWon) {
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
  }

  applyAuthoritativeRoundEnd(msg) {
    if (this.state.isAuthority()) return;
    const bet = typeof msg.bet === 'number' ? msg.bet : this.savedBet;
    const actualWager = typeof msg.actualWager === 'number' ? msg.actualWager : this.activeRoundWager;
    const finalPayout = Math.round(msg.payout || 0);
    const netDelta = typeof msg.netDelta === 'number' ? msg.netDelta : (finalPayout - actualWager);

    this.machineState = 'IDLE';
    this.betAmount = this.savedBet;
    this.onSavedBetChanged(this.savedBet);

    this.targetPayout = finalPayout;
    this.displayedPayout = finalPayout;
    this.lastMult = typeof msg.mult === 'number' ? msg.mult : (bet > 0 ? finalPayout / bet : 0);
    this.resultDelta = netDelta;
    this.resultBanner = netDelta > 0 ? 'WIN' : (netDelta === 0 ? 'PUSH' : 'LOSE');
    this.resultBannerTimer = 2.6;
    this.goldenChipActive = false;

    if (msg.playerStats) {
      this.state.applyAuthoritativePlayerStats?.(msg.playerStats);
    }
    if (typeof msg.bank === 'number' || typeof msg.tickets === 'number') {
      this.state.applyAuthoritativeBank({
        bank: msg.bank,
        tickets: msg.tickets,
        delta: 0,
        ticketDelta: 0,
      });
    }

    if (!this.roundResultSettled) {
      this.roundResultSettled = true;
      this.spawnFloatingResultText(msg.playerName || this.creditedPlayerName, netDelta);
      this.triggerRoundEndFX(this.lastMult, netDelta > 0);
    }
    this.redrawBetScreen();
  }

  getExtraScreenLine() {
    return '';
  }

  redrawBetScreen() {
    if (!this.betKeypad) return;
    let statusKind = 'available';
    let statusDetail = '';
    if (this.roundActive) {
      statusKind = 'playing';
    } else if (this.resultBannerTimer > 0 && this.resultBanner === 'WIN') {
      statusKind = 'win';
      statusDetail = `${i18n.pick('WIN', '赢')} +${i18n.formatMoney(this.resultDelta)} (${this.lastMult.toFixed(1)}×)`;
    } else if (this.resultBannerTimer > 0 && this.resultBanner === 'PUSH') {
      statusKind = 'win';
      statusDetail = i18n.pick('PUSH (+$0)', '平局 (+$0)');
    } else if (this.resultBannerTimer > 0 && this.resultBanner === 'LOSE') {
      statusKind = 'lose';
      statusDetail = `${i18n.pick('LOSE', '输')} −${i18n.formatMoney(Math.abs(this.resultDelta))}`;
    }

    this.betKeypad.setState({
      savedBet: this.savedBet,
      choiceHint: this.getExtraScreenLine(),
      statusKind,
      statusDetail,
      taserBoosted: this.taserBoostActive,
      goldenChipFree: this.goldenChipActive,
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
    // 1. After short pause in digit typing, next digit starts a fresh bet entry cleanly
    if (this._activelyTyping) {
      this._typingIdleTimer += dt;
      if (this._typingIdleTimer >= TYPING_CONTINUATION_SEC) {
        this._activelyTyping = false;
        this._typingIdleTimer = 0;
        this._pendingTypedBet = this.savedBet;
      }
    }

    // 2. Always animate rising floating P&L popups above the machine
    for (let i = this.floatingPopups.length - 1; i >= 0; i--) {
      const p = this.floatingPopups[i];
      p.t += dt;
      const u = Math.min(1, p.t / p.dur);
      p.sprite.position.y = p.startY + u * 0.62;
      p.mat.opacity = u > 0.7 ? Math.max(0, 1 - (u - 0.7) / 0.3) : 1.0;
      if (p.t >= p.dur) {
        this.root.remove(p.sprite);
        p.tex?.dispose?.();
        p.mat?.dispose?.();
        this.floatingPopups.splice(i, 1);
      }
    }

    if (this.resultBannerTimer > 0) {
      this.resultBannerTimer = Math.max(0, this.resultBannerTimer - dt);
      if (this.resultBannerTimer === 0) {
        this.resultBanner = '';
        this.redrawBetScreen();
      }
    }

    // Always tick keypad timers (cursor blink & 2s clamp notices) while typing or showing notices
    if (this.betKeypad && (this.isTyping || this.betKeypad.noticeTimer > 0 || this.betKeypad.errorTimer > 0)) {
      this.betKeypad.update(dt);
    }

    const lp = this.getListenerPos();
    const dist = lp ? this.getWorldPos().distanceTo(lp) : 0;

    // Pause idle cosmetic animations for off-screen machines
    if (isOffScreen && this.machineState === 'IDLE') {
      return;
    }

    this.attractTime += dt;

    // Throttle distant idle machines (>18m) to maintain 60 fps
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

    // RESOLVING -> immediate settlement & IDLE unlock
    if (this.machineState === 'RESOLVING') {
      this.stateTimer -= dt;
      if (this.stateTimer <= 0 && this.pendingOutcome) {
        const out = this.pendingOutcome;
        this.pendingOutcome = null;
        this.finishPhysicalRound(out);
      }
    }

    if (this.limitWarningTimer > 0) {
      this.limitWarningTimer -= dt;
      if (this.limitWarningTimer <= 0) this.limitWarningText = '';
    }

    if (this.betKeypad && !(this.isTyping || this.betKeypad.noticeTimer > 0 || this.betKeypad.errorTimer > 0)) {
      this.betKeypad.update(dt);
    }

    // Animate & dim physical Machine Bet Button when roundActive is true
    if (this.betBtnCapGroup) {
      if (this.betBtnPressAnim > 0) this.betBtnPressAnim = Math.max(0, this.betBtnPressAnim - dt * 12);
      if (this.betBtnFlashAnim > 0) this.betBtnFlashAnim = Math.max(0, this.betBtnFlashAnim - dt * 6);
      this.betBtnCapGroup.position.z = this.betBtnBaseZ - Math.sin(this.betBtnPressAnim * Math.PI) * 0.008;
      if (this.roundActive) {
        this.betBtnCapMat.color.setHex(0x1e293b);
        this.betBtnCapMat.emissiveIntensity = 0.02;
        this.betBtnLabelMat.emissiveIntensity = 0.06;
      } else {
        this.betBtnCapMat.color.setHex(0x16a34a);
        this.betBtnCapMat.emissiveIntensity = 0.28 + this.betBtnFlashAnim * 0.65;
        this.betBtnLabelMat.emissiveIntensity = 0.52 + this.betBtnFlashAnim * 0.55;
      }
    }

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

    // Payout count-up
    if (this.displayedPayout < this.targetPayout) {
      this.displayedPayout = Math.min(this.targetPayout, this.displayedPayout + Math.max(10, this.targetPayout * dt * 2.6));
      this.redrawBetScreen();
    }

    // Panel buttons press-in & dim choice buttons while roundActive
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
