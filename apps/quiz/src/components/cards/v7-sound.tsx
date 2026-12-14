// KpopCards CARDS-UPGRADE-1, lane B: the sound and the vibration of the v7 opening (prototype sections 2 and 3, MOTION-SPEC sections 6 and 7). WebAudio, all
// synthesized: master gain .85, a compressor, a room reverb send. Nothing plays before the first gesture of the player, and sound and vibration are the two
// separate switches of lib/cards/opening-prefs (read live). Under slow motion a cue starts later by 1/speed and lasts longer by 1/sqrt(speed).
import { FANFARE_FULL, FANFARE_GOLD, SPARKLE_NOTES } from '@/lib/cards/opening-plan-v7';
import { getPrefs, subscribePrefs } from '@/lib/cards/opening-prefs';

import { clamp } from './v7-core';

type Wave = OscillatorType;
interface TearSrc { s: AudioBufferSourceNode; bp: BiquadFilterNode; g: GainNode }

export class V7Sound {
  ctx: AudioContext | null = null;
  out: GainNode | null = null;
  rev: ConvolverNode | null = null;
  nb: AudioBuffer | null = null;
  tearSrc: TearSrc | null = null;
  gestured = false;
  sound = true;
  vibration = true;
  private off: (() => void) | null = null;
  constructor(private speed: () => number) {
    const p = getPrefs();
    this.sound = p.sound;
    this.vibration = p.vibration;
    this.off = subscribePrefs((n) => { this.sound = n.sound; this.vibration = n.vibration; this.setOn(n.sound); });
  }
  destroy(): void { this.off?.(); this.off = null; this.tearStop(); try { void this.ctx?.close(); } catch { /* closed */ } this.ctx = null; }

