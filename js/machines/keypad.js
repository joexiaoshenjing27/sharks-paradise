import * as THREE from 'three';
import { i18n } from '../i18n.js';
import { MATS, FONT_STACK, createRoundedBoxGeometry } from '../materials.js';

/**
 * Unified Physical Betting Terminal Console (Reference Redesign)
 * - Landscape console on a central dark metal pedestal (~1.02m height, tilted ~25° toward player)
 * - Left 4×3 chunky cream cushion numpad: 1–9, C (red), 0, 000
 * - Center recessed dark CRT/LED display: MIN / MAX + large glowing red scanline $AMOUNT + status/error
 * - Right 4×1 glowing golden-amber preset keys: MIN (最小), 1/4, 1/2, ALL IN (全仓)
 * - Every button is live and host-authoritative (no reservation, no separate confirm step)
 */
export class BetKeypad {
  constructor({
    machineId,
    gameNameFn,
    copyIndex = 1,
    minBet = 50,
    maxBet = 1000,
    accentHex = 0x38bdf8,
    registerControl,
    onKeyDigit,
    onTripleZero,
    onClear,
    onPreset,
    onKeypadItemUse,
  }) {
    this.machineId = machineId;
    this.gameNameFn = gameNameFn;
    this.copyIndex = copyIndex;
    this.minBet = minBet;
    this.maxBet = maxBet;
    this.effectiveMaxBet = maxBet;
    this.accentHex = accentHex;
    this.registerControl = registerControl;
    this.onKeyDigit = onKeyDigit;
    this.onTripleZero = onTripleZero;
    this.onClear = onClear;
    this.onPreset = onPreset;
    this.onKeypadItemUse = onKeypadItemUse;

    this.savedBet = minBet;
    this.statusKind = 'available'; // 'available' | 'playing' | 'win' | 'lose'
    this.statusDetail = '';
    this.choiceHint = '';
    this.errorText = '';
    this.errorTimer = 0;
    this.noticeText = '';
    this.noticeTimer = 0;
    this.taserBoosted = false;
    this.goldenChipFree = false;
    this.keys = [];

    this.group = new THREE.Group();
    this.buildPhysicalModel();
    this.redrawDisplay();
  }

  buildPhysicalModel() {
    const casingMat = MATS.satinMetal(0x272830);
    const recessMat = MATS.satinMetal(0x14151a);
    const postMat = MATS.bronze(0x4c3a26);
    const footMat = MATS.satinMetal(0x15161c);
    const brassMat = MATS.gold();

    // Weighted floor base plate + brass collar + central brushed bronze pedestal post
    const foot = new THREE.Mesh(createRoundedBoxGeometry(0.32, 0.034, 0.26, 0.014, 3), footMat);
    foot.position.set(0, 0.017, 0);
    const collar = new THREE.Mesh(createRoundedBoxGeometry(0.11, 0.024, 0.11, 0.008, 2), brassMat);
    collar.position.set(0, 0.042, -0.02);
    const pole = new THREE.Mesh(createRoundedBoxGeometry(0.068, 0.88, 0.068, 0.012, 3), postMat);
    pole.position.set(0, 0.47, -0.02);
    // Neck bracket linking post cleanly into rear of tilted casing
    const neck = new THREE.Mesh(createRoundedBoxGeometry(0.14, 0.11, 0.08, 0.012, 2), postMat);
    neck.position.set(0, 0.91, -0.02);
    this.group.add(foot, collar, pole, neck);

    // Landscape console head tilted ~25 degrees toward player (-0.44 rad)
    this.head = new THREE.Group();
    this.head.position.set(0, 1.03, 0.01);
    this.head.rotation.x = -0.44;
    this.group.add(this.head);

    // Outer wide brushed gunmetal rectangular casing with brass corner bolts
    const casing = new THREE.Mesh(createRoundedBoxGeometry(0.78, 0.46, 0.090, 0.018, 4), casingMat);
    casing.castShadow = true;
    this.head.add(casing);

    const screwGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.008, 12);
    for (const [sx, sy] of [[-0.365, 0.205], [0.365, 0.205], [-0.365, -0.205], [0.365, -0.205]]) {
      const sc = new THREE.Mesh(screwGeo, brassMat);
      sc.rotation.x = Math.PI / 2;
      sc.position.set(sx, sy, 0.046);
      this.head.add(sc);
    }

    // Recessed inner dark tray
    const tray = new THREE.Mesh(createRoundedBoxGeometry(0.742, 0.424, 0.016, 0.010, 2), recessMat);
    tray.position.z = 0.042;
    this.head.add(tray);

