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

  _ensureSfxReady() {
    // Allow subtle action SFX on explicit paintball shots even if ambience toggle is off
    if (!this.initialized) this.init();
    if (!this.ctx) return false;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return true;
  }

  playPaintballFire(pitchJitter = 1.0) {
    if (!this._ensureSfxReady()) return;
    const now = this.ctx.currentTime;
    const dest = this.ctx.destination;

    // Pneumatic CO2 pop (short filtered noise burst)
    const nLen = Math.floor(this.ctx.sampleRate * 0.065);
    const buf = this.ctx.createBuffer(1, nLen, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < nLen; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / nLen, 2.2);
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1450 * pitchJitter, now);
    filter.frequency.exponentialRampToValueAtTime(420, now + 0.055);
    filter.Q.value = 1.6;

    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(this.enabled ? 0.14 : 0.08, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(dest);
    noise.start(now);

    // Punchy low bolt thump
    const osc = this.ctx.createOscillator();
    const oGain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240 * pitchJitter, now);
    osc.frequency.exponentialRampToValueAtTime(72, now + 0.06);
    oGain.gain.setValueAtTime(this.enabled ? 0.16 : 0.09, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(oGain);
    oGain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.075);
  }

  playPaintballSplat(volume = 0.06) {
    if (!this._ensureSfxReady()) return;
    const now = this.ctx.currentTime;
    const nLen = Math.floor(this.ctx.sampleRate * 0.09);
    const buf = this.ctx.createBuffer(1, nLen, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < nLen; i++) {
      const env = Math.pow(1 - i / nLen, 1.5);
      d[i] = (Math.random() * 2 - 1) * env * (0.65 + 0.35 * Math.sin(i * 0.18));
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2100, now);
    lp.frequency.exponentialRampToValueAtTime(340, now + 0.085);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(this.enabled ? volume * 1.3 : volume, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    noise.connect(lp);
    lp.connect(g);
    g.connect(this.ctx.destination);
    noise.start(now);
  }

  playHitMarker(isHeadshot = false) {
    if (!this._ensureSfxReady()) return;
    const now = this.ctx.currentTime;
    const dest = this.ctx.destination;
    const freqs = isHeadshot ? [980, 1420] : [760];
    freqs.forEach((f, idx) => {
      const t = now + idx * 0.045;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = isHeadshot ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 1.18, t + 0.065);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(isHeadshot ? 0.11 : 0.08, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      osc.connect(g);
      g.connect(dest);
      osc.start(t);
      osc.stop(t + 0.095);
    });
  }

  playTaggedOut() {
    if (!this._ensureSfxReady()) return;
    const now = this.ctx.currentTime;
    const dest = this.ctx.destination;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, idx) => {
      const t = now + idx * 0.062;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.085, t + 0.014);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(g);
      g.connect(dest);
      osc.start(t);
      osc.stop(t + 0.24);
    });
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
