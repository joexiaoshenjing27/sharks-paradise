import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { CONFIG } from './config.js';
import { i18n } from './i18n.js';
import { MATS, createRoundedBoxGeometry, createHighResLathe } from './materials.js';
import { createMuppetHand } from './characters.js';
import { createItemModel, updateItemModel } from './item_models.js';

/**
 * First-Person Player Controller
 * - Robust Pointer Lock state machine (auto-return on exit, Esc "Click to continue" hint without misfiring actions, pointerlockerror recovery)
 * - Natural walking feel: smooth accel/decel, distance-locked vertical + half-frequency horizontal head bob,
 *   sprint/crouch scaling, strafe camera roll, jump landing spring dip, 5-surface footsteps on bob troughs,
 *   held-object walk sway + mouse-turn lag, and Settings Head Bob toggle.
 */
export class PlayerController {
  constructor({ camera, domElement, physics, state, sound, onInteract, onTogglePause, onEmoteWheel }) {
    this.camera = camera;
    this.domElement = domElement;
    if (this.domElement) {
      this.domElement.tabIndex = 0;
      this.domElement.style.outline = 'none';
    }
    this.physics = physics;
    this.state = state;
    this.sound = sound;
    this.onInteract = onInteract;
    this.onTogglePause = onTogglePause;
    this.onEmoteWheel = onEmoteWheel;

    this.yaw = 0;
    this.pitch = 0;
    this.keys = new Set();
    this.isLocked = false;
    this.isDragging = false;
    this.draggingWorldControl = false;
    this.paused = false;

    // Pointer lock recovery state
    this.wantsPointerLock = false;
    this.suppressNextClickAction = false;
    this.pointerLockUnsupported = false;
    this.lastMouseX = 0;
    this.lastMouseY = 0;
    this.hasMousePos = false;
    this.hoverNormX = 0.5;
    this.cursorInView = false;

    this.jumpsRemaining = CONFIG.PLAYER.MAX_JUMPS;
    this.grounded = false;
    this.wasGrounded = true;
    this.peakAirY = 0;
    this.currentHeight = CONFIG.PLAYER.EYE_HEIGHT;
    this.rollAngle = 0;
    this.drunkRoll = 0;

    // Natural movement & head-bob state
    this.velX = 0;
    this.velZ = 0;
    this.bobPhase = 0;
    this.bobWeight = 0;
    this.smoothBobY = 0;
    this.smoothBobX = 0;
    this.smoothBobPitch = 0;
    this.lastStepHalf = 0;
    this.strafeRoll = 0;
    this.landDipPos = 0;
    this.landDipVel = 0;

    this.currentFov = CONFIG.PLAYER.BASE_FOV;
    this.overrideFov = null;
    this.shakeIntensity = 0;
    this.shakeDuration = 0;
    this.shakeElapsed = 0;
    this.swayX = 0;
    this.swayY = 0;
    this.swayTargetX = 0;
    this.swayTargetY = 0;
    this.floatTime = 0;

    // Throw / Bat state
    this.chargingThrow = false;
    this.throwCharge = 0;
    this.batCooldown = 0;
    this.batSwingAnim = 0;
    this.handPokeAnim = 0;

    this.spawnBoxPos = new THREE.Vector3(0, 0.1, 10);
    this.body = physics.createPlayerBody(0, 0.1, 10);

    this.body.addEventListener('collide', (e) => {
      const contactNormal = new CANNON.Vec3();
      if (e.contact.bi.id === this.body.id) {
        e.contact.ni.negate(contactNormal);
      } else {
        contactNormal.copy(e.contact.ni);
      }
      if (contactNormal.y > 0.55) {
        this.grounded = true;
        this.jumpsRemaining = CONFIG.PLAYER.MAX_JUMPS;
      }
    });

    this.viewModel = new THREE.Group();
    this.camera.add(this.viewModel);
    this.buildViewModels();
    this.createResumeHint();

    this.state.on('heldItemChanged', () => this.refreshViewModel());
    this.state.on('bodyPartsChanged', () => this.refreshViewModel());
    this.state.on('stateChanged', () => this.syncHandColor());
    i18n.onChange(() => this.updateResumeHintText());
    this.bindEvents();
  }

  createResumeHint() {
    this.resumeHint = null;
  }

  updateResumeHintText() {}

  syncResumeHint() {}

  /**
   * Requests pointer lock synchronously inside a user gesture.
   * Handles both legacy void return and modern Promise return cleanly,
   * and gracefully falls back to drag-look if pointer lock is blocked by an iframe sandbox.
   */
  requestLockNow() {
    if (document.pointerLockElement === this.domElement) {
      this.isLocked = true;
      this.suppressNextClickAction = false;
      this.syncResumeHint();
      return;
    }
    if (this.pointerLockUnsupported || !this.domElement?.requestPointerLock) {
      this.pointerLockUnsupported = true;
      this.suppressNextClickAction = false;
      this.syncResumeHint();
      return;
    }
    try {
      const res = this.domElement.requestPointerLock();
      if (res && typeof res.then === 'function') {
        res.then(() => {
          this.isLocked = document.pointerLockElement === this.domElement;
          this.suppressNextClickAction = false;
          this.syncResumeHint();
        }).catch((err) => {
          if (document.pointerLockElement === this.domElement) {
            this.isLocked = true;
            this.suppressNextClickAction = false;
          } else if (err && (err.name === 'SecurityError' || err.name === 'NotSupportedError')) {
            this.pointerLockUnsupported = true;
            this.isLocked = false;
            this.suppressNextClickAction = false;
          } else {
            this.isLocked = false;
            this.suppressNextClickAction = false;
          }
          this.syncResumeHint();
        });
      }
    } catch (err) {
      if (err && (err.name === 'SecurityError' || err.name === 'NotSupportedError')) {
        this.pointerLockUnsupported = true;
        this.suppressNextClickAction = false;
      } else {
        this.suppressNextClickAction = false;
      }
      this.isLocked = false;
      this.syncResumeHint();
    }
  }

