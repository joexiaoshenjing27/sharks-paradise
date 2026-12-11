import * as THREE from 'three';
import { CONFIG } from '../../config.js';
import { i18n } from '../../i18n.js';
import { MATS, createRoundedBoxGeometry, FONT_STACK } from '../../materials.js';
import { HILO_DEFAULT_DIAL, getHiLoOdds } from './logic.js';

export const HILO_TRACK_WIDTH = 1.08;

function createOddsScreen() {
  const c = document.createElement('canvas');
  c.width = 560;
  c.height = 196;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

  const mat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
    map: tex,
    emissiveMap: tex,
    emissive: 0xe2e8f0,
    emissiveIntensity: CONFIG.RENDER.EMISSIVE_INTENSITY_SIGN,
    roughness: 0.32,
  }), false);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.30, 0.45), mat);

  const redraw = ({ dial = HILO_DEFAULT_DIAL, side = 'high', status = '', statusColor = '#facc15' } = {}) => {
    const odds = getHiLoOdds(dial);
    ctx.fillStyle = '#090d1a';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.strokeStyle = '#818cf8';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, c.width - 8, c.height - 8);

    // Top status / ratio headline
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = status ? statusColor : '#facc15';
    ctx.font = `900 28px ${FONT_STACK}`;
    const defaultHeader = i18n.pick(
      `SPLIT ${odds.lowChance}% : ${odds.highChance}%  ·  DRAG DISC TO ADJUST`,
      `比例 ${odds.lowChance}% : ${odds.highChance}%  ·  拖动圆盘调整倍率`
    );
    ctx.fillText(status || defaultHeader, c.width / 2, 38, c.width - 36);

    // Two live side cards: LOW (< dial) on left, HIGH (> dial) on right
    const drawCard = (x, w, isActive, title, pct, mult) => {
      ctx.fillStyle = isActive ? 'rgba(22, 163, 74, 0.28)' : 'rgba(15, 23, 42, 0.85)';
      ctx.fillRect(x, 68, w, 110);
      ctx.strokeStyle = isActive ? '#4ade80' : '#475569';
      ctx.lineWidth = isActive ? 5 : 2;
      ctx.strokeRect(x, 68, w, 110);

      ctx.fillStyle = isActive ? '#86efac' : '#94a3b8';
      ctx.font = `900 23px ${FONT_STACK}`;
      ctx.fillText(title, x + w / 2, 95, w - 16);

      ctx.fillStyle = isActive ? '#ffffff' : '#cbd5e1';
      ctx.font = `900 32px ${FONT_STACK}`;
      ctx.fillText(`${pct}%  ·  ${mult.toFixed(2)}×`, x + w / 2, 144, w - 16);
    };

    const lowTitle = i18n.pick(`▼ LOW (< ${odds.dial})`, `▼ 猜小 (< ${odds.dial})`);
    const highTitle = i18n.pick(`▲ HIGH (> ${odds.dial})`, `▲ 猜大 (> ${odds.dial})`);
    drawCard(18, 254, side === 'low', lowTitle, odds.lowChance, odds.lowMult);
    drawCard(288, 254, side === 'high', highTitle, odds.highChance, odds.highMult);

    tex.needsUpdate = true;
  };

  return { mesh, redraw };
}

function createScaleStripTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, c.width, c.height);

  const pad = 22;
  const span = c.width - pad * 2;
  ctx.strokeStyle = '#94a3b8';
  ctx.fillStyle = '#e2e8f0';
  ctx.font = `800 22px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';

  for (let v = 0; v <= 100; v += 5) {
    const x = pad + (v / 100) * span;
    const major = v % 25 === 0;
    ctx.lineWidth = major ? 4 : 2;
    ctx.strokeStyle = major ? '#facc15' : '#64748b';
    ctx.beginPath();
    ctx.moveTo(x, major ? 34 : 44);
    ctx.lineTo(x, 60);
    ctx.stroke();
    if (major) {
      ctx.fillStyle = v === 50 ? '#fde047' : '#e2e8f0';
      ctx.fillText(String(v), x, 4);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createDiscFaceDisplay() {
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 160;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;

  const draw = (dial) => {
    ctx.clearRect(0, 0, 160, 160);
    const grad = ctx.createRadialGradient(80, 68, 10, 80, 80, 78);
    grad.addColorStop(0, '#1e293b');
    grad.addColorStop(1, '#020617');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(80, 80, 76, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(80, 80, 72, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#fef08a';
    ctx.font = `900 58px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(Math.round(dial)), 80, 76);

    ctx.fillStyle = '#94a3b8';
    ctx.font = `800 20px ${FONT_STACK}`;
    ctx.fillText('◀  ▶', 80, 124);
    tex.needsUpdate = true;
  };
  draw(HILO_DEFAULT_DIAL);
  return { tex, draw };
}

