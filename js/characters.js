import * as THREE from 'three';
import { CONFIG } from './config.js';
import { MATS, createRoundedBoxGeometry, createHighResLathe } from './materials.js';

/**
 * High-Detail Stylized Cartoon Character Rig with LOD & Distance-Matched Walk/Run Cycle
 * - LOD0 (~10,000–13,500 tris): 48–56 segment smooth lathes & spheres, defined hands with 5 fingers,
 *   sculpted sneakers with soles & laces, collared jacket with belt/pockets/seams, expressive face with
 *   eyebrows, iris/pupil eyes, contoured mouth, blinking & reactive speech
 * - LOD1 (>18m): simplified low-poly silhouette for 60 fps performance
 * - Distance-locked walk & run cycle matched to actual horizontal speed (zero foot sliding)
 * - Visible missing body parts (Eye -> eyepatch, Mouth -> taped X, Body -> rolling head)
 */
export class StylizedCharacter {
  constructor(opts = {}) {
    this.opts = opts;
    this.root = new THREE.Group();
    this.bodyPivot = new THREE.Group();
    this.root.add(this.bodyPivot);

    this.animTime = Math.random() * 10;
    this.walkPhase = Math.random() * Math.PI * 2;
    this.moveBlend = 0;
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
    const skinMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
      color: this.state.skinColor,
      roughness: 0.72,
      metalness: 0.0,
    }), false);
    this.outfitMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
      color: this.state.outfitColor,
      roughness: CONFIG.RENDER.ROUGHNESS.fabric,
      metalness: 0.0,
    }), false);
    const pantsMat = MATS.fabric(0x1e293b);
    const shoeMat = MATS.leather('#111827');
    const soleMat = MATS.painted(0xe2e8f0);
    const beltMat = MATS.leather('#1c1917');
    const seamMat = MATS.painted(0x0f172a);

    // LOD wrapper inside bodyPivot (LOD0 = high-detail rig, LOD1 = simplified distant rig)
    this.lod = new THREE.LOD();
    this.bodyPivot.add(this.lod);

    this.hiGroup = new THREE.Group();
    this.loGroup = new THREE.Group();
    this.lod.addLevel(this.hiGroup, 0);
    this.lod.addLevel(this.loGroup, 18);

    // ---------- LOD1 (Simplified Distant Silhouette) ----------
    this.loTorso = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.50, 6, 12), this.outfitMat);
    this.loTorso.position.y = 0.90;
    this.loHead = new THREE.Mesh(new THREE.SphereGeometry(0.30, 12, 10), skinMat);
    this.loHead.position.y = 1.56;
    const loLegGeo = new THREE.CapsuleGeometry(0.11, 0.36, 4, 8);
    this.loLegL = new THREE.Mesh(loLegGeo, pantsMat); this.loLegL.position.set(-0.15, 0.32, 0);
    this.loLegR = new THREE.Mesh(loLegGeo, pantsMat); this.loLegR.position.set(0.15, 0.32, 0);
    this.loGroup.add(this.loTorso, this.loHead, this.loLegL, this.loLegR);

    // ---------- LOD0 (High-Detail Multi-Part Rig) ----------
    this.torsoGroup = new THREE.Group();
    this.hiGroup.add(this.torsoGroup);

    // Sculpted Legs with Pants Cuffs & Detailed Sneakers
    const buildLeg = (side) => {
      const leg = new THREE.Group();
      leg.position.set(side * 0.16, 0.58, 0);

      const pantProfile = [
        [0.095, -0.42], [0.112, -0.36], [0.118, -0.18], [0.125, -0.02], [0.105, 0.04],
      ];
      const pantMesh = new THREE.Mesh(createHighResLathe(pantProfile, 48), pantsMat);
      pantMesh.castShadow = true;
      leg.add(pantMesh);

      // Trouser cuff fold
      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.102, 0.018, 12, 48), pantsMat);
      cuff.rotation.x = Math.PI / 2;
      cuff.position.y = -0.39;
      leg.add(cuff);

      // Detailed Shoe (sole + rounded toe upper + heel counter + laces)
      const shoeGroup = new THREE.Group();
      shoeGroup.position.set(0, -0.49, 0.055);

      const sole = new THREE.Mesh(createRoundedBoxGeometry(0.21, 0.055, 0.34, 0.02, 3), soleMat);
      sole.position.y = -0.025;
      const upper = new THREE.Mesh(new THREE.SphereGeometry(0.115, 36, 24), shoeMat);
      upper.scale.set(0.95, 0.68, 1.48);
      upper.position.set(0, 0.025, 0.01);
      upper.castShadow = true;
      const toeCap = new THREE.Mesh(new THREE.SphereGeometry(0.092, 32, 20), soleMat);
      toeCap.scale.set(0.96, 0.52, 0.85);
      toeCap.position.set(0, 0.005, 0.115);

      shoeGroup.add(sole, upper, toeCap);
      // 3 crisp shoe laces
      for (let i = 0; i < 3; i++) {
        const lace = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.10, 12), soleMat);
        lace.rotation.z = Math.PI / 2;
        lace.position.set(0, 0.075 - i * 0.012, 0.02 + i * 0.032);
        shoeGroup.add(lace);
      }
      leg.add(shoeGroup);
      return leg;
    };

    this.leftLeg = buildLeg(-1);
    this.rightLeg = buildLeg(1);
    this.torsoGroup.add(this.leftLeg, this.rightLeg);

    // Sculpted Lathe Torso with Jacket Hem, Lapel Collar, Belt, Buckle & Seams
    const torsoProfile = [
      [0.24, 0.52], [0.32, 0.58], [0.35, 0.72], [0.34, 0.92],
      [0.32, 1.12], [0.27, 1.24], [0.16, 1.29], [0.002, 1.30],
    ];
    this.torsoMesh = new THREE.Mesh(createHighResLathe(torsoProfile, 56), this.outfitMat);
    this.torsoMesh.castShadow = true;
    this.torsoGroup.add(this.torsoMesh);

    // Jacket front seam / zipper line + pocket flaps
    const frontSeam = new THREE.Mesh(createRoundedBoxGeometry(0.028, 0.64, 0.04, 0.008, 3), seamMat);
    frontSeam.position.set(0, 0.90, 0.33);
    const pocketL = new THREE.Mesh(createRoundedBoxGeometry(0.13, 0.045, 0.04, 0.01, 3), seamMat);
    pocketL.position.set(-0.18, 0.74, 0.31);
    const pocketR = pocketL.clone();
    pocketR.position.x = 0.18;

    // Waist belt + gold buckle
    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.325, 0.032, 14, 56), beltMat);
    belt.rotation.x = Math.PI / 2;
    belt.position.y = 0.62;
    const buckle = new THREE.Mesh(createRoundedBoxGeometry(0.11, 0.08, 0.045, 0.012, 3), MATS.gold());
    buckle.position.set(0, 0.62, 0.335);

    // Tailored collar ring
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.20, 0.044, 16, 48), MATS.painted(0xf8fafc));
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 1.25;
    this.torsoGroup.add(frontSeam, pocketL, pocketR, belt, buckle, collar);

    // Articulated Arms + Defined Hands with 5 Fingers
    const buildArm = (side) => {
      const arm = new THREE.Group();
      arm.position.set(side * 0.40, 1.18, 0);

      const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.115, 32, 24), this.outfitMat);
      const sleeveProfile = [
        [0.072, -0.40], [0.088, -0.34], [0.095, -0.18], [0.105, -0.02], [0.085, 0.04],
      ];
      const sleeve = new THREE.Mesh(createHighResLathe(sleeveProfile, 48), this.outfitMat);
      sleeve.castShadow = true;
      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.016, 12, 48), MATS.painted(0xf8fafc));
      cuff.rotation.x = Math.PI / 2;
      cuff.position.y = -0.38;

      // Sculpted Hand (palm + thumb + 4 distinct fingers)
      const hand = new THREE.Group();
      hand.position.set(0, -0.45, 0);
      const palm = new THREE.Mesh(new THREE.SphereGeometry(0.072, 24, 18), skinMat);
      palm.scale.set(0.88, 1.05, 0.68);
      hand.add(palm);

      const fingerGeo = new THREE.CapsuleGeometry(0.015, 0.048, 6, 14);
      for (let f = 0; f < 4; f++) {
        const finger = new THREE.Mesh(fingerGeo, skinMat);
        const offset = (f - 1.5) * 0.032;
        finger.position.set(offset * 0.7, -0.072 - (f === 1 || f === 2 ? 0.008 : 0), 0.015);
        finger.rotation.x = 0.16;
        hand.add(finger);
      }
      const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.017, 0.038, 6, 14), skinMat);
      thumb.position.set(-side * 0.062, -0.028, 0.028);
      thumb.rotation.z = side * 0.65;
      thumb.rotation.x = 0.25;
      hand.add(thumb);

      arm.add(shoulderCap, sleeve, cuff, hand);
      return arm;
    };

    this.leftArm = buildArm(-1);
    this.rightArm = buildArm(1);
    this.torsoGroup.add(this.leftArm, this.rightArm);

    // Expressive High-Res Head Group (48x36 smooth sphere)
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 1.56, 0);
    this.hiGroup.add(this.headGroup);

    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.31, 48, 36), skinMat);
    skull.scale.set(1.0, 1.04, 0.96);
    skull.castShadow = true;
    this.headGroup.add(skull);

    // Rounded Ears with inner rim + Sculpted Nose + Rosy Cheeks
    const earGeo = new THREE.SphereGeometry(0.082, 24, 18);
    const earRimGeo = new THREE.TorusGeometry(0.052, 0.012, 10, 28);
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(earGeo, skinMat);
      ear.scale.set(0.62, 1.0, 0.85);
      ear.position.set(sx * 0.305, 0.01, 0);
      const rim = new THREE.Mesh(earRimGeo, skinMat);
      rim.rotation.y = Math.PI / 2;
      rim.position.set(sx * 0.322, 0.01, 0.01);
      this.headGroup.add(ear, rim);
    }

    const cheekMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({ color: 0xfca5a5, roughness: 0.78, metalness: 0.0 }), false);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.072, 28, 20), cheekMat);
    nose.scale.set(1.05, 0.84, 1.25);
    nose.position.set(0, -0.02, 0.305);
    const cheekL = new THREE.Mesh(new THREE.SphereGeometry(0.065, 20, 16), cheekMat);
    cheekL.scale.set(1.2, 0.72, 0.45);
    cheekL.position.set(-0.17, -0.055, 0.24);
    const cheekR = cheekL.clone();
    cheekR.position.x = 0.17;
    this.headGroup.add(nose, cheekL, cheekR);

    // Expressive Blinking Eyes (Sclera + Colored Iris + Glossy Pupil + Animated Eyebrows)
    const scleraMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25, metalness: 0.0 }), false);
    const irisMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.22, metalness: 0.0 }), false);
    const pupilMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.18, metalness: 0.0 }), false);
    const browMat = MATS.painted(0x27190f);

    const buildEye = (sx) => {
      const eye = new THREE.Group();
      eye.position.set(sx * 0.11, 0.08, 0.255);
      const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.072, 28, 20), scleraMat);
      const iris = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.012, 28), irisMat);
      iris.rotation.x = Math.PI / 2;
      iris.position.z = 0.066;
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.028, 20, 16), pupilMat);
      pupil.position.z = 0.062;
      eye.add(sclera, iris, pupil);
      return eye;
    };

    this.leftEye = buildEye(-1);
    this.rightEye = buildEye(1);
    this.headGroup.add(this.leftEye, this.rightEye);

    const browGeo = new THREE.CapsuleGeometry(0.016, 0.085, 6, 16);
    this.leftBrow = new THREE.Mesh(browGeo, browMat);
    this.leftBrow.rotation.z = Math.PI / 2 - 0.12;
    this.leftBrow.position.set(-0.11, 0.175, 0.285);
    this.rightBrow = new THREE.Mesh(browGeo, browMat);
    this.rightBrow.rotation.z = Math.PI / 2 + 0.12;
    this.rightBrow.position.set(0.11, 0.175, 0.285);
    this.headGroup.add(this.leftBrow, this.rightBrow);

    // Missing Eye Patch
    this.eyePatch = new THREE.Group();
    const patchDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.084, 0.084, 0.024, 36), MATS.leather('#09090b'));
    patchDisc.rotation.x = Math.PI / 2;
    patchDisc.position.set(-0.11, 0.08, 0.29);
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.316, 0.014, 12, 48), MATS.leather('#18181b'));
    strap.rotation.x = Math.PI / 2 - 0.18;
    strap.position.y = 0.08;
    this.eyePatch.add(patchDisc, strap);
    this.eyePatch.visible = false;
    this.headGroup.add(this.eyePatch);

    // Reactive Contoured Mouth
    this.mouthMesh = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.036, 0.10, 8, 20),
      MATS.registerMaterial(new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.52, metalness: 0.0 }), false)
    );
    this.mouthMesh.rotation.z = Math.PI / 2;
    this.mouthMesh.position.set(0, -0.14, 0.27);
    this.headGroup.add(this.mouthMesh);

    // Missing Mouth Stitched Tape
    this.mouthMissing = new THREE.Group();
    const tapeMat = MATS.painted(0xe2e8f0);
    const bar1 = new THREE.Mesh(createRoundedBoxGeometry(0.18, 0.036, 0.022, 0.006, 3), tapeMat);
    bar1.rotation.z = 0.45;
    const bar2 = new THREE.Mesh(createRoundedBoxGeometry(0.18, 0.036, 0.022, 0.006, 3), tapeMat);
    bar2.rotation.z = -0.45;
    this.mouthMissing.add(bar1, bar2);
    this.mouthMissing.position.set(0, -0.14, 0.29);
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

    if (this.state.outfitColor != null) {
      this.outfitMat.color.setHex(this.state.outfitColor);
    }

    const bp = this.state.bodyParts;
    this.leftEye.visible = bp.eye;
    this.eyePatch.visible = !bp.eye;
    this.mouthMesh.visible = bp.mouth;
    this.mouthMissing.visible = !bp.mouth;
    this.torsoGroup.visible = bp.body;
    this.loTorso.visible = bp.body;
    this.loLegL.visible = bp.body;
    this.loLegR.visible = bp.body;
    this.headGroup.position.y = bp.body ? 1.56 : 0.34;
    this.loHead.position.y = bp.body ? 1.56 : 0.34;

    // Rebuild High-Segment Hats
    while (this.hatMount.children.length) this.hatMount.remove(this.hatMount.children[0]);
    const hatId = this.state.hatId;
    if (hatId === 'cap_red') {
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.32, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), MATS.fabric(0xdc2626));
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.032, 48), MATS.fabric(0x991b1b));
      brim.position.set(0, 0.01, 0.14);
      const btn = new THREE.Mesh(new THREE.SphereGeometry(0.032, 20, 16), MATS.fabric(0xfef08a));
      btn.position.y = 0.32;
      this.hatMount.add(dome, brim, btn);
    } else if (hatId === 'top_hat') {
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.43, 0.038, 56), MATS.fabric(0x0f172a));
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.255, 0.23, 0.42, 48), MATS.fabric(0x1e293b));
      cyl.position.y = 0.22;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.258, 0.258, 0.07, 48), MATS.gold());
      band.position.y = 0.08;
      this.hatMount.add(brim, cyl, band);
    } else if (hatId === 'shark_fin') {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.32, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), MATS.fabric(0x0284c7));
      const fin = new THREE.Mesh(createRoundedBoxGeometry(0.055, 0.34, 0.24, 0.02, 3), MATS.fabric(0x38bdf8));
      fin.position.set(0, 0.31, -0.02);
      fin.rotation.x = -0.32;
      this.hatMount.add(cap, fin);
    } else if (hatId === 'crown') {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.26, 0.22, 48, 1, true), MATS.gold());
      band.position.y = 0.1;
      this.hatMount.add(band);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.16, 24), MATS.gold());
        spike.position.set(Math.cos(a) * 0.24, 0.25, Math.sin(a) * 0.24);
        this.hatMount.add(spike);
      }
    }

    // Rebuild Rounded Accessories
    while (this.accessoryMount.children.length) this.accessoryMount.remove(this.accessoryMount.children[0]);
    const acc = this.state.accessoryId;
    if (acc === 'shades' || acc === 'party_glasses') {
      const glassMat = acc === 'party_glasses' ? MATS.neon(0xec4899, 1.45) : MATS.chrome();
      const visor = new THREE.Mesh(createRoundedBoxGeometry(0.44, 0.12, 0.08, 0.024, 3), glassMat);
      visor.position.set(0, 0.08, 0.29);
      this.accessoryMount.add(visor);
    } else if (acc === 'gold_chain') {
      const chain = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.024, 14, 48), MATS.gold());
      chain.rotation.x = Math.PI / 2 + 0.35;
      chain.position.set(0, -0.34, 0.08);
      this.accessoryMount.add(chain);
    }

    // NPC Role Props
    while (this.npcPropMount.children.length) this.npcPropMount.remove(this.npcPropMount.children[0]);
    if (this.state.npcRole === 'goatee_vendor') {
      const goatee = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.18, 32), MATS.fabric(0x451a03));
      goatee.rotation.x = Math.PI;
      goatee.position.set(0, -0.26, 0.24);
      const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.036, 48, 1, false, -0.9, 1.8), MATS.painted(0x16a34a));
      visor.position.set(0, 0.24, 0.08);
      this.npcPropMount.add(goatee, visor);
    } else if (this.state.npcRole === 'sketchy_guy') {
      const fedoraBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.036, 48), MATS.fabric(0x0f172a));
      fedoraBrim.position.y = 0.28;
      const fedoraTop = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.24, 48), MATS.fabric(0x1e293b));
      fedoraTop.position.y = 0.40;
      const shades = new THREE.Mesh(createRoundedBoxGeometry(0.42, 0.11, 0.08, 0.022, 3), MATS.neon(0x22c55e, 1.35));
      shades.position.set(0, 0.08, 0.29);
      this.npcPropMount.add(fedoraBrim, fedoraTop, shades);
    } else if (this.state.npcRole === 'dealer') {
      const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.035, 48, 1, false, -1.1, 2.2), MATS.neon(0x22c55e, 1.1));
      visor.position.set(0, 0.22, 0.08);
      this.npcPropMount.add(visor);
    } else if (this.state.npcRole === 'guard') {
      const shades = new THREE.Mesh(createRoundedBoxGeometry(0.44, 0.11, 0.08, 0.022, 3), MATS.chrome());
      shades.position.set(0, 0.08, 0.29);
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

  /**
   * Animates character with distance-locked walk & run cycles matched to actual speed (no foot sliding).
   */
  update(dt, moveSpeed = 0, airborne = false, stepDist = null) {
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

    // Reactive mouth & expressive eyebrows
    if (this.emoteTimer > 0) {
      this.emoteTimer -= dt;
      this.talkLevel = 0.5 + Math.abs(Math.sin(this.animTime * 14)) * 0.5;
      this.leftBrow.position.y = 0.195 + Math.sin(this.animTime * 12) * 0.015;
      this.rightBrow.position.y = 0.195 + Math.sin(this.animTime * 12) * 0.015;
    } else {
      this.talkLevel *= Math.pow(0.88, dt * 60);
      this.leftBrow.position.y = THREE.MathUtils.lerp(this.leftBrow.position.y, 0.175, Math.min(1, dt * 8));
      this.rightBrow.position.y = THREE.MathUtils.lerp(this.rightBrow.position.y, 0.175, Math.min(1, dt * 8));
    }
    this.mouthMesh.scale.set(1 + this.talkLevel * 0.9, 1, 1);

    // Body missing -> rolling head
    if (!this.state.bodyParts.body) {
      const dist = stepDist !== null ? stepDist : moveSpeed * dt;
      if (dist > 0.001) this.headGroup.rotation.x += dist / 0.31;
      return;
    }

    // Distance-locked Walk & Run Cycle (matched to actual horizontal displacement)
    const dist = stepDist !== null ? stepDist : moveSpeed * dt;
    const isMoving = moveSpeed > 0.18 && !airborne;
    this.moveBlend += ((isMoving ? 1 : 0) - this.moveBlend) * Math.min(1, dt * 10);

    if (this.emoteTimer > 0) {
      const wave = Math.sin(this.animTime * 12);
      this.rightArm.rotation.z = 2.4 + wave * 0.45;
      this.leftArm.rotation.z = -0.35 - wave * 0.2;
      this.bodyPivot.position.y = Math.abs(Math.sin(this.animTime * 7)) * 0.09;
      this.headGroup.rotation.z = Math.sin(this.animTime * 6) * 0.12;
    } else if (airborne) {
      this.leftLeg.rotation.x = THREE.MathUtils.lerp(this.leftLeg.rotation.x, -0.58, Math.min(1, dt * 10));
      this.rightLeg.rotation.x = THREE.MathUtils.lerp(this.rightLeg.rotation.x, 0.45, Math.min(1, dt * 10));
      this.leftArm.rotation.z = THREE.MathUtils.lerp(this.leftArm.rotation.z, -0.85, Math.min(1, dt * 10));
      this.rightArm.rotation.z = THREE.MathUtils.lerp(this.rightArm.rotation.z, 0.85, Math.min(1, dt * 10));
    } else if (this.moveBlend > 0.02) {
      const runFactor = THREE.MathUtils.clamp((moveSpeed - 3.5) / 5.5, 0, 1);
      const strideLen = THREE.MathUtils.lerp(1.45, 2.25, runFactor);
      this.walkPhase += (dist / strideLen) * Math.PI * 2;

      const legAmp = THREE.MathUtils.lerp(0.55, 0.98, runFactor) * this.moveBlend;
      const armAmp = THREE.MathUtils.lerp(0.48, 0.92, runFactor) * this.moveBlend;
      const swing = Math.sin(this.walkPhase);

      this.leftLeg.rotation.x = swing * legAmp;
      this.rightLeg.rotation.x = -swing * legAmp;
      this.loLegL.rotation.x = swing * legAmp;
      this.loLegR.rotation.x = -swing * legAmp;

      this.leftArm.rotation.x = -swing * armAmp;
      this.rightArm.rotation.x = swing * armAmp;
      this.leftArm.rotation.z = -0.14 - runFactor * 0.08;
      this.rightArm.rotation.z = 0.14 + runFactor * 0.08;

      const bobAmp = THREE.MathUtils.lerp(0.045, 0.09, runFactor) * this.moveBlend;
      this.bodyPivot.position.y = Math.abs(Math.cos(this.walkPhase)) * bobAmp;
      this.torsoGroup.rotation.x = runFactor * 0.14 * this.moveBlend;
      this.headGroup.rotation.z = swing * 0.035 * this.moveBlend;
    } else {
      const breath = Math.sin(this.animTime * 2.2);
      this.leftLeg.rotation.x *= 0.84;
      this.rightLeg.rotation.x *= 0.84;
      this.leftArm.rotation.x *= 0.84;
      this.rightArm.rotation.x *= 0.84;
      this.leftArm.rotation.z = -0.12 - breath * 0.04;
      this.rightArm.rotation.z = 0.12 + breath * 0.04;
      this.torsoGroup.rotation.x *= 0.85;
      this.torsoMesh.scale.y = 1 + breath * 0.015;
      this.headGroup.rotation.y = Math.sin(this.animTime * 0.85) * 0.14;
      this.headGroup.rotation.z = 0;
    }
  }
}
