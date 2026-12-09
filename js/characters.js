import * as THREE from 'three';
import { CONFIG } from './config.js';
import { MATS } from './materials.js';

/**
 * Original Stylized Cartoon Character Rig (Phase U2)
 * - Rounded organic shapes (capsule torso, bulbous head, ears, snout/nose, shoes, mittens)
 * - Blinking eyes with glossy pupils + reactive mouth (voice/emote)
 * - Hierarchical skeleton animating idle, walk, jump, and emotes
 * - Visible missing body parts (Eye -> eyepatch/hollow socket, Mouth -> stitched X, Body -> rolling head only)
 * - Supports cosmetics (hats, outfits, accessories) and NPC costumes (goatee_vendor, sketchy_guy, dealer, guard)
 */
export class StylizedCharacter {
  constructor(opts = {}) {
    this.opts = opts;
    this.root = new THREE.Group();
    this.bodyPivot = new THREE.Group();
    this.root.add(this.bodyPivot);

    this.animTime = Math.random() * 10;
    this.blinkTimer = 1.5 + Math.random() * 3.0;
    this.blinkProgress = 0;
    this.talkLevel = 0;
    this.emoteType = null;
    this.emoteTimer = 0;
    this.ragdollTimer = 0;
    this.ragdollVel = new THREE.Vector3();
    this.ragdollSpin = new THREE.Vector3();

    this.state = {
      speed: 0,
      airborne: false,
      bodyParts: { eye: true, mouth: true, body: true, ...(opts.bodyParts || {}) },
      outfitColor: opts.outfitColor ?? 0x14b8a6,
      skinColor: opts.skinColor ?? 0xfde68a,
      hatId: opts.hatId || 'none',
      accessoryId: opts.accessoryId || 'none',
      npcRole: opts.npcRole || null,
    };

    this.buildRig();
    this.applyAppearance(this.state);
  }

