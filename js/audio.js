// ============================================================================
// Subtle Procedural Web Audio Ambience (Gentle Breeze, Distant Brook & Birdsong)
// Unlocks cleanly on first user gesture; toggleable from the HUD speaker button.
// ============================================================================

export class ValleyAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.enabled = false;
    this.initialized = false;
    this.birdTimer = 0;
  }

  init() {
    if (this.initialized) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.0;
    this.master.connect(this.ctx.destination);

    // Gentle sunlit breeze bed (filtered soft pink-ish noise)
    const bufLen = this.ctx.sampleRate * 3;
    const buffer = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufLen; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.025 * white) / 1.025;
      lastOut = data[i];
      data[i] *= 2.4;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 420;
    filter.Q.value = 0.65;

    const windGain = this.ctx.createGain();
    windGain.gain.value = 0.06;

    // Gentle slow LFO modulating breeze pitch
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.09;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 180;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start();

    noise.connect(filter);
    filter.connect(windGain);
    windGain.connect(this.master);
    noise.start();

    this.initialized = true;
  }

  setEnabled(on) {
    this.enabled = on;
    if (on) {
      this.init();
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }
    if (this.master && this.ctx) {
      const now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setTargetAtTime(on ? 0.55 : 0.0, now, 0.25);
    }
  }

  toggle() {
    this.setEnabled(!this.enabled);
    return this.enabled;
  }

  playChime() {
    if (!this.enabled || !this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.14);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.055, now + 0.025);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.38);
  }

  update(dt) {
    if (!this.enabled || !this.ctx || !this.master || this.ctx.state !== 'running') return;
    this.birdTimer -= dt;
    if (this.birdTimer <= 0) {
      this.birdTimer = 3.2 + Math.random() * 5.8;
      this._chirp();
    }
  }

  _chirp() {
    const now = this.ctx.currentTime;
    const baseFreq = 1850 + Math.random() * 950;
    const notes = 1 + Math.floor(Math.random() * 3);
    for (let i = 0; i < notes; i++) {
      const t = now + i * (0.11 + Math.random() * 0.06);
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq * (0.95 + Math.random() * 0.12), t);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * (1.28 + Math.random() * 0.25), t + 0.08);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.018, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
      osc.connect(g);
      g.connect(this.master);
      osc.start(t);
      osc.stop(t + 0.15);
    }
  }
}
