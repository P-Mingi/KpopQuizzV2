// Sound and haptics of the opening. Every cue is synthesized with WebAudio (no audio file); sound is OFF by default and only a tap on
// the sound toggle creates the AudioContext (a user gesture). Haptics use navigator.vibrate (Android Chrome; iOS ignores it) and have
// their own switch. Every cue has a visual twin, so sound off is a full experience.
const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);
// a lightstick motif on D major pentatonic (MIDI): D6 E6 F#6 A6 B6 D7
const M = { A5: 81, B5: 83, D6: 86, E6: 88, Fs6: 90, G5: 79, G6: 91, A6: 93, B6: 95, D7: 98, E7: 100, D5: 74, Fs5: 78 };
export const MOTIF = {
  C: [M.A6], U: [M.Fs6, M.A6], R: [M.D6, M.Fs6, M.A6], SR: [M.A5, M.D6, M.Fs6, M.A6],
  UR: [M.G5, M.B5, M.D6, M.G6], L: [M.D5, M.Fs5, M.A5, M.D6, M.Fs6, M.A6],
};
export const VIBE = {
  tearTick: [5], tear: [16], tearTell: [16, 40, 22], land: [10], C: null, U: [8], R: [12], SRcharge: [10, 40, 10], SR: [16, 40, 16],
  URcharge: [8, 70, 8, 70, 8, 70, 8], UR: [30, 40, 60], Lcharge: [10, 60, 10, 60, 10, 60, 10, 60, 10], L: [30, 40, 30, 40, 140],
  confetti: [20], stamp: [10], crack: [6, 30, 6], fling: [5], leak: [12, 80, 12],
};