  buildRig() {
    const skinMat = new THREE.MeshStandardMaterial({
      color: this.state.skinColor,
      roughness: 0.52,
      metalness: 0.02,
    });
    this.outfitMat = new THREE.MeshStandardMaterial({
      color: this.state.outfitColor,
      roughness: 0.55,
      metalness: 0.08,
    });
    const pantsMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.68,
      metalness: 0.05,
    });
    const shoeMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.42,
      metalness: 0.12,
    });

    // Lower body + torso container (hidden when Body is sold)
    this.torsoGroup = new THREE.Group();
    this.bodyPivot.add(this.torsoGroup);

    // Legs with hip pivots
    this.leftLeg = new THREE.Group();
    this.leftLeg.position.set(-0.16, 0.56, 0);
    const legGeo = new THREE.CapsuleGeometry(0.11, 0.34, 6, 12);
    const lLegMesh = new THREE.Mesh(legGeo, pantsMat);
    lLegMesh.position.y = -0.24;
    lLegMesh.castShadow = true;
    const shoeGeo = new THREE.SphereGeometry(0.13, 10, 10);
    shoeGeo.scale(1.0, 0.62, 1.45);
    const lShoe = new THREE.Mesh(shoeGeo, shoeMat);
    lShoe.position.set(0, -0.48, 0.05);
    this.leftLeg.add(lLegMesh, lShoe);

    this.rightLeg = this.leftLeg.clone();
    this.rightLeg.position.x = 0.16;
    this.torsoGroup.add(this.leftLeg, this.rightLeg);

    // Rounded belly/torso
    this.torsoMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.46, 8, 16), this.outfitMat);
    this.torsoMesh.position.y = 0.92;
    this.torsoMesh.castShadow = true;
    this.torsoGroup.add(this.torsoMesh);

    // Collar / tie / trim detail
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.045, 8, 18), MATS.chrome());
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 1.24;
    this.torsoGroup.add(collar);

    // Articulated arms with shoulder pivots
    const armGeo = new THREE.CapsuleGeometry(0.09, 0.36, 6, 12);
    const handGeo = new THREE.SphereGeometry(0.105, 10, 10);
    this.leftArm = new THREE.Group();
    this.leftArm.position.set(-0.41, 1.18, 0);
    const lArmM = new THREE.Mesh(armGeo, this.outfitMat);
    lArmM.position.y = -0.22;
    lArmM.castShadow = true;
    const lHand = new THREE.Mesh(handGeo, skinMat);
    lHand.position.y = -0.45;
    this.leftArm.add(lArmM, lHand);

    this.rightArm = new THREE.Group();
    this.rightArm.position.set(0.41, 1.18, 0);
    const rArmM = new THREE.Mesh(armGeo, this.outfitMat);
    rArmM.position.y = -0.22;
    rArmM.castShadow = true;
    const rHand = new THREE.Mesh(handGeo, skinMat);
    rHand.position.y = -0.45;
    this.rightArm.add(rArmM, rHand);
    this.torsoGroup.add(this.leftArm, this.rightArm);

    // Head Group (remains visible and rolls on ground if Body is sold!)
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 1.56, 0);
    this.bodyPivot.add(this.headGroup);

    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.31, 16, 16), skinMat);
    skull.scale.set(1.0, 1.04, 0.96);
    skull.castShadow = true;
    this.headGroup.add(skull);

    // Goofy rounded ears & bulbous nose
    const earGeo = new THREE.SphereGeometry(0.08, 10, 10);
    const lEar = new THREE.Mesh(earGeo, skinMat); lEar.position.set(-0.31, 0.02, 0);
    const rEar = new THREE.Mesh(earGeo, skinMat); rEar.position.set(0.31, 0.02, 0);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 10), new THREE.MeshStandardMaterial({ color: 0xfca5a5, roughness: 0.48 }));
    nose.scale.set(1.1, 0.85, 1.25);
    nose.position.set(0, -0.02, 0.30);
    this.headGroup.add(lEar, rEar, nose);

    // Expressive Blinking Eyes (sclera + glossy dark pupil)
    const scleraMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.15 });
    const pupilMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.1, metalness: 0.2 });

    this.leftEye = new THREE.Group();
    this.leftEye.position.set(-0.11, 0.08, 0.25);
    const lSclera = new THREE.Mesh(new THREE.SphereGeometry(0.072, 12, 12), scleraMat);
    const lPupil = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 10), pupilMat);
    lPupil.position.z = 0.055;
    this.leftEye.add(lSclera, lPupil);

    this.rightEye = this.leftEye.clone();
    this.rightEye.position.x = 0.11;
    this.headGroup.add(this.leftEye, this.rightEye);

    // Missing Eye Patch (shown when bodyParts.eye === false)
    this.eyePatch = new THREE.Group();
    const patchDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.082, 0.025, 12), new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.6 }));
    patchDisc.rotation.x = Math.PI / 2;
    patchDisc.position.set(-0.11, 0.08, 0.285);
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.315, 0.015, 6, 20), new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.7 }));
    strap.rotation.x = Math.PI / 2 - 0.18;
    strap.position.y = 0.08;
    this.eyePatch.add(patchDisc, strap);
    this.eyePatch.visible = false;
    this.headGroup.add(this.eyePatch);

    // Reactive Mouth (scales vertically when talking / emoting)
    this.mouthMesh = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.035, 0.10, 6, 10),
      new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.4 })
    );
    this.mouthMesh.rotation.z = Math.PI / 2;
    this.mouthMesh.position.set(0, -0.14, 0.265);
    this.headGroup.add(this.mouthMesh);

    // Missing Mouth Stitched Tape (shown when bodyParts.mouth === false)
    this.mouthMissing = new THREE.Group();
    const tapeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.8 });
    const bar1 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.035, 0.02), tapeMat);
    bar1.rotation.z = 0.45;
    const bar2 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.035, 0.02), tapeMat);
    bar2.rotation.z = -0.45;
    this.mouthMissing.add(bar1, bar2);
    this.mouthMissing.position.set(0, -0.14, 0.285);
    this.mouthMissing.visible = false;
    this.headGroup.add(this.mouthMissing);

    // Cosmetic + NPC Mounts
    this.hatMount = new THREE.Group();
    this.hatMount.position.set(0, 0.28, 0);
    this.headGroup.add(this.hatMount);

    this.accessoryMount = new THREE.Group();
    this.headGroup.add(this.accessoryMount);

    this.npcPropMount = new THREE.Group();
    this.headGroup.add(this.npcPropMount);
  }

  applyAppearance(next = {}) {
    Object.assign(this.state, next);
    if (next.bodyParts) this.state.bodyParts = { ...this.state.bodyParts, ...next.bodyParts };

    // Outfit color
    if (this.state.outfitColor != null) {
      this.outfitMat.color.setHex(this.state.outfitColor);
    }

    // Missing body parts visibility
    const bp = this.state.bodyParts;
    this.leftEye.visible = bp.eye;
    this.eyePatch.visible = !bp.eye;
    this.mouthMesh.visible = bp.mouth;
    this.mouthMissing.visible = !bp.mouth;
    this.torsoGroup.visible = bp.body;
    this.headGroup.position.y = bp.body ? 1.56 : 0.34;

    // Rebuild Hat
    while (this.hatMount.children.length) this.hatMount.remove(this.hatMount.children[0]);
    const hatId = this.state.hatId;
    if (hatId === 'cap_red') {
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.5 }));
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.035, 16), new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.5 }));
      brim.position.set(0, 0.01, 0.14);
      this.hatMount.add(dome, brim);
    } else if (hatId === 'top_hat') {
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.04, 18), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35 }));
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.23, 0.42, 16), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35 }));
      cyl.position.y = 0.22;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.255, 0.255, 0.07, 16), MATS.gold());
      band.position.y = 0.08;
      this.hatMount.add(brim, cyl, band);
    } else if (hatId === 'shark_fin') {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.4 }));
      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.38, 4), new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.35 }));
      fin.position.set(0, 0.32, -0.02);
      fin.rotation.x = -0.3;
      this.hatMount.add(cap, fin);
    } else if (hatId === 'crown') {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.26, 0.22, 10, 1, true), MATS.gold());
      band.position.y = 0.1;
      this.hatMount.add(band);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.16, 4), MATS.gold());
        spike.position.set(Math.cos(a) * 0.24, 0.25, Math.sin(a) * 0.24);
        this.hatMount.add(spike);
      }
    }

    // Rebuild Accessory
    while (this.accessoryMount.children.length) this.accessoryMount.remove(this.accessoryMount.children[0]);
    const acc = this.state.accessoryId;
    if (acc === 'shades' || acc === 'party_glasses') {
      const glassMat = acc === 'party_glasses' ? MATS.neon(0xec4899, 1.8) : new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.1, metalness: 0.8 });
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.12, 0.10), glassMat);
      visor.position.set(0, 0.08, 0.28);
      this.accessoryMount.add(visor);
    } else if (acc === 'gold_chain') {
      const chain = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.025, 8, 18), MATS.gold());
      chain.rotation.x = Math.PI / 2 + 0.35;
      chain.position.set(0, -0.34, 0.08);
      this.accessoryMount.add(chain);
    }

    // NPC Role Props
    while (this.npcPropMount.children.length) this.npcPropMount.remove(this.npcPropMount.children[0]);
    if (this.state.npcRole === 'goatee_vendor') {
      const goatee = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.18, 8), new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.85 }));
      goatee.rotation.x = Math.PI;
      goatee.position.set(0, -0.26, 0.24);
      const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.04, 14, 1, false, -0.9, 1.8), new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.35 }));
      visor.position.set(0, 0.24, 0.08);
      this.npcPropMount.add(goatee, visor);
    } else if (this.state.npcRole === 'sketchy_guy') {
      const fedoraBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.04, 16), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5 }));
      fedoraBrim.position.y = 0.28;
      const fedoraTop = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.24, 14), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 }));
      fedoraTop.position.y = 0.4;
      const shades = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.11, 0.10), MATS.neon(0x22c55e, 1.5));
      shades.position.set(0, 0.08, 0.28);
      this.npcPropMount.add(fedoraBrim, fedoraTop, shades);
    } else if (this.state.npcRole === 'dealer') {
      const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.035, 16, 1, false, -1.1, 2.2), MATS.neon(0x22c55e, 0.9));
      visor.position.set(0, 0.22, 0.08);
      this.npcPropMount.add(visor);
    } else if (this.state.npcRole === 'guard') {
      const shades = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.11, 0.10), new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.1, metalness: 0.9 }));
      shades.position.set(0, 0.08, 0.28);
      this.npcPropMount.add(shades);
    }
  }

  triggerEmote(label) {
    this.emoteType = label;
    this.emoteTimer = 2.4;
    this.talkLevel = 1.0;
  }

  triggerKnockdown(impulseVec) {
    this.ragdollTimer = 2.6;
    this.ragdollVel.copy(impulseVec || new THREE.Vector3(0, 4, -5));
    this.ragdollSpin.set((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9);
  }

  setTalkLevel(level) {
    this.talkLevel = Math.max(0, Math.min(1, level));
  }

  update(dt, moveSpeed = 0, airborne = false) {
    this.animTime += dt;

    // Ragdoll tumble state
    if (this.ragdollTimer > 0) {
      this.ragdollTimer -= dt;
      this.bodyPivot.rotation.x = THREE.MathUtils.lerp(this.bodyPivot.rotation.x, Math.PI * 0.48, Math.min(1, dt * 8));
      this.bodyPivot.position.y = Math.max(0.28, this.bodyPivot.position.y + this.ragdollVel.y * dt);
      this.ragdollVel.y -= 16 * dt;
      this.leftArm.rotation.z = -1.2;
      this.rightArm.rotation.z = 1.2;
      return;
    } else {
      this.bodyPivot.rotation.x *= Math.pow(0.82, dt * 60);
      this.bodyPivot.position.y *= Math.pow(0.82, dt * 60);
    }

    // Blinking eyes
    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) {
      this.blinkProgress += dt * 11;
      const scaleY = Math.max(0.08, Math.abs(Math.cos(this.blinkProgress * Math.PI)));
      this.leftEye.scale.y = scaleY;
      this.rightEye.scale.y = scaleY;
      if (this.blinkProgress >= 1.0) {
        this.blinkProgress = 0;
        this.leftEye.scale.y = 1;
        this.rightEye.scale.y = 1;
        this.blinkTimer = 2.2 + Math.random() * 3.4;
      }
    }

    // Reactive mouth
    if (this.emoteTimer > 0) {
      this.emoteTimer -= dt;
      this.talkLevel = 0.5 + Math.abs(Math.sin(this.animTime * 14)) * 0.5;
    } else {
      this.talkLevel *= Math.pow(0.88, dt * 60);
    }
    this.mouthMesh.scale.set(1 + this.talkLevel * 0.9, 1, 1);

    // Body missing -> rolling head
    if (!this.state.bodyParts.body) {
      if (moveSpeed > 0.2) this.headGroup.rotation.x += moveSpeed * dt * 2.4;
      return;
    }

    // Walk / Jump / Idle / Emote skeletal animation
    if (this.emoteTimer > 0) {
      const wave = Math.sin(this.animTime * 12);
      this.rightArm.rotation.z = 2.5 + wave * 0.45;
      this.leftArm.rotation.z = -0.35 - wave * 0.2;
      this.bodyPivot.position.y = Math.abs(Math.sin(this.animTime * 7)) * 0.1;
      this.headGroup.rotation.z = Math.sin(this.animTime * 6) * 0.12;
    } else if (airborne) {
      this.leftLeg.rotation.x = -0.6;
      this.rightLeg.rotation.x = 0.45;
      this.leftArm.rotation.z = -0.9;
      this.rightArm.rotation.z = 0.9;
    } else if (moveSpeed > 0.25) {
      const freq = Math.min(14, 6 + moveSpeed * 1.1);
      const swing = Math.sin(this.animTime * freq) * 0.72;
      this.leftLeg.rotation.x = swing;
      this.rightLeg.rotation.x = -swing;
      this.leftArm.rotation.x = -swing * 0.85;
      this.rightArm.rotation.x = swing * 0.85;
      this.leftArm.rotation.z = -0.12;
      this.rightArm.rotation.z = 0.12;
      this.bodyPivot.position.y = Math.abs(Math.cos(this.animTime * freq)) * 0.08;
      this.headGroup.rotation.z = Math.sin(this.animTime * freq) * 0.04;
    } else {
      // Relaxed breathing idle
      const breath = Math.sin(this.animTime * 2.2);
      this.leftLeg.rotation.x *= 0.85;
      this.rightLeg.rotation.x *= 0.85;
      this.leftArm.rotation.x *= 0.85;
      this.rightArm.rotation.x *= 0.85;
      this.leftArm.rotation.z = -0.12 - breath * 0.04;
      this.rightArm.rotation.z = 0.12 + breath * 0.04;
      this.torsoMesh.scale.y = 1 + breath * 0.018;
      this.headGroup.rotation.y = Math.sin(this.animTime * 0.85) * 0.14;
      this.headGroup.rotation.z = 0;
    }
  }
}
