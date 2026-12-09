import * as CANNON from 'cannon-es';
import { CONFIG } from './config.js';

/**
 * cannon-es Physics World Wrapper.
 * Handles static colliders, dynamic props (basketball, tossed items),
 * player body, and articulated multi-limb ragdolls.
 */
export class PhysicsWorld {
  constructor() {
    this.world = new CANNON.World({
      gravity: new CANNON.Vec3(0, CONFIG.PLAYER.GRAVITY, 0),
    });
    this.world.broadphase = new CANNON.SAPBroadphase(this.world);
    this.world.allowSleep = false;

    this.defaultMat = new CANNON.Material('default');
    this.playerMat = new CANNON.Material('player');
    this.ballMat = new CANNON.Material('ball');

    this.world.addContactMaterial(new CANNON.ContactMaterial(this.defaultMat, this.defaultMat, {
      friction: 0.45,
      restitution: 0.2,
    }));
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.playerMat, this.defaultMat, {
      friction: 0.0,
      restitution: 0.0,
    }));
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.ballMat, this.defaultMat, {
      friction: 0.35,
      restitution: 0.78,
    }));

    // Ground plane
    const groundBody = new CANNON.Body({
      type: CANNON.Body.STATIC,
      shape: new CANNON.Plane(),
      material: this.defaultMat,
    });
    groundBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    this.world.addBody(groundBody);

    this.syncedPairs = []; // { mesh, body }
    this.ragdolls = [];
    this.staticGroups = { lobby: [], elevator: [], casino: [], day13: [] };
    this.activeSceneGroup = 'lobby';
  }

  addStaticBox(x, y, z, w, h, d, rotY = 0, group = 'lobby') {
    const body = new CANNON.Body({
      type: CANNON.Body.STATIC,
      shape: new CANNON.Box(new CANNON.Vec3(w / 2, h / 2, d / 2)),
      position: new CANNON.Vec3(x, y, z),
      material: this.defaultMat,
    });
    if (rotY) body.quaternion.setFromEuler(0, rotY, 0);
    const active = group === this.activeSceneGroup;
    body.collisionResponse = active;
    body.collisionFilterMask = active ? -1 : 0;
    this.world.addBody(body);
    if (!this.staticGroups[group]) this.staticGroups[group] = [];
    this.staticGroups[group].push(body);
    return body;
  }

  clearGroup(group) {
    const list = this.staticGroups[group];
    if (!list) return;
    for (const b of list) {
      this.world.removeBody(b);
    }
    this.staticGroups[group] = [];
  }

  setActiveSceneGroup(activeGroup) {
    this.activeSceneGroup = activeGroup;
    for (const [g, bodies] of Object.entries(this.staticGroups)) {
      const enabled = g === activeGroup;
      for (const b of bodies) {
        b.collisionResponse = enabled;
        b.collisionFilterMask = enabled ? -1 : 0;
      }
    }
  }

  setLobbyCollisions(enabled) {
    this.setActiveSceneGroup(enabled ? 'lobby' : this.activeSceneGroup);
  }

  addKinematicBox(x, y, z, w, h, d) {
    const body = new CANNON.Body({
      type: CANNON.Body.KINEMATIC,
      shape: new CANNON.Box(new CANNON.Vec3(w / 2, h / 2, d / 2)),
      position: new CANNON.Vec3(x, y, z),
      material: this.defaultMat,
    });
    this.world.addBody(body);
    return body;
  }

  addDynamicSphere(mesh, radius, mass, pos, material = this.ballMat) {
    const body = new CANNON.Body({
      mass,
      shape: new CANNON.Sphere(radius),
      position: new CANNON.Vec3(pos.x, pos.y, pos.z),
      material,
      linearDamping: 0.08,
      angularDamping: 0.12,
    });
    this.world.addBody(body);
    this.syncedPairs.push({ mesh, body });
    return body;
  }

  addDynamicBox(mesh, w, h, d, mass, pos) {
    const body = new CANNON.Body({
      mass,
      shape: new CANNON.Box(new CANNON.Vec3(w / 2, h / 2, d / 2)),
      position: new CANNON.Vec3(pos.x, pos.y, pos.z),
      material: this.defaultMat,
      linearDamping: 0.15,
      angularDamping: 0.25,
    });
    this.world.addBody(body);
    this.syncedPairs.push({ mesh, body });
    return body;
  }

  createPlayerBody(x, y, z) {
    const radius = 0.42;
    const body = new CANNON.Body({
      mass: 70,
      material: this.playerMat,
      fixedRotation: true,
      linearDamping: 0.0,
      position: new CANNON.Vec3(x, y, z),
    });
    // Two stacked spheres approximate a smooth capsule collider
    body.addShape(new CANNON.Sphere(radius), new CANNON.Vec3(0, radius, 0));
    body.addShape(new CANNON.Sphere(radius), new CANNON.Vec3(0, radius + 0.72, 0));
    this.world.addBody(body);
    return body;
  }

  /**
   * Creates an articulated cartoon ragdoll (torso, head, 2 arms, 2 legs)
   * that stands upright until whacked, then goes full floppy physics.
   */
  createRagdoll(THREE, scene, origin, color = 0xf43f5e) {
    const parts = {};
    const spawn = { x: origin.x, y: origin.y, z: origin.z };
    const matSkin = new THREE.MeshToonMaterial({ color: 0xffd6a5 });
    const matBody = new THREE.MeshToonMaterial({ color });
    const matPants = new THREE.MeshToonMaterial({ color: 0x3b82f6 });

    const makePart = (name, w, h, d, mass, offsetY, offsetX, mat) => {
      const geo = new THREE.BoxGeometry(w, h, d);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      scene.add(mesh);
      const body = new CANNON.Body({
        mass,
        shape: new CANNON.Box(new CANNON.Vec3(w / 2, h / 2, d / 2)),
        position: new CANNON.Vec3(spawn.x + offsetX, spawn.y + offsetY, spawn.z),
        material: this.defaultMat,
        linearDamping: 0.2,
        angularDamping: 0.35,
      });
      this.world.addBody(body);
      this.syncedPairs.push({ mesh, body });
      parts[name] = { mesh, body, initPos: new CANNON.Vec3(spawn.x + offsetX, spawn.y + offsetY, spawn.z) };
      return body;
    };

    const torso = makePart('torso', 0.56, 0.7, 0.32, 12, 1.15, 0, matBody);
    const head = makePart('head', 0.44, 0.44, 0.44, 4, 1.78, 0, matSkin);
    const leftArm = makePart('leftArm', 0.2, 0.62, 0.2, 2.5, 1.12, -0.44, matBody);
    const rightArm = makePart('rightArm', 0.2, 0.62, 0.2, 2.5, 1.12, 0.44, matBody);
    const leftLeg = makePart('leftLeg', 0.22, 0.68, 0.24, 3.5, 0.42, -0.16, matPants);
    const rightLeg = makePart('rightLeg', 0.22, 0.68, 0.24, 3.5, 0.42, 0.16, matPants);

    // Goofy eyes on head
    const eyeGeo = new THREE.SphereGeometry(0.055, 8, 8);
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x111827 });
    const eL = new THREE.Mesh(eyeGeo, eyeMat);
    const eR = new THREE.Mesh(eyeGeo, eyeMat);
    eL.position.set(-0.1, 0.06, 0.22);
    eR.position.set(0.1, 0.06, 0.22);
    parts.head.mesh.add(eL, eR);

    const join = (bA, bB, pivotA, pivotB, angle = Math.PI / 3) => {
      const c = new CANNON.ConeTwistConstraint(bA, bB, {
        pivotA: new CANNON.Vec3(...pivotA),
        pivotB: new CANNON.Vec3(...pivotB),
        axisA: CANNON.Vec3.UNIT_Y,
        axisB: CANNON.Vec3.UNIT_Y,
        angle,
        twistAngle: Math.PI / 4,
      });
      this.world.addConstraint(c);
    };

    join(torso, head, [0, 0.37, 0], [0, -0.24, 0], Math.PI / 4);
    join(torso, leftArm, [-0.32, 0.28, 0], [0, 0.28, 0], Math.PI / 2);
    join(torso, rightArm, [0.32, 0.28, 0], [0, 0.28, 0], Math.PI / 2);
    join(torso, leftLeg, [-0.16, -0.36, 0], [0, 0.34, 0], Math.PI / 3);
    join(torso, rightLeg, [0.16, -0.36, 0], [0, 0.34, 0], Math.PI / 3);

    const ragdoll = {
      parts,
      isRagdolling: false,
      recoverTimer: 0,
      whack(dir, strength) {
        this.isRagdolling = true;
        this.recoverTimer = 4.5;
        const imp = new CANNON.Vec3(dir.x * strength, Math.max(4, dir.y * strength + 6), dir.z * strength);
        parts.torso.body.applyImpulse(imp);
        parts.head.body.applyImpulse(imp.scale(0.55));
      },
      reset() {
        this.isRagdolling = false;
        this.recoverTimer = 0;
        for (const p of Object.values(parts)) {
          p.body.position.copy(p.initPos);
          p.body.velocity.set(0, 0, 0);
          p.body.angularVelocity.set(0, 0, 0);
          p.body.quaternion.set(0, 0, 0, 1);
        }
      },
      update(dt) {
        if (!this.isRagdolling) {
          // Gentle upright spring so dummy stands like a cartoon wobble-toy until whacked
          const t = parts.torso.body;
          t.position.x += (parts.torso.initPos.x - t.position.x) * Math.min(1, dt * 6);
          t.position.z += (parts.torso.initPos.z - t.position.z) * Math.min(1, dt * 6);
          if (t.position.y < parts.torso.initPos.y) {
            t.velocity.y += (parts.torso.initPos.y - t.position.y) * 18 * dt;
          }
          t.angularVelocity.scale(0.85, t.angularVelocity);
          t.quaternion.slerp(new CANNON.Quaternion(0, 0, 0, 1), Math.min(1, dt * 8), t.quaternion);
        } else {
          this.recoverTimer -= dt;
          if (this.recoverTimer <= 0) this.reset();
        }
      },
    };

    this.ragdolls.push(ragdoll);
    return ragdoll;
  }

  step(dt) {
    const clamped = Math.min(dt, 0.05);
    this.world.step(1 / 60, clamped, 3);
    for (const r of this.ragdolls) r.update(clamped);
    for (const pair of this.syncedPairs) {
      pair.mesh.position.set(pair.body.position.x, pair.body.position.y, pair.body.position.z);
      pair.mesh.quaternion.set(
        pair.body.quaternion.x,
        pair.body.quaternion.y,
        pair.body.quaternion.z,
        pair.body.quaternion.w
      );
    }
  }
}
