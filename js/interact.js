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

export class InteractionSystem {
  constructor(camera) {
    this.camera = camera;
    this.raycaster = new THREE.Raycaster();
    this.raycaster.far = CONFIG.PLAYER.INTERACT_DISTANCE;
    this.entries = [];
    this.currentTarget = null;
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
    this.entries = this.entries.filter((e) => e.mesh !== mesh);
  }

  update() {
    const meshes = [];
    for (const e of this.entries) {
      if (e.isEnabled() && isWorldVisible(e.mesh)) meshes.push(e.mesh);
    }
    this.raycaster.setFromCamera(new THREE.Vector2(0, 0), this.camera);
    const hits = this.raycaster.intersectObjects(meshes, true);

    let found = null;
    for (const hit of hits) {
      const entry = hit.object.userData.interactEntry;
      if (entry && hit.distance <= entry.maxDistance && entry.isEnabled()) {
        found = entry;
        break;
      }
    }
    this.currentTarget = found;
    return found ? found.getLabel() : null;
  }

  trigger() {
    if (this.currentTarget && this.currentTarget.isEnabled()) {
      this.currentTarget.onInteract();
      return true;
    }
    return false;
  }
}
