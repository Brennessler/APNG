// Procedural dice sounds (Web Audio): dull thuds on felt, sharp die-on-die clicks,
// wooden knocks on the rim and a quiet rolling rustle.
const KEY = 'dice.muted';

export class DiceAudio {
  constructor() {
    this.ctx = null;
    this.voices = 0;
    try { this.muted = localStorage.getItem(KEY) === '1'; } catch { this.muted = false; }
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this._build();
    }
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
  }

  setMuted(m) {
    this.muted = m;
    try { localStorage.setItem(KEY, m ? '1' : '0'); } catch { /* storage unavailable */ }
    if (this.ctx) this.out.gain.setTargetAtTime(m ? 0 : 1, this.ctx.currentTime, 0.02);
  }

  _build() {
    const c = this.ctx;
    this.out = c.createGain();
    this.out.gain.value = this.muted ? 0 : 1;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -12;
    comp.knee.value = 8;
    comp.ratio.value = 5;
    comp.attack.value = 0.002;
    comp.release.value = 0.12;
    this.out.connect(comp).connect(c.destination);

    this.bus = c.createGain();
    this.bus.connect(this.out);
    const conv = c.createConvolver();
    conv.buffer = this._impulse(0.5);
    const wet = c.createGain();
    wet.gain.value = 0.14;
    this.bus.connect(conv).connect(wet).connect(this.out);

    const len = c.sampleRate;
    this.noise = c.createBuffer(1, len, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

    // Rolling rustle on felt.
    const src = c.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 700;
    bp.Q.value = 0.6;
    this.rollGain = c.createGain();
    this.rollGain.gain.value = 0;
    src.connect(bp).connect(this.rollGain).connect(this.bus);
    src.start();
  }

  _impulse(sec) {
    const c = this.ctx, len = Math.floor(c.sampleRate * sec);
    const buf = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.5);
    }
    return buf;
  }

  _env(t, peak, attack, decay) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(Math.max(0.0002, peak), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    return g;
  }

  _noiseBurst(t, dur, filterType, freq, Q, peak, attack, decay, dest) {
    const c = this.ctx;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = filterType;
    f.frequency.value = freq;
    f.Q.value = Q;
    s.connect(f).connect(this._env(t, peak, attack, decay)).connect(dest);
    s.start(t, Math.random() * 0.9, dur);
    return s;
  }

  _tone(t, freq, freqEnd, peak, decay, dest, type = 'sine') {
    const c = this.ctx;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (freqEnd) o.frequency.exponentialRampToValueAtTime(freqEnd, t + decay);
    o.connect(this._env(t, peak, 0.001, decay)).connect(dest);
    o.start(t);
    o.stop(t + decay + 0.02);
    return o;
  }

  // kind: 'floor' | 'die' | 'wall'; I: 0..1 strength; size: relative die size (1 = d6).
  hit(kind, I, size = 1) {
    const c = this.ctx;
    if (!c || this.muted || c.state !== 'running' || this.voices > 18) return;
    const t = c.currentTime + 0.005;
    const jit = () => 0.92 + Math.random() * 0.16;
    const pan = c.createStereoPanner ? c.createStereoPanner() : null;
    let dest = this.bus;
    if (pan) { pan.pan.value = (Math.random() - 0.5) * 0.6; pan.connect(this.bus); dest = pan; }
    let main;
    if (kind === 'floor') {
      // Dull, soft "thud" on felt.
      main = this._noiseBurst(t, 0.15, 'lowpass', (260 + 1500 * I) * jit(), 0.7, 0.9 * I, 0.002, 0.045 + 0.05 * I, dest);
      this._tone(t, 120 * jit() / Math.pow(size, 0.3), 70, 0.45 * I, 0.08, dest);
    } else if (kind === 'die') {
      // Sharp, dry resin-on-resin "click".
      main = this._noiseBurst(t, 0.03, 'bandpass', 3600 * jit(), 1.1, 0.55 * I, 0.0005, 0.012, dest);
      const f0 = (2100 / Math.pow(size, 0.8)) * jit();
      [[1, 0.3, 0.05], [1.59, 0.2, 0.035], [2.37, 0.14, 0.022], [3.61, 0.08, 0.014]].forEach(([r, a, d]) => {
        this._tone(t, f0 * r, 0, a * I, d, dest);
      });
    } else {
      // Wooden "knock" on the rim.
      main = this._noiseBurst(t, 0.08, 'bandpass', 1000 * jit(), 1.6, 0.6 * I, 0.001, 0.035, dest);
      this._tone(t, 360 * jit(), 330, 0.35 * I, 0.07, dest, 'triangle');
    }
    this.voices++;
    main.onended = () => { this.voices--; if (pan) setTimeout(() => pan.disconnect(), 300); };
  }

  setRolling(level) {
    if (!this.ctx || !this.rollGain) return;
    this.rollGain.gain.setTargetAtTime(Math.min(1, level) * 0.18, this.ctx.currentTime, 0.06);
  }
}
