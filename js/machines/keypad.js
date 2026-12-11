import * as THREE from 'three';
import { i18n } from '../i18n.js';
import { MATS, FONT_STACK, createRoundedBoxGeometry } from '../materials.js';

/**
 * Shared Physical 4x3 Betting Keypad Console (Part 2 — Machine-Owned savedBet)
 * - Pedestal at ~1.04m height, tilted 30 degrees toward the player
 * - Brushed metal casing, rounded edges, 4 corner screws, top LED strip
 * - Glowing scan-line display screen + 12 chunky physical keys (1-9, CLEAR, 0, CONFIRM)
 * - Displays machine's savedBet ("BET $___"), MIN / MAX, blinking "NEW BET $___" while typing,
 *   2s clamp notices ("Set to minimum" / "Set to maximum"), and validation errors.
 * - Zero player reservations: any player can type and confirm at any time.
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
    onClear,
    onConfirm,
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
    this.onClear = onClear;
    this.onConfirm = onConfirm;
    this.onKeypadItemUse = onKeypadItemUse;

    this.savedBet = minBet;
    this.isTyping = false;
    this.typingAmount = 0;
    this.statusKind = 'available'; // 'available' | 'playing' | 'win' | 'lose'
    this.statusDetail = '';
    this.choiceHint = '';
    this.errorText = '';
    this.errorTimer = 0;
    this.noticeText = '';
    this.noticeTimer = 0;
    this.taserBoosted = false;
    this.goldenChipFree = false;
    this.cursorOn = true;
    this.cursorTimer = 0;
    this.keys = [];

    this.group = new THREE.Group();
    this.buildPhysicalModel();
    this.redrawDisplay();
  }

  buildPhysicalModel() {
    const metalMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
      color: 0x475569, roughness: 0.34, metalness: 0.78,
    }), false);
    const darkMetalMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
      color: 0x0f172a, roughness: 0.48, metalness: 0.55,
    }), false);
    const screwMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
      color: 0xcbd5e1, roughness: 0.25, metalness: 0.9,
    }), false);

    // Weighted circular floor plate + column pedestal
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 0.04, 24), darkMetalMat);
    foot.position.y = 0.02;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.068, 0.96, 18), metalMat);
    pole.position.y = 0.50;
    this.group.add(foot, pole);

    // Console head tilted ~30 degrees toward the player (0.52 rad)
    this.head = new THREE.Group();
    this.head.position.set(0, 1.04, 0.02);
    this.head.rotation.x = -0.52;
    this.group.add(this.head);

    // Brushed metal rounded casing
    const casing = new THREE.Mesh(createRoundedBoxGeometry(0.50, 0.72, 0.11, 0.024, 4), metalMat);
    casing.castShadow = true;
    this.head.add(casing);

    // Dark recessed face plate
    const face = new THREE.Mesh(createRoundedBoxGeometry(0.45, 0.66, 0.02, 0.014, 3), darkMetalMat);
    face.position.z = 0.05;
    this.head.add(face);

    // 4 corner screws
    const screwGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.012, 10);
    for (const [sx, sy] of [[-0.205, 0.315], [0.205, 0.315], [-0.205, -0.315], [0.205, -0.315]]) {
      const sc = new THREE.Mesh(screwGeo, screwMat);
      sc.rotation.x = Math.PI * 0.5;
      sc.position.set(sx, sy, 0.058);
      this.head.add(sc);
    }

    // Top LED light strip
    this.ledMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
      color: this.accentHex,
      emissive: this.accentHex,
      emissiveIntensity: 0.95,
      roughness: 0.2,
    }), false);
    const ledBar = new THREE.Mesh(createRoundedBoxGeometry(0.42, 0.024, 0.03, 0.008, 2), this.ledMat);
    ledBar.position.set(0, 0.34, 0.058);
    this.head.add(ledBar);

    // Glowing scan-line display screen above keys
    this.dispCanvas = document.createElement('canvas');
    this.dispCanvas.width = 512;
    this.dispCanvas.height = 256;
    this.dispCtx = this.dispCanvas.getContext('2d');
    this.dispTex = new THREE.CanvasTexture(this.dispCanvas);
    this.dispTex.colorSpace = THREE.SRGBColorSpace;
    this.dispMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
      map: this.dispTex,
      emissiveMap: this.dispTex,
      emissive: 0xffffff,
      emissiveIntensity: 0.72,
      roughness: 0.18,
    }), false);
    this.screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.41, 0.21), this.dispMat);
    this.screenMesh.position.set(0, 0.205, 0.064);
    this.head.add(this.screenMesh);

    // Allow aiming Golden Chip or Taser at screen/casing to apply item to keypad
    if (this.onKeypadItemUse) {
      this.registerControl(this.screenMesh, {
        label: () => i18n.pick(
          `${this.gameNameFn()} #${this.copyIndex} Keypad (BET ${i18n.formatMoney(this.savedBet)})`,
          `${this.gameNameFn()} #${this.copyIndex} 下注键盘（当前 ${i18n.formatMoney(this.savedBet)}）`
        ),
        onInteract: () => this.onKeypadItemUse(),
      });
    }

    // 4 rows x 3 columns chunky square keys:
    // Row 0: 1 2 3 | Row 1: 4 5 6 | Row 2: 7 8 9 | Row 3: CLEAR 0 CONFIRM
    const layout = [
      [{ id: '1', en: '1', zh: '1', bg: '#334155', fg: '#f8fafc', kind: 'digit', val: 1 },
       { id: '2', en: '2', zh: '2', bg: '#334155', fg: '#f8fafc', kind: 'digit', val: 2 },
       { id: '3', en: '3', zh: '3', bg: '#334155', fg: '#f8fafc', kind: 'digit', val: 3 }],
      [{ id: '4', en: '4', zh: '4', bg: '#334155', fg: '#f8fafc', kind: 'digit', val: 4 },
       { id: '5', en: '5', zh: '5', bg: '#334155', fg: '#f8fafc', kind: 'digit', val: 5 },
       { id: '6', en: '6', zh: '6', bg: '#334155', fg: '#f8fafc', kind: 'digit', val: 6 }],
      [{ id: '7', en: '7', zh: '7', bg: '#334155', fg: '#f8fafc', kind: 'digit', val: 7 },
       { id: '8', en: '8', zh: '8', bg: '#334155', fg: '#f8fafc', kind: 'digit', val: 8 },
       { id: '9', en: '9', zh: '9', bg: '#334155', fg: '#f8fafc', kind: 'digit', val: 9 }],
      [{ id: 'CLEAR', en: 'CLEAR', zh: '清除', bg: '#dc2626', fg: '#ffffff', kind: 'clear' },
       { id: '0', en: '0', zh: '0', bg: '#334155', fg: '#f8fafc', kind: 'digit', val: 0 },
       { id: 'CONFIRM', en: 'CONFIRM', zh: '确认', bg: '#16a34a', fg: '#ffffff', kind: 'confirm' }],
    ];

    const rimMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
      color: 0x020617, roughness: 0.45, metalness: 0.55,
    }), false);

    const startX = -0.132;
    const stepX = 0.132;
    const startY = 0.042;
    const stepY = -0.095;

    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 3; c++) {
        const spec = layout[r][c];
        const kx = startX + c * stepX;
        const ky = startY + r * stepY;

        const keyGroup = new THREE.Group();
        keyGroup.position.set(kx, ky, 0.061);
        this.head.add(keyGroup);

        const rim = new THREE.Mesh(createRoundedBoxGeometry(0.118, 0.082, 0.016, 0.008, 2), rimMat);
        rim.position.z = -0.004;
        keyGroup.add(rim);

        const capGroup = new THREE.Group();
        capGroup.position.z = 0.010;
        keyGroup.add(capGroup);

        const capBodyMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
          color: new THREE.Color(spec.bg),
          emissive: new THREE.Color(spec.bg),
          emissiveIntensity: spec.kind === 'digit' ? 0.08 : 0.18,
          roughness: 0.34,
          metalness: 0.12,
        }), false);

        const capMesh = new THREE.Mesh(createRoundedBoxGeometry(0.106, 0.072, 0.020, 0.007, 2), capBodyMat);
        capGroup.add(capMesh);

        const capTex = this.makeKeyTexture(spec.en, spec.zh, spec.bg, spec.fg);
        const labelMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
          map: capTex,
          emissiveMap: capTex,
          emissive: 0xffffff,
          emissiveIntensity: spec.kind === 'digit' ? 0.32 : 0.48,
          roughness: 0.28,
          metalness: 0.0,
        }), false);

        const labelPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.094, 0.060), labelMat);
        labelPlane.position.z = 0.0106;
        capGroup.add(labelPlane);

        const keyObj = {
          spec,
          capGroup,
          capBodyMat,
          labelMat,
          baseZ: 0.010,
          pressAnim: 0,
          flashAnim: 0,
          refreshTex: () => {
            const oldTex = labelMat.map;
            const nextTex = this.makeKeyTexture(spec.en, spec.zh, spec.bg, spec.fg);
            labelMat.map = nextTex;
            labelMat.emissiveMap = nextTex;
            labelMat.needsUpdate = true;
            oldTex?.dispose?.();
          },
        };
        this.keys.push(keyObj);

        this.registerControl(capGroup, {
          label: () => {
            if (spec.kind === 'clear') return i18n.pick('Clear Typed Digits', '清除输入数字');
            if (spec.kind === 'confirm') return i18n.pick('Save New Bet Amount', '确认保存新下注额');
            return i18n.pick(`Key ${spec.en}`, `数字键 ${spec.en}`);
          },
          onInteract: () => {
            keyObj.pressAnim = 1.0;
            keyObj.flashAnim = 1.0;
            if (spec.kind === 'digit') this.onKeyDigit?.(spec.val);
            else if (spec.kind === 'clear') this.onClear?.();
            else if (spec.kind === 'confirm') this.onConfirm?.();
          },
        });
      }
    }
  }

  makeKeyTexture(en, zh, bg, fg) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 168;
    const ctx = c.getContext('2d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 256, 168);
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, 244, 156);
    ctx.fillStyle = fg;
    const label = i18n.pick(en, zh);
    let fontSize = 96;
    if (label.length >= 6) fontSize = 44;
    else if (label.length >= 3) fontSize = 52;
    else if (label.length === 2) fontSize = 64;
    ctx.font = `900 ${fontSize}px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 128, 86, 224);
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

  redrawDisplay() {
    const ctx = this.dispCtx;
    const w = 512, h = 256;
    ctx.fillStyle = '#030712';
    ctx.fillRect(0, 0, w, h);

    // Subtle scan-line effect
    ctx.fillStyle = 'rgba(56, 189, 248, 0.045)';
    for (let y = 0; y < h; y += 6) ctx.fillRect(0, y, w, 2);

    ctx.strokeStyle = this.errorTimer > 0 ? '#ef4444' : (this.noticeTimer > 0 ? '#facc15' : '#38bdf8');
    ctx.lineWidth = 5;
    ctx.strokeRect(4, 4, w - 8, h - 8);

    // Line 1: Machine Name + Copy #
    ctx.fillStyle = '#e2e8f0';
    ctx.font = `900 24px ${FONT_STACK}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(`${this.gameNameFn()} #${this.copyIndex}`, 18, 30, w - 36);

    // Line 2: MIN & MAX (MAX highlights cyan when Taser active)
    ctx.font = `800 19px ${FONT_STACK}`;
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(`${i18n.pick('MIN', '最小')} ${i18n.formatMoney(this.minBet)}`, 18, 56);

    ctx.textAlign = 'right';
    ctx.fillStyle = this.taserBoosted ? '#22d3ee' : '#94a3b8';
    const maxLabel = this.taserBoosted
      ? `${i18n.pick('MAX⚡', '最大⚡')} ${i18n.formatMoney(this.effectiveMaxBet)}`
      : `${i18n.pick('MAX', '最大')} ${i18n.formatMoney(this.effectiveMaxBet)}`;
    ctx.fillText(maxLabel, w - 18, 56);

    // Line 3: Saved BET $___ in large digits
    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.fillRect(16, 66, w - 32, 66);
    ctx.strokeStyle = this.goldenChipFree ? '#facc15' : '#1e293b';
    ctx.lineWidth = 3;
    ctx.strokeRect(16, 66, w - 32, 66);

    ctx.textAlign = 'left';
    ctx.fillStyle = this.goldenChipFree ? '#fde047' : '#94a3b8';
    ctx.font = `900 22px ${FONT_STACK}`;
    ctx.fillText(i18n.pick('BET', '下注额'), 28, 107);

    ctx.textAlign = 'right';
    ctx.fillStyle = this.goldenChipFree ? '#fde047' : '#ffffff';
    ctx.font = `900 42px ${FONT_STACK}`;
    ctx.fillText(`$${Math.round(this.savedBet || 0).toLocaleString('en-US')}`, w - 28, 113, w - 140);

    // Line 4: Blinking "NEW BET $___" while typing, otherwise Golden Chip / machine choice line
    if (this.isTyping) {
      ctx.fillStyle = 'rgba(8, 47, 73, 0.72)';
      ctx.fillRect(16, 138, w - 32, 54);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(16, 138, w - 32, 54);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#38bdf8';
      ctx.font = `900 20px ${FONT_STACK}`;
      ctx.fillText(i18n.pick('NEW BET', '新下注额'), 28, 172);

      // Typed digits blink while typing
      ctx.textAlign = 'right';
      ctx.fillStyle = this.cursorOn ? '#7dd3fc' : 'rgba(125, 211, 252, 0.25)';
      ctx.font = `900 32px ${FONT_STACK}`;
      const cursor = this.cursorOn ? '_' : ' ';
      ctx.fillText(`$${Math.round(this.typingAmount || 0).toLocaleString('en-US')}${cursor}`, w - 24, 175, w - 165);
    } else if (this.goldenChipFree) {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fde047';
      ctx.font = `800 20px ${FONT_STACK}`;
      ctx.fillText(i18n.pick('Golden Chip: free bet armed', '黄金筹码：本局免本金'), w * 0.5, 172, w - 36);
    } else if (this.choiceHint) {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#cbd5e1';
      ctx.font = `800 19px ${FONT_STACK}`;
      ctx.fillText(this.choiceHint, w * 0.5, 172, w - 36);
    }

    // Line 5: Error / 2s Clamp Notice / Round Status
    ctx.textAlign = 'center';
    if (this.errorTimer > 0 && this.errorText) {
      ctx.fillStyle = '#ef4444';
      ctx.font = `900 22px ${FONT_STACK}`;
      ctx.fillText(this.errorText, w * 0.5, 228, w - 28);
    } else if (this.noticeTimer > 0 && this.noticeText) {
      ctx.fillStyle = '#facc15';
      ctx.font = `900 23px ${FONT_STACK}`;
      ctx.fillText(this.noticeText, w * 0.5, 228, w - 28);
    } else {
      let statusStr = i18n.pick('Ready — Press button on machine', '就绪 — 请按机台开始按钮');
      let statusColor = '#4ade80';
      if (this.statusKind === 'playing') {
        statusStr = i18n.pick('Round in progress…', '本局进行中…');
        statusColor = '#fb923c';
      } else if (this.statusKind === 'win') {
        statusStr = this.statusDetail || i18n.pick('Win!', '获胜！');
        statusColor = '#4ade80';
      } else if (this.statusKind === 'lose') {
        statusStr = this.statusDetail || i18n.pick('Lose', '未中奖');
        statusColor = '#f87171';
      }
      ctx.fillStyle = statusColor;
      ctx.font = `900 22px ${FONT_STACK}`;
      ctx.fillText(statusStr, w * 0.5, 228, w - 28);
    }

    this.dispTex.needsUpdate = true;
  }

  update(dt) {
    this.cursorTimer += dt;
    if (this.cursorTimer >= 0.42) {
      this.cursorTimer = 0;
      this.cursorOn = !this.cursorOn;
      if (this.isTyping) this.redrawDisplay();
    }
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
      k.capGroup.position.z = k.baseZ - Math.sin(k.pressAnim * Math.PI) * 0.006;
      const baseLabelEm = k.spec.kind === 'digit' ? 0.32 : 0.48;
      const baseBodyEm = k.spec.kind === 'digit' ? 0.08 : 0.18;
      k.labelMat.emissiveIntensity = baseLabelEm + k.flashAnim * 0.75;
      k.capBodyMat.emissiveIntensity = baseBodyEm + k.flashAnim * 0.45;
    }
  }
}
