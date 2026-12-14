import * as THREE from 'three';
import { CONFIG } from './config.js';
import { MATS, createRoundedBoxGeometry, createHighResLathe } from './materials.js';

/**
 * Realistic Anatomical 5-Finger Hand with Tailored Suit Sleeve, French Shirt Cuff & Gold Cufflink.
 * Export name `createMuppetHand` preserved for full API compatibility across player.js & characters.js.
 * - `hand.userData.handMat` controls the tailored suit sleeve color so outfit changes stay synced.
 * - `hand.userData.setCurl(amount, thumbCross)` smoothly animates realistic finger flexion around held items.
 */
export function createMuppetHand(colorHex = 0x1e2430, side = 1, scale = 1.0, opts = {}) {
  const hand = new THREE.Group();
  const isGloved = Boolean(opts.gloved);
  const skinHex = opts.skinColor ?? 0xc69676;

  const sleeveMat = MATS.registerMaterial(new THREE.MeshPhysicalMaterial({
    color: colorHex,
    roughness: 0.80,
    metalness: 0.0,
    sheen: 0.35,
    sheenRoughness: 0.65,
  }), false);

  const skinMat = isGloved ? MATS.leather('#17181d') : MATS.skin(skinHex);
  const nailMat = MATS.ceramic(0xebd2c0);
  const shirtMat = MATS.fabric(0xf4f1ea);
  const goldMat = MATS.gold();

  // Sculpted anatomical palm (tapered metacarpal silhouette, slightly flattened Z)
  const palm = new THREE.Mesh(createRoundedBoxGeometry(0.092 * scale, 0.098 * scale, 0.036 * scale, 0.014 * scale, 4), skinMat);
  palm.castShadow = true;
  hand.add(palm);

  // Thenar muscle pad (thumb base cushion) on true anatomical inner side (side * +X in palm-facing +Z space)
  const thenar = new THREE.Mesh(new THREE.SphereGeometry(0.030 * scale, 18, 14), skinMat);
  thenar.scale.set(0.85, 1.15, 0.72);
  thenar.position.set(side * 0.030 * scale, -0.016 * scale, 0.012 * scale);
  hand.add(thenar);

  // Slender wrist + tailored French shirt cuff + jacket sleeve + gold cufflink (positioned clearly visible in FPS view)
  const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.036 * scale, 0.038 * scale, 0.042 * scale, 20), skinMat);
  wrist.position.set(0, -0.056 * scale, -0.002 * scale);
  wrist.scale.set(1.10, 1.0, 0.78);
  hand.add(wrist);

  if (opts.withCuff !== false) {
    // Luxury wristwatch on left wrist (positioned cleanly at wrist bone so dial gleams in FPS view)
    if (side === -1) {
      const strap = new THREE.Mesh(new THREE.TorusGeometry(0.038 * scale, 0.0075 * scale, 10, 28), MATS.leather('#2a1810'));
      strap.rotation.x = Math.PI / 2;
      strap.scale.set(1.10, 0.80, 1.0);
      strap.position.set(0, -0.056 * scale, -0.002 * scale);
      const watchCase = new THREE.Mesh(new THREE.CylinderGeometry(0.021 * scale, 0.021 * scale, 0.009 * scale, 24), goldMat);
      watchCase.rotation.x = Math.PI / 2;
      watchCase.position.set(0, -0.056 * scale, -0.032 * scale);
      const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.017 * scale, 0.017 * scale, 0.010 * scale, 24), MATS.carPaint(0x0c1322));
      dial.rotation.x = Math.PI / 2;
      dial.position.set(0, -0.056 * scale, -0.033 * scale);
      hand.add(strap, watchCase, dial);
    }

    const shirtCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.044 * scale, 0.047 * scale, 0.044 * scale, 24), shirtMat);
    shirtCuff.position.set(0, -0.086 * scale, -0.002 * scale);
    shirtCuff.scale.set(1.10, 1.0, 0.82);
    const cufflink = new THREE.Mesh(new THREE.SphereGeometry(0.0085 * scale, 14, 12), goldMat);
    cufflink.position.set(-side * 0.049 * scale, -0.084 * scale, -0.004 * scale);
    const jacketSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.053 * scale, 0.066 * scale, 0.24 * scale, 24), sleeveMat);
    jacketSleeve.position.set(0, -0.215 * scale, -0.004 * scale);
    jacketSleeve.scale.set(1.10, 1.0, 0.85);
    jacketSleeve.castShadow = true;
    hand.add(shirtCuff, cufflink, jacketSleeve);
  }

  // 4 realistic tapered articulated fingers (index near thumb = side*0.034 -> pinky = -side*0.035)
  const fingerSpecs = [
    { x:  side * 0.034, y: 0.046, rotZ: -side * 0.06, len1: 0.036, len2: 0.032, rad: 0.0105 }, // Index
    { x:  side * 0.011, y: 0.050, rotZ: -side * 0.01, len1: 0.041, len2: 0.036, rad: 0.0110 }, // Middle
    { x: -side * 0.013, y: 0.047, rotZ:  side * 0.04, len1: 0.037, len2: 0.032, rad: 0.0102 }, // Ring
    { x: -side * 0.035, y: 0.040, rotZ:  side * 0.11, len1: 0.029, len2: 0.025, rad: 0.0090 }, // Pinky
  ];

  const fingers = [];
  for (const f of fingerSpecs) {
    const pivot = new THREE.Group();
    pivot.position.set(f.x * scale, f.y * scale, 0.002 * scale);
    pivot.rotation.z = f.rotZ;
    pivot.userData.baseRotZ = f.rotZ;

    // Knuckle + proximal phalanx
    const knuck = new THREE.Mesh(new THREE.SphereGeometry(f.rad * 1.12 * scale, 14, 12), skinMat);
    const seg1 = new THREE.Mesh(new THREE.CapsuleGeometry(f.rad * scale, f.len1 * scale, 8, 16), skinMat);
    seg1.position.y = (f.len1 * 0.5 + f.rad * 0.25) * scale;
    seg1.castShadow = true;

    // Distal phalanx pivoted slightly inward for natural human resting curl
    const distPivot = new THREE.Group();
    distPivot.position.y = (f.len1 + f.rad * 0.65) * scale;
    distPivot.rotation.x = 0.24;
    const seg2 = new THREE.Mesh(new THREE.CapsuleGeometry(f.rad * 0.84 * scale, f.len2 * scale, 8, 16), skinMat);
    seg2.position.y = (f.len2 * 0.5) * scale;
    seg2.castShadow = true;
    distPivot.add(seg2);

    if (!isGloved) {
      const nail = new THREE.Mesh(new THREE.SphereGeometry(f.rad * 0.64 * scale, 12, 10), nailMat);
      nail.scale.set(0.95, 1.35, 0.35);
      nail.position.set(0, (f.len2 + f.rad * 0.18) * scale, -f.rad * 0.66 * scale);
      distPivot.add(nail);
    }

    pivot.add(knuck, seg1, distPivot);
    pivot.userData.distPivot = distPivot;
    hand.add(pivot);
    fingers.push(pivot);
  }

  // Opposable 2-segment realistic thumb on true anatomical side
  const thumbPivot = new THREE.Group();
  thumbPivot.position.set(side * 0.048 * scale, -0.008 * scale, 0.012 * scale);
  thumbPivot.rotation.z = -side * 0.58;
  thumbPivot.rotation.x = 0.24;
  thumbPivot.userData.baseRotZ = -side * 0.58;

  const tSeg1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.0125 * scale, 0.028 * scale, 8, 16), skinMat);
  tSeg1.position.y = 0.018 * scale;
  const tDist = new THREE.Group();
  tDist.position.y = 0.036 * scale;
  tDist.rotation.x = 0.18;
  const tSeg2 = new THREE.Mesh(new THREE.CapsuleGeometry(0.0108 * scale, 0.024 * scale, 8, 16), skinMat);
  tSeg2.position.y = 0.015 * scale;
  tDist.add(tSeg2);
  thumbPivot.add(tSeg1, tDist);
  hand.add(thumbPivot);

  hand.userData.handMat = sleeveMat;
  hand.userData.skinMat = skinMat;
  hand.userData.fingers = fingers;
  hand.userData.thumb = thumbPivot;
  hand.userData.side = side;

  /** Smoothly curls all 5 fingers (0 = relaxed natural hand, 1 = firm fist grip) */
  hand.userData.setCurl = (amount = 0, thumbCross = 0) => {
    const c = Math.max(0, Math.min(1.4, amount));
    for (let i = 0; i < fingers.length; i++) {
      const f = fingers[i];
      f.rotation.x = 0.22 + c * (0.86 + i * 0.06);
      f.rotation.z = f.userData.baseRotZ * (1 - Math.min(0.65, c * 0.45));
      if (f.userData.distPivot) {
        f.userData.distPivot.rotation.x = 0.26 + c * 0.82;
      }
    }
    thumbPivot.rotation.x = 0.26 + c * 0.54;
    thumbPivot.rotation.y = side * (thumbCross * 0.55 + c * 0.30);
    thumbPivot.rotation.z = thumbPivot.userData.baseRotZ + side * (c * 0.24);
  };
  hand.userData.setCurl(0.45, 0.2);

  return hand;
}