  /** The first gesture: unlocks the audio and the gates (and asks iOS for the tilt in the opening). */
  unlock(): void {
    this.gestured = true;
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume(); return; }
    const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!C) return;
    try {
      const c = new C();
      this.ctx = c;
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -16; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.18;
      const m = c.createGain();
      m.gain.value = this.sound ? 0.85 : 0;
      m.connect(comp); comp.connect(c.destination);
      this.out = m;
      const conv = c.createConvolver();
      conv.buffer = this.impulse(1.8);
      const rg = c.createGain();
      rg.gain.value = 0.32;
      conv.connect(rg); rg.connect(m);
      this.rev = conv;
      const n = Math.floor(c.sampleRate * 2);
      const b = c.createBuffer(1, n, c.sampleRate);
      const d = b.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      this.nb = b;
    } catch { this.ctx = null; }
  }
  private impulse(sec: number): AudioBuffer {
    const c = this.ctx!;
    const n = Math.floor(c.sampleRate * sec);
    const b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3.2); }
    return b;
  }
  get live(): boolean { return !!(this.ctx && this.out && this.sound && this.gestured); }
  setOn(on: boolean): void { if (this.out && this.ctx) this.out.gain.setTargetAtTime(on ? 0.85 : 0, this.ctx.currentTime, 0.03); }

  tone(f: number, at: number, dur: number, type: Wave = 'sine', vol = 0.08, rev = 0, glide = 0): void {
    if (!this.live) return;
    const c = this.ctx!;
    const sp = this.speed();
    const t = c.currentTime + at / sp;
    const d = dur / Math.sqrt(sp);
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (glide) o.frequency.exponentialRampToValueAtTime(glide, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g); g.connect(this.out!);
    if (rev) { const s = c.createGain(); s.gain.value = rev; g.connect(s); s.connect(this.rev!); }
    o.start(t); o.stop(t + d + 0.05);
  }
  nz(at: number, dur: number, f0: number, f1: number, q: number, vol: number, type: BiquadFilterType = 'bandpass', rev = 0): void {
    if (!this.live) return;
    const c = this.ctx!;
    const sp = this.speed();
    const t = c.currentTime + at / sp;
    const d = dur / Math.sqrt(sp);
    const s = c.createBufferSource();
    s.buffer = this.nb;
    const f = c.createBiquadFilter();
    f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + d);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.03, d * 0.2)); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    s.connect(f); f.connect(g); g.connect(this.out!);
    if (rev) { const r = c.createGain(); r.gain.value = rev; g.connect(r); r.connect(this.rev!); }
    s.start(t, Math.random() * 1.5); s.stop(t + d + 0.05);
  }
  brass(f: number, at: number, dur: number, vol: number): void {
    if (!this.live) return;
    const c = this.ctx!;
    const sp = this.speed();
    const t = c.currentTime + at / sp;
    const d = dur / Math.sqrt(sp);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass'; lp.Q.value = 2; lp.frequency.setValueAtTime(500, t); lp.frequency.exponentialRampToValueAtTime(3200, t + 0.06); lp.frequency.exponentialRampToValueAtTime(1300, t + d);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.03); g.gain.setTargetAtTime(vol * 0.7, t + 0.08, 0.1); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    lp.connect(g); g.connect(this.out!);
    const s = c.createGain();
    s.gain.value = 0.5; g.connect(s); s.connect(this.rev!);
    [-7, 7].forEach((cents) => { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t); o.detune.value = cents; o.connect(lp); o.start(t); o.stop(t + d + 0.05); });
  }
  /** The rip follows the finger: a looping noise whose band and level follow the tear speed. */
  tearStart(): void {
    if (!this.live || this.tearSrc) return;
    const c = this.ctx!;
    const s = c.createBufferSource();
    s.buffer = this.nb; s.loop = true;
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 700;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 0.9; bp.frequency.value = 1400;
    const g = c.createGain(); g.gain.value = 0.0001;
    s.connect(hp); hp.connect(bp); bp.connect(g); g.connect(this.out!); s.start();
    this.tearSrc = { s, bp, g };
  }
  tearMove(v: number): void {
    const T = this.tearSrc;
    if (!T || !this.ctx) return;
    const t = this.ctx.currentTime;
    T.g.gain.setTargetAtTime(clamp(0.05 + v * 0.22, 0, 0.42), t, 0.025);
    T.bp.frequency.setTargetAtTime(900 + clamp(v, 0, 2) * 1800 + Math.random() * 500, t, 0.02);
  }
  tearStop(): void {
    const T = this.tearSrc;
    if (!T || !this.ctx) { this.tearSrc = null; return; }
    this.tearSrc = null;
    const t = this.ctx.currentTime;
    T.g.gain.setTargetAtTime(0.0001, t, 0.03);
    try { T.s.stop(t + 0.25); } catch { /* stopped */ }
  }
  rip(pitch = 1): void { this.nz(0, 0.3, 800 * pitch, 4400 * pitch, 1.1, 0.26); }
  pop(): void { this.nz(0, 0.14, 2600, 5200, 0.8, 0.3); this.tone(150, 0, 0.16, 'sine', 0.28, 0, 55); }
  whoosh(v = 1, at = 0): void { this.nz(at, 0.34, 380, 1500 + 900 * clamp(v, 0, 1.6), 0.7, 0.18); }
  flip(): void { this.tone(1800, 0, 0.035, 'square', 0.025); this.tone(900, 0.018, 0.06, 'triangle', 0.045); }
  thump(): void { this.tone(110, 0, 0.18, 'sine', 0.26, 0, 48); this.nz(0, 0.08, 900, 200, 0.6, 0.12, 'lowpass'); }
  /** One sparkle per edition: notes rising on a C major pentatonic, 70 ms apart, the last one long, through the room reverb. */
  sparkle(ri: number): void {
    const s = SPARKLE_NOTES[ri] ?? SPARKLE_NOTES[0]!;
    s.forEach((f, k) => this.tone(f, k * 0.07, 0.42 + (k === s.length - 1 ? 0.5 : 0), ri ? 'triangle' : 'sine', ri ? 0.07 : 0.05, 0.5));
    if (ri >= 2) for (let j = 0; j < 4 + ri; j++) this.tone(2400 + j * 210 + Math.random() * 80, 0.18 + j * 0.045, 0.22, 'sine', 0.018, 0.7);
  }
  fanfare(ri: number): void {
    if (ri === 4) {
      FANFARE_GOLD.intro.forEach(([f, a, d]) => this.brass(f!, a!, d!, 0.07));
      FANFARE_GOLD.chord.forEach((f) => this.brass(f, FANFARE_GOLD.chordAt, FANFARE_GOLD.chordSec, 0.05));
    } else {
      FANFARE_FULL.intro.forEach(([f, a, d]) => this.brass(f!, a!, d!, 0.07));
      FANFARE_FULL.chord.forEach((f) => this.brass(f, FANFARE_FULL.chordAt, FANFARE_FULL.chordSec, 0.045));
      for (let j = 0; j < FANFARE_FULL.arpeggio; j++) this.tone(1046.5 * Math.pow(2, j / 5), 0.5 + j * 0.06, 0.4, 'sine', 0.03, 0.8);
    }
  }
  boom(): void { this.tone(62, 0, 1.1, 'sine', 0.42, 0, 38); this.tone(124, 0, 0.5, 'triangle', 0.1); this.nz(0, 0.6, 400, 60, 0.6, 0.2, 'lowpass'); }
  hum(ms: number, ri: number): void {
    if (!this.live) return;
    const c = this.ctx!;
    const t = c.currentTime;
    const d = ms / 1000 / this.speed();
    const o = c.createOscillator(); const g = c.createGain(); const f = c.createBiquadFilter(); const lfo = c.createOscillator(); const lg = c.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(ri >= 5 ? 70 : 90, t); o.frequency.exponentialRampToValueAtTime(ri >= 5 ? 520 : 420, t + d);
    f.type = 'lowpass'; f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(2200, t + d);
    lfo.frequency.setValueAtTime(5, t); lfo.frequency.linearRampToValueAtTime(18, t + d); lg.gain.value = 0.02; lfo.connect(lg); lg.connect(g.gain);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.06, t + d * 0.85); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.08);
    o.connect(f); f.connect(g); g.connect(this.out!); o.start(t); o.stop(t + d + 0.12); lfo.start(t); lfo.stop(t + d + 0.12);
  }
  /** A confetti cannon: a low pop and a puff of noise. */
  cannon(): void { this.nz(0, 0.3, 1200, 200, 0.7, 0.2, 'lowpass'); this.tone(110, 0, 0.2, 'sine', 0.2, 0, 50); }
  glass(): void { this.tone(2600 + Math.random() * 1600, 0, 0.11, 'sine', 0.035, 0.6); }
  crack(): void { this.nz(0, 0.12, 5000, 1800, 1.4, 0.3, 'bandpass'); this.tone(3200, 0, 0.05, 'square', 0.02); }
  tick(): void { this.tone(2300, 0, 0.018, 'square', 0.016); }
  type(): void { this.tone(1200 + Math.random() * 300, 0, 0.03, 'triangle', 0.02); }

  /** Vibration: only after a gesture and when the Vibration switch is on (Android Chrome; iOS ignores it). */
  buzz(p: readonly number[] | number | null | undefined): void {
    if (!p || !this.vibration || !this.gestured || typeof navigator === 'undefined' || !navigator.vibrate) return;
    try { navigator.vibrate(p as number | number[]); } catch { /* not supported */ }
  }
}