    // Subtle accent LED strip along top edge (kept for win/loss feedback compatibility)
    this.ledMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
      color: this.accentHex,
      emissive: this.accentHex,
      emissiveIntensity: 0.72,
      roughness: 0.24,
    }), false);
    const ledBar = new THREE.Mesh(createRoundedBoxGeometry(0.24, 0.012, 0.018, 0.004, 2), this.ledMat);
    ledBar.position.set(0.103, 0.224, 0.044);
    this.head.add(ledBar);

    // Center recessed vertical CRT/LED display screen (X = +0.103, W = 0.262, H = 0.392)
    const screenFrame = new THREE.Mesh(createRoundedBoxGeometry(0.278, 0.408, 0.014, 0.008, 2), recessMat);
    screenFrame.position.set(0.103, 0, 0.046);
    this.head.add(screenFrame);

    this.dispCanvas = document.createElement('canvas');
    this.dispCanvas.width = 384;
    this.dispCanvas.height = 576;
    this.dispCtx = this.dispCanvas.getContext('2d');
    this.dispTex = new THREE.CanvasTexture(this.dispCanvas);
    this.dispTex.colorSpace = THREE.SRGBColorSpace;
    this.dispTex.anisotropy = 4;
    this.dispMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
      map: this.dispTex,
      emissiveMap: this.dispTex,
      emissive: 0xffffff,
      emissiveIntensity: 0.88,
      roughness: 0.22,
      metalness: 0.04,
    }), false);
    this.screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.262, 0.392), this.dispMat);
    this.screenMesh.position.set(0.103, 0, 0.055);
    this.head.add(this.screenMesh);

    // Aiming Golden Chip or Taser at the screen applies item to this machine
    if (this.onKeypadItemUse) {
      this.registerControl(this.screenMesh, {
        label: () => i18n.pick(
          `${this.gameNameFn()} #${this.copyIndex} Terminal (BET ${i18n.formatMoney(this.savedBet)})`,
          `${this.gameNameFn()} #${this.copyIndex} 下注终端（当前 ${i18n.formatMoney(this.savedBet)}）`
        ),
        onInteract: () => this.onKeypadItemUse(),
      });
    }

    // ---- LEFT ZONE: 4×3 Chunky Cushion Numpad (calibrated matte-ivory contrast, zero bloom washout) ----
    const creamBg = '#b8b0a2';
    const redBg = '#991b1b';
    const amberBg = '#c87d14';

    const numpadLayout = [
      [{ id: '1',   en: '1',   zh: '1',   bg: creamBg, fg: '#141216', kind: 'digit', val: 1 },
       { id: '2',   en: '2',   zh: '2',   bg: creamBg, fg: '#141216', kind: 'digit', val: 2 },
       { id: '3',   en: '3',   zh: '3',   bg: creamBg, fg: '#141216', kind: 'digit', val: 3 }],
      [{ id: '4',   en: '4',   zh: '4',   bg: creamBg, fg: '#141216', kind: 'digit', val: 4 },
       { id: '5',   en: '5',   zh: '5',   bg: creamBg, fg: '#141216', kind: 'digit', val: 5 },
       { id: '6',   en: '6',   zh: '6',   bg: creamBg, fg: '#141216', kind: 'digit', val: 6 }],
      [{ id: '7',   en: '7',   zh: '7',   bg: creamBg, fg: '#141216', kind: 'digit', val: 7 },
       { id: '8',   en: '8',   zh: '8',   bg: creamBg, fg: '#141216', kind: 'digit', val: 8 },
       { id: '9',   en: '9',   zh: '9',   bg: creamBg, fg: '#141216', kind: 'digit', val: 9 }],
      [{ id: 'C',   en: 'C',   zh: 'C',   bg: redBg,   fg: '#ffffff', kind: 'clear' },
       { id: '0',   en: '0',   zh: '0',   bg: creamBg, fg: '#141216', kind: 'digit', val: 0 },
       { id: '000', en: '000', zh: '000', bg: creamBg, fg: '#141216', kind: 'triple_zero' }],
    ];

    const colXs = [-0.307, -0.203, -0.099];
    const rowYs = [0.153, 0.051, -0.051, -0.153];

    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 3; c++) {
        this.addCushionKey(numpadLayout[r][c], colXs[c], rowYs[r], 0.094, 0.092);
      }
    }

    // ---- RIGHT ZONE: 4×1 Glowing Golden-Amber Preset Keys (MIN, 1/4, 1/2, ALL IN) ----
    const presetSpecs = [
      { id: 'MIN',     en: 'MIN',    zh: '最小', bg: amberBg, fg: '#141216', kind: 'preset', preset: 'min' },
      { id: 'QUARTER', en: '1/4',    zh: '1/4',  bg: amberBg, fg: '#141216', kind: 'preset', preset: 'quarter' },
      { id: 'HALF',    en: '1/2',    zh: '1/2',  bg: amberBg, fg: '#141216', kind: 'preset', preset: 'half' },
      { id: 'ALL_IN',  en: 'ALL IN', zh: '全仓', bg: amberBg, fg: '#141216', kind: 'preset', preset: 'all_in' },
    ];
    for (let r = 0; r < 4; r++) {
      this.addCushionKey(presetSpecs[r], 0.308, rowYs[r], 0.104, 0.092);
    }
  }

  addCushionKey(spec, kx, ky, kw, kh) {
    const keyGroup = new THREE.Group();
    keyGroup.position.set(kx, ky, 0.050);
    this.head.add(keyGroup);

    const capGroup = new THREE.Group();
    const baseZ = 0.015;
    capGroup.position.z = baseZ;
    keyGroup.add(capGroup);

    const isPreset = spec.kind === 'preset';
    const isClear = spec.kind === 'clear';
    const baseBodyEmissive = isPreset ? 0.12 : (isClear ? 0.08 : 0.0);
    const baseLabelEmissive = isPreset ? 0.10 : (isClear ? 0.14 : 0.02);

    const capBodyMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
      color: new THREE.Color(spec.bg),
      emissive: new THREE.Color(spec.bg),
      emissiveIntensity: baseBodyEmissive,
      roughness: isPreset ? 0.56 : 0.68,
      metalness: 0.02,
    }), false);

    // Puffy cushion-shaped rounded keycap matching the reference image
    const capMesh = new THREE.Mesh(createRoundedBoxGeometry(kw, kh, 0.036, 0.014, 4), capBodyMat);
    capMesh.castShadow = true;
    capGroup.add(capMesh);

    const capTex = this.makeKeyTexture(spec.en, spec.zh, spec.bg, spec.fg, isPreset, isClear);
    const labelMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
      map: capTex,
      emissiveMap: capTex,
      emissive: 0xffffff,
      emissiveIntensity: baseLabelEmissive,
      roughness: 0.86,
      metalness: 0.0,
      transparent: true,
    }), false);

    // Flat label plane sits cleanly on the front face; skip BackSide outline on the plane so only the rounded keycap gets the yellow hover border
    const labelPlane = new THREE.Mesh(new THREE.PlaneGeometry(kw * 0.78, kh * 0.74), labelMat);
    labelPlane.position.z = 0.0185;
    labelPlane.userData._isOutline = true;
    capGroup.add(labelPlane);

    const keyObj = {
      spec,
      capGroup,
      capBodyMat,
      labelMat,
      baseZ,
      baseBodyEmissive,
      baseLabelEmissive,
      pressAnim: 0,
      flashAnim: 0,
      refreshTex: () => {
        const oldTex = labelMat.map;
        const nextTex = this.makeKeyTexture(spec.en, spec.zh, spec.bg, spec.fg, isPreset, isClear);
        labelMat.map = nextTex;
        labelMat.emissiveMap = nextTex;
        labelMat.needsUpdate = true;
        oldTex?.dispose?.();
      },
    };
    this.keys.push(keyObj);

    this.registerControl(capGroup, {
      label: () => {
        if (spec.kind === 'clear') return i18n.pick('Clear Bet ($0)', '清零下注额 ($0)');
        if (spec.kind === 'triple_zero') return i18n.pick('Append 000 (×1,000)', '追加 000 (×1,000)');
        if (spec.kind === 'preset') {
          if (spec.preset === 'min') return i18n.pick('Set Minimum Bet', '设为最小下注额');
          if (spec.preset === 'quarter') return i18n.pick('Bet 1/4 of Bank', '下注账户的 1/4');
          if (spec.preset === 'half') return i18n.pick('Bet 1/2 of Bank', '下注账户的 1/2');
          return i18n.pick('ALL IN (Up to Table Max)', '全仓押注（不超过机台上限）');
        }
        return i18n.pick(`Key ${spec.en}`, `数字键 ${spec.en}`);
      },
      onInteract: () => {
        keyObj.pressAnim = 1.0;
        keyObj.flashAnim = 1.0;
        if (spec.kind === 'digit') this.onKeyDigit?.(spec.val);
        else if (spec.kind === 'triple_zero') this.onTripleZero?.();
        else if (spec.kind === 'clear') this.onClear?.();
        else if (spec.kind === 'preset') this.onPreset?.(spec.preset);
      },
    });
  }

  makeKeyTexture(en, zh, bg, fg, isPreset = false, isClear = false) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 224;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 256, 224);

    // Subtle soft cushion radial sheen matching the keycap color so edges blend seamlessly
    const grad = ctx.createRadialGradient(116, 90, 12, 128, 112, 150);
    if (isPreset) {
      grad.addColorStop(0, '#fde047');
      grad.addColorStop(0.7, '#f59e0b');
      grad.addColorStop(1, '#d97706');
    } else if (isClear) {
      grad.addColorStop(0, '#dc2626');
      grad.addColorStop(1, '#b91c1c');
    } else {
      grad.addColorStop(0, '#e5e0d6');
      grad.addColorStop(1, '#d1cabd');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 224);

    ctx.fillStyle = fg;
    const label = i18n.pick(en, zh);
    let fontSize = 112;
    if (label.length >= 6) fontSize = 54;
    else if (label.length >= 4) fontSize = 68;
    else if (label.length === 3) fontSize = 80;
    else if (label.length === 2) fontSize = 86;
    ctx.font = `900 ${fontSize}px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 128, 116, 226);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  }

  refreshLanguage() {
    for (const k of this.keys) k.refreshTex();
    this.redrawDisplay();
  }

  setState(patch = {}) {
    Object.assign(this, patch);
    this.redrawDisplay();
  }

  showError(msg, duration = 2.4) {
    this.errorText = msg || '';
    this.errorTimer = duration;
    this.redrawDisplay();
  }

  showNotice(msg, duration = 2.0) {
    this.noticeText = msg || '';
    this.noticeTimer = duration;
    this.errorTimer = 0;
    this.redrawDisplay();
  }

  formatScreenAmount(n) {
    const v = Math.max(0, Math.round(n || 0));
    if (v >= 1_000_000_000) return '$' + (v / 1_000_000_000).toFixed(v % 1_000_000_000 === 0 ? 0 : 2) + 'B';
    if (v >= 10_000_000) return '$' + (v / 1_000_000).toFixed(v % 1_000_000 === 0 ? 0 : 1) + 'M';
    return '$' + v.toLocaleString('en-US');
  }

  redrawDisplay() {
    const ctx = this.dispCtx;
    const w = 384, h = 576;

    // Deep matte black-charcoal CRT background
    ctx.fillStyle = '#0d0b0f';
    ctx.fillRect(0, 0, w, h);

    // Subtle CRT vignette
    const vig = ctx.createRadialGradient(w * 0.5, h * 0.52, 30, w * 0.5, h * 0.52, 310);
    vig.addColorStop(0, 'rgba(239, 68, 68, 0.06)');
    vig.addColorStop(1, 'rgba(0, 0, 0, 0.35)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    // Subtle border accent on active error / notice
    if (this.errorTimer > 0) {
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 6;
      ctx.strokeRect(4, 4, w - 8, h - 8);
    } else if (this.noticeTimer > 0) {
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 6;
      ctx.strokeRect(4, 4, w - 8, h - 8);
    }

    // Compact top machine identifier
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#71717a';
    ctx.font = `800 20px ${FONT_STACK}`;
    ctx.fillText(`${this.gameNameFn()} #${this.copyIndex}`, w * 0.5, 36, w - 28);

    // Upper block: MIN / MAX (matching reference "最小: $..." / "最大: $...")
    ctx.fillStyle = '#f4f4f5';
    ctx.font = `800 30px ${FONT_STACK}`;
    ctx.fillText(`${i18n.pick('MIN', '最小')}: ${i18n.formatMoney(this.minBet)}`, w * 0.5, 102, w - 28);

    ctx.fillStyle = this.taserBoosted ? '#38bdf8' : '#f4f4f5';
    const maxTag = this.taserBoosted ? i18n.pick('MAX⚡', '最大⚡') : i18n.pick('MAX', '最大');
    ctx.fillText(`${maxTag}: ${i18n.formatMoney(this.effectiveMaxBet)}`, w * 0.5, 146, w - 28);

    // Centerpiece: HUGE glowing red scanline $AMOUNT (matching reference "$0")
    const amtStr = this.formatScreenAmount(this.savedBet);
    let digitFont = 136;
    if (amtStr.length >= 9) digitFont = 62;
    else if (amtStr.length >= 7) digitFont = 76;
    else if (amtStr.length >= 5) digitFont = 96;
    else if (amtStr.length === 4) digitFont = 112;
    else if (amtStr.length === 3) digitFont = 124;

    const mainColor = this.goldenChipFree ? '#facc15' : '#ef3b3b';
    const glowColor = this.goldenChipFree ? 'rgba(250, 204, 21, 0.55)' : 'rgba(239, 59, 59, 0.55)';
    ctx.save();
    ctx.font = `900 ${digitFont}px ${FONT_STACK}`;
    ctx.fillStyle = mainColor;
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = 22;
    ctx.fillText(amtStr, w * 0.5, 308, w - 24);
    ctx.shadowBlur = 0;
    ctx.fillText(amtStr, w * 0.5, 308, w - 24);
    ctx.restore();

    // Signature horizontal CRT scanlines slicing across MIN/MAX and the huge red digits
    ctx.fillStyle = 'rgba(13, 11, 15, 0.44)';
    for (let y = 72; y < 404; y += 7) {
      ctx.fillRect(8, y, w - 16, 3);
    }

    // Golden Chip armed badge or compact choice hint
    if (this.goldenChipFree) {
      ctx.fillStyle = '#fde047';
      ctx.font = `900 22px ${FONT_STACK}`;
      ctx.fillText(i18n.pick('★ GOLDEN CHIP: FREE ★', '★ 黄金筹码：免本金 ★'), w * 0.5, 434, w - 24);
    } else if (this.choiceHint) {
      ctx.fillStyle = '#a1a1aa';
      ctx.font = `800 20px ${FONT_STACK}`;
      ctx.fillText(this.choiceHint, w * 0.5, 434, w - 24);
    }

    // Bottom feedback strip: Error / 2s Clamp Notice / Round Status
    if (this.errorTimer > 0 && this.errorText) {
      ctx.fillStyle = 'rgba(127, 29, 29, 0.72)';
      ctx.fillRect(14, 474, w - 28, 76);
      ctx.fillStyle = '#fca5a5';
      ctx.font = `900 24px ${FONT_STACK}`;
      ctx.fillText(this.errorText, w * 0.5, 512, w - 42);
    } else if (this.noticeTimer > 0 && this.noticeText) {
      ctx.fillStyle = 'rgba(120, 53, 15, 0.72)';
      ctx.fillRect(14, 474, w - 28, 76);
      ctx.fillStyle = '#fde047';
      ctx.font = `900 24px ${FONT_STACK}`;
      ctx.fillText(this.noticeText, w * 0.5, 512, w - 42);
    } else {
      let statusStr = i18n.pick('Press button on machine', '请按机台按钮开始');
      let statusColor = '#71717a';
      if (this.statusKind === 'playing') {
        statusStr = i18n.pick('In play…', '本局进行中…');
        statusColor = '#fb923c';
      } else if (this.statusKind === 'win') {
        statusStr = this.statusDetail || i18n.pick('WIN!', '获胜！');
        statusColor = '#4ade80';
      } else if (this.statusKind === 'lose') {
        statusStr = this.statusDetail || i18n.pick('LOSE', '未中奖');
        statusColor = '#f87171';
      }
      ctx.fillStyle = statusColor;
      ctx.font = `900 24px ${FONT_STACK}`;
      ctx.fillText(statusStr, w * 0.5, 512, w - 28);
    }

    this.dispTex.needsUpdate = true;
  }

  update(dt) {
    if (this.errorTimer > 0) {
      this.errorTimer = Math.max(0, this.errorTimer - dt);
      if (this.errorTimer === 0) this.redrawDisplay();
    }
    if (this.noticeTimer > 0) {
      this.noticeTimer = Math.max(0, this.noticeTimer - dt);
      if (this.noticeTimer === 0) this.redrawDisplay();
    }

    for (const k of this.keys) {
      if (k.pressAnim > 0) k.pressAnim = Math.max(0, k.pressAnim - dt * 11);
      if (k.flashAnim > 0) k.flashAnim = Math.max(0, k.flashAnim - dt * 6);
      const targetZ = k.baseZ - Math.sin(k.pressAnim * Math.PI) * 0.007;
      k.capGroup.position.z += (targetZ - k.capGroup.position.z) * Math.min(1, dt * 34);
      k.capBodyMat.emissiveIntensity = k.baseBodyEmissive + k.flashAnim * 0.55;
      k.labelMat.emissiveIntensity = k.baseLabelEmissive + k.flashAnim * 0.45;
    }
  }
}
