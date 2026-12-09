import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { i18n } from '../i18n.js';
import { MATS, createChipTexture, FONT_STACK } from '../materials.js';

/**
 * Shared 3D Gambling Machine Base + Physical 3D Keypad Stand (Phase U2)
 * Every machine inherits or wraps this base:
 * - Multi-part bevelled/trimmed PBR cabinet (lacquered wood, brushed chrome, gold trim, rivets, chip stacks)
 * - Lit bilingual marquee sign framed by instanced chasing bulbs + idle attract animation
 * - Physical 3D Keypad Stand next to the machine with pressable buttons (0-9, CLR, MIN, 1/2, x2, MAX, 2-step ALL-IN, PLAY),
 *   a live canvas display (Bet / Mult / Balance / All-In confirm prompt), and a win/loss LED strip
 * - Eased celebration/letdown FX (green/red LED flash, coin burst, payout count-up, 10x+ big win confetti + camera shake + flash)
 */
export class MachineBase {
  constructor({ gameId, accentHex = 0xfacc15, floorCfg, state, sound, particles, player, postfx, onPlayRound, onOpenOptions }) {
    this.gameId = gameId;
    this.accentHex = accentHex;
    this.floorCfg = floorCfg;
    this.state = state;
    this.sound = sound;
    this.particles = particles;
    this.player = player;
    this.postfx = postfx;
    this.onPlayRound = onPlayRound;
    this.onOpenOptions = onOpenOptions;

    this.root = new THREE.Group();
    this.controls = [];
    this.buttonMap = new Map();

    // Keypad state
    this.betAmount = floorCfg?.minBet || 50;
    this.lastMult = 0;
    this.displayedPayout = 0;
    this.targetPayout = 0;
    this.allInArmed = false;
    this.statusBanner = '';
    this.ledMode = 'idle'; // 'idle' | 'win' | 'loss' | 'bigwin'
    this.ledTimer = 0;
    this.attractTime = Math.random() * 10;

    this.buildCabinet();
    this.buildMarqueeWithChasingBulbs();
    this.buildPhysicalKeypadStand();
    this.buildChipStacks();

    i18n.registerCanvasSign(() => this.redrawKeypadScreen());
  }