/**
 * Realistic Articulated Luxury Casino Humanoid Rig
 * - Proportionate sculpted head, jawline, hair, natural eyes & brows (replaces googly bowling-pin pawn)
 * - Tailored bespoke blazer/tuxedo with lapels, shirt plastron, tie, pocket square & gold buttons
 * - Articulated arms with cuffs + realistic 5-finger hands, articulated dress trousers & leather Oxfords
 * - Preserves 100% of cosmetics (hats, outfits, accessories), NPC roles, Body Shredder states, emotes & ragdoll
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
    this.blinkTimer = 1.8 + Math.random() * 3.2;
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
      outfitColor: opts.outfitColor ?? 0x1e2430,
      skinColor: opts.skinColor ?? 0xdab092,
      hatId: opts.hatId || 'none',
      accessoryId: opts.accessoryId || 'none',
      npcRole: opts.npcRole || null,
    };

    this.buildRig();
    this.applyAppearance(this.state);
  }

  buildRig() {
    this.outfitMat = MATS.registerMaterial(new THREE.MeshPhysicalMaterial({
      color: this.state.outfitColor,
      roughness: 0.78,
      metalness: 0.0,
      sheen: 0.36,
      sheenRoughness: 0.64,
    }), false);

    this.skinMat = MATS.skin(this.state.skinColor);
    this.trouserMat = MATS.suitFabric(0x161922);
    this.shoeMat = MATS.carPaint(0x141210);
    this.shirtMat = MATS.fabric(0xf4f1ea);
    this.hairMat = MATS.fabric(0x231b16);

    this.lod = new THREE.LOD();
    this.bodyPivot.add(this.lod);

    this.hiGroup = new THREE.Group();
    this.loGroup = new THREE.Group();
    this.lod.addLevel(this.hiGroup, 0);
    this.lod.addLevel(this.loGroup, 24);

    // ---------- LOD1 (Clean Distant Humanoid Silhouette) ----------
    this.loTorso = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.96, 8, 16), this.outfitMat);
    this.loTorso.position.y = 0.86;
    this.loHead = new THREE.Mesh(new THREE.SphereGeometry(0.135, 16, 12), this.skinMat);
    this.loHead.position.y = 1.62;
    this.loGroup.add(this.loTorso, this.loHead);

    // ---------- LOD0 (Full Articulated Realistic Casino Humanoid, ~1.76m tall) ----------
    this.torsoGroup = new THREE.Group();
    this.hiGroup.add(this.torsoGroup);

    // Articulated Dress Trouser Legs + Polished Leather Oxford Shoes
    const buildLeg = (sx) => {
      const hip = new THREE.Group();
      hip.position.set(sx * 0.105, 0.82, 0);
      const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.078, 0.30, 8, 18), this.trouserMat);
      thigh.position.y = -0.20;
      thigh.castShadow = true;
      const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.064, 0.30, 8, 18), this.trouserMat);
      shin.position.y = -0.54;
      shin.castShadow = true;
      const shoe = new THREE.Mesh(createRoundedBoxGeometry(0.095, 0.072, 0.23, 0.032, 4), this.shoeMat);
      shoe.position.set(0, -0.77, 0.045);
      shoe.castShadow = true;
      hip.add(thigh, shin, shoe);
      return hip;
    };
    this.leftLeg = buildLeg(-1);
    this.rightLeg = buildLeg(1);
    this.torsoGroup.add(this.leftLeg, this.rightLeg);

    // Pelvis / Belt with Brass Buckle
    const pelvis = new THREE.Mesh(createRoundedBoxGeometry(0.35, 0.14, 0.21, 0.05, 4), this.trouserMat);
    pelvis.position.set(0, 0.84, 0);
    const belt = new THREE.Mesh(createRoundedBoxGeometry(0.365, 0.045, 0.222, 0.015, 3), MATS.leather('#1d1410'));
    belt.position.set(0, 0.89, 0);
    const buckle = new THREE.Mesh(createRoundedBoxGeometry(0.06, 0.042, 0.025, 0.008, 2), MATS.gold());
    buckle.position.set(0, 0.89, 0.115);
    this.torsoGroup.add(pelvis, belt, buckle);

    // Contoured Tailored Suit Jacket Torso (tapered athletic chest & waist)
    const jacketPts = [
      [0.195, 0.00], [0.185, 0.10], [0.172, 0.22],
      [0.198, 0.38], [0.225, 0.50], [0.215, 0.58], [0.11, 0.62], [0.01, 0.63],
    ];
    this.torsoMesh = new THREE.Mesh(createHighResLathe(jacketPts, 36), this.outfitMat);
    this.torsoMesh.position.set(0, 0.84, 0);
    this.torsoMesh.scale.set(1.06, 1.0, 0.66);
    this.torsoMesh.castShadow = true;
    this.torsoMesh.receiveShadow = true;
    this.torsoGroup.add(this.torsoMesh);

    // Crisp White Dress Shirt V-Front, Structured Jacket Lapels, Silk Tie & Gold Buttons
    const shirtFront = new THREE.Mesh(createRoundedBoxGeometry(0.14, 0.28, 0.04, 0.015, 3), this.shirtMat);
    shirtFront.position.set(0, 1.30, 0.125);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.095, 0.065, 24), this.shirtMat);
    collar.position.set(0, 1.45, 0.005);

    const lapelMat = MATS.carPaint(0x141720);
    for (const sx of [-1, 1]) {
      const lapel = new THREE.Mesh(createRoundedBoxGeometry(0.062, 0.30, 0.028, 0.01, 3), lapelMat);
      lapel.position.set(sx * 0.072, 1.29, 0.138);
      lapel.rotation.z = sx * 0.24;
      this.torsoGroup.add(lapel);
    }

    // Silk tie + pocket square + subtle brass jacket buttons
    this.tieMesh = new THREE.Mesh(createRoundedBoxGeometry(0.042, 0.24, 0.022, 0.008, 3), MATS.fabric(0x7f1d1d));
    this.tieMesh.position.set(0, 1.28, 0.148);
    const tieKnot = new THREE.Mesh(new THREE.SphereGeometry(0.026, 14, 12), MATS.fabric(0x7f1d1d));
    tieKnot.position.set(0, 1.40, 0.146);
    const pocketSq = new THREE.Mesh(createRoundedBoxGeometry(0.055, 0.028, 0.015, 0.005, 2), this.shirtMat);
    pocketSq.position.set(0.115, 1.31, 0.138);
    pocketSq.rotation.z = -0.18;

    this.tuxGroup = new THREE.Group();
    const btnGeo = new THREE.SphereGeometry(0.014, 14, 10);
    const btnMat = MATS.gold();
    for (const [bx, by] of [[-0.048, 1.12], [0.048, 1.12], [-0.048, 1.00], [0.048, 1.00]]) {
      const btn = new THREE.Mesh(btnGeo, btnMat);
      btn.position.set(bx, by, 0.138);
      this.tuxGroup.add(btn);
    }
    this.torsoGroup.add(shirtFront, collar, this.tieMesh, tieKnot, pocketSq, this.tuxGroup);

    // Sculpted Articulated Arms blended smoothly into tailored jacket shoulders (no protruding spheres)
    const buildArm = (sx) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(sx * 0.208, 1.38, 0.0);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.056, 20, 16), this.outfitMat);
      cap.scale.set(0.95, 1.05, 0.90);
      const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.050, 0.21, 8, 16), this.outfitMat);
      upper.position.set(sx * 0.015, -0.14, 0.01);
      upper.rotation.z = sx * 0.05;
      upper.castShadow = true;

      const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.20, 8, 16), this.outfitMat);
      forearm.position.set(sx * 0.025, -0.35, 0.06);
      forearm.rotation.x = -0.24;
      forearm.castShadow = true;

      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.039, 0.041, 0.034, 18), this.shirtMat);
      cuff.position.set(sx * 0.028, -0.47, 0.095);
      cuff.rotation.x = -0.24;

      const handMesh = createMuppetHand(this.state.outfitColor, sx, 0.68, {
        withCuff: false,
        skinColor: this.state.skinColor,
      });
      handMesh.position.set(sx * 0.030, -0.535, 0.118);
      handMesh.rotation.set(Math.PI * 0.92, sx * 0.25, 0);
      shoulder.add(cap, upper, forearm, cuff, handMesh);
      shoulder.userData.handMesh = handMesh;
      return shoulder;
    };
    this.leftArm = buildArm(-1);
    this.rightArm = buildArm(1);
    this.leftHandMesh = this.leftArm.userData.handMesh;
    this.rightHandMesh = this.rightArm.userData.handMesh;
    this.torsoGroup.add(this.leftArm, this.rightArm);

    // Sculpted Neck & Proportionate Realistic Head
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.068, 0.11, 20), this.skinMat);
    neck.position.set(0, 1.49, 0.005);
    this.torsoGroup.add(neck);

    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 1.63, 0.01);
    this.headGroup.scale.setScalar(1.14);
    this.hiGroup.add(this.headGroup);

    // Cranium + tapered sculpted jaw + subtle ears
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.132, 32, 24), this.skinMat);
    skull.scale.set(0.92, 1.08, 0.98);
    skull.castShadow = true;
    const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.096, 24, 18), this.skinMat);
    jaw.scale.set(0.86, 0.88, 0.92);
    jaw.position.set(0, -0.062, 0.018);
    this.headGroup.add(skull, jaw);

    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.028, 14, 12), this.skinMat);
      ear.scale.set(0.45, 1.15, 0.72);
      ear.position.set(sx * 0.122, -0.005, -0.005);
      this.headGroup.add(ear);
    }

    // Groomed Swept-Back Hair Cap
    const hairCrown = new THREE.Mesh(
      new THREE.SphereGeometry(0.136, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.58),
      this.hairMat
    );
    hairCrown.scale.set(0.95, 1.06, 1.02);
    hairCrown.position.set(0, 0.012, -0.010);
    hairCrown.rotation.x = -0.18;
    const hairWave = new THREE.Mesh(createRoundedBoxGeometry(0.18, 0.055, 0.14, 0.024, 4), this.hairMat);
    hairWave.position.set(0, 0.118, 0.032);
    hairWave.rotation.x = -0.14;
    this.hairGroup = new THREE.Group();
    this.hairGroup.add(hairCrown, hairWave);
    this.headGroup.add(this.hairGroup);

    // Natural Proportionate Recessed Eyes (no giant googly ping-pong balls!)
    const scleraMat = MATS.ceramic(0xf8f6f0);
    const irisMat = MATS.glossyPlastic(0x2e2118);
    const pupilMat = MATS.carPaint(0x090a0d);
    const buildEye = (sx) => {
      const eye = new THREE.Group();
      eye.position.set(sx * 0.044, 0.012, 0.114);
      eye.rotation.y = sx * 0.14;
      const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.020, 18, 14), scleraMat);
      sclera.scale.set(1.18, 0.72, 0.52);
      const iris = new THREE.Mesh(new THREE.SphereGeometry(0.011, 16, 12), irisMat);
      iris.scale.set(1.0, 1.0, 0.45);
      iris.position.set(0, 0, 0.008);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.006, 12, 10), pupilMat);
      pupil.position.set(0, 0, 0.012);
      eye.add(sclera, iris, pupil);
      return eye;
    };
    this.leftEye = buildEye(-1);
    this.rightEye = buildEye(1);
    this.headGroup.add(this.leftEye, this.rightEye);

    // Natural Sculpted Brows
    const browGeo = createRoundedBoxGeometry(0.048, 0.012, 0.014, 0.005, 3);
    this.leftBrow = new THREE.Mesh(browGeo, this.hairMat);
    this.leftBrow.position.set(-0.045, 0.040, 0.122);
    this.leftBrow.rotation.z = -0.06;
    this.rightBrow = new THREE.Mesh(browGeo, this.hairMat);
    this.rightBrow.position.set(0.045, 0.040, 0.122);
    this.rightBrow.rotation.z = 0.06;
    this.headGroup.add(this.leftBrow, this.rightBrow);

    // Sculpted Nose Bridge
    const nose = new THREE.Mesh(createRoundedBoxGeometry(0.024, 0.048, 0.030, 0.010, 3), this.skinMat);
    nose.position.set(0, -0.016, 0.128);
    nose.rotation.x = -0.18;
    this.headGroup.add(nose);

    // Natural Reactive Mouth
    this.mouthMesh = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.0075, 0.036, 8, 14),
      MATS.registerMaterial(new THREE.MeshStandardMaterial({ color: 0x8f4e45, roughness: 0.62 }), false)
    );
    this.mouthMesh.rotation.z = Math.PI / 2;
    this.mouthMesh.position.set(0, -0.068, 0.118);
    this.headGroup.add(this.mouthMesh);

    // Missing Eye Patch (Body Shredder)
    this.eyePatch = new THREE.Group();
    const patchDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.012, 24), MATS.leather('#09090b'));
    patchDisc.rotation.x = Math.PI / 2;
    patchDisc.position.set(-0.044, 0.012, 0.128);
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.132, 0.006, 10, 32), MATS.leather('#18181b'));
    strap.rotation.x = Math.PI / 2 - 0.14;
    strap.position.y = 0.012;
    this.eyePatch.add(patchDisc, strap);
    this.eyePatch.visible = false;
    this.headGroup.add(this.eyePatch);

    // Missing Mouth Stitched Tape (Body Shredder)
    this.mouthMissing = new THREE.Group();
    const tapeMat = MATS.painted(0xe2e8f0);
    const bar1 = new THREE.Mesh(createRoundedBoxGeometry(0.075, 0.016, 0.010, 0.004, 3), tapeMat);
    bar1.rotation.z = 0.35;
    const bar2 = new THREE.Mesh(createRoundedBoxGeometry(0.075, 0.016, 0.010, 0.004, 3), tapeMat);
    bar2.rotation.z = -0.35;
    this.mouthMissing.add(bar1, bar2);
    this.mouthMissing.position.set(0, -0.068, 0.125);
    this.mouthMissing.visible = false;
    this.headGroup.add(this.mouthMissing);

    // Cosmetic + NPC Mounts (scaled to realistic head proportions)
    this.hatMount = new THREE.Group();
    this.hatMount.position.set(0, 0.122, 0);
    this.headGroup.add(this.hatMount);

    this.accessoryMount = new THREE.Group();
    this.headGroup.add(this.accessoryMount);

    this.npcPropMount = new THREE.Group();
    this.headGroup.add(this.npcPropMount);
  }

  applyAppearance(next = {}) {
    Object.assign(this.state, next);
    if (next.bodyParts) this.state.bodyParts = { ...this.state.bodyParts, ...next.bodyParts };

    const rawHex = this.state.outfitColor ?? 0x1e2430;
    const isTux = rawHex === 0x312e81 || this.state.npcRole === 'dealer' || this.state.npcRole === 'guard' || this.state.npcRole === 'sketchy_guy';
    const jacketHex = isTux
      ? (this.state.npcRole === 'sketchy_guy' ? 0x1f1d28 : 0x151822)
      : rawHex;

    this.outfitMat.color.setHex(jacketHex);
    if (this.leftHandMesh?.userData?.handMat) this.leftHandMesh.userData.handMat.color.setHex(jacketHex);
    if (this.rightHandMesh?.userData?.handMat) this.rightHandMesh.userData.handMat.color.setHex(jacketHex);
    if (this.tuxGroup) this.tuxGroup.visible = true;

    const bp = this.state.bodyParts;
    this.leftEye.visible = bp.eye;
    this.eyePatch.visible = !bp.eye;
    this.mouthMesh.visible = bp.mouth;
    this.mouthMissing.visible = !bp.mouth;
    this.torsoGroup.visible = bp.body;
    this.loTorso.visible = bp.body;
    this.headGroup.position.y = bp.body ? 1.62 : 0.18;
    this.loHead.position.y = bp.body ? 1.62 : 0.18;

    // Rebuild Hats (fitted cleanly to realistic head)
    while (this.hatMount.children.length) this.hatMount.remove(this.hatMount.children[0]);
    const hatId = this.state.hatId;
    if (hatId === 'cap_red') {
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.142, 28, 18, 0, Math.PI * 2, 0, Math.PI / 2), MATS.fabric(0x991b1b));
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.016, 28), MATS.fabric(0x7f1d1d));
      brim.position.set(0, 0.006, 0.068);
      this.hatMount.add(dome, brim);
    } else if (hatId === 'top_hat') {
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.016, 32), MATS.fabric(0x0f1218));
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.122, 0.21, 32), MATS.fabric(0x161a24));
      cyl.position.y = 0.11;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.128, 0.128, 0.032, 32), MATS.gold());
      band.position.y = 0.035;
      this.hatMount.add(brim, cyl, band);
    } else if (hatId === 'shark_fin') {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.142, 28, 18, 0, Math.PI * 2, 0, Math.PI / 2), MATS.fabric(0x1e3a5f));
      const fin = new THREE.Mesh(createRoundedBoxGeometry(0.026, 0.16, 0.12, 0.01, 4), MATS.satinMetal(0x475569));
      fin.position.set(0, 0.14, -0.01);
      fin.rotation.x = -0.32;
      this.hatMount.add(cap, fin);
    } else if (hatId === 'crown') {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.126, 0.09, 32, 1, true), MATS.gold());
      band.position.y = 0.045;
      this.hatMount.add(band);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.075, 16), MATS.gold());
        spike.position.set(Math.cos(a) * 0.12, 0.11, Math.sin(a) * 0.12);
        this.hatMount.add(spike);
      }
    }

    // Rebuild Accessories (sleek Aviators / Gold Chain)
    while (this.accessoryMount.children.length) this.accessoryMount.remove(this.accessoryMount.children[0]);
    const acc = this.state.accessoryId;
    if (acc === 'shades' || acc === 'party_glasses') {
      const lensMat = acc === 'party_glasses' ? MATS.neon(0xec4899, 1.35) : MATS.smokedGlass();
      const bridge = new THREE.Mesh(createRoundedBoxGeometry(0.036, 0.008, 0.012, 0.003, 2), MATS.gold());
      bridge.position.set(0, 0.016, 0.136);
      this.accessoryMount.add(bridge);
      for (const sx of [-1, 1]) {
        const lens = new THREE.Mesh(createRoundedBoxGeometry(0.068, 0.040, 0.012, 0.012, 3), lensMat);
        lens.position.set(sx * 0.048, 0.012, 0.134);
        this.accessoryMount.add(lens);
      }
    } else if (acc === 'gold_chain') {
      const chain = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.012, 14, 36), MATS.gold());
      chain.rotation.x = Math.PI / 2 + 0.42;
      chain.position.set(0, -0.145, 0.045);
      this.accessoryMount.add(chain);
    }

    // NPC Role Props (classic croupier visor, noir fedora & shades, boutique goatee)
    while (this.npcPropMount.children.length) this.npcPropMount.remove(this.npcPropMount.children[0]);
    if (this.state.npcRole === 'goatee_vendor') {
      const goatee = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.065, 18), this.hairMat);
      goatee.rotation.x = Math.PI;
      goatee.position.set(0, -0.108, 0.105);
      const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.155, 0.014, 32, 1, false, -0.9, 1.8), MATS.glossyPlastic(0x14532d));
      visor.position.set(0, 0.095, 0.035);
      this.npcPropMount.add(goatee, visor);
    } else if (this.state.npcRole === 'sketchy_guy') {
      const fedoraBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.014, 32), MATS.fabric(0x11131a));
      fedoraBrim.position.y = 0.115;
      const fedoraTop = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.135, 0.11, 32), MATS.fabric(0x1a1d28));
      fedoraTop.position.y = 0.168;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.134, 0.134, 0.022, 32), MATS.fabric(0x7f1d1d));
      band.position.y = 0.130;
      const lensMat = MATS.smokedGlass();
      for (const sx of [-1, 1]) {
        const lens = new THREE.Mesh(createRoundedBoxGeometry(0.064, 0.036, 0.012, 0.010, 3), lensMat);
        lens.position.set(sx * 0.046, 0.012, 0.134);
        this.npcPropMount.add(lens);
      }
      this.npcPropMount.add(fedoraBrim, fedoraTop, band);
    } else if (this.state.npcRole === 'dealer') {
      const visorBand = new THREE.Mesh(new THREE.TorusGeometry(0.130, 0.010, 10, 28), MATS.leather('#111318'));
      visorBand.rotation.x = Math.PI / 2;
      visorBand.position.set(0, 0.072, 0.0);
      const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.142, 0.155, 0.010, 32, 1, false, -0.95, 1.9), MATS.glossyPlastic(0x14532d));
      visor.position.set(0, 0.068, 0.022);
      visor.rotation.x = 0.22;
      this.npcPropMount.add(visorBand, visor);
    } else if (this.state.npcRole === 'guard') {
      const lensMat = MATS.smokedGlass();
      for (const sx of [-1, 1]) {
        const lens = new THREE.Mesh(createRoundedBoxGeometry(0.068, 0.038, 0.012, 0.010, 3), lensMat);
        lens.position.set(sx * 0.048, 0.012, 0.134);
        this.npcPropMount.add(lens);
      }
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

  update(dt, moveSpeed = 0, airborne = false, stepDist = null) {
    this.animTime += dt;

    // Ragdoll tumble state
    if (this.ragdollTimer > 0) {
      this.ragdollTimer -= dt;
      this.bodyPivot.rotation.x = THREE.MathUtils.lerp(this.bodyPivot.rotation.x, Math.PI * 0.48, Math.min(1, dt * 8));
      this.bodyPivot.position.y = Math.max(0.24, this.bodyPivot.position.y + this.ragdollVel.y * dt);
      this.ragdollVel.y -= 16 * dt;
      this.leftArm.rotation.x = -1.6;
      this.rightArm.rotation.x = -1.6;
      return;
    } else {
      this.bodyPivot.rotation.x *= Math.pow(0.82, dt * 60);
      this.bodyPivot.position.y *= Math.pow(0.82, dt * 60);
    }

    // Natural eye blink
    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) {
      this.blinkProgress += dt * 12;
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

    // Subtle talking jaw/mouth animation
    if (this.mouthMesh.visible) {
      const talk = this.talkLevel > 0.05 ? Math.abs(Math.sin(this.animTime * 16)) * this.talkLevel : 0;
      this.mouthMesh.scale.set(1.0 + talk * 0.35, 1.0 + talk * 1.1, 1.0);
    }

    const moving = moveSpeed > 0.25 && !airborne;
    this.moveBlend = THREE.MathUtils.lerp(this.moveBlend, moving ? Math.min(1, moveSpeed / 5.5) : 0, Math.min(1, dt * 10));
    if (moving) {
      this.walkPhase += (stepDist != null && stepDist > 0) ? stepDist * 2.4 : dt * Math.min(14, moveSpeed * 1.9);
    }

    const stride = Math.sin(this.walkPhase) * this.moveBlend;
    const bounce = Math.abs(Math.cos(this.walkPhase)) * 0.035 * this.moveBlend;

    // Articulated leg stride + counter-swinging arms
    this.leftLeg.rotation.x = stride * 0.55;
    this.rightLeg.rotation.x = -stride * 0.55;

    const idleBreath = Math.sin(this.animTime * 2.1) * 0.008;
    this.torsoGroup.position.y = bounce + idleBreath;
    this.headGroup.position.y = (this.state.bodyParts.body ? 1.62 : 0.18) + bounce + idleBreath;
    this.headGroup.rotation.y = Math.sin(this.animTime * 0.65) * 0.08 * (1 - this.moveBlend * 0.7);

    if (this.emoteTimer > 0) {
      this.emoteTimer -= dt;
      this.rightArm.rotation.x = -2.25;
      this.rightArm.rotation.z = -0.35 + Math.sin(this.animTime * 12) * 0.28;
      this.leftArm.rotation.x = -0.25;
      if (this.emoteTimer <= 0) this.talkLevel = 0;
    } else {
      this.leftArm.rotation.x = -stride * 0.42 + Math.sin(this.animTime * 1.8) * 0.03;
      this.rightArm.rotation.x = stride * 0.42 - Math.sin(this.animTime * 1.8) * 0.03;
      this.leftArm.rotation.z = 0.06;
      this.rightArm.rotation.z = -0.06;
    }
  }
}

/**
 * Shared Realistic Tuxedo Croupier / Table Dealer Builder for Roulette, Blackjack & Baccarat.
 * Replaces legacy cylinder/sphere mannequin dealers with our articulated humanoid rig.
 */
