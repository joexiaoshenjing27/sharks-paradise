import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { CONFIG } from './config.js';
import { MATS } from './materials.js';

/**
 * First-Person Player Controller (Phase U1)
 * Supports Pointer Lock + drag look, WASD + Shift sprint, double-jump, crouch, gamepad,
 * head bob, smooth FOV transitions, camera shake, floating held-object sway + charged physics throws.
 */
export class PlayerController {
  constructor({ camera, domElement, physics, state, sound, onInteract, onTogglePause, onEmoteWheel }) {
    this.camera = camera;
    this.domElement = domElement;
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
    this.paused = false;

    this.jumpsRemaining = CONFIG.PLAYER.MAX_JUMPS;
    this.grounded = false;
    this.currentHeight = CONFIG.PLAYER.EYE_HEIGHT;
    this.rollAngle = 0;
    this.drunkRoll = 0;

    // Phase U1 Camera Feel: head bob, smooth FOV, camera shake, held sway
    this.bobTimer = 0;
    this.currentFov = CONFIG.PLAYER.BASE_FOV;
    this.overrideFov = null;
    this.shakeIntensity = 0;
    this.shakeDuration = 0;
    this.shakeElapsed = 0;
    this.swayX = 0;
    this.swayY = 0;
    this.floatTime = 0;

    // Throw / Bat state
    this.chargingThrow = false;
    this.throwCharge = 0;
    this.batCooldown = 0;
    this.batSwingAnim = 0;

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

    this.state.on('heldItemChanged', () => this.refreshViewModel());
    this.bindEvents();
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
    // PBR Basketball with seam bands
    const ballGroup = new THREE.Group();
    const ballMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.17, 20, 20),
      new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.65, metalness: 0.05 })
    );
    const seam1 = new THREE.Mesh(
      new THREE.TorusGeometry(0.171, 0.008, 8, 28),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 })
    );
    const seam2 = seam1.clone();
    seam2.rotation.y = Math.PI / 2;
    ballGroup.add(ballMesh, seam1, seam2);
    ballGroup.position.set(0.32, -0.28, -0.52);
    ballGroup.visible = false;
    this.vmBall = ballGroup;
    this.viewModel.add(this.vmBall);

    // Lacquered Baseball Bat viewmodel
    const batGroup = new THREE.Group();
    const grip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.024, 0.28, 12),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 })
    );
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.024, 0.54, 14),
      MATS.lacqueredWood('mahogany')
    );
    barrel.position.y = 0.4;
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 10), MATS.gold());
    knob.position.y = -0.15;
    batGroup.add(grip, barrel, knob);
    batGroup.position.set(0.36, -0.35, -0.52);
    batGroup.rotation.set(0.3, 0, -0.25);
    batGroup.visible = false;
    this.vmBat = batGroup;
    this.viewModel.add(this.vmBat);

    // Glossy Held Item crate with metallic trim
    const itemGroup = new THREE.Group();
    this.vmItemCore = new THREE.Mesh(
      new THREE.BoxGeometry(0.21, 0.21, 0.21),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.28, metalness: 0.25 })
    );
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.225, 0.04, 0.225), MATS.gold());
    itemGroup.add(this.vmItemCore, strap);
    itemGroup.position.set(0.34, -0.28, -0.52);
    itemGroup.visible = false;
    this.vmItem = itemGroup;
    this.viewModel.add(this.vmItem);
  }

  refreshViewModel() {
    const held = this.state.data.heldItem;
    this.vmBall.visible = held?.kind === 'ball';
    this.vmBat.visible = held?.kind === 'bat';
    this.vmItem.visible = held?.kind === 'shop_item' || held?.kind === 'item';
    if ((held?.kind === 'shop_item' || held?.kind === 'item') && held.color) {
      this.vmItemCore.material.color.setHex(held.color);
    }
  }

  bindEvents() {
    document.addEventListener('pointerlockchange', () => {
      this.isLocked = document.pointerLockElement === this.domElement;
    });

    this.domElement.addEventListener('mousedown', (e) => {
      if (this.paused) return;
      this.sound.ensure();
      if (!this.isLocked) {
        this.domElement.requestPointerLock?.();
        this.isDragging = true;
      }
      if (e.button === 0) {
        this.handlePrimaryDown();
      }
    });

    window.addEventListener('mouseup', (e) => {
      this.isDragging = false;
      if (e.button === 0 && this.chargingThrow) {
        this.handlePrimaryUp();
      }
    });

    window.addEventListener('mousemove', (e) => {
      if (this.paused) return;
      if (!this.isLocked && !this.isDragging) return;
      const sens = 0.0022 * this.state.settings.sensitivity;
      const dx = e.movementX * (this.state.settings.invertX ? -1 : 1);
      const dy = e.movementY * (this.state.settings.invertY ? -1 : 1);
      this.yaw -= dx * sens;
      this.pitch = Math.max(-Math.PI / 2 + 0.08, Math.min(Math.PI / 2 - 0.08, this.pitch - dy * sens));
      // Held-object inertia sway
      this.swayX = THREE.MathUtils.clamp(this.swayX - dx * 0.00055, -0.06, 0.06);
      this.swayY = THREE.MathUtils.clamp(this.swayY + dy * 0.00055, -0.05, 0.05);
    });

    window.addEventListener('keydown', (e) => {
      if (this.awaitingRebind) return;
      if (e.code === 'Escape' || e.code === 'KeyP') {
        this.onTogglePause();
        return;
      }
      if (this.paused) return;
      const kb = this.state.settings.keybinds;
      this.keys.add(e.code);

      if (e.code === kb.jump) {
        e.preventDefault();
        this.tryJump();
      } else if (e.code === kb.interact) {
        this.onInteract();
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
      this.keys.delete(e.code);
      if (e.code === this.state.settings.keybinds.emote) {
        this.onEmoteWheel(false);
      }
    });
  }

  handlePrimaryDown() {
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
    if (this.state.data.inCardboardBox) return;
    if (!this.state.data.bodyParts.body) {
      if (this.grounded) {
        this.body.velocity.y = 3.8;
        this.grounded = false;
        this.sound.playJump(false);
      }
      return;
    }
    if (this.jumpsRemaining > 0) {
      const isDouble = this.jumpsRemaining < CONFIG.PLAYER.MAX_JUMPS;
      this.body.velocity.y = isDouble ? CONFIG.PLAYER.DOUBLE_JUMP_SPEED : CONFIG.PLAYER.JUMP_SPEED;
      this.jumpsRemaining--;
      this.grounded = false;
      this.sound.playJump(isDouble);
    }
  }

  teleport(x, y, z) {
    this.body.position.set(x, y, z);
    this.body.velocity.set(0, 0, 0);
  }

  setPaused(flag) {
    this.paused = flag;
    if (flag) {
      this.keys.clear();
      this.chargingThrow = false;
      this.throwCharge = 0;
      if (document.pointerLockElement === this.domElement) {
        document.exitPointerLock?.();
      }
    }
  }

  update(dt) {
    if (this.paused) return;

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

    let isMoving = false;
    let isSprinting = false;

    if (this.state.data.inCardboardBox) {
      this.body.position.set(this.spawnBoxPos.x, this.spawnBoxPos.y, this.spawnBoxPos.z);
      this.body.velocity.set(0, 0, 0);
    } else {
      const kb = this.state.settings.keybinds;
      let moveX = gpMoveX;
      let moveZ = gpMoveZ;
      if (this.keys.has(kb.forward)) moveZ -= 1;
      if (this.keys.has(kb.backward)) moveZ += 1;
      if (this.keys.has(kb.left)) moveX -= 1;
      if (this.keys.has(kb.right)) moveX += 1;

      const hasBody = this.state.data.bodyParts.body;
      const crouching = this.keys.has(kb.crouch);
      const wantsSprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
      isSprinting = hasBody && !crouching && wantsSprint && Math.hypot(moveX, moveZ) > 0.1;

      const speed = !hasBody
        ? CONFIG.PLAYER.ROLL_SPEED
        : (crouching ? CONFIG.PLAYER.CROUCH_SPEED : (isSprinting ? CONFIG.PLAYER.SPRINT_SPEED : CONFIG.PLAYER.MOVE_SPEED));

      const len = Math.hypot(moveX, moveZ);
      if (len > 0.01) {
        isMoving = true;
        moveX /= len;
        moveZ /= len;
        const sin = Math.sin(this.yaw);
        const cos = Math.cos(this.yaw);
        this.body.velocity.x = (moveX * cos + moveZ * sin) * speed;
        this.body.velocity.z = (-moveX * sin + moveZ * cos) * speed;
        if (!hasBody) this.rollAngle += dt * 7.5;
      } else {
        this.body.velocity.x *= 0.78;
        this.body.velocity.z *= 0.78;
      }

      if (this.body.position.y <= 0.15 && Math.abs(this.body.velocity.y) < 0.2) {
        this.grounded = true;
        this.jumpsRemaining = CONFIG.PLAYER.MAX_JUMPS;
      }
    }

    // Smooth camera height + subtle head bob
    const hasBody = this.state.data.bodyParts.body;
    const crouching = this.keys.has(this.state.settings.keybinds.crouch);
    const targetH = this.state.data.inCardboardBox
      ? 1.05
      : (!hasBody ? CONFIG.PLAYER.ROLL_HEIGHT : (crouching ? CONFIG.PLAYER.CROUCH_HEIGHT : CONFIG.PLAYER.EYE_HEIGHT));
    this.currentHeight += (targetH - this.currentHeight) * Math.min(1, dt * 12);

    let bobY = 0;
    let bobX = 0;
    if (isMoving && this.grounded && hasBody) {
      this.bobTimer += dt * (isSprinting ? CONFIG.PLAYER.HEAD_BOB_FREQ * 1.25 : CONFIG.PLAYER.HEAD_BOB_FREQ);
      bobY = Math.sin(this.bobTimer) * CONFIG.PLAYER.HEAD_BOB_AMP * (isSprinting ? 1.35 : 1.0);
      bobX = Math.cos(this.bobTimer * 0.5) * CONFIG.PLAYER.HEAD_BOB_AMP * 0.45;
    } else {
      this.bobTimer = 0;
    }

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

    this.camera.position.set(
      this.body.position.x + bobX + shakeX,
      this.body.position.y + this.currentHeight + bobY + shakeY,
      this.body.position.z
    );

    const euler = new THREE.Euler(
      this.pitch,
      this.yaw,
      (!hasBody ? Math.sin(this.rollAngle) * 0.45 : 0) + this.drunkRoll + shakeRot,
      'YXZ'
    );
    this.camera.quaternion.setFromEuler(euler);

    // Floating held-object sway + charge pull-back
    this.floatTime += dt;
    this.swayX *= Math.pow(0.84, dt * 60);
    this.swayY *= Math.pow(0.84, dt * 60);
    const floatY = Math.sin(this.floatTime * 2.6) * 0.014 + bobY * 0.45;
    const floatX = Math.cos(this.floatTime * 1.4) * 0.008 + bobX * 0.4;

    if (this.chargingThrow) {
      this.throwCharge = Math.min(CONFIG.PLAYER.THROW_CHARGE_TIME, this.throwCharge + dt);
      const pull = (this.throwCharge / CONFIG.PLAYER.THROW_CHARGE_TIME) * 0.16;
      this.vmBall.position.set(0.32 + this.swayX + floatX, -0.28 - pull * 0.5 + this.swayY + floatY, -0.52 + pull);
      this.vmItem.position.set(0.34 + this.swayX + floatX, -0.28 - pull * 0.5 + this.swayY + floatY, -0.52 + pull);
    } else {
      this.vmBall.position.set(0.32 + this.swayX + floatX, -0.28 + this.swayY + floatY, -0.52);
      this.vmItem.position.set(0.34 + this.swayX + floatX, -0.28 + this.swayY + floatY, -0.52);
    }
    this.vmBall.rotation.y += dt * 0.6;
    this.vmItem.rotation.y = Math.sin(this.floatTime * 1.5) * 0.18;

    if (this.batCooldown > 0) this.batCooldown -= dt;
    if (this.batSwingAnim > 0) {
      this.batSwingAnim = Math.max(0, this.batSwingAnim - dt * 4.5);
      const swing = Math.sin(this.batSwingAnim * Math.PI);
      this.vmBat.rotation.set(0.3 - swing * 1.4, swing * 0.9, -0.25 + swing * 0.6);
    } else {
      this.vmBat.rotation.set(0.3, 0, -0.25);
      this.vmBat.position.set(0.36 + this.swayX + floatX, -0.35 + this.swayY + floatY, -0.52);
    }
  }
}
