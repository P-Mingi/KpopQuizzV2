// One canvas for every particle of the opening, at 1 canvas px per CSS px, at most 260 alive (motes included).
// Glow is pre-rendered sprites (one per colour) drawn with 'lighter'; integration is per second with drag; a time factor gives slow motion.
export const MAX_P = 260;
const TAU = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[(Math.random() * a.length) | 0];

export class Fx {
  constructor(canvas) {
    this.c = canvas; this.x = canvas.getContext('2d'); this.p = []; this.sprites = new Map(); this.slow = 1; this.off = false;
    this.w = 0; this.h = 0; this.peak = 0; this.masks = []; this.inMask = 0; this.resize();
  }
  resize() { this.w = this.c.width = Math.round(this.c.clientWidth || innerWidth); this.h = this.c.height = Math.round(this.c.clientHeight || innerHeight); }
  get count() { return this.p.length; }
  room(n) { return Math.max(0, Math.min(n, MAX_P - this.p.length)); }
  sprite(col, kind = 'glow') {
    const k = `${kind}:${col}`; let s = this.sprites.get(k); if (s) return s;
    s = document.createElement('canvas'); const R = 32; s.width = s.height = R * 2; const x = s.getContext('2d');
    if (kind === 'glint') {
      // a lens glint: a small hot core and two hairline rays that fade out, tinted by the colour
      const g = x.createRadialGradient(R, R, 0, R, R, R * 0.28); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, `rgba(${col},.75)`); g.addColorStop(1, `rgba(${col},0)`);
      x.fillStyle = g; x.beginPath(); x.arc(R, R, R * 0.28, 0, TAU); x.fill();
      for (const [w, h] of [[R * 2, 1.4], [1.4, R * 2]]) {
        const lg = w > h ? x.createLinearGradient(0, R, R * 2, R) : x.createLinearGradient(R, 0, R, R * 2);
        lg.addColorStop(0, `rgba(${col},0)`); lg.addColorStop(0.5, 'rgba(255,255,255,.95)'); lg.addColorStop(1, `rgba(${col},0)`);
        x.fillStyle = lg; x.fillRect(R - w / 2, R - h / 2, w, h);
      }
    } else {
      const g = x.createRadialGradient(R, R, 0, R, R, R); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.22, `rgba(${col},.85)`); g.addColorStop(0.5, `rgba(${col},.25)`); g.addColorStop(1, `rgba(${col},0)`);
      x.fillStyle = g; x.fillRect(0, 0, R * 2, R * 2);
    }
    this.sprites.set(k, s); return s;
  }
  add(o) { if (this.off || this.p.length >= MAX_P) return null; this.p.push(o); this.peak = Math.max(this.peak, this.p.length); return o; }
  /** sparks: streaks thrown from (x, y), speed px/s, spread around angle a (rad), gravity px/s2 */
  sparks(x, y, n, { cols, speed = 300, a = -Math.PI / 2, spread = Math.PI, g = 500, life = [0.5, 1.1], size = [1.4, 3] } = {}) {
    n = this.room(n);
    for (let i = 0; i < n; i++) {
      const an = a + rnd(-spread / 2, spread / 2), v = speed * rnd(0.45, 1.15);
      this.add({ t: 'spark', x, y, vx: Math.cos(an) * v, vy: Math.sin(an) * v, g, drag: 1.6, life: rnd(...life), age: 0, s: rnd(...size), col: pick(cols) });
    }
  }
  glints(x, y, n, { cols, r = 120, life = [0.5, 1.2], size = [8, 18], rise = 20 } = {}) {
    n = this.room(n);
    for (let i = 0; i < n; i++) {
      const an = rnd(0, TAU), d = Math.sqrt(Math.random()) * r;
      this.add({ t: 'glint', x: x + Math.cos(an) * d, y: y + Math.sin(an) * d * 1.3, vx: 0, vy: -rnd(0, rise), g: 0, drag: 0, life: rnd(...life), age: -rnd(0, 0.25), s: rnd(...size), col: pick(cols), rot: rnd(0, 1) });
    }
  }
  dust(x, y, n, { cols = ['235,236,242'], r = 80, speed = 60 } = {}) {
    n = this.room(n);
    for (let i = 0; i < n; i++) {
      const an = rnd(0, TAU);
      this.add({ t: 'dot', x: x + rnd(-r, r), y: y + rnd(-r * 0.3, r * 0.3), vx: Math.cos(an) * speed, vy: Math.sin(an) * speed - 30, g: 40, drag: 2.2, life: rnd(0.5, 0.9), age: 0, s: rnd(3, 7), col: pick(cols) });
    }
  }
  /** a point on the perimeter of rect {x, y, w, h} (uniform by length), with its outward normal */
  edgePoint(r, pad = 0) {
    const P = 2 * (r.w + r.h); let d = Math.random() * P;
    if (d < r.w) return [r.x + d, r.y - pad, 0, -1];
    d -= r.w; if (d < r.h) return [r.x + r.w + pad, r.y + d, 1, 0];
    d -= r.h; if (d < r.w) return [r.x + r.w - d, r.y + r.h + pad, 0, 1];
    d -= r.w; return [r.x - pad, r.y + r.h - d, -1, 0];
  }
  /** sparks thrown from the card's edge outward (never from its centre, which is a face) */
  burstRect(r, n, { cols, speed = 380, g = 260, life = [0.6, 1.2], size = [1.4, 3], spread = 1.1 } = {}) {
    n = this.room(n);
    for (let i = 0; i < n; i++) {
      const [x, y, nx, ny] = this.edgePoint(r, 2), a = Math.atan2(ny, nx) + rnd(-spread / 2, spread / 2), v = speed * rnd(0.45, 1.15);
      this.add({ t: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g, drag: 1.6, life: rnd(...life), age: 0, s: rnd(...size), col: pick(cols) });
    }
  }
  /** lens glints on a ring round the card, from its frame band outward (pad px) */
  glintsRing(r, n, { cols, pad = 26, life = [0.5, 1.2], size = [7, 15], rise = 18 } = {}) {
    n = this.room(n);
    for (let i = 0; i < n; i++) {
      const [x, y] = this.edgePoint(r, rnd(-4, pad));
      this.add({ t: 'glint', x, y, vx: 0, vy: -rnd(0, rise), g: 0, drag: 0, life: rnd(...life), age: -rnd(0, 0.25), s: rnd(...size), col: pick(cols), rot: rnd(0, 1) });
    }
  }
  /** concert confetti: paper strips fired from a cannon at (x, y) toward angle a, fluttering as they fall */
  confetti(x, y, n, { cols, a = -Math.PI / 2, spread = 0.7, speed = 900 } = {}) {
    n = this.room(n);
    for (let i = 0; i < n; i++) {
      const an = a + rnd(-spread / 2, spread / 2), v = speed * rnd(0.55, 1.1);
      this.add({ t: 'paper', x, y, vx: Math.cos(an) * v, vy: Math.sin(an) * v, g: 520, drag: 2.4, life: rnd(1.6, 2.6), age: -rnd(0, 0.12), w: rnd(4, 7), h: rnd(9, 15), col: pick(cols), ph: rnd(0, TAU), spin: rnd(5, 11), rot: rnd(0, TAU), vr: rnd(-4, 4) });
    }
  }
  /** shards that fly out, then home to (tx, ty) and call onArrive */
  shards(pieces, tx, ty, onArrive) {
    for (const s of pieces) {
      if (this.p.length >= MAX_P) { onArrive && onArrive(); continue; }
      this.add({ t: 'home', x: s.x, y: s.y, sx: s.x, sy: s.y, mx: s.x + s.dx, my: s.y + s.dy, tx, ty, life: s.life, age: -s.delay, s: s.size, col: s.col, rot: s.rot, onArrive });
    }
  }
  motes(n, cols) {
    n = this.room(n);
    for (let i = 0; i < n; i++) this.add({ t: 'mote', x: rnd(0, this.w), y: rnd(0, this.h), vx: rnd(-4, 4), vy: -rnd(5, 15), g: 0, drag: 0, life: 1e9, age: rnd(0, 9), s: rnd(1.4, 3.2), col: pick(cols), z: rnd(0.3, 1) });
  }
  clearMotes() { this.p = this.p.filter((q) => q.t !== 'mote'); }
  clear() { this.p = this.p.filter((q) => q.t === 'mote'); }
  tick(dt, px = 0, py = 0) {
    const x = this.x; x.clearRect(0, 0, this.w, this.h);
    if (!this.p.length) { this.inMask = 0; return; }
    const sdt = dt * this.slow;
    x.globalCompositeOperation = 'lighter';
    const keep = [];
    for (const q of this.p) {
      q.age += q.t === 'mote' ? dt : sdt;
      if (q.age < 0) { keep.push(q); continue; }
      if (q.age > q.life) { if (q.t === 'home' && q.onArrive) q.onArrive(); continue; }
      const k = q.age / q.life;
      if (q.t === 'home') {
        // two legs: a burst out, then an accelerating home to the counter
        const u = Math.min(1, k / 0.32), w = k < 0.32 ? 0 : Math.pow((k - 0.32) / 0.68, 2.2);
        const ox = q.sx + (q.mx - q.sx) * (1 - Math.pow(1 - u, 3)), oy = q.sy + (q.my - q.sy) * (1 - Math.pow(1 - u, 3));
        q.x = ox + (q.tx - ox) * w; q.y = oy + (q.ty - oy) * w;
        const s = q.s * (1 - w * 0.85);
        x.globalCompositeOperation = 'source-over';
        x.save(); x.translate(q.x, q.y); x.rotate(q.rot + k * 6); x.fillStyle = q.col; x.globalAlpha = 0.95;
        x.beginPath(); x.moveTo(0, -s); x.lineTo(s * 0.9, s * 0.35); x.lineTo(-s * 0.4, s * 0.7); x.closePath(); x.fill();
        x.strokeStyle = 'rgba(255,255,255,.7)'; x.lineWidth = 0.8; x.beginPath(); x.moveTo(0, -s); x.lineTo(s * 0.9, s * 0.35); x.stroke(); x.restore();
        x.globalCompositeOperation = 'lighter';
        keep.push(q); continue;
      }
      const dr = Math.exp(-q.drag * sdt);
      q.vx *= dr; q.vy = q.vy * dr + q.g * sdt; q.x += q.vx * sdt; q.y += q.vy * sdt;
      if (q.t === 'mote') {
        if (q.y < -10) { q.y = this.h + 10; q.x = Math.random() * this.w; }
        const tw = 0.35 + 0.35 * Math.sin(q.age * 2.1 + q.x);
        x.globalAlpha = tw * q.z; const s = this.sprite(q.col);
        const d = q.s * 4; x.drawImage(s, q.x + px * 20 * q.z - d / 2, q.y + py * 14 * q.z - d / 2, d, d);
        keep.push(q); continue;
      }
      const fade = k < 0.15 ? k / 0.15 : 1 - Math.pow((k - 0.15) / 0.85, 1.6);
      if (q.t === 'spark') {
        x.globalAlpha = Math.max(0, fade); x.strokeStyle = `rgba(${q.col},1)`; x.lineWidth = q.s; x.lineCap = 'round';
        x.beginPath(); x.moveTo(q.x, q.y); x.lineTo(q.x - q.vx * 0.03, q.y - q.vy * 0.03); x.stroke();
        const s = this.sprite(q.col); const d = q.s * 7; x.drawImage(s, q.x - d / 2, q.y - d / 2, d, d);
      } else if (q.t === 'glint') {
        const tw = Math.sin(Math.min(1, k) * Math.PI); x.globalAlpha = tw; const s = this.sprite(q.col, 'glint'); const d = q.s * (0.6 + tw * 0.6);
        x.save(); x.translate(q.x, q.y); x.rotate(q.rot); x.drawImage(s, -d, -d, d * 2, d * 2); x.restore();
      } else if (q.t === 'dot') {
        x.globalAlpha = Math.max(0, fade) * 0.8; const s = this.sprite(q.col); const d = q.s * 3; x.drawImage(s, q.x - d / 2, q.y - d / 2, d, d);
      } else if (q.t === 'paper') {
        // the strip turns: its height follows a cosine, so it flashes as it faces the light
        q.rot += q.vr * sdt; const fl = Math.cos(q.ph + q.age * q.spin);
        x.globalCompositeOperation = 'source-over'; x.globalAlpha = Math.max(0, Math.min(1, (1 - k) * 2.2));
        x.save(); x.translate(q.x, q.y); x.rotate(q.rot); x.fillStyle = q.col; x.fillRect(-q.w / 2, (-q.h / 2) * fl, q.w, q.h * fl);
        if (fl > 0.82) { x.fillStyle = 'rgba(255,255,255,.55)'; x.fillRect(-q.w / 2, (-q.h / 2) * fl, q.w, q.h * fl); }
        x.restore(); x.globalCompositeOperation = 'lighter';
        if (q.y > this.h + 30) continue;
      }
      keep.push(q);
    }
    x.globalAlpha = 1;
    // the keep-out: every face on screen (its card rect, minus a thin frame band) is erased from the particle layer, so nothing is
    // ever drawn over a photo, whatever its speed, gravity or age (the hard rule, enforced here, not trusted to emission angles)
    if (this.masks.length) {
      let n = 0;
      for (const q of keep) for (const m of this.masks) if (q.x > m.x && q.x < m.x + m.w && q.y > m.y && q.y < m.y + m.h) { n++; break; }
      this.inMask = n;
      x.globalCompositeOperation = 'destination-out'; x.fillStyle = '#000';
      for (const m of this.masks) { x.beginPath(); if (x.roundRect) x.roundRect(m.x, m.y, m.w, m.h, m.r || 0); else x.rect(m.x, m.y, m.w, m.h); x.fill(); }
    } else this.inMask = 0;
    x.globalCompositeOperation = 'source-over';
    this.p = keep;
  }
}
