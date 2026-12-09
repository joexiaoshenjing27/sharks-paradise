import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { CONFIG } from './config.js';

/**
 * First-Person Player Controller.
 * Supports Pointer Lock + fallback drag look, WASD, double-jump, crouch,
 * gamepad (left stick move, right stick look), body-part impairments,
 * and held-item usage (basketball charged throw, baseball bat swing, item toss).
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

    this.yaw = 0; // Facing out toward the Shark Statue & neighborhood yard (-Z)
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

    // Throw / Bat state
    this.chargingThrow = false;
    this.throwCharge = 0;
    this.batCooldown = 0;
    this.batSwingAnim = 0;

    // Spawn inside the cardboard box at (0, 0.2, 10)
    this.spawnBoxPos = new THREE.Vector3(0, 0.1, 10);
    this.body = physics.createPlayerBody(0, 0.1, 10);

    // Track ground contacts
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

    // First-person viewmodel group attached to camera
    this.viewModel = new THREE.Group();
    this.camera.add(this.viewModel);
    this.buildViewModels();

    this.state.on('heldItemChanged', () => this.refreshViewModel());
    this.bindEvents();
  }

  buildViewModels() {
    // Basketball viewmodel
    this.vmBall = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 16, 16),
      new THREE.MeshToonMaterial({ color: 0xf97316 })
    );
    this.vmBall.position.set(0.32, -0.28, -0.52);
    this.vmBall.visible = false;
    this.viewModel.add(this.vmBall);

    // Baseball Bat viewmodel
    const batGroup = new THREE.Group();
    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.025, 0.35, 10),
      new THREE.MeshToonMaterial({ color: 0x78350f })
    );
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.025, 0.52, 12),
      new THREE.MeshToonMaterial({ color: 0xd97706 })
    );
    barrel.position.y = 0.42;
    batGroup.add(handle, barrel);
    batGroup.position.set(0.36, -0.35, -0.52);
    batGroup.rotation.set(0.3, 0, -0.25);
    batGroup.visible = false;
    this.vmBat = batGroup;
    this.viewModel.add(this.vmBat);

    // Generic Shop Item box viewmodel
    this.vmItem = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.22, 0.22),
      new THREE.MeshToonMaterial({ color: 0xfacc15 })
    );
    this.vmItem.position.set(0.34, -0.28, -0.52);
    this.vmItem.visible = false;
    this.viewModel.add(this.vmItem);
  }

  refreshViewModel() {
    const held = this.state.data.heldItem;
    this.vmBall.visible = held?.kind === 'ball';
    this.vmBat.visible = held?.kind === 'bat';
    this.vmItem.visible = held?.kind === 'shop_item' || held?.kind === 'item';
    if ((held?.kind === 'shop_item' || held?.kind === 'item') && held.color) {
      this.vmItem.material.color.setHex(held.color);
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
    } else if (held.kind === 'bat' && this.batCooldown <= 0) {
      this.batCooldown = CONFIG.PLAYER.BAT_COOLDOWN;
      this.batSwingAnim = 1.0;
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
    if (this.onThrowHeld) {
      this.onThrowHeld(this.state.data.heldItem, spawnPos, dir, speed);
    }
  }

  tryJump() {
    if (this.state.data.inCardboardBox) return;
    if (!this.state.data.bodyParts.body) {
      // Rolling body can only do tiny hops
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

    // Gamepad polling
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

    // Cardboard box lock: can look around, must press E to climb out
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
      const speed = !hasBody
        ? CONFIG.PLAYER.ROLL_SPEED
        : (crouching ? CONFIG.PLAYER.CROUCH_SPEED : CONFIG.PLAYER.MOVE_SPEED);

      const len = Math.hypot(moveX, moveZ);
      if (len > 0.01) {
        moveX /= len;
        moveZ /= len;
        const sin = Math.sin(this.yaw);
        const cos = Math.cos(this.yaw);
        const vx = (moveX * cos + moveZ * sin) * speed;
        const vz = (-moveX * sin + moveZ * cos) * speed;
        this.body.velocity.x = vx;
        this.body.velocity.z = vz;
        if (!hasBody) this.rollAngle += dt * 7.5;
      } else {
        this.body.velocity.x *= 0.78;
        this.body.velocity.z *= 0.78;
      }

      // Check grounded fallback if resting on floor
      if (this.body.position.y <= 0.15 && Math.abs(this.body.velocity.y) < 0.2) {
        this.grounded = true;
        this.jumpsRemaining = CONFIG.PLAYER.MAX_JUMPS;
      }
    }

    // Smooth camera height (crouch / missing body / box)
    const hasBody = this.state.data.bodyParts.body;
    const crouching = this.keys.has(this.state.settings.keybinds.crouch);
    const targetH = this.state.data.inCardboardBox
      ? 1.05
      : (!hasBody ? CONFIG.PLAYER.ROLL_HEIGHT : (crouching ? CONFIG.PLAYER.CROUCH_HEIGHT : CONFIG.PLAYER.EYE_HEIGHT));
    this.currentHeight += (targetH - this.currentHeight) * Math.min(1, dt * 12);

    this.camera.position.set(
      this.body.position.x,
      this.body.position.y + this.currentHeight,
      this.body.position.z
    );

    const euler = new THREE.Euler(this.pitch, this.yaw, (!hasBody ? Math.sin(this.rollAngle) * 0.45 : 0) + this.drunkRoll, 'YXZ');
    this.camera.quaternion.setFromEuler(euler);

    // Charge throw & bat swing animations
    if (this.chargingThrow) {
      this.throwCharge = Math.min(CONFIG.PLAYER.THROW_CHARGE_TIME, this.throwCharge + dt);
      const pull = (this.throwCharge / CONFIG.PLAYER.THROW_CHARGE_TIME) * 0.14;
      this.vmBall.position.set(0.32, -0.28 - pull * 0.5, -0.52 + pull);
      this.vmItem.position.set(0.34, -0.28 - pull * 0.5, -0.52 + pull);
    } else {
      this.vmBall.position.set(0.32, -0.28, -0.52);
      this.vmItem.position.set(0.34, -0.28, -0.52);
    }

    if (this.batCooldown > 0) this.batCooldown -= dt;
    if (this.batSwingAnim > 0) {
      this.batSwingAnim = Math.max(0, this.batSwingAnim - dt * 4.5);
      const swing = Math.sin(this.batSwingAnim * Math.PI);
      this.vmBat.rotation.set(0.3 - swing * 1.4, swing * 0.9, -0.25 + swing * 0.6);
    } else {
      this.vmBat.rotation.set(0.3, 0, -0.25);
    }
  }
}