function createMarkerBadgeDisplay() {
  const c = document.createElement('canvas');
  c.width = 192;
  c.height = 84;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;

  const draw = (valText, accent = '#facc15') => {
    ctx.fillStyle = '#090d1a';
    ctx.fillRect(0, 0, 192, 84);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 184, 76);
    ctx.fillStyle = accent;
    ctx.font = `900 42px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(valText, 96, 44, 168);
    tex.needsUpdate = true;
  };
  draw('50.0');
  return { tex, draw };
}

function createNudgeCapButton(symbol) {
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 96;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.arc(48, 48, 44, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.fillStyle = '#f8fafc';
  ctx.font = `900 48px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(symbol, 48, 50);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;

  const grp = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.048, 0.032, 32), MATS.satinMetal(0x334155));
  body.rotation.x = Math.PI / 2;
  const face = new THREE.Mesh(
    new THREE.CircleGeometry(0.040, 32),
    MATS.registerMaterial(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35 }), false)
  );
  face.position.z = 0.017;
  grp.add(body, face);
  return grp;
}

/**
 * Builds the Hi-Lo straight-line draggable disc slider cabinet (zero BoxGeometry, zero MeshToonMaterial):
 * - High-poly beveled royal-indigo & gold console
 * - Live top telemetry screen showing exact Low% / High% & dynamic multipliers
 * - Straight horizontal track bar with dynamic green (winning) & red (losing) split bars
 * - Draggable 3D gold-rimmed disc puck with center threshold readout + fine -5% / +5% rail caps
 * - Animated diamond roll pointer + live value badge sweeping along the straight track
 * - Front physical LOW (小) / HIGH (大) side selector deck
 */
