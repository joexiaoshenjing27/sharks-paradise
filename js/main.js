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
  scene.background = new THREE.Color(0x7dd3fc);
  scene.fog = new THREE.Fog(0x7dd3fc, 45, 115);

  const camera = new THREE.PerspectiveCamera(CONFIG.PLAYER.BASE_FOV, container.clientWidth / container.clientHeight, 0.1, 160);
  scene.add(camera);

  const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x475569, CONFIG.RENDER.HEMI_INTENSITY);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xfff7ed, CONFIG.RENDER.SUN_INTENSITY);
  sun.position.set(22, 36, 18);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -0.0005;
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
      scene.background.setHex(0x7dd3fc);
      scene.fog.color.setHex(0x7dd3fc);
      player.yaw = 0;
      player.pitch = 0;
      player.teleport(0, 0.1, state.data.inCardboardBox ? 10 : 8.2);
      sound.setMusicTrack('lobby');
    } else if (isElev) {
      scene.background.setHex(0x1e1b4b);
      scene.fog.color.setHex(0x1e1b4b);
      player.yaw = 0;
      player.pitch = 0;
      player.teleport(0, 0.2, 2.0);
      sound.setMusicTrack('elevator');
      hud.toast(i18n.t('toasts.arrivedElevator'));
    } else if (isCasino) {
      scene.background.setHex(floorCfg.bgHex);
      scene.fog.color.setHex(floorCfg.bgHex);
      player.yaw = 0;
      player.pitch = 0;
      player.teleport(0, 0.2, 12.2);
      sound.setMusicTrack('floor' + floorCfg.floor);
      hud.toast(i18n.t('toasts.enteredFloor', {
        floor: floorCfg.floor,
        theme: i18n.floorName(floorCfg.floor),
        quota: i18n.formatMoney(state.data.quota),
      }));
    } else if (isDay13) {
      scene.background.setHex(0x09090b);
      scene.fog.color.setHex(0x09090b);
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
    onEnterElevator: () => state.enterElevator(),
    onEnterCasino: () => state.enterCasino(),
  });

  lobby = new LobbyScene({ scene, physics, interact, state, sound, player, ui: hud, particles });
  elevator = new ElevatorScene({
    scene,
    physics,
    interact,
    state,
    sound,
    ui: hud,
    onStepOntoFloor: () => state.enterCasino(),
  });
  casino = new CasinoFloorScene({ scene, physics, interact, state, sound, ui: hud, particles, player, postfx, getNet: () => net, getItems: () => items });
  day13 = new Day13Scene({ scene, physics, interact, state, sound, ui: hud, particles });
  items = new ItemSystem({ scene, state, sound, player, ui: hud, getCasino: () => casino });
  net = new MultiplayerManager({ scene, state, sound, player, ui: hud, getCasino: () => casino });
  net.onChange((st) => hud.updateCoopBadge(st));

  const origBatSwing = player.onBatSwing;
  player.onBatSwing = (origin, dir) => {
    origBatSwing?.(origin, dir);
    net.tryWhackRemotePlayer(origin, dir);
  };
  player.onUseHeldItem = () => items.useHeldItem();
  player.onPrimaryWorldInteract = () => (interact.isHoveringMachineControl() ? interact.trigger() : false);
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

    if (state.data.phase === 'casino' && state.data.timerRunning && state.data.rules.timerEnabled) {
      state.data.timerRemaining = Math.max(0, state.data.timerRemaining - dt);
      const whole = Math.ceil(state.data.timerRemaining);
      if (whole !== lastWholeSec) {
        lastWholeSec = whole;
        hud.renderHUD();
        if (whole <= CONFIG.CAMPAIGN.WARNING_TIMER_SECONDS && whole > 0) {
          sound.playCountdownTick(whole <= 10);
        }
      }
      if (state.data.timerRemaining <= 0) {
        state.settleDay('timer');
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
      } else if (state.data.phase === 'casino' || state.data.phase === 'day13') {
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
