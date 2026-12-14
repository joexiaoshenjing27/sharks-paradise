import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { SAOPass } from 'three/addons/postprocessing/SAOPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { CONFIG } from './config.js';
import { MATS } from './materials.js';

/**
 * Custom Cinematic Grade, Vignette, Big-Win Flash, and Drink Wobble + Chromatic Aberration Shader.
 */
const GradeAndDrinkShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uVignette: { value: 0.28 },
    uTint: { value: new THREE.Color(1, 1, 1) },
    uSaturation: { value: 1.04 },
    uDrunk: { value: 0.0 },
    uFlash: { value: 0.0 },
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uVignette;
    uniform vec3 uTint;
    uniform float uSaturation;
    uniform float uDrunk;
    uniform float uFlash;
    varying vec2 vUv;

    void main() {
      vec2 uv = vUv;
      if (uDrunk > 0.001) {
        float w = uDrunk * 0.016;
        uv.x += sin(uv.y * 10.0 + uTime * 3.8) * w;
        uv.y += cos(uv.x * 8.0 + uTime * 3.1) * w * 0.7;
      }
      uv = clamp(uv, 0.001, 0.999);

      vec3 col;
      if (uDrunk > 0.001) {
        float ca = uDrunk * 0.0085;
        col.r = texture2D(tDiffuse, clamp(uv + vec2(ca, 0.0), 0.001, 0.999)).r;
        col.g = texture2D(tDiffuse, uv).g;
        col.b = texture2D(tDiffuse, clamp(uv - vec2(ca, 0.0), 0.001, 0.999)).b;
      } else {
        col = texture2D(tDiffuse, uv).rgb;
      }

      // Per-floor color grading, gentle filmic contrast + saturation
      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(vec3(luma), col, uSaturation);
      col *= uTint;
      // Subtle S-curve micro-contrast for rich architectural shadows & clean highlights
      vec3 scurve = col * col * (3.0 - 2.0 * clamp(col, 0.0, 1.0));
      col = mix(col, scurve, 0.14);

      // Subtle vignette
      vec2 d = vUv - 0.5;
      float vig = 1.0 - dot(d, d) * uVignette * 1.85;
      col *= clamp(vig, 0.55, 1.0);

      // Big win screen flash
      col = mix(col, vec3(1.0, 0.95, 0.80), clamp(uFlash, 0.0, 0.65));

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

/**
 * Post-Processing, PMREM IBL Environment & Graphics Preset Manager
 * - Warm, readable exposure (CONFIG.RENDER.TONE_MAPPING_EXPOSURE) with ACES Filmic
 * - High bloom threshold (> 1.0) so normal lit surfaces never bloom; only true emissives glow
 * - Live Bloom and Reflections sliders synced to scene materials & environmentIntensity
 */
export class PostFXManager {
  constructor({ renderer, scene, camera, sunLight }) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.sunLight = sunLight;
    this.preset = 'medium';
    this.flashIntensity = 0;
    this.drunkLevel = 0;
    this.time = 0;

    this.bloomScale = 1.0;
    this.reflectionsScale = 1.0;
    this.baseFloorBloom = CONFIG.RENDER.BLOOM_STRENGTH;

    // ACES Filmic + sRGB output at warm, readable exposure (0.8-0.9)
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = CONFIG.RENDER.TONE_MAPPING_EXPOSURE;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    // Warm luxury studio/architectural PMREM environment map for rich metal, marble, and lacquer reflections
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    const envScene = new RoomEnvironment();
    const warmCeiling = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 18),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.05, 1.55), side: THREE.DoubleSide })
    );
    warmCeiling.position.set(0, 7.5, 0);
    warmCeiling.rotation.x = Math.PI / 2;
    const goldAccent1 = new THREE.Mesh(
      new THREE.PlaneGeometry(10, 4),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(2.1, 1.65, 0.95), side: THREE.DoubleSide })
    );
    goldAccent1.position.set(8, 3.2, -4);
    goldAccent1.rotation.y = -Math.PI / 2;
    const coolFill = new THREE.Mesh(
      new THREE.PlaneGeometry(10, 4),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 1.25, 1.65), side: THREE.DoubleSide })
    );
    coolFill.position.set(-8, 3.5, 4);
    coolFill.rotation.y = Math.PI / 2;
    envScene.add(warmCeiling, goldAccent1, coolFill);
    this.envRT = this.pmrem.fromScene(envScene, 0.035);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = CONFIG.RENDER.SCENE_ENV_INTENSITY;

    // EffectComposer stack
    this.composer = new EffectComposer(this.renderer);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);

    this.saoPass = new SAOPass(this.scene, this.camera);
    this.saoPass.params.saoBias = 0.5;
    this.saoPass.params.saoIntensity = 0.016;
    this.saoPass.params.saoScale = 24;
    this.saoPass.params.saoKernelRadius = 20;
    this.saoPass.params.saoBlur = true;
    this.saoPass.enabled = false;
    this.composer.addPass(this.saoPass);

    const w = this.renderer.domElement.clientWidth || window.innerWidth;
    const h = this.renderer.domElement.clientHeight || window.innerHeight;
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(w, h),
      CONFIG.RENDER.BLOOM_STRENGTH,
      CONFIG.RENDER.BLOOM_RADIUS,
      CONFIG.RENDER.BLOOM_THRESHOLD
    );
    this.composer.addPass(this.bloomPass);

    this.gradePass = new ShaderPass(GradeAndDrinkShader);
    this.composer.addPass(this.gradePass);

    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);
  }

  applyPreset(presetName) {
    const key = CONFIG.GRAPHICS_PRESETS[presetName] ? presetName : 'medium';
    this.preset = key;
    const cfg = CONFIG.GRAPHICS_PRESETS[key];

    const dpr = Math.min(window.devicePixelRatio || 1, cfg.maxDpr);
    this.renderer.setPixelRatio(dpr);
    this.renderer.shadowMap.enabled = cfg.shadows;
    if (this.sunLight) {
      this.sunLight.castShadow = cfg.shadows;
      if (cfg.shadows && this.sunLight.shadow.mapSize.x !== cfg.shadowMapSize) {
        this.sunLight.shadow.mapSize.set(cfg.shadowMapSize, cfg.shadowMapSize);
        if (this.sunLight.shadow.map) {
          this.sunLight.shadow.map.dispose();
          this.sunLight.shadow.map = null;
        }
      }
    }

    this.usePostFX = cfg.postfx;
    this.bloomPass.enabled = cfg.bloom && this.bloomScale > 0.001;
    this.saoPass.enabled = cfg.sao;
    this.resize(this.renderer.domElement.clientWidth || window.innerWidth, this.renderer.domElement.clientHeight || window.innerHeight);
  }

  setBloomScale(scale = 1.0) {
    this.bloomScale = Math.max(0, Math.min(2.0, Number(scale) || 0));
    this.bloomPass.strength = this.baseFloorBloom * this.bloomScale;
    const cfg = CONFIG.GRAPHICS_PRESETS[this.preset] || CONFIG.GRAPHICS_PRESETS.medium;
    this.bloomPass.enabled = cfg.bloom && this.bloomScale > 0.001;
  }

  setReflectionsScale(scale = 1.0) {
    this.reflectionsScale = Math.max(0, Math.min(2.0, Number(scale) || 0));
    this.scene.environmentIntensity = CONFIG.RENDER.SCENE_ENV_INTENSITY * this.reflectionsScale;
    MATS.applyReflectionsScale(this.reflectionsScale);
    // Also calibrate any standalone scene materials so nothing stays glaring
    this.calibrateSceneMaterials();
  }

  /**
   * Calibrates envMapIntensity across scene materials while preserving true specular
   * clearcoat, marble, lacquered wood, leather, and brushed metal roughness contrast.
   */
  calibrateSceneMaterials() {
    const defEnv = CONFIG.RENDER.ENV_MAP_INTENSITY_DEFAULT * this.reflectionsScale;
    const metEnv = CONFIG.RENDER.ENV_MAP_INTENSITY_METAL * this.reflectionsScale;
    this.scene.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!m || (!m.isMeshStandardMaterial && !m.isMeshPhysicalMaterial)) continue;
        const isMetal = (m.metalness || 0) >= 0.45;
        const hasClearcoat = (m.clearcoat || 0) >= 0.35;
        if (m.roughness < 0.06 && !m.transmission) m.roughness = 0.06;
        if (isMetal) {
          m.envMapIntensity = metEnv;
        } else if (hasClearcoat) {
          m.envMapIntensity = defEnv * 1.45;
        } else {
          m.envMapIntensity = defEnv;
        }
      }
    });
  }

  setFloorGrade(phase, floorNum = 1) {
    const u = this.gradePass.uniforms;
    const baseB = CONFIG.RENDER.BLOOM_STRENGTH;
    if (phase === 'lobby') {
      u.uTint.value.setRGB(1.03, 0.99, 0.94);
      u.uSaturation.value = 1.00;
      u.uVignette.value = 0.18;
      this.baseFloorBloom = baseB * 0.62;
    } else if (phase === 'elevator') {
      u.uTint.value.setRGB(1.02, 0.98, 0.93);
      u.uSaturation.value = 0.98;
      u.uVignette.value = 0.28;
      this.baseFloorBloom = baseB * 0.80;
    } else if (phase === 'day13') {
      u.uTint.value.setRGB(1.04, 0.98, 0.91);
      u.uSaturation.value = 1.02;
      u.uVignette.value = 0.34;
      this.baseFloorBloom = baseB * 0.95;
    } else {
      const grades = {
        1: { tint: [1.02, 0.99, 0.96], sat: 1.02, bloom: baseB * 0.92 },
        2: { tint: [0.95, 0.99, 1.04], sat: 1.00, bloom: baseB * 0.90 },
        3: { tint: [1.04, 0.97, 0.92], sat: 1.02, bloom: baseB * 0.96 },
        4: { tint: [1.02, 1.00, 0.95], sat: 1.00, bloom: baseB * 1.00 },
      };
      const g = grades[floorNum] || grades[1];
      u.uTint.value.setRGB(g.tint[0], g.tint[1], g.tint[2]);
      u.uSaturation.value = g.sat;
      u.uVignette.value = 0.26;
      this.baseFloorBloom = g.bloom;
    }
    this.bloomPass.strength = this.baseFloorBloom * this.bloomScale;
    this.calibrateSceneMaterials();
  }

  triggerFlash(intensity = 0.55) {
    this.flashIntensity = Math.max(this.flashIntensity, intensity);
  }

  setDrunkLevel(level) {
    this.drunkLevel = Math.max(0, Math.min(1, level));
  }

  resize(w, h) {
    if (w <= 0 || h <= 0) return;
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.bloomPass.resolution.set(w, h);
  }

  render(dt) {
    this.time += dt;
    if (this.flashIntensity > 0) {
      this.flashIntensity = Math.max(0, this.flashIntensity - dt * 2.4);
    }
    this.gradePass.uniforms.uTime.value = this.time;
    this.gradePass.uniforms.uDrunk.value = this.drunkLevel;
    this.gradePass.uniforms.uFlash.value = this.flashIntensity;

    if (this.usePostFX) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }
}