  addShake(intensity = 0.14, duration = 0.35) {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeDuration = Math.max(this.shakeDuration, duration);
    this.shakeElapsed = 0;
  }

  setFocusFov(fovOrNull) {
    this.overrideFov = fovOrNull;
  }

  buildViewModels() {
    // High-segment PBR Basketball with smooth seam rings
    const ballGroup = new THREE.Group();
    const ballMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.17, 48, 36),
      MATS.registerMaterial(new THREE.MeshStandardMaterial({ color: 0xd9531e, roughness: 0.72, metalness: 0.0 }), false)
    );
    const seamMat = MATS.painted(0x1e293b);
    const seam1 = new THREE.Mesh(new THREE.TorusGeometry(0.171, 0.006, 16, 56), seamMat);
    const seam2 = seam1.clone();
    seam2.rotation.y = Math.PI / 2;
    const seam3 = seam1.clone();
    seam3.rotation.x = Math.PI / 2;
    ballGroup.add(ballMesh, seam1, seam2, seam3);
    ballGroup.position.set(0.32, -0.28, -0.52);
    ballGroup.visible = false;
    this.vmBall = ballGroup;
    this.viewModel.add(this.vmBall);

    // Lathe-turned Baseball Bat (56 radial segments, taped grip + brass pommel)
    const batGroup = new THREE.Group();
    const batProfile = [
      [0.002, -0.18], [0.032, -0.17], [0.030, -0.13], [0.019, -0.11],
      [0.020,  0.10], [0.028,  0.24], [0.044,  0.46], [0.047,  0.62],
      [0.040,  0.68], [0.020,  0.71], [0.002,  0.72],
    ];
    const batMesh = new THREE.Mesh(createHighResLathe(batProfile, 56), MATS.lacqueredWood('mahogany'));
    const gripTape = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.22, 48), MATS.leather('#18181b'));
    gripTape.position.y = -0.01;
    const pommel = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.006, 14, 48), MATS.gold());
    pommel.rotation.x = Math.PI / 2;
    pommel.position.y = -0.15;
    batGroup.add(batMesh, gripTape, pommel);
    batGroup.position.set(0.36, -0.35, -0.52);
    batGroup.rotation.set(0.3, 0, -0.25);
    batGroup.visible = false;
    this.vmBat = batGroup;
    this.viewModel.add(this.vmBat);

    // Dynamic 3D Held Item mount (swaps to the actual procedural model for each of the 15 items)
    const itemGroup = new THREE.Group();
    this.vmItemModels = new Map();
    this.activeVmItemModel = null;
    itemGroup.position.set(0.32, -0.26, -0.52);
    itemGroup.visible = false;
    this.vmItem = itemGroup;
    this.viewModel.add(this.vmItem);

    // First-Person Realistic Sculpted Hands with Tailored Suit Cuffs & Gold Watch clearly framed
    const startColor = this.getEquippedHandColor();
    this.vmLeftHand = createMuppetHand(startColor, -1, 0.94, { withCuff: true });
    this.vmLeftHand.position.set(-0.36, -0.24, -0.49);
    this.vmLeftHand.rotation.set(-1.08, 2.22, 0.32);
    this.viewModel.add(this.vmLeftHand);

    this.vmRightHand = createMuppetHand(startColor, 1, 0.94, { withCuff: true });
    this.vmRightHand.position.set(0.36, -0.24, -0.49);
    this.vmRightHand.rotation.set(-1.08, -2.22, -0.32);
    this.viewModel.add(this.vmRightHand);

    // Smooth grip blend states for natural hand-item transitions
    this.leftCurl = 0.52;
    this.rightCurl = 0.52;
  }

  getEquippedHandColor() {
    const outfitId = this.state?.data?.cosmetics?.equippedOutfit || 'tux_midnight';
    if (outfitId === 'hoodie_teal' || outfitId === 'tux_midnight') return 0x1a1f2c;
    const found = CONFIG.COSMETICS.outfits.find((o) => o.id === outfitId);
    return found ? found.color : 0x1a1f2c;
  }

  syncHandColor() {
    const hex = this.getEquippedHandColor();
    if (this.vmLeftHand?.userData?.handMat) this.vmLeftHand.userData.handMat.color.setHex(hex);
    if (this.vmRightHand?.userData?.handMat) this.vmRightHand.userData.handMat.color.setHex(hex);
  }

  refreshViewModel() {
    const held = this.state.data.heldItem;
    const hasBody = this.state.data.bodyParts?.body !== false;
    this.vmBall.visible = held?.kind === 'ball';
    this.vmBat.visible = held?.kind === 'bat';
    const showItem = held?.kind === 'shop_item' || held?.kind === 'item';
    this.vmItem.visible = showItem;
    if (showItem) {
      const key = held.id || `fallback_${held.color || 0xeab308}`;
      if (!this.vmItemModels.has(key)) {
        const model = createItemModel(held.id, { mode: 'viewmodel', color: held.color || 0xeab308 });
        this.vmItemModels.set(key, model);
        this.vmItem.add(model);
      }
      for (const [k, m] of this.vmItemModels.entries()) {
        m.visible = k === key;
      }
      this.activeVmItemModel = this.vmItemModels.get(key) || null;
    } else {
      this.activeVmItemModel = null;
    }
    if (this.vmLeftHand) this.vmLeftHand.visible = hasBody;
    if (this.vmRightHand) this.vmRightHand.visible = hasBody;
    this.syncHandColor();
  }

  bindEvents() {
    document.addEventListener('pointerlockchange', () => {
      const nowLocked = document.pointerLockElement === this.domElement;
      this.isLocked = nowLocked;
      this.suppressNextClickAction = false;
    });

    document.addEventListener('pointerlockerror', () => {
      if (document.pointerLockElement === this.domElement) return;
      this.isLocked = false;
      this.suppressNextClickAction = false;
    });

    this.domElement.addEventListener('mousedown', (e) => {
      if (this.paused) return;
      this.domElement.focus?.({ preventScroll: true });
      this.sound.unlock?.();
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      const locked = this.isLocked || document.pointerLockElement === this.domElement;
      if (!locked) {
        this.isDragging = true;
        if (!this.pointerLockUnsupported && e.button === 0) this.requestLockNow();
      }
      if (e.button === 2) {
        e.preventDefault();
        this.onSecondaryWorldInteract?.();
        return;
      }
      if (e.button === 0) {
        if (this.onPrimaryDragStart?.()) {
          this.draggingWorldControl = true;
          this.dragMoved = false;
          return;
        }
        if (this.onPrimaryWorldInteract?.()) {
          return;
        }
        this.handlePrimaryDown();
      }
    });

    this.domElement.addEventListener('contextmenu', (e) => {
      if (!this.paused) e.preventDefault();
    });

    window.addEventListener('mouseup', (e) => {
      this.isDragging = false;
      if (e.button === 0 && this.draggingWorldControl) {
        this.draggingWorldControl = false;
        const didMove = this.dragMoved;
        this.dragMoved = false;
        this.onPrimaryDragEnd?.(didMove);
        if (!didMove) {
          this.onPrimaryWorldInteract?.();
        }
        return;
      }
      if (e.button === 0 && this.chargingThrow) {
        this.handlePrimaryUp();
      }
    });

    this.domElement.addEventListener('mouseenter', (e) => {
      this.cursorInView = true;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      this.hasMousePos = true;
    });

    this.domElement.addEventListener('mouseleave', () => {
      this.cursorInView = false;
      this.hasMousePos = false;
      this.hoverNormX = 0.5;
    });

    window.addEventListener('mousemove', (e) => {
      if (this.paused) {
        this.hasMousePos = false;
        return;
      }
      const locked = this.isLocked || document.pointerLockElement === this.domElement;
      // Allow free-look mouse movement WITHOUT holding LMB whenever gameplay is active
      if (!locked && !this.wantsPointerLock && !this.isDragging) return;

      const rect = this.domElement.getBoundingClientRect();
      if (rect.width > 0) {
        this.hoverNormX = THREE.MathUtils.clamp((e.clientX - rect.left) / rect.width, 0, 1);
      }

      let rawDx = 0;
      let rawDy = 0;
      if (locked) {
        rawDx = e.movementX || 0;
        rawDy = e.movementY || 0;
      } else {
        if (!this.hasMousePos) {
          this.lastMouseX = e.clientX;
          this.lastMouseY = e.clientY;
          this.hasMousePos = true;
          this.cursorInView = true;
          return;
        }
        rawDx = THREE.MathUtils.clamp(e.clientX - this.lastMouseX, -110, 110);
        rawDy = THREE.MathUtils.clamp(e.clientY - this.lastMouseY, -110, 110);
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
        this.cursorInView = true;
      }

      if (this.draggingWorldControl) {
        if (Math.abs(rawDx) > 1.5 || Math.abs(rawDy) > 1.5) this.dragMoved = true;
        this.onPrimaryDragMove?.(rawDx, rawDy);
        return;
      }

      const sens = (locked ? 0.0022 : 0.0032) * this.state.settings.sensitivity;
      const dx = rawDx * (this.state.settings.invertX ? -1 : 1);
      const dy = rawDy * (this.state.settings.invertY ? -1 : 1);
      this.yaw -= dx * sens;
      this.pitch = Math.max(-Math.PI / 2 + 0.08, Math.min(Math.PI / 2 - 0.08, this.pitch - dy * sens));
      // Held-object mouse-turn lag target
      this.swayTargetX = THREE.MathUtils.clamp(this.swayTargetX - dx * 0.00075, -0.075, 0.075);
      this.swayTargetY = THREE.MathUtils.clamp(this.swayTargetY + dy * 0.00075, -0.06, 0.06);
    });

    const isTypingTarget = (el) => {
      if (!el) return false;
      const tag = el.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
    };

    window.addEventListener('keydown', (e) => {
      if (this.awaitingRebind) return;
      if (e.code === 'Escape') {
        this.onTogglePause(true);
        return;
      }
      if (this.paused) return;
      if (isTypingTarget(e.target)) return;
      const kb = this.state.settings.keybinds;
      if (e.code) this.keys.add(e.code);
      if (e.key) {
        const k = e.key.toLowerCase();
        if (k === 'w') this.keys.add('KeyW');
        else if (k === 'a') this.keys.add('KeyA');
        else if (k === 's') this.keys.add('KeyS');
        else if (k === 'd') this.keys.add('KeyD');
      }
      if (e.code === 'ArrowUp' || e.code === 'ArrowDown' || e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
        e.preventDefault();
      }

      if (e.code === kb.jump) {
        e.preventDefault();
        this.tryJump();
      } else if (e.code === kb.interact) {
        this.onInteract();
      } else if (e.code === (kb.drop || 'KeyQ')) {
        this.tryDropHeld();
      } else if (e.code === kb.emote) {
        this.onEmoteWheel(true);
      } else if (e.code.startsWith('Digit') && this.onHotbarKey) {
        const idx = Number(e.code.slice(5)) - 1;
        if (idx >= 0 && idx < 9) this.onHotbarKey(idx);
      } else if (e.code === 'KeyV' && this.onMicHum) {
        this.onMicHum();
      }
    });

    window.addEventListener('keyup', (e) => {
      if (e.code) this.keys.delete(e.code);
      if (e.key) {
        const k = e.key.toLowerCase();
        if (k === 'w') this.keys.delete('KeyW');
        else if (k === 'a') this.keys.delete('KeyA');
        else if (k === 's') this.keys.delete('KeyS');
        else if (k === 'd') this.keys.delete('KeyD');
      }
      if (this.paused || this.awaitingRebind) return;
      if (e.code === this.state.settings.keybinds.emote) {
        this.onEmoteWheel(false);
      }
    });
  }

  tryDropHeld() {
    const held = this.state.data.heldItem;
    if (!held) return false;
    this.chargingThrow = false;
    this.throwCharge = 0;
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    const dropPos = this.camera.position.clone().addScaledVector(dir, 0.85);
    if (this.onDropHeld && this.onDropHeld(held, dropPos, dir) === true) {
      return true;
    }
    this.state.setHeldItem(null);
    this.sound.playClick();
    return true;
  }

  handlePrimaryDown() {
    this.handPokeAnim = 1.0;
    const held = this.state.data.heldItem;
    if (!held) return;
    if (held.kind === 'item') {
      if (this.onUseHeldItem) this.onUseHeldItem();
      return;
    }
    if (held.kind === 'ball' || held.kind === 'shop_item') {
      this.chargingThrow = true;
      this.throwCharge = 0;
      this.sound.tone(360, 0.05, 'sine', 0.06);
    } else if (held.kind === 'bat' && this.batCooldown <= 0) {
      this.batCooldown = CONFIG.PLAYER.BAT_COOLDOWN;
      this.batSwingAnim = 1.0;
      this.addShake(0.05, 0.14);
      this.sound.playBatWhack();
      if (this.onBatSwing) {
        const dir = new THREE.Vector3();
        this.camera.getWorldDirection(dir);
        this.onBatSwing(this.camera.position.clone(), dir);
      }
    }
  }

  handlePrimaryUp() {
    if (!this.chargingThrow) return;
    this.chargingThrow = false;
    const ratio = Math.min(1, this.throwCharge / CONFIG.PLAYER.THROW_CHARGE_TIME);
    this.throwCharge = 0;
    const speed = CONFIG.PLAYER.THROW_MIN_SPEED + ratio * (CONFIG.PLAYER.THROW_MAX_SPEED - CONFIG.PLAYER.THROW_MIN_SPEED);
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    const spawnPos = this.camera.position.clone().addScaledVector(dir, 0.75);
    this.sound.tone(240 + ratio * 260, 0.08, 'triangle', 0.1);
    if (this.onThrowHeld) {
      this.onThrowHeld(this.state.data.heldItem, spawnPos, dir, speed);
    }
  }

  tryJump() {
    if (this.state.data.inCardboardBox) {
      this.state.data.inCardboardBox = false;
      this.teleport(0, 0.1, 8.2);
    }
    if (!this.state.data.bodyParts.body) {
      if (this.grounded) {
        this.body.velocity.y = 3.8;
        this.grounded = false;
        this.peakAirY = this.body.position.y;
        this.sound.playJump(false);
      }
      return;
    }
    if (this.jumpsRemaining > 0) {
      const isDouble = this.jumpsRemaining < CONFIG.PLAYER.MAX_JUMPS;
      this.body.velocity.y = isDouble ? CONFIG.PLAYER.DOUBLE_JUMP_SPEED : CONFIG.PLAYER.JUMP_SPEED;
      this.jumpsRemaining--;
      this.grounded = false;
      this.peakAirY = Math.max(this.peakAirY, this.body.position.y);
      this.sound.playJump(isDouble);
    }
  }

  teleport(x, y, z) {
    this.body.position.set(x, y, z);
    this.body.velocity.set(0, 0, 0);
    this.velX = 0;
    this.velZ = 0;
    this.peakAirY = y;
  }

  /**
   * Determines ground surface material for 5-surface footstep synthesis.
   */
  detectSurface() {
    const phase = this.state.data.phase;
    const x = this.body.position.x;
    const z = this.body.position.z;
    if (phase === 'elevator') return 'metal';
    if (phase === 'day13') return 'tile';
    if (phase === 'casino') {
      return z > 11.2 ? 'tile' : 'carpet';
    }
    // Outdoor Lobby: marble plaza center, wooden shop porches, grass lawns
    if (Math.abs(x) < 4.8 && z > -18 && z < 11.5) return 'tile';
    if (Math.abs(x) > 9.5 && Math.abs(z) < 9.5) return 'wood';
    return 'grass';
  }

  setPaused(flag, opts = {}) {
    const { relock = false, viaEsc = false } = opts;
    this.paused = flag;
    this.hasMousePos = false;
    if (flag) {
      this.wantsPointerLock = false;
      this.keys.clear();
      this.chargingThrow = false;
      this.throwCharge = 0;
      if (this.draggingWorldControl) {
        this.draggingWorldControl = false;
        this.dragMoved = false;
        this.onPrimaryDragEnd?.(false);
      }
      this.onEmoteWheel?.(false);
      if (document.pointerLockElement === this.domElement) {
        document.exitPointerLock?.();
      }
      this.syncResumeHint();
    } else {
      this.wantsPointerLock = true;
      this.isDragging = false;
      this.suppressNextClickAction = false;
      this.domElement?.focus?.({ preventScroll: true });
      const alreadyLocked = document.pointerLockElement === this.domElement;
      this.isLocked = alreadyLocked;
      if (!alreadyLocked && relock && !viaEsc) {
        this.requestLockNow();
      }
      this.syncResumeHint();
    }
  }

  update(dt) {
    if (this.paused) return;

    const mv = CONFIG.MOVEMENT;
    // Arrow-key camera look fallback
    const keyLookSens = 2.1 * this.state.settings.sensitivity * dt;
    if (this.keys.has('ArrowLeft'))  this.yaw += keyLookSens * (this.state.settings.invertX ? -1 : 1);
    if (this.keys.has('ArrowRight')) this.yaw -= keyLookSens * (this.state.settings.invertX ? -1 : 1);
    if (this.keys.has('ArrowUp'))    this.pitch = Math.min(Math.PI / 2 - 0.08, this.pitch + keyLookSens * (this.state.settings.invertY ? -1 : 1));
    if (this.keys.has('ArrowDown'))  this.pitch = Math.max(-Math.PI / 2 + 0.08, this.pitch - keyLookSens * (this.state.settings.invertY ? -1 : 1));
    // Smooth 360-degree screen-edge turning when pointer lock is unavailable in preview
    const isLockedNow = this.isLocked || document.pointerLockElement === this.domElement;
    if (!isLockedNow && this.wantsPointerLock && this.cursorInView) {
      const edgeZone = 0.12;
      const invX = this.state.settings.invertX ? -1 : 1;
      if (this.hoverNormX < edgeZone) {
        const t = (edgeZone - this.hoverNormX) / edgeZone;
        this.yaw += t * 2.2 * this.state.settings.sensitivity * dt * invX;
      } else if (this.hoverNormX > 1 - edgeZone) {
        const t = (this.hoverNormX - (1 - edgeZone)) / edgeZone;
        this.yaw -= t * 2.2 * this.state.settings.sensitivity * dt * invX;
      }
    }
    let gpMoveX = 0, gpMoveZ = 0;
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const gp = pads[0];
    if (gp) {
      const dead = (v) => (Math.abs(v) > 0.16 ? v : 0);
      gpMoveX = dead(gp.axes[0] || 0);
      gpMoveZ = dead(gp.axes[1] || 0);
      const rx = dead(gp.axes[2] || 0);
      const ry = dead(gp.axes[3] || 0);
      const sens = 2.4 * this.state.settings.sensitivity;
      this.yaw -= rx * sens * dt * (this.state.settings.invertX ? -1 : 1);
      this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch - ry * sens * dt * (this.state.settings.invertY ? -1 : 1)));
      if (gp.buttons[0]?.pressed && !this._gpJumpHeld) this.tryJump();
      this._gpJumpHeld = !!gp.buttons[0]?.pressed;
      if (gp.buttons[2]?.pressed && !this._gpUseHeld) this.onInteract();
      this._gpUseHeld = !!gp.buttons[2]?.pressed;
    }

    const hasBody = this.state.data.bodyParts.body;
    const kb = this.state.settings.keybinds;
    const crouching = this.keys.has(kb.crouch);
    let strafeInput = 0;
    let isSprinting = false;

    if (this.state.data.inCardboardBox && (this.keys.has(kb.forward) || this.keys.has(kb.backward) || this.keys.has(kb.left) || this.keys.has(kb.right))) {
      this.state.data.inCardboardBox = false;
      this.teleport(0, 0.1, 8.2);
    }
    if (this.state.data.inCardboardBox) {
      this.body.position.set(this.spawnBoxPos.x, this.spawnBoxPos.y, this.spawnBoxPos.z);
      this.body.velocity.set(0, 0, 0);
      this.velX = 0;
      this.velZ = 0;
    } else {
      let moveX = gpMoveX;
      let moveZ = gpMoveZ;
      if (this.keys.has(kb.forward)) moveZ -= 1;
      if (this.keys.has(kb.backward)) moveZ += 1;
      if (this.keys.has(kb.left)) moveX -= 1;
      if (this.keys.has(kb.right)) moveX += 1;

      strafeInput = THREE.MathUtils.clamp(moveX, -1, 1);
      const inputLen = Math.hypot(moveX, moveZ);
      const wantsSprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
      isSprinting = hasBody && !crouching && wantsSprint && inputLen > 0.1;

      const maxSpeed = !hasBody
        ? CONFIG.PLAYER.ROLL_SPEED
        : (crouching ? CONFIG.PLAYER.CROUCH_SPEED : (isSprinting ? CONFIG.PLAYER.SPRINT_SPEED : CONFIG.PLAYER.MOVE_SPEED));

      let targetVX = 0;
      let targetVZ = 0;
      if (inputLen > 0.01) {
        const nx = moveX / inputLen;
        const nz = moveZ / inputLen;
        const sin = Math.sin(this.yaw);
        const cos = Math.cos(this.yaw);
        targetVX = (nx * cos + nz * sin) * maxSpeed;
        targetVZ = (-nx * sin + nz * cos) * maxSpeed;
        if (!hasBody) this.rollAngle += dt * 7.5;
      }

      // Smooth acceleration & deceleration
      const accelRate = this.grounded
        ? (inputLen > 0.01 ? mv.ACCEL_GROUND : mv.DECEL_GROUND)
        : mv.ACCEL_AIR;
      const step = Math.min(1, accelRate * dt / Math.max(1, maxSpeed));
      this.velX = THREE.MathUtils.lerp(this.velX, targetVX, Math.min(1, accelRate * dt * 0.28 + step * 0.4));
      this.velZ = THREE.MathUtils.lerp(this.velZ, targetVZ, Math.min(1, accelRate * dt * 0.28 + step * 0.4));
      if (inputLen <= 0.01 && Math.hypot(this.velX, this.velZ) < 0.08) {
        this.velX = 0;
        this.velZ = 0;
      }

      this.body.velocity.x = this.velX;
      this.body.velocity.z = this.velZ;

      if (this.body.position.y <= 0.15 && Math.abs(this.body.velocity.y) < 0.25) {
        this.grounded = true;
        this.jumpsRemaining = CONFIG.PLAYER.MAX_JUMPS;
      }
    }

    // Track peak height while airborne & trigger spring landing dip on touchdown
    if (!this.grounded) {
      this.peakAirY = Math.max(this.peakAirY, this.body.position.y);
    } else if (!this.wasGrounded) {
      const fallHeight = Math.max(0, this.peakAirY - this.body.position.y);
      if (fallHeight > 0.22) {
        const impact = Math.min(1.0, fallHeight / 2.6);
        this.landDipVel -= impact * 1.95;
        this.sound.playLand(this.detectSurface(), impact);
      }
      this.peakAirY = this.body.position.y;
    }
    this.wasGrounded = this.grounded;

    // Damped spring for landing camera dip
    const springForce = -mv.LAND_SPRING_STIFFNESS * this.landDipPos - mv.LAND_SPRING_DAMPING * this.landDipVel;
    this.landDipVel += springForce * dt;
    this.landDipPos = THREE.MathUtils.clamp(this.landDipPos + this.landDipVel * dt, -mv.LAND_DIP_MAX, 0.04);

    // Smooth camera height
    const targetH = this.state.data.inCardboardBox
      ? 1.05
      : (!hasBody ? CONFIG.PLAYER.ROLL_HEIGHT : (crouching ? CONFIG.PLAYER.CROUCH_HEIGHT : CONFIG.PLAYER.EYE_HEIGHT));
    this.currentHeight += (targetH - this.currentHeight) * Math.min(1, dt * 12);

    // Distance-based Head Bob + Half-Frequency Horizontal Sway + Footsteps on Bob Low Points
    const horizSpeed = Math.hypot(this.velX, this.velZ);
    const movingGrounded = this.grounded && hasBody && horizSpeed > 0.35 && !this.state.data.inCardboardBox;
    const targetBobWeight = movingGrounded ? Math.min(1, horizSpeed / 2.4) : 0;
    this.bobWeight += (targetBobWeight - this.bobWeight) * Math.min(1, dt * mv.BOB_FADE_SPEED);

    const stride = isSprinting ? mv.BOB_STRIDE_SPRINT : (crouching ? mv.BOB_STRIDE_CROUCH : mv.BOB_STRIDE_WALK);
    const ampY = isSprinting ? mv.BOB_AMP_Y_SPRINT : (crouching ? mv.BOB_AMP_Y_CROUCH : mv.BOB_AMP_Y_WALK);
    const ampX = isSprinting ? mv.BOB_AMP_X_SPRINT : (crouching ? mv.BOB_AMP_X_CROUCH : mv.BOB_AMP_X_WALK);

    if (movingGrounded) {
      const dist = horizSpeed * dt;
      this.bobPhase += (dist / stride) * Math.PI * 2;
      // Footstep fires at each half-cycle trough (left foot & right foot)
      const halfCount = Math.floor((this.bobPhase + Math.PI * 0.25) / Math.PI);
      if (halfCount !== this.lastStepHalf) {
        this.lastStepHalf = halfCount;
        this.sound.playFootstep(this.detectSurface(), isSprinting, crouching);
      }
    }

    const bobEnabled = this.state.settings.headBobEnabled !== false;
    // Smooth cosine figure-8 gait + low-pass filter to eliminate abrupt or robotic motion
    const targetBobY = -Math.cos(this.bobPhase * 2) * ampY * this.bobWeight;
    const targetBobX = Math.sin(this.bobPhase) * ampX * this.bobWeight;
    const targetBobPitch = Math.sin(this.bobPhase * 2) * 0.0032 * this.bobWeight;
    const smoothK = Math.min(1, dt * 12.0);
    this.smoothBobY += (targetBobY - this.smoothBobY) * smoothK;
    this.smoothBobX += (targetBobX - this.smoothBobX) * smoothK;
    this.smoothBobPitch += (targetBobPitch - this.smoothBobPitch) * smoothK;
    const rawBobY = this.smoothBobY;
    const rawBobX = this.smoothBobX;
    const bobY = bobEnabled ? this.smoothBobY : 0;
    const bobX = bobEnabled ? this.smoothBobX : 0;
    const bobPitch = bobEnabled ? this.smoothBobPitch : 0;

    // Subtle camera roll (1-2 deg) when strafing left/right
    const targetRoll = (bobEnabled && this.grounded && hasBody)
      ? -strafeInput * THREE.MathUtils.degToRad(mv.STRAFE_ROLL_DEG) * Math.min(1, horizSpeed / 3.0)
      : 0;
    this.strafeRoll += (targetRoll - this.strafeRoll) * Math.min(1, dt * 10);

    // Smooth FOV transition (sprint / focus mode)
    const targetFov = this.overrideFov ?? (isSprinting ? CONFIG.PLAYER.SPRINT_FOV : CONFIG.PLAYER.BASE_FOV);
    if (Math.abs(this.currentFov - targetFov) > 0.05) {
      this.currentFov += (targetFov - this.currentFov) * Math.min(1, dt * 10);
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    // Camera shake offset
    let shakeX = 0, shakeY = 0, shakeRot = 0;
    if (this.shakeDuration > 0 && this.shakeElapsed < this.shakeDuration) {
      this.shakeElapsed += dt;
      const decay = 1 - this.shakeElapsed / this.shakeDuration;
      const mag = this.shakeIntensity * decay;
      shakeX = (Math.random() - 0.5) * mag;
      shakeY = (Math.random() - 0.5) * mag;
      shakeRot = (Math.random() - 0.5) * mag * 0.45;
    } else {
      this.shakeIntensity = 0;
    }

    // Apply lateral bob in camera-local right direction
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);
    this.camera.position.set(
      this.body.position.x + rightX * bobX + shakeX,
      this.body.position.y + this.currentHeight + bobY + this.landDipPos + shakeY,
      this.body.position.z + rightZ * bobX
    );

    const euler = new THREE.Euler(
      this.pitch + bobPitch,
      this.yaw,
      (!hasBody ? Math.sin(this.rollAngle) * 0.45 : 0) + this.strafeRoll + this.drunkRoll + shakeRot,
      'YXZ'
    );
    this.camera.quaternion.setFromEuler(euler);

    // Held-object walk cycle sway + mouse-turn lag
    this.floatTime += dt;
    const lagK = Math.min(1, dt * mv.VIEWMODEL_LAG_SPEED);
    this.swayX += (this.swayTargetX - this.swayX) * lagK;
    this.swayY += (this.swayTargetY - this.swayY) * lagK;
    this.swayTargetX *= Math.pow(0.82, dt * 60);
    this.swayTargetY *= Math.pow(0.82, dt * 60);

    const floatY = Math.sin(this.floatTime * 2.4) * 0.011 + rawBobY * 0.65 + this.landDipPos * 0.35;
    const floatX = Math.cos(this.floatTime * 1.3) * 0.007 + rawBobX * 0.75;

    if (this.chargingThrow) {
      this.throwCharge = Math.min(CONFIG.PLAYER.THROW_CHARGE_TIME, this.throwCharge + dt);
    }
    const chargePull = this.chargingThrow ? (this.throwCharge / CONFIG.PLAYER.THROW_CHARGE_TIME) * 0.15 : 0;

    if (this.batCooldown > 0) this.batCooldown -= dt;
    if (this.batSwingAnim > 0) {
      this.batSwingAnim = Math.max(0, this.batSwingAnim - dt * 4.5);
    }
    if (this.handPokeAnim > 0) {
      this.handPokeAnim = Math.max(0, this.handPokeAnim - dt * 5.2);
    }

    const poke = Math.sin(this.handPokeAnim * Math.PI);
    const batSwing = this.batSwingAnim > 0 ? Math.sin(this.batSwingAnim * Math.PI) : 0;
    const held = this.state.data.heldItem;
    const heldKind = held?.kind || null;
    const isBall = heldKind === 'ball';
    const isBat = heldKind === 'bat';
    const isCrate = heldKind === 'shop_item' || heldKind === 'item';

    const lerpK = Math.min(1, dt * 14);
    const breathL = Math.sin(this.floatTime * 2.1) * 0.006;
    const breathR = Math.cos(this.floatTime * 2.1) * 0.006;

    // Target hand poses & finger curls tailored to each held item
    let lPos, lRot, lCurlTarget = 0.14, lThumb = 0;
    let rPos, rRot, rCurlTarget = 0.14, rThumb = 0;

    if (isBall) {
      // Two-handed basketball cradle: both palms turn inward and cup the left & right sides of the ball
      const bx = 0.0 + this.swayX + floatX;
      const by = -0.27 - chargePull * 0.45 + this.swayY + floatY;
      const bz = -0.54 + chargePull;
      this.vmBall.position.set(bx, by, bz);
      this.vmBall.rotation.y += dt * 0.35;

      lPos = new THREE.Vector3(bx - 0.175, by - 0.015, bz + 0.03);
      lRot = new THREE.Euler(0.18 + this.swayY * 0.6, 1.32, -0.14);
      lCurlTarget = 0.46;

      rPos = new THREE.Vector3(bx + 0.175, by - 0.015, bz + 0.03);
      rRot = new THREE.Euler(0.18 + this.swayY * 0.6, -1.32, 0.14);
      rCurlTarget = 0.46;
    } else if (isBat) {
      // Right fist wrapped tightly around the bat handle; bat & fist swing together as one unit
      const swingX = -batSwing * 0.24;
      const swingY = batSwing * 0.06;
      const swingZ = -batSwing * 0.10;
      const gx = 0.31 + this.swayX + floatX + swingX;
      const gy = -0.30 + this.swayY + floatY + swingY;
      const gz = -0.47 + swingZ;

      this.vmBat.position.set(gx, gy, gz);
      this.vmBat.rotation.set(
        0.26 + this.swayY * 1.1 - batSwing * 1.35,
        this.swayX * 1.2 + batSwing * 0.95,
        -0.22 + batSwing * 0.55
      );

      // Left hand relaxed in bottom-left corner with sleeve cuff & watch visible
      lPos = new THREE.Vector3(-0.36 + this.swayX * 0.65 - floatX * 0.65, -0.24 + this.swayY * 0.65 + floatY * 0.75 + breathL, -0.49);
      lRot = new THREE.Euler(-1.08 + this.swayY * 0.6, 2.22 + this.swayX * 0.5, 0.32);
      lCurlTarget = 0.50;
      lThumb = 0.25;

      // Right hand wraps directly around bat grip tape (y ~ -0.01 in bat local space)
      rPos = new THREE.Vector3(gx + 0.01, gy - 0.015, gz + 0.025);
      rRot = new THREE.Euler(
        0.26 + this.swayY * 1.1 - batSwing * 1.35,
        -1.25 + batSwing * 0.95,
        0.18 + batSwing * 0.55
      );
      rCurlTarget = 1.28;
      rThumb = 0.95;
    } else if (isCrate) {
      // Right hand holds the real 3D item model with a grip style tailored to the item
      const grip = this.activeVmItemModel?.userData?.gripStyle || 'cradle';
      if (this.activeVmItemModel) updateItemModel(this.activeVmItemModel, dt, this.floatTime);

      lPos = new THREE.Vector3(-0.36 + this.swayX * 0.65 - floatX * 0.65, -0.24 + this.swayY * 0.65 + floatY * 0.75 + breathL, -0.49);
      lRot = new THREE.Euler(-1.08 + this.swayY * 0.6, 2.22 + this.swayX * 0.5, 0.32);
      lCurlTarget = 0.50;
      lThumb = 0.25;

      if (grip === 'pistol') {
        const ix = 0.26 + this.swayX + floatX;
        const iy = -0.25 - chargePull * 0.35 + this.swayY + floatY;
        const iz = -0.55 + chargePull;
        this.vmItem.position.set(ix, iy, iz);
        this.vmItem.rotation.set(0.06 + this.swayY * 0.7, -0.14 + this.swayX * 0.6, 0);

        rPos = new THREE.Vector3(ix + 0.015, iy - 0.038, iz + 0.038);
        rRot = new THREE.Euler(0.18 + this.swayY * 0.7, -1.25 + this.swayX * 0.6, 0.14);
        rCurlTarget = 1.15;
        rThumb = 0.85;
      } else if (grip === 'handle') {
        const ix = 0.29 + this.swayX + floatX;
        const iy = -0.26 - chargePull * 0.4 + this.swayY + floatY;
        const iz = -0.52 + chargePull;
        this.vmItem.position.set(ix, iy, iz);
        this.vmItem.rotation.set(0.08, Math.sin(this.floatTime * 1.4) * 0.08, 0.05);

        rPos = new THREE.Vector3(ix + 0.035, iy - 0.025, iz + 0.03);
        rRot = new THREE.Euler(0.16 + this.swayY * 0.7, -1.20 + this.swayX * 0.6, 0.12);
        rCurlTarget = 1.05;
        rThumb = 0.75;
      } else {
        const ix = 0.29 + this.swayX + floatX;
        const iy = -0.25 - chargePull * 0.45 + this.swayY + floatY;
        const iz = -0.52 + chargePull;
        this.vmItem.position.set(ix, iy, iz);
        this.vmItem.rotation.set(0, Math.sin(this.floatTime * 1.5) * 0.16, 0);

        // Right palm tilted upward right beneath the presented item
        rPos = new THREE.Vector3(ix + 0.015, iy - 0.11, iz + 0.045);
        rRot = new THREE.Euler(-0.78 + this.swayY * 0.7, -0.45 + this.swayX * 0.6, 0.15);
        rCurlTarget = 0.46;
        rThumb = 0.32;
      }
    } else {
      // Empty hands: natural AAA first-person idle pose emerging from bottom corners (cuffs & watch clearly visible)
      lPos = new THREE.Vector3(
        -0.36 + this.swayX * 0.65 - floatX * 0.65,
        -0.24 + this.swayY * 0.65 + floatY * 0.75 + breathL,
        -0.49
      );
      lRot = new THREE.Euler(-1.08 + this.swayY * 0.60, 2.22 + this.swayX * 0.55, 0.32 + breathL * 2.5);
      lCurlTarget = 0.52;
      lThumb = 0.25;

      rPos = new THREE.Vector3(
        0.36 + this.swayX * 0.65 + floatX * 0.65 - poke * 0.06,
        -0.24 + this.swayY * 0.65 + floatY * 0.75 + breathR + poke * 0.04,
        -0.49 - poke * 0.12
      );
      rRot = new THREE.Euler(-1.08 + this.swayY * 0.60 - poke * 0.24, -2.22 + this.swayX * 0.55, -0.32 - breathR * 2.5);
      rCurlTarget = 0.52 + poke * 0.26;
      rThumb = 0.25;
    }

    if (this.vmLeftHand) {
      this.vmLeftHand.position.lerp(lPos, lerpK);
      this.vmLeftHand.rotation.x = THREE.MathUtils.lerp(this.vmLeftHand.rotation.x, lRot.x, lerpK);
      this.vmLeftHand.rotation.y = THREE.MathUtils.lerp(this.vmLeftHand.rotation.y, lRot.y, lerpK);
      this.vmLeftHand.rotation.z = THREE.MathUtils.lerp(this.vmLeftHand.rotation.z, lRot.z, lerpK);
      this.leftCurl = THREE.MathUtils.lerp(this.leftCurl ?? 0.14, lCurlTarget, lerpK);
      this.vmLeftHand.userData.setCurl?.(this.leftCurl, lThumb);
    }
    if (this.vmRightHand) {
      this.vmRightHand.position.lerp(rPos, lerpK);
      this.vmRightHand.rotation.x = THREE.MathUtils.lerp(this.vmRightHand.rotation.x, rRot.x, lerpK);
      this.vmRightHand.rotation.y = THREE.MathUtils.lerp(this.vmRightHand.rotation.y, rRot.y, lerpK);
      this.vmRightHand.rotation.z = THREE.MathUtils.lerp(this.vmRightHand.rotation.z, rRot.z, lerpK);
      this.rightCurl = THREE.MathUtils.lerp(this.rightCurl ?? 0.14, rCurlTarget, lerpK);
      this.vmRightHand.userData.setCurl?.(this.rightCurl, rThumb);
    }
  }
}