export function buildHiLoModel() {
  const group = new THREE.Group();

  // 1. Cabinet Base & Sculpted Housing
  const plinth = new THREE.Mesh(createRoundedBoxGeometry(1.62, 0.14, 1.00, 0.03, 4), MATS.brushedSteel());
  plinth.position.set(0, 0.07, 0);
  plinth.castShadow = true;

  const baseBody = new THREE.Mesh(createRoundedBoxGeometry(1.50, 0.72, 0.90, 0.045, 5), MATS.painted(0x1e1b4b));
  baseBody.position.set(0, 0.50, 0);
  baseBody.castShadow = true;

  const upperBack = new THREE.Mesh(createRoundedBoxGeometry(1.48, 1.12, 0.50, 0.04, 4), MATS.painted(0x312e81));
  upperBack.position.set(0, 1.40, -0.18);
  upperBack.castShadow = true;

  const goldTrim = new THREE.Mesh(createRoundedBoxGeometry(1.54, 0.055, 0.94, 0.018, 3), MATS.gold());
  goldTrim.position.set(0, 0.88, 0);

  const deckPad = new THREE.Mesh(createRoundedBoxGeometry(1.36, 0.036, 0.54, 0.014, 3), MATS.felt('#1e1b4b'));
  deckPad.position.set(0, 0.92, 0.12);

  group.add(plinth, baseBody, upperBack, goldTrim, deckPad);

  // 2. Top Live Odds & Ratio Telemetry Screen
  const screenBezel = new THREE.Mesh(createRoundedBoxGeometry(1.36, 0.51, 0.05, 0.018, 3), MATS.gold());
  screenBezel.position.set(0, 1.66, 0.075);
  const oddsScreen = createOddsScreen();
  oddsScreen.mesh.position.set(0, 1.66, 0.104);
  group.add(screenBezel, oddsScreen.mesh);

  // 3. Center Straight-Line Slider Stage (slightly tilted toward player for crisp readability & smooth dragging)
  const sliderStage = new THREE.Group();
  sliderStage.position.set(0, 1.15, 0.19);
  sliderStage.rotation.x = -0.22;
  group.add(sliderStage);

  const stageOuter = new THREE.Mesh(createRoundedBoxGeometry(1.42, 0.36, 0.07, 0.022, 4), MATS.gold());
  stageOuter.position.set(0, 0, -0.025);
  const stageRecess = new THREE.Mesh(createRoundedBoxGeometry(1.36, 0.30, 0.045, 0.016, 3), MATS.satinMetal(0x0f172a));
  stageRecess.position.set(0, 0, -0.002);
  sliderStage.add(stageOuter, stageRecess);

  // Numeric scale ruler (0 · 25 · 50 · 75 · 100) cleanly above the track
  const scaleStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(HILO_TRACK_WIDTH + 0.09, 0.085),
    new THREE.MeshBasicMaterial({ map: createScaleStripTexture(), transparent: true, depthWrite: false })
  );
  scaleStrip.position.set(0, 0.102, 0.024);
  sliderStage.add(scaleStrip);

  // Recessed dark track housing
  const trackHousing = new THREE.Mesh(
    createRoundedBoxGeometry(HILO_TRACK_WIDTH + 0.04, 0.086, 0.032, 0.012, 3),
    MATS.satinMetal(0x1e293b)
  );
  trackHousing.position.set(0, -0.018, 0.020);
  sliderStage.add(trackHousing);

  // Dynamic Left (LOW) & Right (HIGH) colored ratio bars along the straight line
  const lowBarMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0x991b1b,
    emissiveIntensity: 0.45,
    roughness: 0.32,
    metalness: 0.12,
  }), false);
  const highBarMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    emissive: 0x15803d,
    emissiveIntensity: 0.72,
    roughness: 0.32,
    metalness: 0.12,
  }), false);

  const unitBarGeo = createRoundedBoxGeometry(1.0, 0.066, 0.026, 0.009, 3);
  const lowBar = new THREE.Mesh(unitBarGeo, lowBarMat);
  lowBar.position.set(-HILO_TRACK_WIDTH * 0.25, -0.018, 0.034);
  lowBar.scale.x = HILO_TRACK_WIDTH * 0.5;

  const highBar = new THREE.Mesh(unitBarGeo, highBarMat);
  highBar.position.set(HILO_TRACK_WIDTH * 0.25, -0.018, 0.034);
  highBar.scale.x = HILO_TRACK_WIDTH * 0.5;

  // Sleek chrome guide rail rod passing behind the disc
  const guideRod = new THREE.Mesh(
    new THREE.CylinderGeometry(0.009, 0.009, HILO_TRACK_WIDTH + 0.04, 24),
    MATS.chrome()
  );
  guideRod.rotation.z = Math.PI / 2;
  guideRod.position.set(0, -0.018, 0.049);
  sliderStage.add(lowBar, highBar, guideRod);

  // Transparent click-to-jump hitbox spanning the entire straight track (no hover outline clutter)
  const trackHitMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(HILO_TRACK_WIDTH, 0.14),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.001, depthWrite: false })
  );
  trackHitMesh.position.set(0, -0.018, 0.052);
  trackHitMesh.userData._skipOutline = true;
  sliderStage.add(trackHitMesh);

  // Draggable 3D Gold-Rimmed Slider Disc (圆盘)
  const discFace = createDiscFaceDisplay();
  const sliderDisc = new THREE.Group();
  sliderDisc.position.set(0, -0.018, 0.074);

  const discBody = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.066, 0.032, 40), MATS.gold());
  discBody.rotation.x = Math.PI / 2;
  const discRim = new THREE.Mesh(new THREE.TorusGeometry(0.064, 0.010, 14, 40), MATS.chrome());
  discRim.position.z = 0.004;
  const discCap = new THREE.Mesh(
    new THREE.CircleGeometry(0.052, 36),
    MATS.registerMaterial(new THREE.MeshStandardMaterial({
      map: discFace.tex,
      emissiveMap: discFace.tex,
      emissive: 0xffffff,
      emissiveIntensity: 0.28,
      roughness: 0.30,
    }), false)
  );
  discCap.position.z = 0.018;
  const splitNeedle = new THREE.Mesh(
    createRoundedBoxGeometry(0.010, 0.108, 0.012, 0.003, 2),
    MATS.neon(0xfef08a, 1.3)
  );
  splitNeedle.position.set(0, 0, -0.016);
  sliderDisc.add(discBody, discRim, discCap, splitNeedle);
  sliderStage.add(sliderDisc);

  // Fine -5% / +5% circular end-cap buttons flanking the straight rail
  const nudgeDownBtn = createNudgeCapButton('−');
  nudgeDownBtn.position.set(-0.625, -0.018, 0.036);
  const nudgeUpBtn = createNudgeCapButton('+');
  nudgeUpBtn.position.set(0.625, -0.018, 0.036);
  sliderStage.add(nudgeDownBtn, nudgeUpBtn);

  // Animated Rolled Result Pointer + Floating Value Badge (tip sits cleanly above disc top)
  const markerBadge = createMarkerBadgeDisplay();
  const resultMarker = new THREE.Group();
  resultMarker.position.set(0, 0.082, 0.076);
  resultMarker.visible = false;

  const markerMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xfacc15,
    emissiveIntensity: 1.15,
    roughness: 0.25,
    metalness: 0.2,
  }), false);
  const pointerCone = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.056, 20), markerMat);
  pointerCone.rotation.z = Math.PI;
  const pointerOrb = new THREE.Mesh(new THREE.SphereGeometry(0.018, 20, 14), markerMat);
  pointerOrb.position.y = 0.028;
  const badgePlane = new THREE.Mesh(
    new THREE.PlaneGeometry(0.19, 0.082),
    MATS.registerMaterial(new THREE.MeshStandardMaterial({
      map: markerBadge.tex,
      emissiveMap: markerBadge.tex,
      emissive: 0xffffff,
      emissiveIntensity: 0.72,
      roughness: 0.3,
    }), false)
  );
  badgePlane.position.set(0, 0.104, 0.014);
  resultMarker.add(pointerCone, pointerOrb, badgePlane);
  sliderStage.add(resultMarker);

  // 4. Front Action Rail (LOW / HIGH selector buttons)
  const actionRail = new THREE.Group();
  actionRail.position.set(0, 0.89, 0.50);
  actionRail.rotation.x = -0.52;
  const railSlab = new THREE.Mesh(createRoundedBoxGeometry(1.12, 0.21, 0.06, 0.016, 3), MATS.painted(0x0f172a));
  actionRail.add(railSlab);
  group.add(actionRail);

  /** Updates the straight-line split bars & disc position for a given threshold (5..95) & side ('low'|'high') */
  const syncSliderVisuals = (dial, side) => {
    const t = THREE.MathUtils.clamp(dial / 100, 0.05, 0.95);
    const halfW = HILO_TRACK_WIDTH * 0.5;
    const splitX = -halfW + t * HILO_TRACK_WIDTH;

    const lowW = Math.max(0.02, t * HILO_TRACK_WIDTH);
    const highW = Math.max(0.02, (1 - t) * HILO_TRACK_WIDTH);

    lowBar.scale.x = lowW;
    lowBar.position.x = -halfW + lowW * 0.5;

    highBar.scale.x = highW;
    highBar.position.x = splitX + highW * 0.5;

    sliderDisc.position.x = splitX;
    discFace.draw(dial);

    const lowWin = side === 'low';
    lowBarMat.color.setHex(lowWin ? 0x22c55e : 0xdc2626);
    lowBarMat.emissive.setHex(lowWin ? 0x15803d : 0x991b1b);
    lowBarMat.emissiveIntensity = lowWin ? 0.78 : 0.36;

    highBarMat.color.setHex(lowWin ? 0xdc2626 : 0x22c55e);
    highBarMat.emissive.setHex(lowWin ? 0x991b1b : 0x15803d);
    highBarMat.emissiveIntensity = lowWin ? 0.36 : 0.78;
  };

  /** Positions the result pointer & updates its color/readout */
  const setMarkerValue = (val, state = 'rolling') => {
    const t = THREE.MathUtils.clamp(val / 100, 0, 1);
    resultMarker.position.x = -HILO_TRACK_WIDTH * 0.5 + t * HILO_TRACK_WIDTH;
    const hex = state === 'win' ? 0x4ade80 : (state === 'lose' ? 0xf87171 : 0xfacc15);
    const css = state === 'win' ? '#4ade80' : (state === 'lose' ? '#f87171' : '#facc15');
    markerMat.color.setHex(hex);
    markerMat.emissive.setHex(hex);
    markerBadge.draw(val.toFixed(1), css);
  };

  syncSliderVisuals(HILO_DEFAULT_DIAL, 'high');

  return {
    group,
    oddsScreen,
    sliderStage,
    sliderDisc,
    trackHitMesh,
    nudgeDownBtn,
    nudgeUpBtn,
    resultMarker,
    actionRail,
    syncSliderVisuals,
    setMarkerValue,
  };
}