export class Audio {
  constructor() { this.on = false; this.haptics = true; this.ctx = null; this.rip = null; this.lastGrain = 0; this.speed = 1; }
  enable(on) {
    this.on = on;
    if (on && !this.ctx) this.boot();
    if (this.ctx && on && this.ctx.state === 'suspended') this.ctx.resume();
  }
  boot() {
    const C = (this.ctx = new (window.AudioContext || window.webkitAudioContext)());
    this.master = C.createGain(); this.master.gain.value = 0.8;
    const comp = C.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4;
    this.master.connect(comp).connect(C.destination);
    // a small room: a convolver fed by a generated noise decay
    const len = Math.round(C.sampleRate * 1.6), ir = C.createBuffer(2, len, C.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
    this.verb = C.createConvolver(); this.verb.buffer = ir; this.wet = C.createGain(); this.wet.gain.value = 0.3;
    this.verb.connect(this.wet).connect(this.master);
    const nl = C.sampleRate * 2; this.noise = C.createBuffer(1, nl, C.sampleRate); const nd = this.noise.getChannelData(0); for (let i = 0; i < nl; i++) nd[i] = Math.random() * 2 - 1;
  }
  vib(p) { if (this.haptics && p && navigator.vibrate) try { navigator.vibrate(p); } catch { /* not allowed before a gesture */ } }
  get ok() { return this.on && this.ctx; }
  t0(delay = 0) { return this.ctx.currentTime + delay / 1000; }
  out(node, send = 0.25) { node.connect(this.master); if (send) { const s = this.ctx.createGain(); s.gain.value = send; node.connect(s).connect(this.verb); } }
  env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  noiseHit({ delay = 0, f0 = 2000, f1 = 2000, q = 1, dur = 0.1, peak = 0.3, type = 'bandpass', send = 0.1 }) {
    if (!this.ok) return; const C = this.ctx, t = this.t0(delay);
    const s = C.createBufferSource(); s.buffer = this.noise; s.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = C.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
    const g = C.createGain(); this.env(g, t, Math.min(0.01, dur / 4), peak, dur); s.connect(f).connect(g); this.out(g, send); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  tone({ delay = 0, f = 440, f1 = null, type = 'sine', dur = 0.4, peak = 0.2, a = 0.006, send = 0.3, detune = 0 }) {
    if (!this.ok) return; const C = this.ctx, t = this.t0(delay);
    const o = C.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur); o.detune.value = detune;
    const g = C.createGain(); this.env(g, t, a, peak, dur); o.connect(g); this.out(g, send); o.start(t); o.stop(t + a + dur + 0.05);
  }
  /* ---------------------------------------------------------------- the tear: a foil crinkle that follows the finger */
  tearStart() {
    if (!this.ok || this.rip) return; const C = this.ctx;
    const s = C.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const hp = C.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 900;
    const bp = C.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 0.8; bp.frequency.value = 2400;
    const g = C.createGain(); g.gain.value = 0.0001; s.connect(hp).connect(bp).connect(g); this.out(g, 0.08); s.start();
    this.rip = { s, bp, g };
  }
  tearMove(v) {
    if (!this.ok) return; if (!this.rip) this.tearStart();
    const t = this.ctx.currentTime, k = Math.min(1, v);
    this.rip.g.gain.setTargetAtTime(0.04 + 0.26 * k, t, 0.02); this.rip.bp.frequency.setTargetAtTime(1800 + 2600 * k + (Math.random() - 0.5) * 600, t, 0.03);
    // crackle grains: the metallised film snapping, denser when the finger is fast
    const now = performance.now();
    if (now - this.lastGrain > 70 - 50 * k) { this.lastGrain = now; this.noiseHit({ f0: 5200, f1: 3000, q: 3, dur: 0.012 + Math.random() * 0.012, peak: 0.08 + 0.22 * k * Math.random(), type: 'bandpass', send: 0 }); }
  }
  tearStop() { if (!this.rip) return; const r = this.rip; this.rip = null; if (!this.ctx) return; const t = this.ctx.currentTime; r.g.gain.setTargetAtTime(0.0001, t, 0.03); r.s.stop(t + 0.2); }
  pop(tell) {
    this.noiseHit({ f0: 4200, f1: 2600, q: 0.7, dur: 0.09, peak: 0.45, type: 'highpass', send: 0.15 });
    this.tone({ f: 150, f1: 52, dur: 0.18, peak: 0.5, send: 0.05 });
    if (tell) { this.tone({ delay: 60, f: NOTE(M.D6), type: 'triangle', dur: 0.9, peak: 0.1 }); this.tone({ delay: 140, f: NOTE(M.A6), type: 'sine', dur: 1.1, peak: 0.08 }); }
  }
  whoosh(v = 1) { this.noiseHit({ f0: 380, f1: 1400 + 1400 * Math.min(1, v), q: 1.1, dur: 0.32, peak: 0.18, send: 0.1 }); }
  flick() { this.noiseHit({ f0: 3600, f1: 2400, q: 2.2, dur: 0.03, peak: 0.25, send: 0.05 }); }
  tick() { this.tone({ f: 2400, type: 'triangle', dur: 0.03, peak: 0.08, send: 0.05 }); }
  thock() { this.tone({ f: 190, f1: 70, dur: 0.14, peak: 0.4, send: 0.05 }); this.noiseHit({ f0: 2600, f1: 1800, q: 1.4, dur: 0.02, peak: 0.2, send: 0 }); }
  glass() { this.tone({ f: 2600 + Math.random() * 1600, dur: 0.11, peak: 0.07, send: 0.4 }); }
  crack() { this.noiseHit({ f0: 5200, f1: 1700, q: 1.2, dur: 0.14, peak: 0.4, send: 0.2 }); for (let i = 0; i < 3; i++) this.tone({ delay: 20 + i * 35, f: 3000 + i * 700, dur: 0.12, peak: 0.05, send: 0.5 }); }
  type() { this.tone({ f: 1250 + Math.random() * 250, type: 'triangle', dur: 0.03, peak: 0.06, send: 0.1 }); }
  land() { this.tone({ f: 120, f1: 48, dur: 0.18, peak: 0.35, send: 0.05 }); this.noiseHit({ f0: 900, f1: 300, q: 0.8, dur: 0.08, peak: 0.12, type: 'lowpass', send: 0 }); }
  /** the motif of an edition: one note for Standard up to six for Full Art; Holo and up add a shimmer, Era and up a low pad */
  sparkle(r) {
    const notes = MOTIF[r] || MOTIF.C; const step = r === 'L' ? 85 : 70;
    notes.forEach((n, i) => this.tone({ delay: i * step, f: NOTE(n), type: i === notes.length - 1 ? 'sine' : 'triangle', dur: i === notes.length - 1 ? 1.2 : 0.35, peak: 0.13, send: 0.45 }));
    if (['R', 'SR', 'UR', 'L'].includes(r)) for (let i = 0; i < 6; i++) this.tone({ delay: notes.length * step + i * 45, f: NOTE(M.B6 + [0, 3, 5, 7, 10, 12][i]), dur: 0.2, peak: 0.035, send: 0.7 });
    if (['SR', 'UR', 'L'].includes(r)) { const root = r === 'UR' ? 55 : 50; [root, root + 7].forEach((n) => this.tone({ f: NOTE(n), type: 'sawtooth', dur: 1.4, a: 0.25, peak: 0.025, send: 0.5 })); }
  }
  /** a rising hum under a charge (Era and up): its own pitch and speed per edition */
  hum(r, ms) {
    if (!this.ok) return; const C = this.ctx, t = this.t0(0), d = ms / 1000;
    const o = C.createOscillator(); o.type = 'sawtooth'; const lo = r === 'L' ? 60 : r === 'UR' ? 80 : 110, hi = r === 'L' ? 520 : r === 'UR' ? 420 : 260;
    o.frequency.setValueAtTime(lo, t); o.frequency.exponentialRampToValueAtTime(hi, t + d);
    const f = C.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(2200, t + d);
    const g = C.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(r === 'SR' ? 0.05 : 0.09, t + d * 0.85); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.12);
    const lfo = C.createOscillator(); lfo.frequency.setValueAtTime(6, t); lfo.frequency.linearRampToValueAtTime(r === 'L' ? 20 : 15, t + d); const lg = C.createGain(); lg.gain.value = 0.4;
    const trem = C.createGain(); trem.gain.value = 0.6; lfo.connect(lg).connect(trem.gain);
    o.connect(f).connect(trem).connect(g); this.out(g, 0.2); o.start(t); lfo.start(t); o.stop(t + d + 0.2); lfo.stop(t + d + 0.2);
  }
  /** brass-like chord for Gold and Full Art: two detuned saws per note through a sweeping low-pass */
  fanfare(r) {
    if (!this.ok) return; const C = this.ctx;
    const seq = r === 'L' ? [74, 78, 81, 86] : [67, 71, 74, 79];
    seq.forEach((n, i) => this.brass(n, i * 0.12, 0.16, 0.08));
    const chord = r === 'L' ? [62, 66, 69, 74, 78] : [55, 59, 62, 67];
    chord.forEach((n) => this.brass(n, seq.length * 0.12, r === 'L' ? 1.8 : 1.3, 0.06));
  }
  brass(n, at, dur, peak) {
    const C = this.ctx, t = C.currentTime + at;
    const f = C.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(500, t); f.frequency.exponentialRampToValueAtTime(3000, t + 0.08); f.frequency.exponentialRampToValueAtTime(1200, t + dur);
    const g = C.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.03); g.gain.setValueAtTime(peak, t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.2);
    for (const d of [-8, 8]) { const o = C.createOscillator(); o.type = 'sawtooth'; o.frequency.value = NOTE(n); o.detune.value = d; o.connect(f); o.start(t); o.stop(t + dur + 0.3); }
    f.connect(g); this.out(g, 0.35);
  }
  boom() { this.tone({ f: 64, f1: 36, dur: 1.1, peak: 0.6, send: 0.15 }); this.noiseHit({ f0: 400, f1: 80, q: 0.7, dur: 0.4, peak: 0.3, type: 'lowpass', send: 0.2 }); }
  /** a stadium roar under the Full Art: band noise swelling and falling (its visual twin is the confetti) */
  crowd() {
    if (!this.ok) return; const C = this.ctx, t = this.t0(0);
    const s = C.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const f = C.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 0.5;
    const g = C.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.45); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.6);
    s.connect(f).connect(g); this.out(g, 0.5); s.start(t); s.stop(t + 2.7);
  }
  cannon() { this.noiseHit({ f0: 1200, f1: 200, q: 0.6, dur: 0.16, peak: 0.4, type: 'lowpass', send: 0.2 }); this.tone({ f: 110, f1: 50, dur: 0.15, peak: 0.35, send: 0 }); }
}
