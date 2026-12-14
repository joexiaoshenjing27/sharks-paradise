/**
 * Procedural Web Audio Synthesizer
 * Includes casino win/loss jingles, 30s warning tick, elevator ding, dice/slot SFX,
 * punishment alarm, and 5-surface procedural footsteps + jump landing sounds.
 */
export class SoundEngine {
  constructor(state) {
    this.state = state;
    this.ctx = null;
    this.master = null;
    this.bgmTimer = null;
    this.bgmStep = 0;
    this.bgmTrack = 'lobby';
    this.unlocked = false;
    this.state.on('settingsChanged', () => this.syncVolume());

    if (typeof window !== 'undefined') {
      const onGesture = (e) => {
        if (e && e.isTrusted === false) return;
        this.unlocked = true;
        if (this.ctx && this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
        window.removeEventListener('pointerdown', onGesture, true);
        window.removeEventListener('keydown', onGesture, true);
        window.removeEventListener('click', onGesture, true);
      };
      window.addEventListener('pointerdown', onGesture, true);
      window.addEventListener('keydown', onGesture, true);
      window.addEventListener('click', onGesture, true);
    }
  }

  hasUserActivation() {
    if (typeof navigator !== 'undefined' && navigator.userActivation) {
      return !!navigator.userActivation.hasBeenActive;
    }
    return this.unlocked;
  }

  unlock() {
    if (!this.hasUserActivation()) return null;
    this.unlocked = true;
    return this.ensure();
  }

  ensure() {
    if (!this.unlocked || !this.hasUserActivation()) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.connect(this.ctx.destination);
      this.syncVolume();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  syncVolume() {
    if (!this.master) return;
    const { volume, muted } = this.state.settings;
    this.master.gain.value = muted ? 0 : Math.max(0, Math.min(1, volume));
  }

  tone(freq, dur, type = 'sine', vol = 0.2, slideTo = null, delay = 0) {
    const ctx = this.ensure();
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  noise(dur = 0.12, vol = 0.15, bandpassFreq = 1200, q = 1.0) {
    const ctx = this.ensure();
    if (!ctx) return;
    const bufferSize = Math.max(16, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = bandpassFreq;
    filter.Q.value = q;
    const gain = ctx.createGain();
    const t0 = ctx.currentTime;
    gain.gain.setValueAtTime(Math.max(0.0001, vol), t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(t0);
  }

  /**
   * 5-surface procedural footstep synthesizer (carpet, wood, tile, grass, metal).
   */
  playFootstep(surface = 'carpet', isSprinting = false, isCrouching = false) {
    const ctx = this.ensure();
    if (!ctx || ctx.state !== 'running') return;
    const jitter = 0.90 + Math.random() * 0.20;
    const v = isSprinting ? 1.25 : (isCrouching ? 0.52 : 0.90);

    switch (surface) {
      case 'wood':
        this.tone(158 * jitter, 0.065, 'triangle', 0.11 * v, 82 * jitter);
        this.noise(0.045, 0.065 * v, 920 * jitter, 1.4);
        break;
      case 'tile':
        this.noise(0.032, 0.085 * v, 2450 * jitter, 2.0);
        this.tone(390 * jitter, 0.032, 'triangle', 0.06 * v, 190 * jitter);
        break;
      case 'grass':
        this.noise(0.095, 0.075 * v, 1450 * jitter, 0.8);
        this.tone(95 * jitter, 0.055, 'sine', 0.05 * v, 58 * jitter);
        break;
      case 'metal':
        this.noise(0.055, 0.07 * v, 1950 * jitter, 2.2);
        this.tone(540 * jitter, 0.075, 'triangle', 0.06 * v, 380 * jitter);
        this.tone(1120 * jitter, 0.05, 'sine', 0.032 * v, 940 * jitter);
        break;
      case 'carpet':
      default:
        this.noise(0.068, 0.065 * v, 420 * jitter, 1.0);
        this.tone(86 * jitter, 0.06, 'sine', 0.075 * v, 48 * jitter);
        break;
    }
  }

  playLand(surface = 'carpet', impact = 0.6) {
    const k = Math.max(0.25, Math.min(1.4, impact));
    this.playFootstep(surface, true, false);
    this.tone(115, 0.11, 'sine', 0.14 * k, 44);
    this.noise(0.09, 0.09 * k, surface === 'metal' ? 1400 : 520);
  }

  playJump(isDouble = false) { this.tone(isDouble ? 360 : 210, 0.16, 'triangle', 0.22, isDouble ? 740 : 480); }
  playCardboardOut() { this.noise(0.18, 0.25, 700); this.tone(180, 0.18, 'triangle', 0.18, 420, 0.05); }
  playClick() { this.tone(620, 0.05, 'square', 0.09, 440); }
  playCashRegister() { this.tone(880, 0.08, 'triangle', 0.22, 880, 0); this.tone(1320, 0.18, 'sine', 0.24, 1320, 0.07); }
  playError() { this.tone(210, 0.16, 'sawtooth', 0.18, 130); }
  playLoanSharkVoice() { [140, 125, 165, 118, 150, 130].forEach((n, i) => this.tone(n, 0.09, 'sawtooth', 0.16, n * 0.85, i * 0.09)); }
  playShredder() { this.noise(0.35, 0.28, 480); this.tone(110, 0.35, 'sawtooth', 0.22, 65); }
  playBounce(speed = 5) { this.tone(150 + Math.min(90, speed * 8), 0.11, 'sine', Math.min(0.3, Math.max(0.05, speed * 0.025)), 75); }
  playSwish() { this.noise(0.15, 0.18, 2200); this.tone(523, 0.12, 'triangle', 0.22, 523, 0.04); this.tone(659, 0.12, 'triangle', 0.22, 659, 0.12); this.tone(784, 0.25, 'triangle', 0.25, 1046, 0.20); }
  playBatWhack() { this.noise(0.1, 0.3, 950); this.tone(240, 0.14, 'sawtooth', 0.26, 70); }
  playSplash() { this.noise(0.32, 0.28, 1400); this.tone(300, 0.2, 'sine', 0.18, 140, 0.04); }
  playLimoHorn() { this.tone(277, 0.35, 'sawtooth', 0.16, 277, 0); this.tone(349, 0.35, 'sawtooth', 0.16, 349, 0); }
  playBell() { this.tone(1046, 0.45, 'sine', 0.26, 1040, 0); this.tone(1568, 0.35, 'sine', 0.14, 1560, 0.02); }

  playElevatorDing() { this.tone(987, 0.18, 'sine', 0.22, 987, 0); this.tone(1318, 0.35, 'sine', 0.24, 1318, 0.15); }
  playWin() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.14, 'triangle', 0.22, f, i * 0.07)); }
  playLose() { this.tone(310, 0.18, 'sawtooth', 0.16, 240, 0); this.tone(220, 0.28, 'sawtooth', 0.18, 150, 0.16); }
  playSpinTick() { this.tone(780, 0.035, 'square', 0.07, 500); }
  playDiceRoll() { for (let i = 0; i < 4; i++) this.tone(260 + i * 70, 0.04, 'triangle', 0.14, 180, i * 0.05); }
  playCountdownTick(urgent = false) { this.tone(urgent ? 940 : 660, 0.06, 'square', urgent ? 0.16 : 0.09, urgent ? 880 : 620); }
  playPunishment() {
    this.tone(180, 0.4, 'sawtooth', 0.26, 95, 0);
    this.tone(130, 0.55, 'sawtooth', 0.28, 55, 0.35);
    this.noise(0.3, 0.25, 420);
  }

  setMusicTrack(track) {
    this.bgmTrack = track;
    if (!this.bgmTimer) {
      this.bgmTimer = setInterval(() => this.tickMusic(), 360);
    }
  }

  tickMusic() {
    if (!this.ctx || this.ctx.state !== 'running') return;
    if (this.state.settings.muted || !this.state.settings.musicEnabled) return;
    const patterns = {
      lobby:    { wave: 'triangle', notes: [262, 330, 392, 523, 392, 330, 294, 392], vol: 0.045 },
      elevator: { wave: 'sine',     notes: [330, 392, 494, 587, 494, 392, 349, 440], vol: 0.040 },
      floor1:   { wave: 'sawtooth', notes: [220, 262, 330, 440, 392, 330, 262, 294], vol: 0.032 },
      floor2:   { wave: 'sine',     notes: [294, 349, 440, 523, 587, 440, 349, 330], vol: 0.042 },
      floor3:   { wave: 'triangle', notes: [220, 262, 294, 330, 392, 330, 294, 247], vol: 0.045 },
      floor4:   { wave: 'sawtooth', notes: [147, 175, 220, 175, 196, 147, 131, 165], vol: 0.038 },
      day13:    { wave: 'sine',     notes: [110, 0,   110, 0,   131, 0,   110, 0  ], vol: 0.055 },
    };
    const p = patterns[this.bgmTrack] || patterns.lobby;
    const freq = p.notes[this.bgmStep % p.notes.length];
    this.bgmStep++;
    if (freq > 0) this.tone(freq, 0.22, p.wave, p.vol, freq * 0.99);
  }

  playEmote(label) {
    if (label.includes('Laugh')) { this.tone(520, 0.07, 'triangle', 0.16, 680, 0); this.tone(560, 0.07, 'triangle', 0.16, 720, 0.09); }
    else if (label.includes('Cry')) { this.tone(480, 0.18, 'sine', 0.16, 260); }
    else if (label.includes('Party') || label.includes('All-In')) { this.playWin(); }
    else if (label.includes('Shark')) { this.playPlushie('sharky'); }
    else { this.tone(520, 0.1, 'triangle', 0.16, 780); }
  }

  playPlushie(kind) {
    switch (kind) {
      case 'sharky':  this.tone(180, 0.16, 'sawtooth', 0.2, 110); this.tone(160, 0.16, 'sawtooth', 0.2, 95, 0.18); break;
      case 'ducky':   this.tone(520, 0.11, 'sawtooth', 0.2, 340); this.tone(560, 0.12, 'sawtooth', 0.2, 360, 0.14); break;
      case 'penguin': this.tone(920, 0.09, 'triangle', 0.22, 1250); this.tone(860, 0.11, 'triangle', 0.22, 1100, 0.11); break;
      case 'froggy':  this.tone(140, 0.1, 'square', 0.16, 290); this.tone(150, 0.12, 'square', 0.16, 330, 0.13); break;
      default:        this.tone(680, 0.24, 'sine', 0.22, 460); break;
    }
  }

  /**
   * Distance-attenuated positional sound for 3D machines (idle, playing, win, loss).
   */
  _atten(worldPos, listenerPos) {
    if (!worldPos || !listenerPos) return 1.0;
    const d = Math.hypot(worldPos.x - listenerPos.x, (worldPos.y || 0) - (listenerPos.y || 0), worldPos.z - listenerPos.z);
    if (d > 22) return 0;
    return Math.max(0.06, 1 / (1 + d * 0.18));
  }

  playPositionalTone(worldPos, listenerPos, freq, dur = 0.08, type = 'triangle', vol = 0.12, endFreq = null, delay = 0) {
    const att = this._atten(worldPos, listenerPos);
    if (att <= 0.01) return;
    this.tone(freq, dur, type, vol * att, endFreq, delay);
  }

  playPositionalWin(worldPos, listenerPos, isBig = false) {
    const att = this._atten(worldPos, listenerPos);
    if (att <= 0.01) return;
    const notes = isBig ? [523, 659, 784, 1046, 1318, 1568] : [523, 659, 784, 1046];
    notes.forEach((f, i) => {
      this.tone(f, isBig ? 0.16 : 0.11, 'triangle', (isBig ? 0.22 : 0.16) * att, f * 1.01, i * 0.085);
    });
  }

  playPositionalLose(worldPos, listenerPos) {
    const att = this._atten(worldPos, listenerPos);
    if (att <= 0.01) return;
    // Short "wah" sound
    this.tone(310, 0.22, 'sawtooth', 0.14 * att, 185, 0);
    this.tone(195, 0.28, 'triangle', 0.12 * att, 120, 0.18);
  }

  playPositionalIdle(worldPos, listenerPos) {
    const att = this._atten(worldPos, listenerPos);
    if (att <= 0.08) return;
    this.tone(880 + Math.random() * 120, 0.03, 'sine', 0.018 * att);
  }
}
