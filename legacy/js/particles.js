import * as THREE from 'three';
import { createRoundedBoxGeometry } from './materials.js';

/**
 * Instanced GPU-Friendly 3D Particle System (Phase U1)
 * Supports: coins, confetti, sparkles, smoke, fire, splashes, and ambient floating dust motes.
 */
const MAX_BURST_PARTICLES = 420;
const MAX_DUST_MOTES = 90;

export class ParticleSystem {
  constructor(scene) {
    this.scene = scene;
    this.dummy = new THREE.Object3D();
    this.color = new THREE.Color();

    // Burst pool (bevelled coins, confetti, sparkles, smoke, fire, splashes)
    this.burstGeo = createRoundedBoxGeometry(0.11, 0.11, 0.036, 0.015, 3);
    this.burstMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.25,
      metalness: 0.55,
      clearcoat: 0.6,
    });
    this.burstMesh = new THREE.InstancedMesh(this.burstGeo, this.burstMat, MAX_BURST_PARTICLES);
    this.burstMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.burstMesh.frustumCulled = false;
    this.scene.add(this.burstMesh);

    this.particles = [];
    for (let i = 0; i < MAX_BURST_PARTICLES; i++) {
      this.particles.push({
        alive: false,
        life: 0,
        maxLife: 1,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        rot: new THREE.Euler(),
        rotVel: new THREE.Vector3(),
        scale: new THREE.Vector3(1, 1, 1),
        gravity: -14,
        drag: 0.99,
        grow: 0,
      });
      this.dummy.scale.set(0, 0, 0);
      this.dummy.updateMatrix();
      this.burstMesh.setMatrixAt(i, this.dummy.matrix);
      this.burstMesh.setColorAt(i, this.color.setHex(0xffffff));
    }
    this.cursor = 0;

    // Ambient floating dust motes (smooth micro-spheres)
    this.dustGeo = new THREE.SphereGeometry(0.028, 12, 10);
    this.dustMat = new THREE.MeshBasicMaterial({
      color: 0xfef3c7,
      transparent: true,
      opacity: 0.42,
    });
    this.dustMesh = new THREE.InstancedMesh(this.dustGeo, this.dustMat, MAX_DUST_MOTES);
    this.dustMesh.frustumCulled = false;
    this.scene.add(this.dustMesh);

    this.dust = [];
    for (let i = 0; i < MAX_DUST_MOTES; i++) {
      this.dust.push({
        x: (Math.random() - 0.5) * 28,
        y: 0.6 + Math.random() * 5.2,
        z: (Math.random() - 0.5) * 24,
        phase: Math.random() * Math.PI * 2,
        speed: 0.35 + Math.random() * 0.45,
      });
    }
    this.dustTime = 0;
    this.densityScale = 1.0;
  }

  setPreset(preset) {
    this.densityScale = preset === 'low' ? 0.4 : (preset === 'high' ? 1.25 : 1.0);
    this.dustMesh.visible = preset !== 'low';
  }

  spawnOne(cfg) {
    const p = this.particles[this.cursor];
    const idx = this.cursor;
    this.cursor = (this.cursor + 1) % MAX_BURST_PARTICLES;

    p.alive = true;
    p.life = cfg.life;
    p.maxLife = cfg.life;
    p.pos.copy(cfg.pos);
    p.vel.copy(cfg.vel);
    p.rot.set(Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28);
    p.rotVel.set(
      (Math.random() - 0.5) * (cfg.spin || 8),
      (Math.random() - 0.5) * (cfg.spin || 8),
      (Math.random() - 0.5) * (cfg.spin || 8)
    );
    p.scale.copy(cfg.scale);
    p.gravity = cfg.gravity ?? -14;
    p.drag = cfg.drag ?? 0.99;
    p.grow = cfg.grow ?? 0;

    this.color.setHex(cfg.color);
    this.burstMesh.setColorAt(idx, this.color);
    if (this.burstMesh.instanceColor) this.burstMesh.instanceColor.needsUpdate = true;
  }

  emitCoins(origin, count = 24) {
    const n = Math.max(4, Math.round(count * this.densityScale));
    for (let i = 0; i < n; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 1.8 + Math.random() * 3.8;
      this.spawnOne({
        pos: origin,
        vel: new THREE.Vector3(Math.cos(ang) * spd, 4.2 + Math.random() * 3.6, Math.sin(ang) * spd),
        scale: new THREE.Vector3(1.1, 1.1, 0.35),
        color: i % 4 === 0 ? 0xfef08a : 0xfacc15,
        life: 1.3 + Math.random() * 0.6,
        gravity: -15,
        spin: 14,
      });
    }
  }

  emitConfetti(origin, count = 48) {
    const palette = [0xef4444, 0x38bdf8, 0xfacc15, 0x4ade80, 0xf472b6, 0xa78bfa];
    const n = Math.max(8, Math.round(count * this.densityScale));
    for (let i = 0; i < n; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 1.5 + Math.random() * 4.5;
      this.spawnOne({
        pos: origin,
        vel: new THREE.Vector3(Math.cos(ang) * spd, 4.5 + Math.random() * 4.5, Math.sin(ang) * spd),
        scale: new THREE.Vector3(1.1, 0.6, 0.15),
        color: palette[i % palette.length],
        life: 2.0 + Math.random() * 1.1,
        gravity: -4.2,
        drag: 0.96,
        spin: 12,
      });
    }
  }

  emitSparkles(origin, color = 0x38bdf8, count = 18) {
    const n = Math.max(4, Math.round(count * this.densityScale));
    for (let i = 0; i < n; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 0.8 + Math.random() * 2.4;
      this.spawnOne({
        pos: origin,
        vel: new THREE.Vector3(Math.cos(ang) * spd, 1.2 + Math.random() * 2.2, Math.sin(ang) * spd),
        scale: new THREE.Vector3(0.55, 0.55, 0.55),
        color,
        life: 0.65 + Math.random() * 0.4,
        gravity: -2.0,
        spin: 10,
      });
    }
  }

  emitSmoke(origin, count = 12) {
    const n = Math.max(3, Math.round(count * this.densityScale));
    for (let i = 0; i < n; i++) {
      this.spawnOne({
        pos: origin,
        vel: new THREE.Vector3((Math.random() - 0.5) * 1.2, 1.5 + Math.random() * 1.8, (Math.random() - 0.5) * 1.2),
        scale: new THREE.Vector3(1.2, 1.2, 1.2),
        color: 0x94a3b8,
        life: 1.1 + Math.random() * 0.6,
        gravity: 0.6,
        drag: 0.96,
        grow: 1.3,
        spin: 2,
      });
    }
  }

  emitFire(origin, dir = new THREE.Vector3(0, 1, 0), count = 20) {
    const fireCols = [0xfef08a, 0xf97316, 0xef4444];
    const n = Math.max(5, Math.round(count * this.densityScale));
    for (let i = 0; i < n; i++) {
      const v = dir.clone().multiplyScalar(3.5 + Math.random() * 3.0);
      v.x += (Math.random() - 0.5) * 1.6;
      v.y += (Math.random() - 0.5) * 1.2;
      v.z += (Math.random() - 0.5) * 1.6;
      this.spawnOne({
        pos: origin,
        vel: v,
        scale: new THREE.Vector3(1.0, 1.0, 1.0),
        color: fireCols[i % fireCols.length],
        life: 0.55 + Math.random() * 0.35,
        gravity: 2.2,
        drag: 0.95,
        spin: 8,
      });
    }
  }

  emitSplash(origin, count = 20) {
    const n = Math.max(5, Math.round(count * this.densityScale));
    for (let i = 0; i < n; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 1.2 + Math.random() * 2.8;
      this.spawnOne({
        pos: origin,
        vel: new THREE.Vector3(Math.cos(ang) * spd, 2.8 + Math.random() * 2.6, Math.sin(ang) * spd),
        scale: new THREE.Vector3(0.65, 0.65, 0.65),
        color: i % 2 === 0 ? 0xbae6fd : 0x38bdf8,
        life: 0.75 + Math.random() * 0.35,
        gravity: -12,
        spin: 6,
      });
    }
  }

  update(dt) {
    let anyDirty = false;
    for (let i = 0; i < MAX_BURST_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.alive) continue;
      anyDirty = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.alive = false;
        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        this.burstMesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }
      p.vel.y += p.gravity * dt;
      p.vel.multiplyScalar(Math.pow(p.drag, dt * 60));
      p.pos.addScaledVector(p.vel, dt);
      if (p.pos.y < 0.05) {
        p.pos.y = 0.05;
        p.vel.y = Math.abs(p.vel.y) * 0.35;
        p.vel.x *= 0.7;
        p.vel.z *= 0.7;
      }
      p.rot.x += p.rotVel.x * dt;
      p.rot.y += p.rotVel.y * dt;
      p.rot.z += p.rotVel.z * dt;

      const t = p.life / p.maxLife;
      const sc = p.grow > 0 ? (1 + (1 - t) * p.grow) * Math.min(1, t * 2) : Math.min(1, t * 3);
      this.dummy.position.copy(p.pos);
      this.dummy.rotation.copy(p.rot);
      this.dummy.scale.set(p.scale.x * sc, p.scale.y * sc, p.scale.z * sc);
      this.dummy.updateMatrix();
      this.burstMesh.setMatrixAt(i, this.dummy.matrix);
    }
    if (anyDirty) this.burstMesh.instanceMatrix.needsUpdate = true;

    // Update ambient dust motes
    if (this.dustMesh.visible) {
      this.dustTime += dt;
      for (let i = 0; i < MAX_DUST_MOTES; i++) {
        const d = this.dust[i];
        const y = d.y + Math.sin(this.dustTime * d.speed + d.phase) * 0.35;
        const x = d.x + Math.cos(this.dustTime * d.speed * 0.6 + d.phase) * 0.25;
        this.dummy.position.set(x, y, d.z);
        this.dummy.rotation.set(this.dustTime * 0.5, this.dustTime * 0.7, 0);
        this.dummy.scale.set(1, 1, 1);
        this.dummy.updateMatrix();
        this.dustMesh.setMatrixAt(i, this.dummy.matrix);
      }
      this.dustMesh.instanceMatrix.needsUpdate = true;
    }
  }
}
