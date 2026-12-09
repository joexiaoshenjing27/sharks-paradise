import * as THREE from 'three';
import { CONFIG } from './config.js';
import { i18n } from './i18n.js';

function easeOutCubic(t) {
  return 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
}

/**
 * Machine Focus Mode Controller (Phase U2)
 * - Pressing E at a machine keypad smoothly eases the camera into a framed view of the 3D machine
 * - Frees the mouse cursor so the player clicks & drags 3D buttons, levers, knobs, and tiles directly
 * - Provides 1-frame hover lift/glow + press-down animation + click sound on every 3D control
 * - Pressing Esc or clicking Exit eases smoothly back to first person
 */
export class FocusModeController {
  constructor({ camera, domElement, player, sound }) {
    this.camera = camera;
    this.domElement = domElement;
    this.player = player;
    this.sound = sound;

    this.activeMachine = null;
    this.state = 'idle'; // 'idle' | 'entering' | 'focused' | 'exiting'
    this.progress = 0;
    this.duration = 0.42;

    this.fromPos = new THREE.Vector3();
    this.fromQuat = new THREE.Quaternion();
    this.targetPos = new THREE.Vector3();
    this.targetQuat = new THREE.Quaternion();

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.hoveredControl = null;
    this.draggingControl = null;
    this.dragStartY = 0;
    this.dragStartX = 0;

    this.createOverlayBar();
    this.bindEvents();
  }

  isActive() {
    return this.state !== 'idle';
  }

  createOverlayBar() {
    this.bar = document.createElement('div');
    this.bar.id = 'focus-mode-bar';
    this.bar.className = 'hidden fixed bottom-16 left-1/2 -translate-x-1/2 z-30 flex items-center gap-3 px-4 py-2 rounded-2xl bg-slate-950/90 border-2 border-amber-400/80 shadow-2xl backdrop-blur';
    this.bar.innerHTML = `
      <span id="focus-machine-title" class="text-sm font-black text-amber-300"></span>
      <span id="focus-hint" class="text-xs text-slate-300 hidden sm:inline">Click 3D Keypad / Controls · Esc to Exit</span>
      <button id="focus-open-table" class="px-3 py-1 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-black cursor-pointer">Options</button>
      <button id="focus-exit-btn" class="px-3 py-1 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-black cursor-pointer">Exit (Esc)</button>
    `;
    document.body.appendChild(this.bar);

    this.bar.querySelector('#focus-exit-btn').addEventListener('click', () => {
      this.sound?.playClick();
      this.exit();
    });
    this.bar.querySelector('#focus-open-table').addEventListener('click', () => {
      this.sound?.playClick();
      this.activeMachine?.onOpenOptions?.();
    });
  }

  enter(machine) {
    if (!machine || this.state === 'entering' || this.activeMachine === machine) return;
    this.activeMachine = machine;
    this.state = 'entering';
    this.progress = 0;

    this.fromPos.copy(this.camera.position);
    this.fromQuat.copy(this.camera.quaternion);

    const view = machine.getFocusCameraPose();
    this.targetPos.copy(view.position);
    const m = new THREE.Matrix4().lookAt(view.position, view.lookAt, new THREE.Vector3(0, 1, 0));
    this.targetQuat.setFromRotationMatrix(m);

    this.player.setPaused(true);
    this.player.setFocusFov(CONFIG.PLAYER.FOCUS_FOV);
    this.sound?.tone(520, 0.08, 'sine', 0.08);

    this.bar.querySelector('#focus-machine-title').textContent = i18n.tableName(machine.gameId);
    this.bar.querySelector('#focus-hint').textContent = i18n.getLang() === 'zh-CN'
      ? '直接点击3D键盘/按钮 · 按 Esc 退出'
      : 'Click 3D Keypad / Controls directly · Esc to Exit';
    this.bar.querySelector('#focus-open-table').textContent = i18n.getLang() === 'zh-CN' ? '玩法面板' : 'Game Panel';
    this.bar.querySelector('#focus-exit-btn').textContent = i18n.t('hud.closeBtn');
    this.bar.classList.remove('hidden');
  }