export function createRealisticTableDealer({ visor = true, bowtieHex = 0x7f1d1d, withRake = false } = {}) {
  const char = new StylizedCharacter({
    npcRole: visor ? 'dealer' : null,
    outfitColor: 0x141720,
    skinColor: 0xdcb092,
  });

  // Replace necktie with crisp silk bow tie
  if (char.tieMesh) char.tieMesh.visible = false;
  const bowMat = MATS.fabric(bowtieHex);
  const bow = new THREE.Group();
  bow.position.set(0, 1.41, 0.145);
  const bL = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.048, 12), bowMat);
  bL.rotation.z = -Math.PI / 2;
  bL.position.x = -0.024;
  const bR = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.048, 12), bowMat);
  bR.rotation.z = Math.PI / 2;
  bR.position.x = 0.024;
  const bMid = new THREE.Mesh(new THREE.SphereGeometry(0.014, 12, 10), bowMat);
  bow.add(bL, bR, bMid);
  char.torsoGroup.add(bow);

  // Relaxed confident croupier stance with hands poised cleanly ABOVE table felt & chip tray
  char.leftArm.rotation.set(-0.84, 0.16, 0.14);
  char.rightArm.rotation.set(-0.84, -0.16, -0.14);
  char.headGroup.rotation.x = 0.06;

  let rakeGroup = null;
  if (withRake) {
    rakeGroup = new THREE.Group();
    rakeGroup.position.set(0.048, -0.56, 0.12);
    const rakeStick = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.010, 0.95, 20), MATS.lacqueredWood('walnut'));
    rakeStick.rotation.x = Math.PI / 2;
    rakeStick.position.z = 0.46;
    const rakeHead = new THREE.Mesh(createRoundedBoxGeometry(0.20, 0.032, 0.018, 0.006, 3), MATS.gold());
    rakeHead.position.z = 0.94;
    rakeGroup.add(rakeStick, rakeHead);
    rakeGroup.visible = false;
    char.rightArm.add(rakeGroup);
  }

  return {
    root: char.root,
    head: char.headGroup,
    rightArmPivot: char.leftArm,
    leftArmPivot: char.rightArm,
    dealArmPivot: char.rightArm,
    dealArm: char.rightArm,
    rakeGroup,
  };
}
