import * as THREE from 'three';
import { CONFIG } from './config.js';

function isWorldVisible(obj) {
  let cur = obj;
  while (cur) {
    if (!cur.visible) return false;
    cur = cur.parent;
  }
  return true;
}

/**
 * Crosshair Raycast Interaction System with Glowing Hover Outline (Phase U1)
 */
export class InteractionSystem {
  constructor(camera, sound = null) {
    this.camera = camera;
    this.sound = sound;
    this.raycaster = new THREE.Raycaster();
    this.raycaster.far = CONFIG.PLAYER.INTERACT_DISTANCE;
    this.entries = [];
    this.currentTarget = null;
    this.highlightedMeshes = [];
    this.hoverPulseTime = 0;

    this.outlineMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      side: THREE.BackSide,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
  }

  register(mesh, config) {
    const entry = {
      mesh,
      getLabel: typeof config.label === 'function' ? config.label : () => config.label,
      onInteract: config.onInteract,
      isEnabled: config.isEnabled || (() => true),
      maxDistance: config.maxDistance || CONFIG.PLAYER.INTERACT_DISTANCE,
    };
    mesh.traverse((child) => {
      if (child.isMesh) child.userData.interactEntry = entry;
    });
    this.entries.push(entry);
    return entry;
  }

  unregister(mesh) {
    if (this.currentTarget?.mesh === mesh) this.clearHighlight();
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
  }

  applyHighlight(root) {
    this.clearHighlight();
    if (!root) return;
    let count = 0;
    root.traverse((child) => {
      if (!child.isMesh || child.userData._isOutline || count > 18) return;
      count++;
      // Add subtle scaled BackSide outline shell for crisp glowing rim
      if (child.geometry && !child.isInstancedMesh) {
        const outline = new THREE.Mesh(child.geometry, this.outlineMat);
        outline.userData._isOutline = true;
        outline.scale.setScalar(1.045);
        outline.raycast = () => {};
        child.add(outline);
        const rec = { outline, parent: child };
        if (child.material && child.material.emissive && !child.material.emissiveMap) {
          rec.mat = child.material;
          rec.prevEmissive = child.material.emissive.getHex();
          rec.prevIntensity = child.material.emissiveIntensity ?? 0;
          child.material.emissive.setHex(0x78350f);
          child.material.emissiveIntensity = Math.max(0.32, rec.prevIntensity);
        }
        this.highlightedMeshes.push(rec);
      }
    });
  }

  update(dt = 0.016) {
    const meshes = [];
    for (const e of this.entries) {
      if (e.isEnabled() && isWorldVisible(e.mesh)) meshes.push(e.mesh);
    }
    this.raycaster.setFromCamera(new THREE.Vector2(0, 0), this.camera);
    const hits = this.raycaster.intersectObjects(meshes, true);

    let found = null;
    for (const hit of hits) {
      if (hit.object.userData._isOutline) continue;
      const entry = hit.object.userData.interactEntry;
      if (entry && hit.distance <= entry.maxDistance && entry.isEnabled()) {
        found = entry;
        break;
      }
    }

    if (found !== this.currentTarget) {
      this.currentTarget = found;
      if (found) {
        this.applyHighlight(found.mesh);
        this.sound?.tone(740, 0.03, 'sine', 0.04);
      } else {
        this.clearHighlight();
      }
    }

    if (this.currentTarget) {
      this.hoverPulseTime += dt * 5.0;
      this.outlineMat.opacity = 0.62 + Math.sin(this.hoverPulseTime) * 0.24;
    }

    return found ? found.getLabel() : null;
  }

  trigger() {
    if (this.currentTarget && this.currentTarget.isEnabled()) {
      this.sound?.playClick?.();
      this.currentTarget.onInteract();
      return true;
    }
    return false;
  }
}
