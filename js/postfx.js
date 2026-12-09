import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { SAOPass } from 'three/addons/postprocessing/SAOPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { CONFIG } from './config.js';

/**
 * Custom Cinematic Grade, Vignette, Big-Win Flash, and Drink Wobble + Chromatic Aberration Shader.
 */
const GradeAndDrinkShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uVignette: { value: 0.32 },
    uTint: { value: new THREE.Color(1, 1, 1) },
    uSaturation: { value: 1.08 },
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

      // Per-floor color grading + saturation
      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(vec3(luma), col, uSaturation);
      col *= uTint;

      // Subtle vignette
      vec2 d = vUv - 0.5;
      float vig = 1.0 - dot(d, d) * uVignette * 2.1;
      col *= clamp(vig, 0.45, 1.0);

      // Big win screen flash
      col = mix(col, vec3(1.0, 0.96, 0.82), clamp(uFlash, 0.0, 0.75));

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

/**
 * Post-Processing, PMREM IBL Environment & Graphics Preset Manager (Phase U1)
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

    // ACES Filmic + sRGB output
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    // Procedural PMREM environment map for chrome, gold, glass, and lacquered wood reflections
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = this.pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.72;

    // EffectComposer stack
    this.composer = new EffectComposer(this.renderer);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);

    this.saoPass = new SAOPass(this.scene, this.camera);
    this.saoPass.params.saoBias = 0.5;
    this.saoPass.params.saoIntensity = 0.018;
    this.saoPass.params.saoScale = 24;
    this.saoPass.params.saoKernelRadius = 22;
    this.saoPass.params.saoBlur = true;
    this.saoPass.enabled = false;
    this.composer.addPass(this.saoPass);

    const w = this.renderer.domElement.clientWidth || window.innerWidth;
    const h = this.renderer.domElement.clientHeight || window.innerHeight;
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.36, 0.45, 0.82);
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
    this.bloomPass.enabled = cfg.bloom;
    this.saoPass.enabled = cfg.sao;
    this.resize(this.renderer.domElement.clientWidth || window.innerWidth, this.renderer.domElement.clientHeight || window.innerHeight);
  }

  setFloorGrade(phase, floorNum = 1) {
    const u = this.gradePass.uniforms;
    if (phase === 'lobby') {
      u.uTint.value.setRGB(1.02, 1.01, 0.98);
      u.uSaturation.value = 1.08;
      u.uVignette.value = 0.22;
      this.bloomPass.strength = 0.28;
    } else if (phase === 'elevator') {
      u.uTint.value.setRGB(0.95, 0.94, 1.06);
      u.uSaturation.value = 1.05;
      u.uVignette.value = 0.38;
      this.bloomPass.strength = 0.42;
    } else if (phase === 'day13') {
      u.uTint.value.setRGB(1.06, 0.98, 0.90);
      u.uSaturation.value = 1.12;
      u.uVignette.value = 0.44;
      this.bloomPass.strength = 0.52;
    } else {
      // Distinct per-floor color grading
      const grades = {
        1: { tint: [1.04, 0.96, 1.06], sat: 1.15, bloom: 0.46 }, // Neon Boardwalk
        2: { tint: [0.92, 1.01, 1.08], sat: 1.08, bloom: 0.44 }, // Frostbite Lounge
        3: { tint: [1.08, 0.96, 0.90], sat: 1.12, bloom: 0.48 }, // Imperial Vault
        4: { tint: [1.05, 1.01, 0.93], sat: 1.10, bloom: 0.50 }, // Apex Penthouse
      };
      const g = grades[floorNum] || grades[1];
      u.uTint.value.setRGB(g.tint[0], g.tint[1], g.tint[2]);
      u.uSaturation.value = g.sat;
      u.uVignette.value = 0.34;
      this.bloomPass.strength = g.bloom;
    }
  }

  triggerFlash(intensity = 0.6) {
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
