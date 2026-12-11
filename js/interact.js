import * as THREE from 'three';
import { CONFIG } from './config.js';
import { FONT_STACK } from './materials.js';

function isWorldVisible(obj) {
  let cur = obj;
  while (cur) {
    if (!cur.visible) return false;
    cur = cur.parent;
  }
  return true;
}

/**
 * First-Person Crosshair Raycast Interaction System
 * - Highlights hovered 3D controls with a soft glowing BackSide outline
 * - Displays a small floating 3D sprite label next to machine controls in the current language (zero 2D HTML popups)
 * - Supports LMB / E primary press, RMB secondary action (e.g. remove felt chip), and LMB drag (levers, knobs, wheel)
 */
export class InteractionSystem {
  constructor(camera, sound = null, scene = null) {
    this.camera = camera;
    this.sound = sound;
    this.scene = scene;
    this.raycaster = new THREE.Raycaster();
    this.raycaster.far = CONFIG.PLAYER.INTERACT_DISTANCE;
    this.entries = [];
    this.currentTarget = null;
    this.currentHit = null;
    this.highlightedMeshes = [];
    this.hoverPulseTime = 0;

    this.draggingEntry = null;
    this.lastLabelText = '';

    this.outlineMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      side: THREE.BackSide,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });

    this.initFloating3DLabel();
  }

  initFloating3DLabel() {
    this.labelCanvas = document.createElement('canvas');
    this.labelCanvas.width = 320;
    this.labelCanvas.height = 76;
    this.labelCtx = this.labelCanvas.getContext('2d');
    this.labelTex = new THREE.CanvasTexture(this.labelCanvas);
    this.labelTex.colorSpace = THREE.SRGBColorSpace;

    const mat = new THREE.SpriteMaterial({
      map: this.labelTex,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    this.floatingSprite = new THREE.Sprite(mat);
    this.floatingSprite.renderOrder = 999;
    this.floatingSprite.visible = false;
    this.floatingSprite.scale.set(0.56, 0.14, 1);
    if (this.scene) this.scene.add(this.floatingSprite);
  }

  attachScene(scene) {
    this.scene = scene;
    if (this.floatingSprite && !this.floatingSprite.parent) {
      scene.add(this.floatingSprite);
    }
  }

  redrawFloatingLabel(text) {
    if (text === this.lastLabelText) return;
    this.lastLabelText = text;
    const ctx = this.labelCtx;
    const w = this.labelCanvas.width;
    const h = this.labelCanvas.height;
    ctx.clearRect(0, 0, w, h);
    if (!text) {
      this.labelTex.needsUpdate = true;
      return;
    }

    // Rounded pill background
    const r = 18;
    ctx.fillStyle = 'rgba(9, 13, 26, 0.88)';
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.92)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(r + 4, 6);
    ctx.lineTo(w - r - 4, 6);
    ctx.quadraticCurveTo(w - 4, 6, w - 4, r + 6);
    ctx.lineTo(w - 4, h - r - 6);
    ctx.quadraticCurveTo(w - 4, h - 6, w - r - 4, h - 6);
    ctx.lineTo(r + 4, h - 6);
    ctx.quadraticCurveTo(4, h - 6, 4, h - r - 6);
    ctx.lineTo(4, r + 6);
    ctx.quadraticCurveTo(4, 6, r + 4, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fef3c7';
    const fs = text.length > 14 ? 22 : 28;
    ctx.font = `900 ${fs}px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2, h / 2 + 1, w - 34);
    this.labelTex.needsUpdate = true;
  }

  register(mesh, config) {
    const entry = {
      mesh,
      getLabel: typeof config.label === 'function' ? config.label : () => config.label,
      onInteract: config.onInteract,
      onSecondary: config.onSecondary || null,
      draggable: !!config.draggable,
      onDragStart: config.onDragStart || null,
      onDrag: config.onDrag || null,
      onDragEnd: config.onDragEnd || null,
      isMachineControl: !!config.isMachineControl,
      isEnabled: config.isEnabled || (() => true),
      maxDistance: config.maxDistance || CONFIG.PLAYER.INTERACT_DISTANCE,
      labelOffset: config.labelOffset || new THREE.Vector3(0, 0.14, 0),
    };
    mesh.traverse((child) => {
      if (child.isMesh) child.userData.interactEntry = entry;
    });
    this.entries.push(entry);
    return entry;
  }

  unregister(mesh) {
    if (this.currentTarget?.mesh === mesh) this.clearHighlight();
    if (this.draggingEntry?.mesh === mesh) this.draggingEntry = null;
    this.entries = this.entries.filter((e) => e.mesh !== mesh);
  }

  clearHighlight() {
    for (const item of this.highlightedMeshes) {
      if (item.outline && item.parent) {
        item.parent.remove(item.outline);
      }
      if (item.mat && item.prevEmissive !== undefined) {
        item.mat.emissive?.setHex(item.prevEmissive);
        item.mat.emissiveIntensity = item.prevIntensity;
      }
    }
    this.highlightedMeshes = [];
    if (this.floatingSprite) this.floatingSprite.visible = false;
  }

  applyHighlight(root) {
    this.clearHighlight();
    if (!root) return;
    let count = 0;
    root.traverse((child) => {
      if (!child.isMesh || child.userData._isOutline || child.userData._skipOutline || count > 18) return;
      count++;
      if (child.geometry && !child.isInstancedMesh) {
        const outline = new THREE.Mesh(child.geometry, this.outlineMat);
        outline.userData._isOutline = true;
        outline.scale.setScalar(1.06);
        outline.raycast = () => {};
        child.add(outline);
        const rec = { outline, parent: child };
        if (child.material && child.material.emissive && !child.material.emissiveMap) {
          rec.mat = child.material;
          rec.prevEmissive = child.material.emissive.getHex();
          rec.prevIntensity = child.material.emissiveIntensity ?? 0;
          child.material.emissive.setHex(0x92400e);
          child.material.emissiveIntensity = Math.max(0.35, rec.prevIntensity);
        }
        this.highlightedMeshes.push(rec);
      }
    });
  }

  update(dt = 0.016) {
    if (this.draggingEntry) {
      // Keep floating label visible while dragging a lever/knob
      return null;
    }

    const meshes = [];
    for (const e of this.entries) {
      if (e.isEnabled() && isWorldVisible(e.mesh)) meshes.push(e.mesh);
    }
    this.raycaster.setFromCamera(new THREE.Vector2(0, 0), this.camera);
    const hits = this.raycaster.intersectObjects(meshes, true);

    let found = null;
    let foundHit = null;
    for (const hit of hits) {
      if (hit.object.userData._isOutline) continue;
      const entry = hit.object.userData.interactEntry;
      if (entry && hit.distance <= entry.maxDistance && entry.isEnabled()) {
        found = entry;
        foundHit = hit;
        break;
      }
    }

    if (found !== this.currentTarget) {
      this.currentTarget = found;
      this.currentHit = foundHit;
      if (found) {
        this.applyHighlight(found.mesh);
        this.sound?.tone(740, 0.025, 'sine', 0.032);
      } else {
        this.clearHighlight();
      }
    } else {
      this.currentHit = foundHit;
    }

    if (this.currentTarget) {
      this.hoverPulseTime += dt * 5.0;
      this.outlineMat.opacity = 0.52 + Math.sin(this.hoverPulseTime) * 0.22;

      if (this.currentTarget.isMachineControl && this.floatingSprite) {
        const lbl = this.currentTarget.getLabel();
        this.redrawFloatingLabel(lbl || '');
        const wp = new THREE.Vector3();
        if (this.currentHit) wp.copy(this.currentHit.point);
        else this.currentTarget.mesh.getWorldPosition(wp);
        wp.y += 0.075;
        const toCam = new THREE.Vector3().subVectors(this.camera.position, wp).normalize();
        wp.addScaledVector(toCam, 0.06);
        this.floatingSprite.position.copy(wp);
        // Ultra-compact tooltip (~0.17m wide up close) so it NEVER covers neighboring buttons
        const dist = this.camera.position.distanceTo(wp);
        const h = THREE.MathUtils.clamp(dist * 0.032, 0.034, 0.085);
        this.floatingSprite.scale.set(h * 4.4, h, 1);
        this.floatingSprite.visible = !!lbl;
        return null;
      } else if (this.floatingSprite) {
        this.floatingSprite.visible = false;
      }
    } else if (this.floatingSprite) {
      this.floatingSprite.visible = false;
    }

    return found ? found.getLabel() : null;
  }

  isHoveringMachineControl() {
    return !!(this.currentTarget && this.currentTarget.isMachineControl && this.currentTarget.isEnabled());
  }

  trigger() {
    if (this.currentTarget && this.currentTarget.isEnabled()) {
      this.sound?.playClick?.();
      this.currentTarget.onInteract?.(this.currentHit);
      return true;
    }
    return false;
  }

  triggerSecondary() {
    if (this.currentTarget && this.currentTarget.isEnabled() && this.currentTarget.onSecondary) {
      this.sound?.playClick?.();
      this.currentTarget.onSecondary(this.currentHit);
      return true;
    }
    return false;
  }

  tryStartDrag() {
    if (this.currentTarget && this.currentTarget.isEnabled() && this.currentTarget.draggable) {
      this.draggingEntry = this.currentTarget;
      this.sound?.playClick?.();
      this.draggingEntry.onDragStart?.(this.currentHit);
      return true;
    }
    return false;
  }

  updateDrag(dx, dy) {
    if (this.draggingEntry) {
      this.draggingEntry.onDrag?.(dx, dy);
      return true;
    }
    return false;
  }

  endDrag() {
    if (this.draggingEntry) {
      this.draggingEntry.onDragEnd?.();
      this.draggingEntry = null;
      return true;
    }
    return false;
  }
}