  exit() {
    if (this.state === 'idle' || this.state === 'exiting') return;
    this.clearHover();
    this.draggingControl = null;
    this.state = 'exiting';
    this.progress = 0;
    this.fromPos.copy(this.camera.position);
    this.fromQuat.copy(this.camera.quaternion);
    this.player.setFocusFov(null);
    this.bar.classList.add('hidden');
  }

  clearHover() {
    if (this.hoveredControl) {
      this.hoveredControl.setHover?.(false);
      this.hoveredControl = null;
      this.domElement.style.cursor = 'default';
    }
  }

  updatePointerFromEvent(e) {
    const rect = this.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  pickControl() {
    if (!this.activeMachine) return null;
    const controls = this.activeMachine.getInteractiveControls?.() || [];
    if (!controls.length) return null;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const meshes = controls.map((c) => c.mesh);
    const hits = this.raycaster.intersectObjects(meshes, true);
    if (!hits.length) return null;
    let obj = hits[0].object;
    while (obj) {
      if (obj.userData?.machineControl) return { control: obj.userData.machineControl, hit: hits[0] };
      obj = obj.parent;
    }
    return null;
  }

  bindEvents() {
    this.domElement.addEventListener('mousemove', (e) => {
      if (this.state !== 'focused') return;
      this.updatePointerFromEvent(e);
      if (this.draggingControl) {
        this.draggingControl.onDrag?.(e.clientX - this.dragStartX, e.clientY - this.dragStartY);
        return;
      }
      const picked = this.pickControl();
      const ctrl = picked?.control || null;
      if (ctrl !== this.hoveredControl) {
        this.clearHover();
        this.hoveredControl = ctrl;
        if (ctrl) {
          ctrl.setHover?.(true);
          this.domElement.style.cursor = 'pointer';
          this.sound?.tone(820, 0.025, 'sine', 0.035);
        }
      }
    });

    this.domElement.addEventListener('mousedown', (e) => {
      if (this.state !== 'focused' || e.button !== 0) return;
      this.updatePointerFromEvent(e);
      const picked = this.pickControl();
      if (!picked) return;
      const { control, hit } = picked;
      this.sound?.ensure();
      this.sound?.playClick();
      control.press?.();
      if (control.draggable) {
        this.draggingControl = control;
        this.dragStartX = e.clientX;
        this.dragStartY = e.clientY;
        control.onDragStart?.(hit);
      } else {
        control.onClick?.(hit);
      }
    });

    window.addEventListener('mouseup', () => {
      if (this.draggingControl) {
        this.draggingControl.onDragEnd?.();
        this.draggingControl = null;
      }
    });

    window.addEventListener('keydown', (e) => {
      if (this.state !== 'focused') return;
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        this.sound?.playClick();
        this.exit();
        return;
      }
      // Mirror keyboard digits / Backspace / Enter to the physical 3D keypad
      if (e.key >= '0' && e.key <= '9') {
        this.activeMachine?.pressKeypadKey?.(e.key);
      } else if (e.key === 'Backspace') {
        this.activeMachine?.pressKeypadKey?.('CLR');
      } else if (e.key === 'Enter') {
        this.activeMachine?.pressKeypadKey?.('PLAY');
      }
    }, true);
  }

  update(dt) {
    if (this.state === 'idle') return;

    if (this.state === 'entering') {
      this.progress = Math.min(1, this.progress + dt / this.duration);
      const k = easeOutCubic(this.progress);
      this.camera.position.lerpVectors(this.fromPos, this.targetPos, k);
      this.camera.quaternion.slerpQuaternions(this.fromQuat, this.targetQuat, k);
      if (this.progress >= 1) this.state = 'focused';
    } else if (this.state === 'exiting') {
      this.progress = Math.min(1, this.progress + dt / (this.duration * 0.85));
      const k = easeOutCubic(this.progress);
      const returnPos = new THREE.Vector3(
        this.player.body.position.x,
        this.player.body.position.y + this.player.currentHeight,
        this.player.body.position.z
      );
      const returnQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(this.player.pitch, this.player.yaw, 0, 'YXZ'));
      this.camera.position.lerpVectors(this.fromPos, returnPos, k);
      this.camera.quaternion.slerpQuaternions(this.fromQuat, returnQuat, k);
      if (this.progress >= 1) {
        this.state = 'idle';
        this.activeMachine = null;
        this.player.setPaused(false);
      }
    }
  }
}
