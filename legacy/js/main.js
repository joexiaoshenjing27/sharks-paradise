import * as THREE from 'three';
import { CONFIG } from './config.js';
import { i18n } from './i18n.js';
import { PostFXManager } from './postfx.js';
import { ParticleSystem } from './particles.js';
import { GameState } from './state.js';
import { SoundEngine } from './audio.js';
import { PhysicsWorld } from './physics.js';
import { InteractionSystem } from './interact.js';
import { PlayerController } from './player.js';
import { LobbyScene } from './lobby.js';
import { ElevatorScene, CasinoFloorScene, Day13Scene } from './casino.js';
import { ItemSystem } from './items.js';
import { MultiplayerManager } from './net.js';
import { HudManager } from './hud.js';

async function boot() {
  await i18n.init();

  const container = document.getElementById('viewport');
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xcbd9e8);
  scene.fog = new THREE.FogExp2(0xd8c6b2, 0.0085);

  // Realistic Golden-Hour Procedural Sky Dome for Outdoor Lobby (hidden indoors)
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(135, 36, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTopColor: { value: new THREE.Color(0x1f4978) },
        uMidColor: { value: new THREE.Color(0x6fa1cc) },
        uHorizonColor: { value: new THREE.Color(0xe8c7a3) },
        uSunDir: { value: new THREE.Vector3(0.62, 0.38, 0.42).normalize() },
      },
      vertexShader: /* glsl */`
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */`
        uniform vec3 uTopColor;
        uniform vec3 uMidColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uSunDir;
        varying vec3 vWorldDir;
        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = clamp(dir.y, 0.0, 1.0);
          vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
          col = mix(col, uTopColor, smoothstep(0.22, 0.85, h));
          // Warm golden-hour sun glow & crisp solar disc
          float sunDot = max(dot(dir, uSunDir), 0.0);
          col += vec3(1.0, 0.86, 0.64) * pow(sunDot, 12.0) * 0.42;
          col += vec3(1.0, 0.96, 0.86) * pow(sunDot, 180.0) * 0.95;
          // Soft distant horizon atmospheric bands
          float cloudBand = smoothstep(0.04, 0.26, h) * (1.0 - smoothstep(0.32, 0.62, h));
          float wisp = sin(dir.x * 7.5 + dir.z * 5.2) * cos(dir.z * 9.0 - dir.x * 4.0) * 0.5 + 0.5;
          col = mix(col, vec3(0.98, 0.91, 0.82), cloudBand * smoothstep(0.55, 0.92, wisp) * 0.22);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
  );
  scene.add(skyDome);

  const camera = new THREE.PerspectiveCamera(CONFIG.PLAYER.BASE_FOV, container.clientWidth / container.clientHeight, 0.1, 180);
  scene.add(camera);

  const hemi = new THREE.HemisphereLight(0xdbeafe, 0x4a3f35, CONFIG.RENDER.HEMI_INTENSITY);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xffe9cc, CONFIG.RENDER.SUN_INTENSITY);
  sun.position.set(28, 22, 20);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.024;
  const d = 34;
  sun.shadow.camera.left = -d;
  sun.shadow.camera.right = d;
  sun.shadow.camera.top = d;
  sun.shadow.camera.bottom = -d;
  scene.add(sun);

  const state = new GameState();
  const sound = new SoundEngine(state);
  const physics = new PhysicsWorld();
  const interact = new InteractionSystem(camera, sound, scene);
  const postfx = new PostFXManager({ renderer, scene, camera, sunLight: sun });
  const particles = new ParticleSystem(scene);

  const initialPreset = state.settings.graphicsPreset || 'medium';
  postfx.applyPreset(initialPreset);
  postfx.setBloomScale(state.settings.bloomStrength ?? 1.0);
  postfx.setReflectionsScale(state.settings.reflectionsIntensity ?? 1.0);
  particles.setPreset(initialPreset);

  let lobby = null;
  let elevator = null;
  let casino = null;
  let day13 = null;
  let hud = null;
  let items = null;
  let net = null;
  let debugDrinkTimer = 0;

  const player = new PlayerController({
    camera,
    domElement: renderer.domElement,
    physics,
    state,
    sound,
    onInteract: () => interact.trigger(),
    onTogglePause: (viaEsc) => hud?.togglePause(viaEsc),
    onEmoteWheel: (open) => hud?.setEmoteWheel(open),
  });
  player.setPaused(true);

  const applyPhaseScene = (phase) => {
    const isLobby = phase === 'lobby';
    const isElev = phase === 'elevator';
    const isCasino = phase === 'casino';
    const isDay13 = phase === 'day13';

    lobby.root.visible = isLobby;
    physics.setActiveSceneGroup(phase);
    elevator.setActive(isElev);
    casino.setActive(isCasino);
    day13.setActive(isDay13);

    const floorCfg = state.getFloorConfig();
    postfx.setFloorGrade(phase, floorCfg.floor);

    if (isLobby) {
      skyDome.visible = true;
      scene.background.setHex(0xcbd9e8);
      scene.fog.color.setHex(0xdcc9b4);
      scene.fog.density = 0.0075;
      sun.color.setHex(0xffe8c8);
      sun.intensity = CONFIG.RENDER.SUN_INTENSITY;
      sun.position.set(28, 22, 20);
      hemi.color.setHex(0xd8e8fa);
      hemi.groundColor.setHex(0x4a4035);
      hemi.intensity = 0.62;
      player.yaw = 0;
      player.pitch = 0;
      player.teleport(0, 0.1, state.data.inCardboardBox ? 10 : 8.2);
      lobby.ensurePropsVisible?.();
      sound.setMusicTrack('lobby');
    } else if (isElev) {
      skyDome.visible = false;
      scene.background.setHex(0x0c0a12);
      scene.fog.color.setHex(0x0c0a12);
      scene.fog.density = 0.015;
      sun.color.setHex(0xffdfa8);
      sun.intensity = 0.72;
      sun.position.set(0, 3.8, 0.5);
      hemi.color.setHex(0xfde6c4);
      hemi.groundColor.setHex(0x281c16);
      hemi.intensity = 0.56;
      player.yaw = 0;
      player.pitch = 0;
      player.teleport(0, 0.2, 2.0);
      sound.setMusicTrack('elevator');
      hud.toast(i18n.t('toasts.arrivedElevator'));
    } else if (isCasino) {
      skyDome.visible = false;
      scene.background.setHex(floorCfg.bgHex);
      scene.fog.color.setHex(floorCfg.bgHex);
      scene.fog.density = 0.0068;
      sun.color.setHex(floorCfg.floor === 2 ? 0xdbeafe : 0xffe8c2);
      sun.intensity = 1.05;
      sun.position.set(8, 18, 10);
      hemi.color.setHex(floorCfg.floor === 2 ? 0xa3d1f5 : 0xf2dfc0);
      hemi.groundColor.setHex(0x3a2a20);
      hemi.intensity = 1.12;
      player.yaw = 0;
      player.pitch = 0;
      // Place at elevator exit in expanded 46x48 hall
      player.teleport(0, 0.2, 20.5);
      sound.setMusicTrack('floor' + floorCfg.floor);
      hud.toast(i18n.t('toasts.enteredFloor', {
        floor: floorCfg.floor,
        theme: i18n.floorName(floorCfg.floor),
        quota: i18n.formatMoney(state.data.quota),
      }));
    } else if (isDay13) {
      skyDome.visible = false;
      scene.background.setHex(0x070709);
      scene.fog.color.setHex(0x070709);
      scene.fog.density = 0.014;
      sun.color.setHex(0xffdf9e);
      sun.intensity = 0.92;
      sun.position.set(8, 14, 10);
      hemi.color.setHex(0x7c6a4a);
      hemi.groundColor.setHex(0x151210);
      hemi.intensity = 0.45;
      player.yaw = 0; player.pitch = 0;
      player.teleport(0, 0.2, 7.5);
      sound.setMusicTrack('day13');
      hud.toast(i18n.t('toasts.enteredDay13'));
    }
  };

  hud = new HudManager({
    state,
    sound,
    player,
    postfx,
    particles,
    getLobby: () => lobby,
    getItems: () => items,
    getNet: () => net,
    getRenderer: () => renderer,
    onTriggerDebugDrink: () => { debugDrinkTimer = 8.0; },
    onEnterElevator: () => net.setReady('lobby_limo', true),
    onEnterCasino: () => net.setReady('elevator_exit', true),
  });

  lobby = new LobbyScene({ scene, physics, interact, state, sound, player, ui: hud, particles, getNet: () => net });
  elevator = new ElevatorScene({
    scene,
    physics,
    interact,
    state,
    sound,
    ui: hud,
    getNet: () => net,
    onStepOntoFloor: () => net.setReady('elevator_exit', true),
  });
  casino = new CasinoFloorScene({ scene, physics, interact, state, sound, ui: hud, particles, player, postfx, getNet: () => net, getItems: () => items });
  day13 = new Day13Scene({ scene, physics, interact, state, sound, ui: hud, particles });
  items = new ItemSystem({ scene, state, sound, player, ui: hud, getCasino: () => casino, getNet: () => net });
  net = new MultiplayerManager({ scene, state, sound, player, ui: hud, getCasino: () => casino });
  state.ensurePlayerStats('host', net.localName);
  net.onChange((st) => {
    hud.updateCoopBadge(st);
    hud.renderScoreboard?.();
    i18n.redrawAllSigns();
  });

  // Wire host-authoritative multiplayer handlers
  const grantSketchyItemsLocal = (itemsList) => {
    const handed = [];
    for (const raw of itemsList || []) {
      const entry = state.grantItem(raw.id);
      if (entry) handed.push(entry);
    }
    if (handed.length > 0) {
      sound.playCashRegister();
      hud.toast(i18n.pick(
        `Sketchy Guy handed over: ${handed.map((i) => i.name).join(', ')}!`,
        `可疑家伙交给了你：${handed.map((i) => i18n.itemName(i.id)).join('、')}！`
      ));
    } else {
      sound.playClick();
      hud.toast(i18n.pick('Sketchy Guy: "No gear today? Good luck out there."', '可疑家伙：“今天没买装备？祝你好运。”'));
    }
  };

  net.registerHandlers({
    onHostSetBet: (req) => casino.handleHostSetBet(req),
    onHostSetChoice: (req) => casino.handleHostSetChoice(req),
    onHostPressBet: (req) => casino.handleHostPressBet(req),
    onHostRoundAction: (req) => casino.handleHostRoundAction(req),
    onHostItemUse: (req) => items.executeHostItemUse(req),
    onPeerLeft: () => {},
    onGroupTransition: (zone) => {
      if (!state.isAuthority()) return;
      if (zone === 'lobby_limo') {
        state.enterElevator();
        net.broadcastPhase('elevator');
      } else if (zone === 'elevator_exit') {
        const n = net.getPlayerCount();
        state.rollFloorLayout(null, n);
        state.enterCasino(n);
        net.broadcastPhase('casino');
      }
    },
    onHostLobbyAction: ({ action, payload, playerName, replyConn, isLocal }) => {
      if (!state.isAuthority()) return;
      const reply = (toast, { ok = true, error = false, resPayload = null } = {}) => {
        const msg = { type: 'LOBBY_RES', ok, action, payload: resPayload, toast, error };
        if (replyConn?.open) {
          replyConn.send(msg);
        } else if (isLocal) {
          hud.handleLobbyResult(msg);
          if (toast) hud.toast(toast);
          if (error) sound.playError();
        }
      };

      if (action === 'answer_phone') {
        state.answerPhone();
        net.broadcastStateSnapshot();
        reply(null, { ok: true });
      } else if (action === 'shop_box_toggle') {
        const idx = payload?.slotIndex;
        const slot = state.data.shopStock.find((s) => s.slotIndex === idx && !s.purchased);
        if (slot) {
          slot.inBox = !!payload.inBox;
          state.emit('shopChanged', state.data.shopStock);
          net.broadcastStateSnapshot();
        }
        reply(null, { ok: true });
      } else if (action === 'shop_reroll') {
        if (state.data.tickets < CONFIG.SHOP.REROLL_COST) {
          return reply(i18n.pick(`Need ${CONFIG.SHOP.REROLL_COST} Tickets!`, `需要 ${CONFIG.SHOP.REROLL_COST} 张奖券！`), { ok: false, error: true });
        }
        state.addTickets(-CONFIG.SHOP.REROLL_COST, 'Shop Reroll', playerName);
        state.data.shopRerolls++;
        state.rollShopStock();
        net.broadcastBankEvent(0, 'Shop Reroll', playerName, -CONFIG.SHOP.REROLL_COST);
        net.broadcastStateSnapshot();
        reply(i18n.pick(`${playerName} rerolled the shop!`, `${playerName} 刷新了商店！`), { ok: true });
      } else if (action === 'shop_buy') {
        const indices = payload?.slotIndices || [];
        const queued = state.data.shopStock.filter((s) => indices.includes(s.slotIndex) && !s.purchased);
        if (queued.length === 0) {
          return reply(i18n.pick('No items selected.', '未选择任何道具。'), { ok: false, error: true });
        }
        const cost = queued.reduce((sum, s) => sum + s.price, 0);
        if (state.data.tickets < cost) {
          return reply(i18n.pick(`Need ${cost} Tickets!`, `奖券不足，需要 ${cost} 张！`), { ok: false, error: true });
        }
        state.addTickets(-cost, 'Shop Purchase', playerName);
        for (const s of queued) {
          s.purchased = true;
          s.inBox = false;
          state.data.purchasedForElevator.push({ id: s.id, name: s.name, color: s.color });
        }
        state.emit('shopChanged', state.data.shopStock);
        net.broadcastBankEvent(0, 'Shop Purchase', playerName, -cost);
        net.broadcastStateSnapshot();
        reply(i18n.pick(`${playerName} bought ${queued.length} item(s)!`, `${playerName} 购买了 ${queued.length} 件道具！`), { ok: true });
      } else if (action === 'challenge_reroll') {
        if (state.data.tickets < CONFIG.SHOP.CHALLENGE_REROLL_COST) {
          return reply(i18n.pick('Not enough Tickets!', '奖券不足！'), { ok: false, error: true });
        }
        state.addTickets(-CONFIG.SHOP.CHALLENGE_REROLL_COST, 'Challenge Reroll', playerName);
        state.data.challengeRerolls++;
        state.rollChallenge();
        net.broadcastBankEvent(0, 'Challenge Reroll', playerName, -CONFIG.SHOP.CHALLENGE_REROLL_COST);
        net.broadcastStateSnapshot();
        reply(i18n.pick(`${playerName} rerolled the challenge!`, `${playerName} 刷新了今日挑战！`), { ok: true });
      } else if (action === 'body_shredder_sell') {
        const partKey = payload?.partKey;
        const info = CONFIG.BODY_PARTS[partKey];
        const val = info ? info.sellTickets : (payload?.value || 2);
        state.addTickets(val, 'Body Shredder', playerName);
        net.broadcastBankEvent(0, 'Body Shredder', playerName, val);
        net.broadcastStateSnapshot();
        reply(null, { ok: true, resPayload: { partKey } });
      } else if (action === 'body_shredder_buy') {
        const partKey = payload?.partKey;
        const info = CONFIG.BODY_PARTS[partKey];
        const cost = info ? info.buybackTickets : (payload?.cost || 3);
        if (state.data.tickets < cost) {
          return reply(i18n.pick('Not enough Tickets!', '奖券不足！'), { ok: false, error: true });
        }
        state.addTickets(-cost, 'Body Restore', playerName);
        net.broadcastBankEvent(0, 'Body Restore', playerName, -cost);
        net.broadcastStateSnapshot();
        reply(null, { ok: true, resPayload: { partKey } });
      } else if (action === 'wardrobe_buy') {
        const cost = Math.max(0, Number(payload?.price) || 0);
        if (state.data.tickets < cost) {
          return reply(i18n.pick(`Need ${cost} Tickets!`, `需要 ${cost} 张奖券！`), { ok: false, error: true });
        }
        state.addTickets(-cost, 'Wardrobe', playerName);
        net.broadcastBankEvent(0, 'Wardrobe', playerName, -cost);
        net.broadcastStateSnapshot();
        reply(null, { ok: true, resPayload: { type: payload?.type, id: payload?.id } });
      } else if (action === 'collect_sketchy') {
        if (state.data.sketchyCollected) {
          return reply(i18n.pick('Sketchy Guy: "Pocket is empty, pal!"', '可疑家伙：“口袋已经空了！”'), { ok: false });
        }
        const pending = state.data.purchasedForElevator.slice();
        state.data.sketchyCollected = true;
        state.data.purchasedForElevator = [];
        state.emit('stateChanged', state.data);
        grantSketchyItemsLocal(pending);
        if (net.role === 'host') {
          net.broadcast({ type: 'SKETCHY_GRANT', items: pending, byPlayer: playerName });
          net.broadcastStateSnapshot();
        }
      } else if (action === 'next_day') {
        state.advanceToNextDay(net.getPlayerCount());
        net.broadcastPhase(state.data.phase);
      } else if (action === 'restart_run') {
        state.resetRun();
        state.ensurePlayerStats('host', net.localName);
        for (const [pid, meta] of net.connections) {
          state.ensurePlayerStats(pid, meta?.name || 'Guest');
        }
        net.broadcastPhase(state.data.phase);
      }
    },
    onClientRoundStart: (msg) => casino.handleClientRoundStart(msg),
    onClientRoundStep: (msg) => casino.handleClientRoundStep(msg),
    onClientRoundEnd: (msg) => casino.handleClientRoundEnd(msg),
    onClientBetRejected: (msg) => casino.handleClientBetRejected(msg),
    onClientMachineState: (msg) => casino.handleClientMachineState(msg),
    onClientItemEffect: (msg) => items.applyClientItemEffect(msg),
    onClientLobbyRes: (msg) => hud.handleLobbyResult(msg),
    onClientSketchyGrant: (msg) => grantSketchyItemsLocal(msg.items),
    onClientBankEvent: (msg) => hud.showBankDelta?.(msg),
    onHostLeftModal: (lastSnapshot) => hud.openHostLeftModal?.(lastSnapshot),
  });

  const origBatSwing = player.onBatSwing;
  player.onBatSwing = (origin, dir) => {
    origBatSwing?.(origin, dir);
    net.tryWhackRemotePlayer(origin, dir);
  };
  player.onUseHeldItem = () => items.useHeldItem();
  player.onPrimaryWorldInteract = () => {
    if (interact.isHoveringMachineControl()) return interact.trigger();
    const target = interact.currentTarget;
    if (!target || !target.isEnabled()) return false;
    const held = state.data.heldItem;
    // Allow left-click on ALL lobby/elevator/casino world interactables when hands are empty
    // (or when holding a shop item and aiming at the Checkout Box!)
    if (!held || (held.kind === 'shop_item' && target.mesh === lobby.checkoutBoxMesh)) {
      return interact.trigger();
    }
    return false;
  };
  player.onSecondaryWorldInteract = () => interact.triggerSecondary();
  player.onPrimaryDragStart = () => interact.tryStartDrag();
  player.onPrimaryDragMove = (dx, dy) => interact.updateDrag(dx, dy);
  player.onPrimaryDragEnd = () => interact.endDrag();
  player.onHotbarKey = (idx) => hud.equipHotbarSlot(idx);
  player.onMicHum = () => {
    if (items.micTimer > 0 && state.data.bodyParts.mouth) {
      items.micManualBoost = 1.0;
      sound.tone(440 + Math.random() * 120, 0.14, 'sine', 0.15);
    }
  };

  const isTypingTarget = (el) => {
    if (!el) return false;
    const tag = el.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
  };

  window.addEventListener('keydown', (e) => {
    if (player.awaitingRebind || player.paused || hud.activeModal || isTypingTarget(e.target)) return;
    if (e.code === 'F3') {
      e.preventDefault();
      hud.toggleNetDebugOverlay?.();
    } else if (e.code === 'Tab') {
      e.preventDefault();
      hud.setScoreboardOpen?.(true);
    }
  });
  window.addEventListener('keyup', (e) => {
    if (e.code === 'Tab') {
      if (!player.paused && !hud.activeModal) e.preventDefault();
      hud.setScoreboardOpen?.(false);
    }
  });
  window.addEventListener('blur', () => {
    hud.setScoreboardOpen?.(false);
  });

  // Expose safe read-only / QA hook for browser smoke verification
  window.__SP_APP__ = { state, net, casino, lobby, elevator, items, hud, player, interact };

  state.on('phaseChanged', (ph) => applyPhaseScene(ph));
  applyPhaseScene(state.data.phase);

  window.addEventListener('resize', () => {
    const w = container.clientWidth;
    const h = container.clientHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    postfx.resize(w, h);
  });

  const crosshairEl = document.getElementById('crosshair');
  let lastTime = performance.now();
  let fpsSmooth = 60;
  let lastWholeSec = 300;

  function animate(now) {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    if (dt > 0) fpsSmooth = fpsSmooth * 0.92 + (1 / dt) * 0.08;

    // Single authoritative timer: only host/offline counts down and settles day
    if (state.data.phase === 'casino' && state.data.timerRunning && state.data.rules.timerEnabled) {
      if (state.isAuthority()) {
        state.data.timerRemaining = Math.max(0, state.data.timerRemaining - dt);
        if (state.data.timerRemaining <= 0) {
          state.settleDay('timer');
          if (net.role === 'host') net.broadcastPhase(state.data.phase);
        }
      } else {
        state.data.timerRemaining = net.getRemainingSeconds();
      }
      const whole = Math.ceil(state.data.timerRemaining);
      if (whole !== lastWholeSec) {
        lastWholeSec = whole;
        hud.renderHUD();
        if (whole <= CONFIG.CAMPAIGN.WARNING_TIMER_SECONDS && whole > 0) {
          sound.playCountdownTick(whole <= 10);
        }
      }
    }

    if (debugDrinkTimer > 0) debugDrinkTimer = Math.max(0, debugDrinkTimer - dt);
    const activeDrink = Math.max(items.drinkTimer > 0 ? 1 : 0, debugDrinkTimer > 0 ? Math.min(1, debugDrinkTimer / 1.5) : 0);
    postfx.setDrunkLevel(activeDrink);

    if (!player.paused) {
      player.update(dt);
      if (state.data.phase === 'elevator') {
        player.body.position.x = Math.max(-2.9, Math.min(2.9, player.body.position.x));
        player.body.position.z = Math.max(-2.9, Math.min(2.9, player.body.position.z));
      } else if (state.data.phase === 'casino') {
        player.body.position.x = Math.max(-21.5, Math.min(21.5, player.body.position.x));
        player.body.position.z = Math.max(-22.5, Math.min(22.5, player.body.position.z));
      } else if (state.data.phase === 'day13') {
        player.body.position.x = Math.max(-16.5, Math.min(16.5, player.body.position.x));
        player.body.position.z = Math.max(-14.5, Math.min(14.5, player.body.position.z));
      }
      physics.step(dt);
      if (state.data.phase === 'lobby') lobby.update(dt);
      if (state.data.phase === 'elevator') elevator.update(dt);
      if (state.data.phase === 'casino') casino.update(dt);
      if (state.data.phase === 'day13') day13.update(dt);
      items.update(dt);
      net.update(dt, camera);
      const label = interact.update(dt);
      hud.setPrompt(label);
      if (crosshairEl) crosshairEl.classList.toggle('hovering', !!label || interact.isHoveringMachineControl());
    } else {
      net.update(dt, camera);
      hud.setPrompt(null);
      if (crosshairEl) crosshairEl.classList.remove('hovering');
    }

    particles.update(dt);
    hud.update(dt, fpsSmooth);
    postfx.render(dt);
  }

  requestAnimationFrame(animate);
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
