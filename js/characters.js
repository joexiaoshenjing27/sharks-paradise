import * as THREE from 'three';
import { CONFIG } from './config.js';
import { MATS, createRoundedBoxGeometry } from './materials.js';

/**
 * Shared Low-Poly Faceted 4-Digit Muppet / Plush Hand Builder
 * Used by both Third-Person Avatars (detached floating hands) and First-Person Viewmodel.
 * Matches the chunky 3-finger + thumb plush paw silhouette with matte flat shading.
 */
export function createMuppetHand(colorHex = 0xd96cb8, side = 1, scale = 1.0) {
  const hand = new THREE.Group();
  const mat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.78,
    metalness: 0.02,
    flatShading: false,
  }), false);

  // Smooth high-segment plush palm cushion
  const palm = new THREE.Mesh(new THREE.SphereGeometry(0.096 * scale, 28, 22), mat);
  palm.scale.set(1.12, 0.94, 0.56);
  palm.castShadow = true;
  hand.add(palm);

  // Smooth rounded wrist transition
  const wrist = new THREE.Mesh(new THREE.CapsuleGeometry(0.056 * scale, 0.065 * scale, 10, 20), mat);
  wrist.position.set(0, -0.092 * scale, 0.004 * scale);
  wrist.scale.set(1.08, 1.0, 0.72);
  hand.add(wrist);

  // 3 plump, seamless rounded fingers (CapsuleGeometry with 12 cap segments & 24 radial segments)
  // Pivoted at the knuckle base so fingers can curl smoothly around held items!
  const fingerSpecs = [
    { x: side * 0.078, y: 0.058, rotZ: -side * 0.36, len: 0.068, rad: 0.031 },
    { x: side * 0.008, y: 0.078, rotZ: -side * 0.06, len: 0.082, rad: 0.033 },
    { x: -side * 0.062, y: 0.064, rotZ: side * 0.24, len: 0.072, rad: 0.031 },
  ];

  const fingers = [];
  for (const f of fingerSpecs) {
    const pivot = new THREE.Group();
    pivot.position.set(f.x * scale, f.y * scale, 0.006 * scale);
    pivot.rotation.z = f.rotZ;
    pivot.userData.baseRotZ = f.rotZ;

    const mesh = new THREE.Mesh(
      new THREE.CapsuleGeometry(f.rad * scale, f.len * scale, 12, 24),
      mat
    );
    mesh.position.y = (f.len * 0.5 + f.rad * 0.35) * scale;
    mesh.castShadow = true;
    pivot.add(mesh);
    hand.add(pivot);
    fingers.push(pivot);
  }

  // Smooth rounded inner thumb pivoted at thumb base
  const thumbPivot = new THREE.Group();
  thumbPivot.position.set(-side * 0.092 * scale, -0.004 * scale, 0.018 * scale);
  thumbPivot.rotation.z = side * 0.78;
  thumbPivot.rotation.x = 0.22;
  thumbPivot.userData.baseRotZ = side * 0.78;

  const thumbMesh = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.030 * scale, 0.056 * scale, 12, 24),
    mat
  );
  thumbMesh.position.y = 0.042 * scale;
  thumbMesh.castShadow = true;
  thumbPivot.add(thumbMesh);
  hand.add(thumbPivot);

  hand.userData.handMat = mat;
  hand.userData.fingers = fingers;
  hand.userData.thumb = thumbPivot;
  hand.userData.side = side;

  /** Smoothly curls fingers (0 = open relaxed hand, 1 = tight grip fist) */
  hand.userData.setCurl = (amount = 0, thumbCross = 0) => {
    const c = Math.max(0, Math.min(1.4, amount));
    for (let i = 0; i < fingers.length; i++) {
      const f = fingers[i];
      f.rotation.x = 0.14 + c * (0.95 + i * 0.06);
      f.rotation.z = f.userData.baseRotZ * (1 - Math.min(0.65, c * 0.45));
    }
    thumbPivot.rotation.x = 0.22 + c * 0.65;
    thumbPivot.rotation.y = -side * (thumbCross * 0.65 + c * 0.35);
    thumbPivot.rotation.z = thumbPivot.userData.baseRotZ - side * (c * 0.28);
  };
  hand.userData.setCurl(0.12, 0);

  return hand;
}

