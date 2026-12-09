import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { i18n } from '../i18n.js';
import { MATS, createChipTexture, createRoundedBoxGeometry, createHighResLathe, FONT_STACK } from '../materials.js';

/**
 * Shared Diegetic 3D Machine Base (Step 2 Spec)
 * - 7-state machine: IDLE -> BETTING -> LOCKED -> PLAYING -> RESOLVING -> PAYOUT -> IDLE
 * - 4.0 m walk-away reservation release during BETTING
 * - Slanted 0.52 m bet panel at ~1.0 m height with physical buttons (−, +, MIN, ½, ×2, MAX, ALL-IN, round lit Action)
 * - 7 mm press-in (~80 ms) & spring-back, click sound, flash, dimmed bet buttons when LOCKED/PLAYING
 * - 2-press ALL-IN within 3.0 s (red blink + screen confirm)
 * - Taser-aware floor min/max limit warnings in red on the 3D screen
 * - Positional idle / playing / win / big-win / loss audio + teammate round sync hook
 */
export class MachineBase {
  constructor({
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
    this.reservedPlayerName = '';
    this.stateTimer = 0;
    this.pendingOutcome = null;

    // Betting state
    this.betAmount = floorCfg?.minBet || 50;
    this.betStep = Math.max(10, Math.round((floorCfg?.minBet || 50) / 2));
    this.lastMult = 0;
    this.displayedPayout = 0;
    this.targetPayout = 0;
    this.resultBanner = ''; // '' | 'WIN' | 'LOSE' | 'PUSH'
    this.resultDelta = 0;
    this.limitWarningText = '';
    this.limitWarningTimer = 0;

    // 2-press ALL-IN within 3.0 s
    this.allInArmed = false;
    this.allInTimer = 0;

    // Visual & Audio timers
    this.ledMode = 'idle'; // 'idle' | 'playing' | 'win' | 'loss' | 'bigwin'
    this.ledTimer = 0;
    this.attractTime = Math.random() * 10;
    this.idleSoundTimer = 2.5 + Math.random() * 4;
    this._worldPos = new THREE.Vector3();

    // LOD wrapper for default cabinet shell
    this.lod = new THREE.LOD();
    this.hiShell = new THREE.Group();
    this.loShell = new THREE.Group();
    this.lod.addLevel(this.hiShell, 0);
    this.lod.addLevel(this.loShell, 18);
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

    i18n.registerCanvasSign(() => this.redrawBetScreen());
  }

  get roundActive() {
    return this.machineState === 'LOCKED' || this.machineState === 'PLAYING' || this.machineState === 'RESOLVING' || this.machineState === 'PAYOUT';
  }

  getEffectiveMaxBet() {
    const baseMax = this.floorCfg?.maxBet || 1000;
    return this.getItems?.()?.getTableMaxBet?.(this.gameId, baseMax) ?? baseMax;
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
    const matGeo = createRoundedBoxGeometry(3.85, 0.02, 2.75, 0.008, 2);
    const floorMat = new THREE.Mesh(matGeo, MATS.carpet(this.floorCfg?.floor || 1));
    floorMat.position.set(0, 0.01, 0.15);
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
      const title = i18n.tableName(this.gameId);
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
   * Standard Slanted Physical Bet Panel (~0.56 m wide at ~0.98 m height)
   * Buttons: −, +, MIN, ½, ×2, MAX, ALL-IN, and a larger round lit main action button.
   */
  buildPhysicalBettingPanel(offset = null) {
    const px = offset ? offset.x : 1.72;
    const pz = offset ? offset.z : 0.68;
    const rotY = offset?.rotY !== undefined ? offset.rotY : -0.32;

    this.keypadGroup = new THREE.Group();
    this.keypadGroup.position.set(px, 0, pz);
    this.keypadGroup.rotation.y = rotY;
    this.root.add(this.keypadGroup);

    const standBaseProfile = [
      [0.30, 0.0], [0.29, 0.035], [0.22, 0.07], [0.12, 0.10], [0.065, 0.15],
    ];
    const base = new THREE.Mesh(createHighResLathe(standBaseProfile, 48), MATS.brushedSteel());
    const baseTrim = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.013, 12, 48), MATS.gold());
    baseTrim.rotation.x = Math.PI / 2;
    baseTrim.position.y = 0.05;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.062, 0.80, 36), MATS.chrome());
    post.position.y = 0.52;
    const neckCollar = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.014, 12, 36), MATS.gold());
    neckCollar.rotation.x = Math.PI / 2;
    neckCollar.position.y = 0.88;

    this.consoleHead = new THREE.Group();
    this.consoleHead.position.set(0, 0.98, 0.04);
    this.consoleHead.rotation.x = -0.62;
    this.keypadGroup.add(base, baseTrim, post, neckCollar, this.consoleHead);

    const housing = new THREE.Mesh(createRoundedBoxGeometry(0.62, 0.72, 0.11, 0.025, 4), MATS.painted(0x111827));
    housing.castShadow = true;
    const bezelTrim = new THREE.Mesh(createRoundedBoxGeometry(0.645, 0.745, 0.035, 0.018, 3), MATS.brushedSteel());
    bezelTrim.position.z = -0.018;
    this.consoleHead.add(housing, bezelTrim);

    // Status LED strip
    this.ledMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
      color: this.accentHex,
      emissive: this.accentHex,
      emissiveIntensity: CONFIG.RENDER.EMISSIVE_INTENSITY_NEON,
      roughness: CONFIG.RENDER.ROUGHNESS.plastic,
      metalness: 0.0,
    }), false);
    const ledStrip = new THREE.Mesh(createRoundedBoxGeometry(0.54, 0.03, 0.03, 0.01, 3), this.ledMat);
    ledStrip.position.set(0, 0.325, 0.06);
    this.consoleHead.add(ledStrip);

    // 3D Status Screen
    this.kpCanvas = document.createElement('canvas');
    this.kpCanvas.width = 420;
    this.kpCanvas.height = 180;
    this.kpCtx = this.kpCanvas.getContext('2d');
    this.kpTex = new THREE.CanvasTexture(this.kpCanvas);
    this.kpTex.colorSpace = THREE.SRGBColorSpace;
    const screenMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
      map: this.kpTex,
      emissiveMap: this.kpTex,
      emissive: new THREE.Color(0xe2e8f0),
      emissiveIntensity: CONFIG.RENDER.EMISSIVE_INTENSITY_SIGN,
      roughness: 0.35,
      metalness: 0.0,
    }), false);
    const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.23), screenMat);
    screenMesh.position.set(0, 0.18, 0.06);
    this.consoleHead.add(screenMesh);

    // Row 1: − , + , ½ , ×2
    this.addPanelButton('MINUS', () => `-${i18n.formatMoney(this.betStep)}`, '−', '−', -0.20, -0.01, 0.118, 0.072, 0x334155, this.consoleHead, null, true);
    this.addPanelButton('PLUS',  () => `+${i18n.formatMoney(this.betStep)}`, '+', '+', -0.067, -0.01, 0.118, 0.072, 0x334155, this.consoleHead, null, true);
    this.addPanelButton('HALF',  () => i18n.pick('½ Bet', '减半'), '½', '½', 0.067, -0.01, 0.118, 0.072, 0x1e293b, this.consoleHead, null, true);
    this.addPanelButton('DBL',   () => i18n.pick('×2 Bet', '翻倍'), '×2', '×2', 0.20, -0.01, 0.118, 0.072, 0x1e293b, this.consoleHead, null, true);

    // Row 2: MIN , MAX , ALL-IN
    this.addPanelButton('MIN',   () => i18n.pick('Min Bet', '最小'), 'MIN', '最小', -0.20, -0.102, 0.118, 0.072, 0x1e293b, this.consoleHead, null, true);
    this.addPanelButton('MAX',   () => i18n.pick('Max Bet', '最大'), 'MAX', '最大', -0.067, -0.102, 0.118, 0.072, 0x1e293b, this.consoleHead, null, true);
    this.addPanelButton('ALLIN', () => (this.allInArmed ? i18n.pick('Confirm All-in', '确认梭哈') : i18n.pick('All-in', '梭哈')), 'ALL-IN', '梭哈', 0.133, -0.102, 0.252, 0.072, 0xd97706, this.consoleHead, null, true);

    // Row 3: Larger Round Lit Main Action Button
    this.addRoundActionButton(
      'PLAY',
      () => i18n.pick(this.actionLabelEn, this.actionLabelZh),
      this.actionLabelEn,
      this.actionLabelZh,
      0, -0.245, 0.088, 0x16a34a
    );
  }

  addRoundActionButton(id, hoverLabelFn, enCap, zhCap, x, y, radius, hex, parentGroup = this.consoleHead, onClickOverride = null) {
    const c = document.createElement('canvas');
    c.width = 160; c.height = 160;
    const ctx = c.getContext('2d');
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const drawCap = () => {
      const txt = i18n.getLang() === 'zh-CN' ? zhCap : enCap;
      ctx.clearRect(0, 0, 160, 160);
      ctx.beginPath();
      ctx.arc(80, 80, 74, 0, Math.PI * 2);
      ctx.fillStyle = '#' + hex.toString(16).padStart(6, '0');
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${txt.length > 4 ? 26 : 34}px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(txt, 80, 82, 128);
      tex.needsUpdate = true;
    };
    i18n.registerCanvasSign(drawCap);

    const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius + 0.014, radius + 0.018, 0.022, 36), MATS.gold());
    rim.rotation.x = Math.PI / 2;
    rim.position.set(x, y, 0.058);
    parentGroup.add(rim);

    const capMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
      color: hex,
      emissive: new THREE.Color(hex),
      emissiveIntensity: 0.45,
      roughness: CONFIG.RENDER.ROUGHNESS.plastic,
      metalness: 0.0,
    }), false);
    const labelMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.35,
      transparent: true,
      roughness: CONFIG.RENDER.ROUGHNESS.plastic,
      metalness: 0.0,
    }), false);

    const btnGroup = new THREE.Group();
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 1.03, 0.032, 36), capMat);
    cyl.rotation.x = Math.PI / 2;
    const face = new THREE.Mesh(new THREE.CircleGeometry(radius * 0.92, 36), labelMat);
    face.position.z = 0.017;
    btnGroup.add(cyl, face);
    btnGroup.position.set(x, y, 0.072);
    parentGroup.add(btnGroup);

    const ctrl = {
      id,
      mesh: btnGroup,
      capMat,
      labelMat,
      baseZ: 0.072,
      baseEmissive: 0.45,
      pressAnim: 0,
      flashAnim: 0,
      selected: false,
      isBetButton: false,
      press: () => { ctrl.pressAnim = 1.0; ctrl.flashAnim = 1.0; },
    };
    this.registerControlMesh(btnGroup, {
      label: hoverLabelFn,
      onInteract: () => {
        if (this.roundActive) {
          if (this.onMidRoundAction?.()) {
            ctrl.press();
            return;
          }
          this.sound?.playError?.();
          return;
        }
        ctrl.press();
        if (onClickOverride) onClickOverride(ctrl);
        else this.handleBetPanelInput(id);
      },
    });
    this.controls.push(ctrl);
    this.buttonMap.set(id, ctrl);
    return ctrl;
  }

  addPanelButton(id, hoverLabelFn, enCap, zhCap, x, y, w, h, hex, parentGroup = this.consoleHead, onClickOverride = null, isBetButton = false) {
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

    this.registerControlMesh(btnGroup, {
      label: hoverLabelFn,
      onInteract: () => {
        if (this.roundActive && !['CASH_OUT', 'HIT', 'STAND', 'DOUBLE', 'HOP', 'HIGHER', 'LOWER', 'DRAW', 'HOLD_0', 'HOLD_1', 'HOLD_2', 'HOLD_3', 'HOLD_4'].includes(id)) {
          this.sound?.playError?.();
          return;
        }
        ctrl.press();
        if (onClickOverride) onClickOverride(ctrl);
        else this.handleBetPanelInput(id);
      },
    });

    this.controls.push(ctrl);
    this.buttonMap.set(id, ctrl);
    return ctrl;
  }

  enterBettingState() {
    if (this.machineState === 'IDLE') {
      this.machineState = 'BETTING';
      this.reservedPlayerName = this.getNet?.()?.localName || i18n.pick('You', '你');
      this.redrawBetScreen();
    }
  }

  showLimitWarning(msg) {
    this.limitWarningText = msg;
    this.limitWarningTimer = 1.8;
    this.sound?.playError?.();
    this.redrawBetScreen();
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

  clampBet(v) {
    const bal = this.state.data.balance;
    const hi = Math.min(this.getEffectiveMaxBet(), bal);
    const lo = Math.min(this.floorCfg.minBet, bal);
    return Math.max(lo, Math.min(hi, Math.round(v)));
  }

  handleBetPanelInput(id) {
    this.enterBettingState();
    const bal = this.state.data.balance;
    if (id !== 'ALLIN') {
      this.allInArmed = false;
      this.allInTimer = 0;
    }
    if (id === 'MINUS') {
      this.betAmount = this.clampBetWithWarning(this.betAmount - this.betStep);
    } else if (id === 'PLUS') {
      this.betAmount = this.clampBetWithWarning(this.betAmount + this.betStep);
    } else if (id === 'MIN') {
      this.betAmount = this.clampBet(this.floorCfg.minBet);
    } else if (id === 'HALF') {
      this.betAmount = this.clampBetWithWarning(this.betAmount / 2);
    } else if (id === 'DBL') {
      this.betAmount = this.clampBetWithWarning(this.betAmount * 2);
    } else if (id === 'MAX') {
      this.betAmount = this.clampBet(this.getEffectiveMaxBet());
    } else if (id === 'ALLIN') {
      if (bal <= 0) {
        this.showLimitWarning(i18n.pick('No funds!', '余额不足！'));
        return;
      }
      if (!this.allInArmed) {
        this.allInArmed = true;
        this.allInTimer = 3.0;
        this.betAmount = bal;
        this.playMachineTone(660, 0.08, 'triangle', 0.14);
      } else {
        this.allInArmed = false;
        this.allInTimer = 0;
        this.betAmount = bal;
        this.tryStartRound(this.betAmount, true);
      }
    } else if (id === 'PLAY') {
      this.tryStartRound(this.betAmount, this.betAmount >= bal);
    }
    this.redrawBetScreen();
  }

  tryStartRound(bet, isAllIn = false) {
    if (this.roundActive) {
      this.sound?.playError?.();
      return false;
    }
    const bal = this.state.data.balance;
    const wager = Math.round(bet);
    if (wager < Math.min(this.floorCfg.minBet, bal)) {
      this.showLimitWarning(i18n.pick(`Min bet ${i18n.formatMoney(this.floorCfg.minBet)}`, `最小下注 ${i18n.formatMoney(this.floorCfg.minBet)}`));
      return false;
    }
    if (wager > bal || wager <= 0) {
      this.showLimitWarning(i18n.pick('Insufficient funds', '余额不足'));
      return false;
    }
    if (!isAllIn && wager > this.getEffectiveMaxBet()) {
      this.showLimitWarning(i18n.pick(`Max bet ${i18n.formatMoney(this.getEffectiveMaxBet())}`, `最大下注 ${i18n.formatMoney(this.getEffectiveMaxBet())}`));
      return false;
    }

    // LOCKED state: immediately deduct bet & reserve
    this.machineState = 'LOCKED';
    this.reservedPlayerName = this.getNet?.()?.localName || i18n.pick('You', '你');
    this.resultBanner = '';
    this.resultDelta = 0;
    this.displayedPayout = 0;
    this.targetPayout = 0;
    this.ledMode = 'playing';
    this.ledTimer = 0;
    this.state.addBalance(-wager);
    this.redrawBetScreen();

    this.machineState = 'PLAYING';
    this.startPhysicalRound(wager, isAllIn);
    return true;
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

  /** Remote co-op teammate spectator replay hook */
  triggerRemoteMachineFX(payload) {
    if (!payload) return;
    const worldPos = this.getWorldPos().clone();
    worldPos.y += 1.4;
    this.ledMode = payload.won ? 'win' : 'loss';
    this.ledTimer = payload.won ? 2.0 : 1.4;
    if (payload.won) {
      this.particles?.emitCoins(worldPos, 18);
      this.sound?.playPositionalWin?.(worldPos, this.getListenerPos(), false);
    } else {
      this.sound?.playPositionalLose?.(worldPos, this.getListenerPos());
    }
  }

  /** Executes PAYOUT state: bank + HUD update, win/big-win/loss FX, then transitions back to IDLE */
  finishPhysicalRound({ bet, payout, won, isAllIn = false, mult = null }) {
    this.machineState = 'PAYOUT';
    this.stateTimer = 1.6;

    const mod = this.getItems?.()?.applyBetModifiers?.({ bet, payout, won }) || { finalPayout: payout };
    const finalPayout = Math.round(mod.finalPayout);
    const finalMult = mult !== null ? (bet > 0 ? finalPayout / bet : mult) : (bet > 0 ? finalPayout / bet : 0);
    const finalWon = finalPayout > bet;

    this.lastMult = finalMult;
    this.displayedPayout = 0;
    this.targetPayout = finalPayout;
    this.resultDelta = finalPayout - bet;
    this.resultBanner = finalWon ? 'WIN' : (finalPayout > 0 ? 'PUSH' : 'LOSE');

    if (finalPayout > 0) {
      this.state.addBalance(finalPayout, i18n.tableName(this.gameId));
    }
    this.state.recordBetOutcome({
      gameId: this.gameId,
      bet,
      payout: finalPayout,
      won: finalWon,
      isAllIn,
    });
    this.getNet?.()?.sendMachinePlay?.({ gameId: this.gameId, bet, payout: finalPayout, won: finalWon });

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
    if (this.state.data.balance <= 0) {
      setTimeout(() => {
        if (this.state.data.balance <= 0 && this.state.data.phase === 'casino') {
          this.state.settleDay('bankrupt');
        }
      }, 900);
    }
  }

  getExtraScreenLine() {
    return '';
  }

  redrawBetScreen() {
    const ctx = this.kpCtx;
    const w = this.kpCanvas.width;
    const h = this.kpCanvas.height;
    ctx.fillStyle = '#020617';
    ctx.fillRect(0, 0, w, h);

    const borderCol = (this.allInArmed || this.limitWarningTimer > 0)
      ? '#ef4444'
      : (this.ledMode === 'win' || this.ledMode === 'bigwin'
        ? '#facc15'
        : (this.ledMode === 'loss' ? '#ef4444' : '#38bdf8'));
    ctx.strokeStyle = borderCol;
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, w - 8, h - 8);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#94a3b8';
    ctx.font = `700 22px ${FONT_STACK}`;
    const betLbl = i18n.pick('BET', '下注');
    const nameTag = this.reservedPlayerName ? ` · ${this.reservedPlayerName}` : '';
    ctx.fillText(`${betLbl}: ${i18n.formatMoney(this.betAmount)}${nameTag}`, 18, 36, w - 36);

    if (this.limitWarningTimer > 0) {
      ctx.fillStyle = '#f87171';
      ctx.font = `900 26px ${FONT_STACK}`;
      ctx.fillText(`⚠ ${this.limitWarningText}`, 18, 92, w - 36);
    } else if (this.allInArmed) {
      ctx.fillStyle = '#f87171';
      ctx.font = `900 25px ${FONT_STACK}`;
      ctx.fillText(
        i18n.pick(`⚠ PRESS AGAIN (${Math.ceil(this.allInTimer)}s)`, `⚠ 再次按压确认 (${Math.ceil(this.allInTimer)}秒)`),
        18, 92, w - 36
      );
    } else if (this.machineState === 'IDLE' && !this.resultBanner) {
      ctx.fillStyle = '#facc15';
      ctx.font = `900 32px ${FONT_STACK}`;
      ctx.fillText(i18n.pick('PLAY ME', '来玩'), 18, 94, w - 36);
    } else if (this.machineState === 'LOCKED' || this.machineState === 'PLAYING') {
      ctx.fillStyle = '#38bdf8';
      ctx.font = `900 26px ${FONT_STACK}`;
      ctx.fillText(i18n.pick(`PLAYING: ${this.reservedPlayerName}`, `进行中：${this.reservedPlayerName}`), 18, 92, w - 36);
    } else if (this.machineState === 'RESOLVING') {
      ctx.fillStyle = '#fde047';
      ctx.font = `900 28px ${FONT_STACK}`;
      ctx.fillText(i18n.pick('RESULT...', '结算中...'), 18, 92, w - 36);
    } else if (this.resultBanner === 'WIN') {
      ctx.fillStyle = '#4ade80';
      ctx.font = `900 30px ${FONT_STACK}`;
      ctx.fillText(`${i18n.pick('WIN', '赢')} +${i18n.formatMoney(this.displayedPayout || this.targetPayout)} (${this.lastMult.toFixed(1)}×)`, 18, 94, w - 36);
    } else if (this.resultBanner === 'PUSH') {
      ctx.fillStyle = '#38bdf8';
      ctx.font = `900 28px ${FONT_STACK}`;
      ctx.fillText(`${i18n.pick('RETURN', '返还')} ${i18n.formatMoney(this.displayedPayout || this.targetPayout)}`, 18, 94, w - 36);
    } else if (this.resultBanner === 'LOSE') {
      ctx.fillStyle = '#f87171';
      ctx.font = `900 30px ${FONT_STACK}`;
      ctx.fillText(`${i18n.pick('LOSE', '输')} -${i18n.formatMoney(Math.abs(this.resultDelta))}`, 18, 94, w - 36);
    } else {
      ctx.fillStyle = '#facc15';
      ctx.font = `900 26px ${FONT_STACK}`;
      ctx.fillText(i18n.t('signs.keypadMult', { mult: this.lastMult.toFixed(1) }), 18, 92, w - 36);
    }

    const extra = this.getExtraScreenLine();
    ctx.fillStyle = extra ? '#fde047' : '#34d399';
    ctx.font = `700 20px ${FONT_STACK}`;
    ctx.fillText(
      extra || `${i18n.pick('BAL', '余额')}: ${i18n.formatMoney(this.state?.data?.balance ?? 0)}`,
      18, 148, w - 36
    );
    this.kpTex.needsUpdate = true;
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

  update(dt) {
    this.attractTime += dt;

    // 4.0 m walk-away reservation release during BETTING
    if (this.machineState === 'BETTING') {
      const lp = this.getListenerPos();
      if (lp && this.getWorldPos().distanceTo(lp) > 4.0) {
        this.machineState = 'IDLE';
        this.reservedPlayerName = '';
        this.allInArmed = false;
        this.allInTimer = 0;
        this.redrawBetScreen();
      }
    }

    // Subtle positional idle attract sound
    if (this.machineState === 'IDLE') {
      this.idleSoundTimer -= dt;
      if (this.idleSoundTimer <= 0) {
        this.idleSoundTimer = 4.5 + Math.random() * 4.5;
        this.sound?.playPositionalIdle?.(this.getWorldPos(), this.getListenerPos());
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
        this.reservedPlayerName = '';
        this.redrawBetScreen();
      }
    }

    if (this.limitWarningTimer > 0) {
      this.limitWarningTimer -= dt;
      if (this.limitWarningTimer <= 0) {
        this.limitWarningText = '';
        this.redrawBetScreen();
      }
    }

    // 3-second ALL-IN confirmation timeout + red blink
    if (this.allInArmed) {
      const prevSec = Math.ceil(this.allInTimer);
      this.allInTimer -= dt;
      const allInCtrl = this.buttonMap.get('ALLIN');
      if (allInCtrl) {
        const blink = Math.sin(this.attractTime * 16) > 0;
        allInCtrl.capMat.emissive.setHex(blink ? 0xef4444 : 0x7f1d1d);
        allInCtrl.capMat.emissiveIntensity = blink ? 1.5 : 0.4;
      }
      if (this.allInTimer <= 0) {
        this.allInArmed = false;
        this.allInTimer = 0;
        if (allInCtrl) {
          allInCtrl.capMat.emissive.setHex(0x000000);
          allInCtrl.capMat.emissiveIntensity = 0;
        }
        this.redrawBetScreen();
      } else if (Math.ceil(this.allInTimer) !== prevSec) {
        this.redrawBetScreen();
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

      if (!(c.id === 'ALLIN' && this.allInArmed)) {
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
      }
      const targetZ = c.baseZ - Math.sin(c.pressAnim * Math.PI) * 0.008;
      c.mesh.position.z += (targetZ - c.mesh.position.z) * Math.min(1, dt * 32);
    }

    this.updatePhysicalRound(dt);
  }
}