  buildCabinet() {
    // Stepped bevelled mahogany base + brushed chrome plinth + gold molding
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.22, 2.3), MATS.brushedSteel());
    plinth.position.y = 0.11;
    plinth.castShadow = true;
    plinth.receiveShadow = true;

    const body = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.88, 2.0), MATS.lacqueredWood('mahogany'));
    body.position.y = 0.66;
    body.castShadow = true;
    body.receiveShadow = true;

    const goldRim = new THREE.Mesh(new THREE.BoxGeometry(3.32, 0.09, 2.12), MATS.gold());
    goldRim.position.y = 1.12;

    const feltTop = new THREE.Mesh(new THREE.BoxGeometry(3.02, 0.04, 1.82), MATS.felt('#0f6a3b'));
    feltTop.position.y = 1.16;
    feltTop.receiveShadow = true;

    // Corner brass rivets
    const rivetGeo = new THREE.SphereGeometry(0.038, 8, 8);
    for (const sx of [-1.52, 1.52]) {
      for (const sz of [-0.94, 0.94]) {
        const rv = new THREE.Mesh(rivetGeo, MATS.gold());
        rv.position.set(sx, 1.13, sz);
        this.root.add(rv);
      }
    }

    // Back vertical riser pillars supporting marquee
    const pillarGeo = new THREE.CylinderGeometry(0.08, 0.1, 2.0, 12);
    const pL = new THREE.Mesh(pillarGeo, MATS.chrome());
    pL.position.set(-1.35, 2.1, -0.82);
    const pR = new THREE.Mesh(pillarGeo, MATS.chrome());
    pR.position.set(1.35, 2.1, -0.82);

    this.root.add(plinth, body, goldRim, feltTop, pL, pR);

    // Mount point for game-specific 3D mechanism (Phases U3a-U5)
    this.mechanismMount = new THREE.Group();
    this.mechanismMount.position.set(0, 1.18, 0);
    this.root.add(this.mechanismMount);
  }

  buildMarqueeWithChasingBulbs() {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(3.15, 0.96, 0.18), MATS.lacqueredWood('walnut'));
    frame.position.set(0, 3.05, -0.82);
    this.root.add(frame);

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
      const sub = `${i18n.formatMoney(this.floorCfg.minBet)} – ${i18n.formatMoney(this.floorCfg.maxBet)}`;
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
      ctx.fillStyle = '#f8fafc';
      ctx.font = `700 22px ${FONT_STACK}`;
      ctx.fillText(sub, 256, 118, 464);
      tex.needsUpdate = true;
    });

    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(2.94, 0.8),
      new THREE.MeshStandardMaterial({
        map: tex,
        emissiveMap: tex,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 0.72,
        roughness: 0.25,
      })
    );
    face.position.set(0, 3.05, -0.72);
    this.root.add(face);

    // Instanced chasing marquee bulbs around the sign frame
    const bulbPositions = [];
    for (let i = 0; i < 10; i++) bulbPositions.push([-1.45 + i * (2.9 / 9), 3.49, -0.71]);
    for (let i = 0; i < 10; i++) bulbPositions.push([1.45 - i * (2.9 / 9), 2.61, -0.71]);
    for (let i = 1; i < 4; i++) bulbPositions.push([-1.45, 2.61 + i * (0.88 / 4), -0.71]);
    for (let i = 1; i < 4; i++) bulbPositions.push([1.45, 3.49 - i * (0.88 / 4), -0.71]);

    this.bulbPositions = bulbPositions;
    this.bulbMesh = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.042, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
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
    const chipGeo = new THREE.CylinderGeometry(0.085, 0.085, 0.022, 14);
    const colors = [
      ['#ef4444', '#ffffff'],
      ['#3b82f6', '#facc15'],
      ['#22c55e', '#ffffff'],
    ];
    colors.forEach(([c1, c2], idx) => {
      const mat = new THREE.MeshStandardMaterial({ map: createChipTexture(c1, c2), roughness: 0.35, metalness: 0.15 });
      const count = 4 + (idx % 3);
      for (let h = 0; h < count; h++) {
        const chip = new THREE.Mesh(chipGeo, mat);
        chip.position.set(-1.26 + idx * 0.19, 1.19 + h * 0.024, 0.72 + (idx % 2) * 0.14);
        this.root.add(chip);
      }
    });
  }

  buildPhysicalKeypadStand() {
    this.keypadGroup = new THREE.Group();
    this.keypadGroup.position.set(1.92, 0, 0.75);
    this.keypadGroup.rotation.y = -0.28;
    this.root.add(this.keypadGroup);

    // Brushed steel base & post
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.08, 16), MATS.brushedSteel());
    base.position.y = 0.04;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.08, 1.05, 12), MATS.chrome());
    post.position.y = 0.56;

    // Angled console head
    this.consoleHead = new THREE.Group();
    this.consoleHead.position.set(0, 1.12, 0.04);
    this.consoleHead.rotation.x = -0.45;
    this.keypadGroup.add(base, post, this.consoleHead);

    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.86, 0.14), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.55 }));
    housing.castShadow = true;
    this.consoleHead.add(housing);

    // Win/Loss LED strip framing top of keypad
    this.ledMat = new THREE.MeshStandardMaterial({
      color: this.accentHex,
      emissive: this.accentHex,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    });
    const ledStrip = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.04, 0.04), this.ledMat);
    ledStrip.position.set(0, 0.40, 0.07);
    this.consoleHead.add(ledStrip);

    // Live keypad screen canvas (Bet / Mult / All-In confirm)
    this.kpCanvas = document.createElement('canvas');
    this.kpCanvas.width = 384;
    this.kpCanvas.height = 160;
    this.kpCtx = this.kpCanvas.getContext('2d');
    this.kpTex = new THREE.CanvasTexture(this.kpCanvas);
    this.kpTex.colorSpace = THREE.SRGBColorSpace;
    const screenMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.66, 0.26),
      new THREE.MeshStandardMaterial({ map: this.kpTex, emissiveMap: this.kpTex, emissive: 0xffffff, emissiveIntensity: 0.75, roughness: 0.15 })
    );
    screenMesh.position.set(0, 0.22, 0.075);
    this.consoleHead.add(screenMesh);

    // Physical 3D pressable buttons grid
    const btnRows = [
      [{ id: 'MIN', label: 'MIN', col: 0x334155 }, { id: 'HALF', label: '½', col: 0x334155 }, { id: 'DBL', label: '×2', col: 0x334155 }, { id: 'MAX', label: 'MAX', col: 0x334155 }],
      [{ id: '7', label: '7', col: 0x1e293b }, { id: '8', label: '8', col: 0x1e293b }, { id: '9', label: '9', col: 0x1e293b }, { id: 'CLR', label: 'C', col: 0x991b1b }],
      [{ id: '4', label: '4', col: 0x1e293b }, { id: '5', label: '5', col: 0x1e293b }, { id: '6', label: '6', col: 0x1e293b }, { id: 'ALLIN', label: 'ALL-IN', col: 0xd97706 }],
      [{ id: '1', label: '1', col: 0x1e293b }, { id: '2', label: '2', col: 0x1e293b }, { id: '3', label: '3', col: 0x1e293b }, { id: '0', label: '0', col: 0x1e293b }],
    ];

    btnRows.forEach((row, rIdx) => {
      row.forEach((b, cIdx) => {
        const bx = -0.24 + cIdx * 0.16;
        const by = 0.01 - rIdx * 0.095;
        this.addKeypadButton(b.id, b.label, bx, by, 0.14, 0.078, b.col);
      });
    });
    // Wide Green PLAY / BET button at bottom
    this.addKeypadButton('PLAY', 'BET', 0, -0.365, 0.64, 0.085, 0x16a34a);
  }

  addKeypadButton(id, label, x, y, w, h, hex) {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 64;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#' + hex.toString(16).padStart(6, '0');
    ctx.fillRect(0, 0, 128, 64);
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 124, 60);
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${label.length > 4 ? 22 : 28}px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 64, 34);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;

    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35, metalness: 0.15, emissive: new THREE.Color(0x000000), emissiveIntensity: 0 });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.045), mat);
    mesh.position.set(x, y, 0.085);
    this.consoleHead.add(mesh);

    const ctrl = {
      id,
      mesh,
      baseZ: 0.085,
      pressAnim: 0,
      hovered: false,
      setHover: (flag) => {
        ctrl.hovered = flag;
        mat.emissive.setHex(flag ? 0x38bdf8 : 0x000000);
        mat.emissiveIntensity = flag ? 0.55 : 0;
      },
      press: () => {
        ctrl.pressAnim = 1.0;
      },
      onClick: () => this.handleKeypadInput(id),
    };
    mesh.userData.machineControl = ctrl;
    this.controls.push(ctrl);
    this.buttonMap.set(id, ctrl);
  }

  pressKeypadKey(id) {
    const ctrl = this.buttonMap.get(id);
    if (ctrl) {
      this.sound?.playClick();
      ctrl.press();
      ctrl.onClick();
    }
  }

  clampBet(v) {
    const bal = this.state.data.balance;
    const hi = Math.min(this.floorCfg.maxBet, bal);
    const lo = Math.min(this.floorCfg.minBet, bal);
    return Math.max(lo, Math.min(hi, Math.round(v)));
  }

  handleKeypadInput(id) {
    const bal = this.state.data.balance;
    if (id !== 'ALLIN') this.allInArmed = false;

    if (id >= '0' && id <= '9') {
      const next = Number(`${this.betAmount === this.floorCfg.minBet ? '' : this.betAmount}${id}`);
      this.betAmount = Math.min(bal, Math.max(0, next));
    } else if (id === 'CLR') {
      this.betAmount = Math.min(this.floorCfg.minBet, bal);
    } else if (id === 'MIN') {
      this.betAmount = this.clampBet(this.floorCfg.minBet);
    } else if (id === 'HALF') {
      this.betAmount = this.clampBet(this.betAmount / 2);
    } else if (id === 'DBL') {
      this.betAmount = this.clampBet(this.betAmount * 2);
    } else if (id === 'MAX') {
      this.betAmount = this.clampBet(this.floorCfg.maxBet);
    } else if (id === 'ALLIN') {
      if (!this.allInArmed) {
        this.allInArmed = true;
        this.betAmount = bal;
        this.sound?.tone(660, 0.08, 'triangle', 0.12);
      } else {
        this.allInArmed = false;
        this.betAmount = bal;
        this.onPlayRound?.(this.betAmount, true);
      }
    } else if (id === 'PLAY') {
      if (this.betAmount > 0 && this.betAmount <= bal) {
        this.onPlayRound?.(this.betAmount, this.betAmount >= bal);
      } else {
        this.sound?.playError?.();
      }
    }
    this.redrawKeypadScreen();
  }

  redrawKeypadScreen() {
    const ctx = this.kpCtx;
    ctx.fillStyle = '#020617';
    ctx.fillRect(0, 0, 384, 160);
    ctx.strokeStyle = this.allInArmed ? '#f59e0b' : (this.ledMode === 'win' || this.ledMode === 'bigwin' ? '#22c55e' : (this.ledMode === 'loss' ? '#ef4444' : '#38bdf8'));
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 376, 152);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#94a3b8';
    ctx.font = `700 20px ${FONT_STACK}`;
    ctx.fillText(i18n.t('signs.keypadBet', { amount: i18n.formatMoney(this.betAmount) }), 18, 38);

    ctx.fillStyle = '#facc15';
    ctx.font = `900 28px ${FONT_STACK}`;
    const multTxt = this.displayedPayout > 0
      ? `+${i18n.formatMoney(this.displayedPayout)} (${this.lastMult.toFixed(1)}×)`
      : i18n.t('signs.keypadMult', { mult: this.lastMult.toFixed(1) });
    ctx.fillText(multTxt, 18, 82, 348);

    if (this.allInArmed) {
      ctx.fillStyle = '#fbbf24';
      ctx.font = `900 20px ${FONT_STACK}`;
      ctx.fillText(i18n.getLang() === 'zh-CN' ? '⚠ 再次点击 ALL-IN 确认梭哈' : '⚠ PRESS ALL-IN AGAIN TO CONFIRM', 18, 130, 348);
    } else {
      ctx.fillStyle = '#34d399';
      ctx.font = `700 18px ${FONT_STACK}`;
      ctx.fillText(`BAL: ${i18n.formatMoney(this.state?.data?.balance ?? 0)}`, 18, 130, 348);
    }
    this.kpTex.needsUpdate = true;
  }

  triggerResultFX({ bet, payout, won }) {
    const mult = bet > 0 ? payout / bet : 0;
    this.lastMult = mult;
    this.displayedPayout = 0;
    this.targetPayout = payout;
    const worldPos = new THREE.Vector3();
    this.root.getWorldPosition(worldPos);
    worldPos.y += 1.65;

    if (mult >= 10) {
      this.ledMode = 'bigwin';
      this.ledTimer = 3.2;
      this.particles?.emitCoins(worldPos, 40);
      this.particles?.emitConfetti(worldPos, 70);
      this.player?.addShake?.(0.24, 0.58);
      this.postfx?.triggerFlash?.(0.65);
    } else if (won) {
      this.ledMode = 'win';
      this.ledTimer = 2.0;
      this.particles?.emitCoins(worldPos, 22);
    } else {
      this.ledMode = 'loss';
      this.ledTimer = 1.4;
    }
    this.redrawKeypadScreen();
  }

  getInteractiveControls() {
    return this.controls;
  }

  getFocusCameraPose() {
    this.root.updateMatrixWorld(true);
    const camLocal = new THREE.Vector3(0.58, 1.92, 2.55);
    const lookLocal = new THREE.Vector3(0.42, 1.38, 0.15);
    return {
      position: camLocal.applyMatrix4(this.root.matrixWorld),
      lookAt: lookLocal.applyMatrix4(this.root.matrixWorld),
    };
  }

  update(dt) {
    this.attractTime += dt;

    // Chasing bulbs around marquee
    const col = new THREE.Color();
    const n = this.bulbPositions.length;
    const chaseIdx = Math.floor(this.attractTime * 10) % n;
    for (let i = 0; i < n; i++) {
      const lit = (i === chaseIdx) || ((i + Math.floor(n / 2)) % n === chaseIdx) || (this.ledMode === 'bigwin' && Math.floor(this.attractTime * 16) % 2 === 0);
      if (this.ledMode === 'win' || this.ledMode === 'bigwin') {
        col.setHex(lit ? 0x4ade80 : 0xfacc15);
      } else if (this.ledMode === 'loss') {
        col.setHex(lit ? 0xef4444 : 0x7f1d1d);
      } else {
        col.setHex(lit ? 0xffffff : this.accentHex);
      }
      this.bulbMesh.setColorAt(i, col);
    }
    if (this.bulbMesh.instanceColor) this.bulbMesh.instanceColor.needsUpdate = true;

    // LED strip win/loss flash
    if (this.ledTimer > 0) {
      this.ledTimer -= dt;
      const pulse = 0.9 + Math.abs(Math.sin(this.attractTime * 14)) * 1.8;
      const hex = this.ledMode === 'loss' ? 0xef4444 : 0x22c55e;
      this.ledMat.color.setHex(hex);
      this.ledMat.emissive.setHex(hex);
      this.ledMat.emissiveIntensity = pulse;
      if (this.ledTimer <= 0) {
        this.ledMode = 'idle';
        this.ledMat.color.setHex(this.accentHex);
        this.ledMat.emissive.setHex(this.accentHex);
        this.ledMat.emissiveIntensity = 1.2;
        this.redrawKeypadScreen();
      }
    }

    // Payout count-up on keypad screen
    if (this.displayedPayout < this.targetPayout) {
      this.displayedPayout = Math.min(this.targetPayout, this.displayedPayout + Math.max(10, this.targetPayout * dt * 2.2));
      this.redrawKeypadScreen();
    }

    // Physical button press-down & hover lift
    for (const c of this.controls) {
      if (c.pressAnim > 0) c.pressAnim = Math.max(0, c.pressAnim - dt * 8);
      const targetZ = c.baseZ + (c.hovered ? 0.012 : 0) - Math.sin(c.pressAnim * Math.PI) * 0.022;
      c.mesh.position.z += (targetZ - c.mesh.position.z) * Math.min(1, dt * 24);
    }
  }
}