/**
 * Stylized Muppet / Pawn Character Rig
 * - Faceted low-poly tapered pill-cone torso + oversized round head
 * - Large expressive oval white eyes, bold dark eyebrows, cute coral oval nose
 * - Detached floating 4-digit plush hands that wave, bob, and hold items
 * - Optional tuxedo vest with gold buttons (for Midnight Tux / Dealers / Guards)
 * - Supports all hats, accessories, missing body parts (eye, mouth, body), emotes, and ragdoll tumble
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
      outfitColor: opts.outfitColor ?? 0xd96cb8,
      skinColor: opts.skinColor ?? opts.outfitColor ?? 0xd96cb8,
      hatId: opts.hatId || 'none',
      accessoryId: opts.accessoryId || 'none',
      npcRole: opts.npcRole || null,
    };

    this.buildRig();
    this.applyAppearance(this.state);
  }

  buildRig() {
    // Primary matte faceted plush material (shared across pawn body, head, and hands)
    this.outfitMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
      color: this.state.outfitColor,
      roughness: 0.88,
      metalness: 0.0,
      flatShading: false,
    }), false);

    // LOD wrapper inside bodyPivot
    this.lod = new THREE.LOD();
    this.bodyPivot.add(this.lod);

    this.hiGroup = new THREE.Group();
    this.loGroup = new THREE.Group();
    this.lod.addLevel(this.hiGroup, 0);
    this.lod.addLevel(this.loGroup, 22);

    // ---------- LOD1 (Simplified Distant Silhouette) ----------
    this.loTorso = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 1.05, 8), this.outfitMat);
    this.loTorso.position.y = 0.58;
    this.loHead = new THREE.Mesh(new THREE.IcosahedronGeometry(0.35, 1), this.outfitMat);
    this.loHead.position.y = 1.38;
    this.loGroup.add(this.loTorso, this.loHead);

    // ---------- LOD0 (Full Muppet / Pawn Rig) ----------
    this.torsoGroup = new THREE.Group();
    this.hiGroup.add(this.torsoGroup);

    // Tapered low-poly pill-cone pawn body (wider rounded base, smooth taper to neck)
    const pawnPts = [
      new THREE.Vector2(0.01, 0.06),
      new THREE.Vector2(0.24, 0.08),
      new THREE.Vector2(0.34, 0.18),
      new THREE.Vector2(0.36, 0.36),
      new THREE.Vector2(0.33, 0.62),
      new THREE.Vector2(0.28, 0.88),
      new THREE.Vector2(0.22, 1.08),
      new THREE.Vector2(0.16, 1.18),
      new THREE.Vector2(0.01, 1.20),
    ];
    this.torsoMesh = new THREE.Mesh(new THREE.LatheGeometry(pawnPts, 28), this.outfitMat);
    this.torsoMesh.castShadow = true;
    this.torsoMesh.receiveShadow = true;
    this.torsoGroup.add(this.torsoMesh);

    // Optional Tuxedo Vest + 4 Yellow Buttons + Tie (matches tuxedo character in reference)
    this.tuxGroup = new THREE.Group();
    const tuxMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
      color: 0x1e1b18, roughness: 0.84, metalness: 0.05, flatShading: true,
    }), false);
    const tuxPts = [
      new THREE.Vector2(0.355, 0.22),
      new THREE.Vector2(0.375, 0.38),
      new THREE.Vector2(0.345, 0.64),
      new THREE.Vector2(0.295, 0.90),
      new THREE.Vector2(0.235, 1.08),
    ];
    const tuxVest = new THREE.Mesh(new THREE.LatheGeometry(tuxPts, 28), tuxMat);
    tuxVest.castShadow = true;
    this.tuxGroup.add(tuxVest);

    const btnMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
      color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.25, roughness: 0.35,
    }), false);
    const btnGeo = new THREE.SphereGeometry(0.024, 8, 6);
    for (const [bx, by, bz] of [[-0.085, 0.72, 0.31], [0.085, 0.72, 0.31], [-0.095, 0.54, 0.345], [0.095, 0.54, 0.345]]) {
      const btn = new THREE.Mesh(btnGeo, btnMat);
      btn.position.set(bx, by, bz);
      this.tuxGroup.add(btn);
    }
    const tie = new THREE.Mesh(createRoundedBoxGeometry(0.075, 0.28, 0.04, 0.01, 2), tuxMat);
    tie.position.set(0, 0.94, 0.27);
    this.tuxGroup.add(tie);
    this.tuxGroup.visible = false;
    this.torsoGroup.add(this.tuxGroup);

    // Detached Floating 4-Digit Plush Hands (left & right)
    this.leftArm = new THREE.Group();
    this.leftArm.position.set(-0.48, 0.82, 0.14);
    this.leftHandMesh = createMuppetHand(this.state.outfitColor, -1, 1.18);
    this.leftHandMesh.rotation.set(0.18, 0.35, 0.18);
    this.leftArm.add(this.leftHandMesh);

    this.rightArm = new THREE.Group();
    this.rightArm.position.set(0.48, 0.82, 0.14);
    this.rightHandMesh = createMuppetHand(this.state.outfitColor, 1, 1.18);
    this.rightHandMesh.rotation.set(0.18, -0.35, -0.18);
    this.rightArm.add(this.rightHandMesh);

    this.torsoGroup.add(this.leftArm, this.rightArm);

    // Big Faceted Round/Oval Muppet Head
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 1.40, 0);
    this.hiGroup.add(this.headGroup);

    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.355, 28, 22), this.outfitMat);
    skull.scale.set(1.02, 0.98, 0.96);
    skull.castShadow = true;
    skull.receiveShadow = true;
    this.headGroup.add(skull);

    // Oversized White Oval Googly Eyes + Large Dark Pupils
    const scleraMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
      color: 0xffffff, roughness: 0.35, metalness: 0.0, flatShading: true,
    }), false);
    const pupilMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
      color: 0x111115, roughness: 0.25, metalness: 0.0,
    }), false);

    const buildEye = (sx) => {
      const eye = new THREE.Group();
      eye.position.set(sx * 0.125, 0.04, 0.315);
      eye.rotation.y = sx * 0.16;

      const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.132, 24, 18), scleraMat);
      sclera.scale.set(0.92, 1.12, 0.36);

      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.068, 20, 16), pupilMat);
      pupil.scale.set(0.92, 1.06, 0.36);
      pupil.position.set(-sx * 0.012, -0.005, 0.036);

      eye.add(sclera, pupil);
      return eye;
    };

    this.leftEye = buildEye(-1);
    this.rightEye = buildEye(1);
    this.headGroup.add(this.leftEye, this.rightEye);

    // Bold Thick Dark Eyebrows
    const browMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
      color: 0x1c1917, roughness: 0.82, metalness: 0.0, flatShading: true,
    }), false);
    const browGeo = createRoundedBoxGeometry(0.20, 0.068, 0.058, 0.018, 2);
    this.leftBrow = new THREE.Mesh(browGeo, browMat);
    this.leftBrow.position.set(-0.135, 0.215, 0.31);
    this.leftBrow.rotation.set(-0.08, -0.14, -0.14);
    this.rightBrow = new THREE.Mesh(browGeo, browMat);
    this.rightBrow.position.set(0.135, 0.215, 0.31);
    this.rightBrow.rotation.set(-0.08, 0.14, 0.14);
    this.headGroup.add(this.leftBrow, this.rightBrow);

    // Cute Coral-Pink Rounded Oval Nose
    const noseMat = MATS.registerMaterial(new THREE.MeshStandardMaterial({
      color: 0xf87171, roughness: 0.78, metalness: 0.0, flatShading: true,
    }), false);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.062, 20, 16), noseMat);
    nose.scale.set(1.22, 0.82, 1.12);
    nose.position.set(0, -0.065, 0.355);
    this.headGroup.add(nose);

    // Subtle Reactive Mouth (expands when talking / emoting)
    this.mouthMesh = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.024, 0.075, 4, 10),
      MATS.registerMaterial(new THREE.MeshStandardMaterial({ color: 0x450a0a, roughness: 0.65 }), false)
    );
    this.mouthMesh.rotation.z = Math.PI / 2;
    this.mouthMesh.position.set(0, -0.165, 0.315);
    this.mouthMesh.scale.set(0.7, 0.6, 0.6);
    this.headGroup.add(this.mouthMesh);

    // Missing Eye Patch
    this.eyePatch = new THREE.Group();
    const patchDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.028, 16), MATS.leather('#09090b'));
    patchDisc.rotation.x = Math.PI / 2;
    patchDisc.position.set(-0.125, 0.04, 0.345);
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.362, 0.016, 8, 28), MATS.leather('#18181b'));
    strap.rotation.x = Math.PI / 2 - 0.16;
    strap.position.y = 0.04;
    this.eyePatch.add(patchDisc, strap);
    this.eyePatch.visible = false;
    this.headGroup.add(this.eyePatch);

    // Missing Mouth Stitched Tape
    this.mouthMissing = new THREE.Group();
    const tapeMat = MATS.painted(0xe2e8f0);
    const bar1 = new THREE.Mesh(createRoundedBoxGeometry(0.18, 0.036, 0.022, 0.006, 2), tapeMat);
    bar1.rotation.z = 0.45;
    const bar2 = new THREE.Mesh(createRoundedBoxGeometry(0.18, 0.036, 0.022, 0.006, 2), tapeMat);
    bar2.rotation.z = -0.45;
    this.mouthMissing.add(bar1, bar2);
    this.mouthMissing.position.set(0, -0.165, 0.335);
    this.mouthMissing.visible = false;
    this.headGroup.add(this.mouthMissing);

    // Cosmetic + NPC Mounts
    this.hatMount = new THREE.Group();
    this.hatMount.position.set(0, 0.32, 0);
    this.headGroup.add(this.hatMount);

    this.accessoryMount = new THREE.Group();
    this.headGroup.add(this.accessoryMount);

    this.npcPropMount = new THREE.Group();
    this.headGroup.add(this.npcPropMount);
  }

  applyAppearance(next = {}) {
    Object.assign(this.state, next);
    if (next.bodyParts) this.state.bodyParts = { ...this.state.bodyParts, ...next.bodyParts };

    // Sync body, head, and floating hands to the chosen color
    const bodyHex = this.state.outfitColor ?? 0xd96cb8;
    const isTux = bodyHex === 0x312e81 || this.state.npcRole === 'dealer' || this.state.npcRole === 'guard' || this.state.npcRole === 'sketchy_guy';
    // For tuxedo role/outfit, use mint-sage plush head/hands just like the reference tuxedo character!
    const plushHex = isTux ? (this.state.npcRole === 'sketchy_guy' ? 0x6b21a8 : 0xb8d4ba) : bodyHex;

    this.outfitMat.color.setHex(plushHex);
    if (this.leftHandMesh?.userData?.handMat) this.leftHandMesh.userData.handMat.color.setHex(plushHex);
    if (this.rightHandMesh?.userData?.handMat) this.rightHandMesh.userData.handMat.color.setHex(plushHex);
    if (this.tuxGroup) this.tuxGroup.visible = isTux;

    const bp = this.state.bodyParts;
    this.leftEye.visible = bp.eye;
    this.eyePatch.visible = !bp.eye;
    this.mouthMesh.visible = bp.mouth;
    this.mouthMissing.visible = !bp.mouth;
    this.torsoGroup.visible = bp.body;
    this.loTorso.visible = bp.body;
    this.headGroup.position.y = bp.body ? 1.40 : 0.36;
    this.loHead.position.y = bp.body ? 1.38 : 0.36;

    // Rebuild Hats
    while (this.hatMount.children.length) this.hatMount.remove(this.hatMount.children[0]);
    const hatId = this.state.hatId;
    if (hatId === 'cap_red') {
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.36, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), MATS.fabric(0xdc2626));
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.036, 18), MATS.fabric(0x991b1b));
      brim.position.set(0, 0.01, 0.16);
      this.hatMount.add(dome, brim);
    } else if (hatId === 'top_hat') {
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.04, 20), MATS.fabric(0x0f172a));
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.25, 0.44, 18), MATS.fabric(0x1e293b));
      cyl.position.y = 0.22;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.285, 0.285, 0.07, 18), MATS.gold());
      band.position.y = 0.08;
      this.hatMount.add(brim, cyl, band);
    } else if (hatId === 'shark_fin') {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.36, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), MATS.fabric(0x0284c7));
      const fin = new THREE.Mesh(createRoundedBoxGeometry(0.06, 0.36, 0.26, 0.02, 2), MATS.fabric(0x38bdf8));
      fin.position.set(0, 0.33, -0.02);
      fin.rotation.x = -0.32;
      this.hatMount.add(cap, fin);
    } else if (hatId === 'crown') {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.28, 0.22, 16, 1, true), MATS.gold());
      band.position.y = 0.1;
      this.hatMount.add(band);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.17, 10), MATS.gold());
        spike.position.set(Math.cos(a) * 0.26, 0.25, Math.sin(a) * 0.26);
        this.hatMount.add(spike);
      }
    }

    // Rebuild Accessories
    while (this.accessoryMount.children.length) this.accessoryMount.remove(this.accessoryMount.children[0]);
    const acc = this.state.accessoryId;
    if (acc === 'shades' || acc === 'party_glasses') {
      const glassMat = acc === 'party_glasses' ? MATS.neon(0xec4899, 1.45) : MATS.chrome();
      const visor = new THREE.Mesh(createRoundedBoxGeometry(0.50, 0.14, 0.09, 0.024, 2), glassMat);
      visor.position.set(0, 0.05, 0.34);
      this.accessoryMount.add(visor);
    } else if (acc === 'gold_chain') {
      const chain = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.028, 10, 24), MATS.gold());
      chain.rotation.x = Math.PI / 2 + 0.35;
      chain.position.set(0, -0.30, 0.08);
      this.accessoryMount.add(chain);
    }

    // NPC Role Props
    while (this.npcPropMount.children.length) this.npcPropMount.remove(this.npcPropMount.children[0]);
    if (this.state.npcRole === 'goatee_vendor') {
      const goatee = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.18, 12), MATS.fabric(0x451a03));
      goatee.rotation.x = Math.PI;
      goatee.position.set(0, -0.26, 0.28);
      const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.39, 0.036, 20, 1, false, -0.9, 1.8), MATS.painted(0x16a34a));
      visor.position.set(0, 0.26, 0.08);
      this.npcPropMount.add(goatee, visor);
    } else if (this.state.npcRole === 'sketchy_guy') {
      const fedoraBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.036, 20), MATS.fabric(0x0f172a));
      fedoraBrim.position.y = 0.30;
      const fedoraTop = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.30, 0.24, 18), MATS.fabric(0x1e293b));
      fedoraTop.position.y = 0.42;
      const shades = new THREE.Mesh(createRoundedBoxGeometry(0.48, 0.13, 0.08, 0.022, 2), MATS.neon(0x22c55e, 1.35));
      shades.position.set(0, 0.05, 0.34);
      this.npcPropMount.add(fedoraBrim, fedoraTop, shades);
    } else if (this.state.npcRole === 'dealer') {
      const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.035, 20, 1, false, -1.1, 2.2), MATS.neon(0x22c55e, 1.1));
      visor.position.set(0, 0.25, 0.08);
      this.npcPropMount.add(visor);
    } else if (this.state.npcRole === 'guard') {
      const shades = new THREE.Mesh(createRoundedBoxGeometry(0.50, 0.13, 0.08, 0.022, 2), MATS.chrome());
      shades.position.set(0, 0.05, 0.34);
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

  update(dt, moveSpeed = 0, airborne = false, stepDist = null) {
    this.animTime += dt;

    // Ragdoll tumble state
    if (this.ragdollTimer > 0) {
      this.ragdollTimer -= dt;
      this.bodyPivot.rotation.x = THREE.MathUtils.lerp(this.bodyPivot.rotation.x, Math.PI * 0.48, Math.min(1, dt * 8));
      this.bodyPivot.position.y = Math.max(0.28, this.bodyPivot.position.y + this.ragdollVel.y * dt);
      this.ragdollVel.y -= 16 * dt;
      this.leftArm.position.set(-0.56, 1.05, 0.22);
      this.rightArm.position.set(0.56, 1.05, 0.22);
      return;
    } else {
      this.bodyPivot.rotation.x *= Math.pow(0.82, dt * 60);
      this.bodyPivot.position.y *= Math.pow(0.82, dt * 60);
    }

    // Blinking oversized oval eyes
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

    // Expressive eyebrows & subtle mouth
    if (this.emoteTimer > 0) {
      this.emoteTimer -= dt;
      this.talkLevel = 0.5 + Math.abs(Math.sin(this.animTime * 14)) * 0.5;
      this.leftBrow.position.y = 0.235 + Math.sin(this.animTime * 12) * 0.018;
      this.rightBrow.position.y = 0.235 + Math.sin(this.animTime * 12) * 0.018;
    } else {
      this.talkLevel *= Math.pow(0.88, dt * 60);
      this.leftBrow.position.y = THREE.MathUtils.lerp(this.leftBrow.position.y, 0.215, Math.min(1, dt * 8));
      this.rightBrow.position.y = THREE.MathUtils.lerp(this.rightBrow.position.y, 0.215, Math.min(1, dt * 8));
    }
    this.mouthMesh.scale.set(0.7 + this.talkLevel * 0.85, 0.6 + this.talkLevel * 0.55, 0.6);

    // Body missing -> rolling head
    if (!this.state.bodyParts.body) {
      const dist = stepDist !== null ? stepDist : moveSpeed * dt;
      if (dist > 0.001) this.headGroup.rotation.x += dist / 0.35;
      return;
    }

    // Playful Pawn Hop / Waddle & Floating Muppet Hand Gestures
    const dist = stepDist !== null ? stepDist : moveSpeed * dt;
    const isMoving = moveSpeed > 0.18 && !airborne;
    this.moveBlend += ((isMoving ? 1 : 0) - this.moveBlend) * Math.min(1, dt * 10);

    if (this.emoteTimer > 0) {
      const wave = Math.sin(this.animTime * 13);
      this.rightArm.position.set(0.56 + wave * 0.06, 1.12 + Math.abs(wave) * 0.10, 0.22);
      this.leftArm.position.set(-0.56 - wave * 0.06, 1.06 + Math.abs(wave) * 0.08, 0.22);
      this.rightArm.rotation.z = -0.35 + wave * 0.42;
      this.leftArm.rotation.z = 0.35 - wave * 0.35;
      this.bodyPivot.position.y = Math.abs(Math.sin(this.animTime * 7)) * 0.10;
      this.headGroup.rotation.z = Math.sin(this.animTime * 6) * 0.14;
    } else if (airborne) {
      this.leftArm.position.lerp(new THREE.Vector3(-0.56, 1.10, 0.18), Math.min(1, dt * 10));
      this.rightArm.position.lerp(new THREE.Vector3(0.56, 1.10, 0.18), Math.min(1, dt * 10));
      this.leftArm.rotation.z = THREE.MathUtils.lerp(this.leftArm.rotation.z, 0.55, Math.min(1, dt * 10));
      this.rightArm.rotation.z = THREE.MathUtils.lerp(this.rightArm.rotation.z, -0.55, Math.min(1, dt * 10));
    } else if (this.moveBlend > 0.02) {
      const runFactor = THREE.MathUtils.clamp((moveSpeed - 3.5) / 5.5, 0, 1);
      const strideLen = THREE.MathUtils.lerp(1.45, 2.25, runFactor);
      this.walkPhase += (dist / strideLen) * Math.PI * 2;
      const swing = Math.sin(this.walkPhase);
      const hop = Math.abs(Math.cos(this.walkPhase));

      // Bouncy muppet waddle
      this.bodyPivot.position.y = hop * THREE.MathUtils.lerp(0.065, 0.13, runFactor) * this.moveBlend;
      this.torsoGroup.rotation.z = swing * 0.095 * this.moveBlend;
      this.torsoGroup.rotation.x = runFactor * 0.14 * this.moveBlend;
      this.headGroup.rotation.z = -swing * 0.055 * this.moveBlend;

      // Floating hands pump happily forward & back
      this.leftArm.position.set(-0.50, 0.84 + hop * 0.06, 0.16 - swing * 0.16 * this.moveBlend);
      this.rightArm.position.set(0.50, 0.84 + hop * 0.06, 0.16 + swing * 0.16 * this.moveBlend);
      this.leftArm.rotation.z = 0.14 + swing * 0.18 * this.moveBlend;
      this.rightArm.rotation.z = -0.14 + swing * 0.18 * this.moveBlend;
    } else {
      const breath = Math.sin(this.animTime * 2.4);
      this.torsoGroup.rotation.x *= 0.85;
      this.torsoGroup.rotation.z *= 0.85;
      this.torsoMesh.scale.y = 1 + breath * 0.018;
      this.headGroup.rotation.y = Math.sin(this.animTime * 0.9) * 0.14;
      this.headGroup.rotation.z = Math.sin(this.animTime * 1.1) * 0.04;

      // Idle floating plush hands gently hover beside body
      this.leftArm.position.set(-0.48, 0.84 + breath * 0.03, 0.16);
      this.rightArm.position.set(0.48, 0.84 - breath * 0.03, 0.16);
      this.leftArm.rotation.z = 0.12 + breath * 0.06;
      this.rightArm.rotation.z = -0.12 - breath * 0.06;
    }
  }
}
