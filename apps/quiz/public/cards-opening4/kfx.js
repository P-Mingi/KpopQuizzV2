/* KpopQuiz code: the light of the v4 pack opening, from the KpopCards kit made for KpopQuiz (docs/chantier/cards-v4, fx/kfx.js). No outside author.
   Everything below these two lines is the kit file byte for byte (opening4.test.ts pins both hashes). */
/* kfx.js: the light of the KpopCards opening. Plain script, no dependency, one canvas.
   window.KFX.create(canvas, opts) -> { resize, charge, impact, burst, fuse, sweepSprite, sweep, track, stop, step, busy, stats, ... }
   WebGL: every sprite sits in one 512 px atlas made once at start; at most 3 draw calls per frame:
   what is behind the card, the card shaped hole, what is in front. Falls back to a 2D canvas.
   The canvas lies ON TOP of the card; light that must look "behind" is cut out by the hole. See NOTES.md. */
(function () {
  'use strict';
  var MAX = 260, MAXQ = 2600, TAU = Math.PI * 2, STRIDE = 10;

  /* ---------- small maths ---------- */
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function sm(a, b, v) { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function outCubic(t) { t = 1 - clamp(t, 0, 1); return 1 - t * t * t; }
  function outExpo(t) { return t >= 1 ? 1 : 1 - Math.pow(2, -10 * clamp(t, 0, 1)); }
  function inOut(t) { t = clamp(t, 0, 1); return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function hex(h) { var n = parseInt(h.slice(1), 16); return [(n >> 16) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; }
  function rng(seed) { var a = seed >>> 0; return function () { a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function lut(list) { // a looped smooth colour ramp, 256 steps
    var c = list.map(hex), n = c.length, o = new Float32Array(768);
    for (var i = 0; i < 256; i++) { var f = i / 256 * n, k = f | 0, t = f - k, a = c[k], b = c[(k + 1) % n]; t = t * t * (3 - 2 * t); for (var j = 0; j < 3; j++) o[i * 3 + j] = lerp(a[j], b[j], t); }
    return o;
  }
  var tmpC = [0, 0, 0], tmpD = [0, 0, 0];
  function pick(l, u, out) { var i = ((u - Math.floor(u)) * 256 | 0) * 3; out[0] = l[i]; out[1] = l[i + 1]; out[2] = l[i + 2]; return out; }

  /* ---------- colours, read on the six cards ---------- */
  var WHITE = [1, 1, 1], WARM = hex('#FFE9C4');
  var COL = {
    C: { a: hex('#DDE2FF'), b: hex('#AEB6F5') },
    U: { a: hex('#2FE6E0'), b: hex('#FF3DAE') },
    R: { a: hex('#8FB4FF'), b: hex('#FFA36B') },
    SR: { a: hex('#7FF0C8'), b: hex('#C49BFF') },
    UR: { a: hex('#FFC656'), b: hex('#FF9A2E') },
    L: { a: hex('#B79CFF'), b: hex('#5FE3FF') }
  };
  var GOLDS = ['#FFD873', '#F2B53A', '#FFE9A8', '#E09A22', '#FFC64A'].map(hex);
  var AMBER = ['#FFA21F', '#D8720C', '#F0921A'].map(hex); // the bloom adds up: deep amber gives gold, pale gold gives cream
  var PRISM = lut(['#FF5C7A', '#FFB257', '#FFF27A', '#6BF59A', '#5CDCFF', '#6E86FF', '#D27BFF']);
  var OIL = lut(['#FF4FB0', '#A05BFF', '#3D7BFF', '#2FE0DC', '#8DF08A', '#F4E36A', '#FF9A62']);
  var ERA = lut(['#5CF2BE', '#8FF5D6', '#B9B4FF', '#C98BFF', '#E3A6F7', '#8FE9E0']);
  var LUTS = { R: PRISM, L: OIL, SR: ERA };
  var SWEEP = { C: 'white', U: 'white', R: 'prismatic', SR: 'prismatic', UR: 'gold', L: 'prismatic' };
  /* default lengths in ms, exported so that the caller can line its own timeline up */
  var TIMES = {
    C: { charge: 240, tail: 700, sweepAt: 170, sweep: 380 }, U: { charge: 340, tail: 950, sweepAt: 180, sweep: 400 },
    R: { charge: 460, tail: 1700, sweepAt: 200, sweep: 520 }, SR: { charge: 700, tail: 1900, sweepAt: 260, sweep: 620 },
    UR: { charge: 1000, tail: 4200, sweepAt: 420, sweep: 720 }, L: { charge: 1450, tail: 6200, sweepAt: 620, sweep: 900 }
  };

  /* ---------- the atlas: name -> [x, y, w, h] in a 512 square ---------- */
  var S = {
    glow: [4, 4, 128, 128], rrglow: [140, 4, 128, 128], spark: [276, 4, 96, 96], glint: [380, 4, 124, 124],
    beam: [4, 140, 96, 160], ring: [108, 140, 128, 128], bokeh: [244, 140, 96, 96], fill: [348, 140, 64, 64], blade: [420, 140, 48, 120],
    streak: [108, 276, 160, 32], leaf: [276, 244, 64, 64], leaf2: [348, 212, 64, 64], shard: [4, 308, 64, 64], shard2: [76, 316, 64, 64],
    px: [148, 316, 16, 16], prof: [172, 316, 32, 16], silk: [212, 316, 32, 16], dot: [252, 316, 48, 48]
  };
  var atlasCanvas = null;
  function atlas() {
    if (atlasCanvas) return atlasCanvas;
    var cv = document.createElement('canvas'); cv.width = cv.height = 512;
    var cx = cv.getContext('2d', { willReadFrequently: true });
    function px(name, f, ss, whole) { // f(x, y) in -1..1 gives the alpha; symmetric sprites compute one quarter only
      var r = S[name], w = r[2], h = r[3], im = cx.createImageData(w, h), d = im.data, n = ss || 1, W2 = whole ? w : w / 2, H2 = whole ? h : h / 2;
      d.fill(255);
      for (var y = 0; y < H2; y++) for (var x = 0; x < W2; x++) {
        var a = 0; for (var q = 0; q < n * n; q++) a += f((x + (q % n + .5) / n) / w * 2 - 1, (y + ((q / n | 0) + .5) / n) / h * 2 - 1);
        a = clamp(a / (n * n), 0, 1) * 255 + .5; d[(y * w + x) * 4 + 3] = a;
        if (!whole) { d[(y * w + w - 1 - x) * 4 + 3] = a; d[((h - 1 - y) * w + x) * 4 + 3] = a; d[((h - 1 - y) * w + w - 1 - x) * 4 + 3] = a; }
      }
      cx.putImageData(im, r[0], r[1]);
    }
    var ab = Math.abs, ex = Math.exp;
    function hyp(x, y) { return Math.sqrt(x * x + y * y); }
    px('glow', function (x, y) { var r = hyp(x, y); if (r >= 1) return 0; var q = 1 - r; return .62 * q * q * (1 + r * .4) + .38 * ex(-r * r * 13) * sm(1, .8, r); });
    px('dot', function (x, y) { var r = hyp(x, y); return sm(.62, .3, r) * .8 + .3 * Math.pow(Math.max(0, 1 - r), 2); });
    px('rrglow', function (x, y) { // a rounded rectangle that glows outwards: 44 px of glow, 16 px radius, 8 px of middle
      var dx = Math.max(ab(x) * 64 - 4, 0), dy = Math.max(ab(y) * 64 - 4, 0), d = hyp(dx, dy) - 16; if (d <= 0) return 1; d /= 44; return d >= 1 ? 0 : Math.pow(1 - d, 2.6) * .82 + .18 * ex(-d * 16);
    });
    px('fill', function (x, y) { var dx = Math.max(ab(x) * 32 - 8, 0), dy = Math.max(ab(y) * 32 - 8, 0); return clamp(23.5 - hyp(dx, dy), 0, 1); }, 2);
    px('spark', function (x, y) { var p = .56, v = Math.pow(Math.pow(ab(x), p) + Math.pow(ab(y), p), 1 / p), r = hyp(x, y); return sm(1, .78, v) + .26 * Math.pow(Math.max(0, 1 - r), 3); }, 2);
    px('glint', function (x, y) { var ax = ab(x), ay = ab(y), qx = Math.max(0, 1 - ax), qy = Math.max(0, 1 - ay), r = hyp(x, y); return ex(-ay * 52 / (qx + .12)) * qx * qx + ex(-ax * 52 / (qy + .12)) * qy * qy * .9 + ex(-r * r * 110) * .9 + .16 * Math.pow(Math.max(0, 1 - r * 1.7), 2); }, 2);
    px('ring', function (x, y) { var r = hyp(x, y), d = (r - .86) / .035; return ex(-d * d) + (r < .86 ? .22 * Math.pow(r / .86, 7) : 0) * sm(1, .9, r); });
    px('bokeh', function (x, y) { var r = hyp(x, y); return sm(.95, .84, r) * (.42 + .4 * sm(.45, .86, r)); });
    px('beam', function (x, y) { var t = (1 - y) / 2, w = .07 + .86 * t, d = x / w; return ex(-d * d * 3.4) * Math.pow(1 - t, 1.25) * sm(0, .1, t) * sm(1, .85, ab(x)); }, 1, true);
    px('blade', function (x, y) { var w = Math.pow(1 - y * y, .42); return w < .02 ? 0 : sm(w, w * .45, ab(x)); }, 2);
    px('streak', function (x, y) { var t = (x + 1) / 2, w = .1 + .5 * t, d = y / w; return ex(-d * d * 3) * Math.pow(t, 2.1) * sm(1, .92, t); }, 1, true);
    px('prof', function (x) { return ex(-x * x * 7) * sm(1, .8, ab(x)); });
    px('silk', function (x) { var e = (ab(x) - .78) / .11; return sm(1, .9, ab(x)) * (.2 + .16 * (x + 1) / 2) + .75 * ex(-e * e) * (x > 0 ? 1 : .4); }, 1, true);
    px('px', function () { return 1; });
    function poly(name, pts, paint) { var r = S[name]; cx.save(); cx.translate(r[0], r[1]); cx.scale(r[2], r[3]); cx.beginPath(); pts.forEach(function (p, i) { cx[i ? 'lineTo' : 'moveTo'](p[0], p[1]); }); cx.closePath(); cx.clip(); paint(cx); cx.restore(); }
    function grad(c, x0, y0, x1, y1, st) { var g = c.createLinearGradient(x0, y0, x1, y1); st.forEach(function (s) { g.addColorStop(s[0], 'rgb(' + s[1] + ',' + s[1] + ',' + s[1] + ')'); }); return g; }
    // gold leaf: a torn thin sheet, creased; grey here is the shade of the metal
    poly('leaf', [[.03, .46], [.16, .27], [.4, .2], [.66, .11], [.97, .33], [.93, .58], [.74, .8], [.48, .89], [.2, .76]], function (c) {
      c.fillStyle = grad(c, 0, .25, 1, .65, [[0, 165], [.26, 245], [.3, 135], [.5, 225], [.62, 255], [.66, 150], [1, 215]]); c.fillRect(0, 0, 1, 1);
    });
    poly('leaf2', [[.03, .55], [.24, .34], [.55, .25], [.97, .4], [.82, .6], [.5, .75]], function (c) {
      c.fillStyle = grad(c, 0, .7, 1, .35, [[0, 180], [.44, 250], [.47, 145], [1, 225]]); c.fillRect(0, 0, 1, 1);
    });
    // cut glass: two facets and a bright edge
    poly('shard', [[.42, .02], [.72, .3], [.56, .98], [.3, .52]], function (c) { c.fillStyle = 'rgb(150,150,150)'; c.fillRect(0, 0, 1, 1); c.fillStyle = 'rgb(255,255,255)'; c.beginPath(); c.moveTo(.42, .02); c.lineTo(.72, .3); c.lineTo(.56, .98); c.lineTo(.48, .4); c.fill(); });
    poly('shard2', [[.5, .02], [.68, .6], [.46, .98], [.3, .36]], function (c) { c.fillStyle = 'rgb(255,255,255)'; c.fillRect(0, 0, 1, 1); c.fillStyle = 'rgb(165,165,165)'; c.beginPath(); c.moveTo(.5, .02); c.lineTo(.46, .98); c.lineTo(.3, .36); c.fill(); });
    return atlasCanvas = cv;
  }

  /* ---------- WebGL backend: two vertex arrays (behind, in front) ---------- */
  function GL(gl) {
    this.gl = gl; this.back = new Layer(); this.front = new Layer(); this.kind = 'webgl'; this.lost = false; this.build();
  }
  function Layer() { this.v = new Float32Array(MAXQ * 4 * STRIDE); this.n = 0; }
  Layer.prototype.vert = function (o, x, y, u, v, r, g, b, a, k, h) { var d = this.v; d[o] = x; d[o + 1] = y; d[o + 2] = u; d[o + 3] = v; d[o + 4] = r; d[o + 5] = g; d[o + 6] = b; d[o + 7] = a; d[o + 8] = k; d[o + 9] = h; };
  /* one sprite: centre, half axis a (along its width), half axis b (along its height); c at -a, d at +a. k: 0 adds light, 1 covers. h: white heart. */
  Layer.prototype.quad = function (s, x, y, ax, ay, bx, by, c, d, a, k, h) {
    if (this.n >= MAXQ || a <= .002) return; var o = this.n++ * 4 * STRIDE, u0 = s[0] / 512, v0 = s[1] / 512, u1 = u0 + s[2] / 512, v1 = v0 + s[3] / 512;
    this.vert(o, x - ax - bx, y - ay - by, u0, v0, c[0], c[1], c[2], a, k, h); this.vert(o + 10, x + ax - bx, y + ay - by, u1, v0, d[0], d[1], d[2], a, k, h);
    this.vert(o + 20, x - ax + bx, y - ay + by, u0, v1, c[0], c[1], c[2], a, k, h); this.vert(o + 30, x + ax + bx, y + ay + by, u1, v1, d[0], d[1], d[2], a, k, h);
  };
  /* a rounded rectangle in nine pieces: cs = corner in texture px, cc = corner in CSS px */
  Layer.prototype.nine = function (s, x, y, w, h, cs, cc, c, a, k, ht) {
    if (a <= .002) return; cc = Math.min(cc, w / 2, h / 2);
    var X = [x, x + cc, x + w - cc, x + w], Y = [y, y + cc, y + h - cc, y + h], U = [s[0], s[0] + cs, s[0] + s[2] - cs, s[0] + s[2]], V = [s[1], s[1] + cs, s[1] + s[3] - cs, s[1] + s[3]];
    for (var j = 0; j < 3; j++) for (var i = 0; i < 3; i++) this.quad([U[i], V[j], U[i + 1] - U[i], V[j + 1] - V[j]], (X[i] + X[i + 1]) / 2, (Y[j] + Y[j + 1]) / 2, (X[i + 1] - X[i]) / 2, 0, 0, (Y[j + 1] - Y[j]) / 2, c, c, a, k, ht);
  };
  /* one piece of a band of light between two points with their normals */
  Layer.prototype.seg = function (s, P, i, j, N, k, h, lim) {
    if (lim && P[i + 2] > 3) { this.half(s, P, i, j, N, k, h, -1, 1, 1); this.half(s, P, i, j, N, k, h, 1, Math.min(1, lim[i / 8] / P[i + 2]), Math.min(1, lim[j / 8] / P[j + 2])); return; }
    var a0 = P[i + 6], a1 = P[j + 6]; if (this.n >= MAXQ || a0 + a1 <= .004) return;
    var o = this.n++ * 4 * STRIDE, u0 = (s[0] + .5) / 512, u1 = (s[0] + s[2] - .5) / 512, v = (s[1] + s[3] / 2) / 512, w0 = P[i + 2], w1 = P[j + 2], m = i / 8 * 2, q = j / 8 * 2;
    this.vert(o, P[i] - N[m] * w0, P[i + 1] - N[m + 1] * w0, u0, v, P[i + 3], P[i + 4], P[i + 5], a0, k, h); this.vert(o + 10, P[i] + N[m] * w0, P[i + 1] + N[m + 1] * w0, u1, v, P[i + 3], P[i + 4], P[i + 5], a0, k, h);
    this.vert(o + 20, P[j] - N[q] * w1, P[j + 1] - N[q + 1] * w1, u0, v, P[j + 3], P[j + 4], P[j + 5], a1, k, h); this.vert(o + 30, P[j] + N[q] * w1, P[j + 1] + N[q + 1] * w1, u1, v, P[j + 3], P[j + 4], P[j + 5], a1, k, h);
  };
  /* half a band, from its middle line out to one side; wide light round a tight corner is cut on the mitre instead of folding over itself */
  Layer.prototype.half = function (s, P, i, j, N, k, h, d, w0, w1) {
    if (this.n >= MAXQ || P[i + 6] + P[j + 6] <= .004) return; var o = this.n++ * 4 * STRIDE, um = (s[0] + s[2] / 2) / 512, ue = d * (s[2] / 2 - .5) / 512, u = um + ue * w0, U = um + ue * w1, v = (s[1] + s[3] / 2) / 512, m = i / 4, q = j / 4; w0 *= d * P[i + 2]; w1 *= d * P[j + 2];
    this.vert(o, P[i], P[i + 1], um, v, P[i + 3], P[i + 4], P[i + 5], P[i + 6], k, h); this.vert(o + 10, P[i] + N[m] * w0, P[i + 1] + N[m + 1] * w0, u, v, P[i + 3], P[i + 4], P[i + 5], P[i + 6], k, h);
    this.vert(o + 20, P[j], P[j + 1], um, v, P[j + 3], P[j + 4], P[j + 5], P[j + 6], k, h); this.vert(o + 30, P[j] + N[q] * w1, P[j + 1] + N[q + 1] * w1, U, v, P[j + 3], P[j + 4], P[j + 5], P[j + 6], k, h);
  };
  GL.prototype.build = function () {
    var gl = this.gl;
    function sh(t, src) { var s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); return s; }
    var p = this.p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, 'attribute vec2 p;attribute vec2 u;attribute vec4 c;attribute vec2 k;uniform vec2 r;varying vec2 U;varying vec4 C;varying vec2 K;void main(){U=u;C=c;K=k;gl_Position=vec4(p.x/r.x*2.-1.,1.-p.y/r.y*2.,0.,1.);}'));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, 'precision highp float;uniform sampler2D t;varying vec2 U;varying vec4 C;varying vec2 K;void main(){vec4 x=texture2D(t,U);float a=x.a*C.a;vec3 c=mix(C.rgb,vec3(1.),K.y*x.a*x.a);' +
      // interleaved gradient noise: half a level of dither so wide soft light shows no bands on a dark ground
      'float n=fract(52.98*fract(dot(mod(gl_FragCoord.xy,64.),vec2(.0671,.00584))))-.5;gl_FragColor=vec4(max(c*x.rgb*C.a+n*step(.003,a)/255.,0.),a*K.x);}'));
    ['p', 'u', 'c', 'k'].forEach(function (n, i) { gl.bindAttribLocation(p, i, n); });
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error('kfx: ' + gl.getProgramInfoLog(p));
    gl.useProgram(p); this.r = gl.getUniformLocation(p, 'r');
    var t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas()); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    var ix = new Uint16Array(MAXQ * 6); for (var i = 0; i < MAXQ; i++) { var a = i * 6, b = i * 4; ix[a] = b; ix[a + 1] = b + 1; ix[a + 2] = b + 2; ix[a + 3] = b + 2; ix[a + 4] = b + 1; ix[a + 5] = b + 3; }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW);
    this.vb = [this.back, this.front].map(function (l) { var b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, l.v.byteLength, gl.DYNAMIC_DRAW); return b; });
    for (i = 0; i < 4; i++) gl.enableVertexAttribArray(i);
    gl.enable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.clearColor(0, 0, 0, 0);
  };
  GL.prototype.size = function (w, h, dpr) { this.gl.viewport(0, 0, this.gl.drawingBufferWidth, this.gl.drawingBufferHeight); this.gl.uniform2f(this.r, w, h); };
  GL.prototype.bind = function (i, l) { var gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, this.vb[i]); gl.bufferSubData(gl.ARRAY_BUFFER, 0, l.v.subarray(0, l.n * 4 * STRIDE)); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 40, 0); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 40, 8); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 40, 16); gl.vertexAttribPointer(3, 2, gl.FLOAT, false, 40, 32); };
  /* returns the number of draw calls */
  GL.prototype.flush = function (hole) {
    var gl = this.gl, n = 0, b = this.back, f = this.front, at = b.n;
    if (hole) b.nine(S.fill, hole.x, hole.y, hole.w, hole.h, 24, hole.r, WHITE, hole.a, 1, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (b.n) {
      this.bind(0, b); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      if (at) { gl.drawElements(gl.TRIANGLES, at * 6, gl.UNSIGNED_SHORT, 0); n++; }
      if (at && b.n > at) { gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA); gl.drawElements(gl.TRIANGLES, (b.n - at) * 6, gl.UNSIGNED_SHORT, at * 12); n++; }
    }
    if (f.n) { this.bind(1, f); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.drawElements(gl.TRIANGLES, f.n * 6, gl.UNSIGNED_SHORT, 0); n++; }
    b.n = f.n = 0; return n;
  };
  GL.prototype.clear = function () { this.back.n = this.front.n = 0; if (!this.lost) this.gl.clear(this.gl.COLOR_BUFFER_BIT); };

  /* ---------- 2D backend: same calls, recorded then drawn with tinted copies of the sprites ---------- */
  function C2(cx) { this.cx = cx; this.kind = '2d'; this.back = new Rec(this); this.front = new Rec(this); this.tints = {}; this.dpr = 1; atlas(); }
  function Rec() { this.q = []; this.n = 0; }
  Rec.prototype.quad = function (s, x, y, ax, ay, bx, by, c, d, a, k, h) { if (a <= .004) return; this.n++; this.q.push([0, s, x, y, ax, ay, bx, by, (c[0] + d[0]) / 2, (c[1] + d[1]) / 2, (c[2] + d[2]) / 2, a, k, h]); };
  Rec.prototype.nine = Layer.prototype.nine;
  Rec.prototype.seg = function (s, P, i, j, N, k, h, lim) {
    var a = (P[i + 6] + P[j + 6]) / 2, x = P[j] - P[i], y = P[j + 1] - P[i + 1], l = Math.sqrt(x * x + y * y) || .001, w = Math.max(1, (P[i + 2] + P[j + 2]) / 2), e = .5, m = i / 4, c = [P[i + 3], P[i + 4], P[i + 5]]; if (lim) w = Math.min(w, 13);
    this.quad(s, (P[i] + P[j]) / 2, (P[i + 1] + P[j + 1]) / 2, N[m] * w, N[m + 1] * w, x * e, y * e, c, c, a, k, h);
  };
  C2.prototype.size = function (w, h, dpr) { this.w = w; this.h = h; this.dpr = dpr; };
  C2.prototype.tint = function (s, r, g, b, h) {
    r = Math.round(r * 7) / 7; g = Math.round(g * 7) / 7; b = Math.round(b * 7) / 7; h = h > .3 ? 1 : 0;
    var key = s.join() + '|' + r.toFixed(2) + g.toFixed(2) + b.toFixed(2) + h, c = this.tints[key]; if (c) return c;
    c = document.createElement('canvas'); c.width = Math.ceil(s[2]); c.height = Math.ceil(s[3]); var x = c.getContext('2d'), im = atlas().getContext('2d').getImageData(s[0], s[1], c.width, c.height), d = im.data;
    for (var i = 0; i < d.length; i += 4) { var al = d[i + 3] / 255, m = h * al * al; d[i] *= lerp(r, 1, m); d[i + 1] *= lerp(g, 1, m); d[i + 2] *= lerp(b, 1, m); }
    x.putImageData(im, 0, 0); return this.tints[key] = c;
  };
  C2.prototype.play = function (l) {
    var cx = this.cx, D = this.dpr, q = l.q;
    for (var i = 0; i < q.length; i++) {
      var o = q[i];
      cx.globalCompositeOperation = o[12] > .5 ? 'source-over' : 'lighter'; cx.globalAlpha = Math.min(1, o[11]);
      var c = this.tint(o[1], o[8], o[9], o[10], o[13]), w = o[1][2] / 2, h = o[1][3] / 2;
      cx.setTransform(o[4] / w * D, o[5] / w * D, o[6] / h * D, o[7] / h * D, o[2] * D, o[3] * D); cx.drawImage(c, -w, -h);
    }
    q.length = 0; l.n = 0;
  };
  C2.prototype.flush = function (hole) {
    var cx = this.cx, n = this.back.n + this.front.n, D = this.dpr; cx.setTransform(1, 0, 0, 1, 0, 0); cx.globalCompositeOperation = 'source-over'; cx.clearRect(0, 0, cx.canvas.width, cx.canvas.height);
    this.play(this.back);
    if (hole) { var r = hole.r, x = hole.x, y = hole.y, w = hole.w, h = hole.h; cx.setTransform(D, 0, 0, D, 0, 0); cx.globalCompositeOperation = 'destination-out'; cx.globalAlpha = hole.a; cx.beginPath(); cx.moveTo(x + r, y); cx.arcTo(x + w, y, x + w, y + h, r); cx.arcTo(x + w, y + h, x, y + h, r); cx.arcTo(x, y + h, x, y, r); cx.arcTo(x, y, x + w, y, r); cx.fill(); }
    this.play(this.front); cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over'; return n;
  };
  C2.prototype.clear = function () { this.back.q.length = this.front.q.length = 0; this.back.n = this.front.n = 0; this.cx.setTransform(1, 0, 0, 1, 0, 0); this.cx.clearRect(0, 0, this.cx.canvas.width, this.cx.canvas.height); };

  /* ---------- the diagonal band that crosses the card ---------- */
  var bands = {};
  function band(kind) {
    if (!bands[kind]) {
      var c = document.createElement('canvas'), W = 256; c.width = W; c.height = 8; var x = c.getContext('2d'), im = x.createImageData(W, 8), col = [0, 0, 0];
      for (var i = 0; i < W; i++) {
        var u = i / (W - 1), a = .5 * sm(.1, .3, u) * sm(.82, .77, u) + .12 * sm(0, .3, u) * sm(1, .7, u) + .34 * sm(.86, .872, u) * sm(.905, .893, u); // body with a crisp front edge, then a thin second line
        if (kind === 'prismatic') { pick(PRISM, .02 + u * .9, col); for (var q = 0; q < 3; q++) col[q] = lerp(col[q], 1, .3); } else if (kind === 'gold') { col[0] = 1; col[1] = lerp(.74, .95, sm(.1, .75, u)); col[2] = lerp(.3, .78, sm(.1, .8, u)); } else col[0] = col[1] = col[2] = 1;
        for (var y = 0; y < 8; y++) { var p = (y * W + i) * 4; im.data[p] = col[0] * 255; im.data[p + 1] = col[1] * 255; im.data[p + 2] = col[2] * 255; im.data[p + 3] = a * 255; }
      }
      x.putImageData(im, 0, 0); bands[kind] = c;
    }
    var o = document.createElement('canvas'); o.width = 256; o.height = 8; o.getContext('2d').drawImage(bands[kind], 0, 0); o.className = 'kfx-band kfx-band-' + kind; o.setAttribute('aria-hidden', 'true'); return o;
  }

  /* ================================================================ */
  function create(canvas, opts) {
    opts = opts || {};
    var mq = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : null;
    function reduced() { return opts.reduced != null ? !!opts.reduced : !!(mq && mq.matches) || document.documentElement.classList.contains('rm'); }
    var rnd = rng(opts.seed || 7), solid = opts.ground === 'light' ? .85 : 0, B = null, W = 1, H = 1, OX = 0, OY = 0, raf = 0, last = 0, now = 0, slow = 0, quality = 1;
    var stats = { particles: 0, peak: 0, draws: 0, peakDraws: 0, quads: 0, frames: 0, ms: 0 };
    var P = [], live = 0, i; for (i = 0; i < MAX; i++) P.push({}); // the pool, live ones first
    var acts = [], hole = null, dim = { v: 0, shown: -1, plan: [] }, dimCol = [.012, .008, .022], safe = null;
    var pts = new Float32Array(8 * 200), nor = new Float32Array(400);

    if (opts.renderer !== '2d') { try { var g = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' }); if (g) B = new GL(g); } catch (e) { B = null; } }
    if (!B) { var c2 = canvas.getContext('2d'); if (!c2) { canvas = canvas.cloneNode(false); c2 = canvas.getContext('2d'); if (opts.canvas !== false && arguments[0].parentNode) arguments[0].parentNode.replaceChild(canvas, arguments[0]); } B = new C2(c2); }
    canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); B.lost = true; });
    canvas.addEventListener('webglcontextrestored', function () { B.lost = false; B.build(); resize(); if (!raf && (busy() || dim.v > 0)) draw(); });

    function resize() {
      var r = canvas.getBoundingClientRect(); W = r.width || innerWidth; H = r.height || innerHeight; OX = r.left; OY = r.top;
      var d = Math.min(opts.dpr || window.devicePixelRatio || 1, 1.5) * (quality < 1 ? .75 : 1); canvas.width = Math.round(W * d); canvas.height = Math.round(H * d); if (!B.lost) B.size(W, H, d);
    }
    resize();
    function box(r) { var w = r.w || r.width, h = r.h || r.height, x = r.x - OX, y = r.y - OY; return { x: x, y: y, w: w, h: h, cx: x + w / 2, cy: y + h / 2, r: w * (opts.radius || .042), u: clamp(w / 260, .45, 1.6) }; }
    function setHole(b, a) { hole = b ? { x: b.x + .5, y: b.y + .5, w: b.w - 1, h: b.h - 1, r: b.r, a: a == null ? 1 : a } : null; }
    /* an actor draws itself each frame from its own age; it is removed when draw returns false */
    function act(tag, dur, draw) { var a = { tag: tag, t: 0, dur: dur, draw: draw, off: -1, len: 1 }; acts.push(a); return a; }
    function release(tag, ms) { acts.forEach(function (a) { if (a.tag === tag && a.off < 0) { a.off = 0; a.len = Math.max(1, ms); } }); }
    function dimTo(v, ms, delay) { dim.plan.push({ v: v, ms: ms, wait: delay || 0, t: 0, from: null }); }

    /* ---------- particles ---------- */
    function add(o) {
      if (live >= MAX) return null; var p = P[live++];
      p.k = o.k || 'spark'; p.x = o.x; p.y = o.y; p.vx = o.vx || 0; p.vy = o.vy || 0; p.drag = o.drag == null ? 6 : o.drag; p.g = o.g || 0; p.t = -(o.wait || 0) / 1000; p.life = (o.life || 600) / 1000;
      p.s = o.s || 6; p.c = o.c || WHITE; p.a = o.a == null ? 1 : o.a; p.rot = o.rot || 0; p.vr = o.vr || 0; p.fl = o.fl || rnd() * TAU; p.vf = o.vf || 0; p.ph = rnd() * TAU; p.w = o.w || 1; p.hue = o.hue || 0; p.lut = o.lut || null; p.front = !!o.front; p.sp = o.sp || S.spark; p.tw = o.tw || 0; p.b = o.b || null; p.r0 = o.r0 || 0; p.glide = o.glide || 0; p.asp = o.asp || .7; return p;
    }
    function n(k) { return Math.max(1, Math.round(k * quality)); }
    /* a point on the edge of the card and the way out; q in 0..1 clockwise from the top left corner */
    var E = { x: 0, y: 0, nx: 0, ny: 0 };
    function edge(b, q) {
      var L = 2 * (b.w + b.h), d = (q - Math.floor(q)) * L, x, y;
      if (d < b.w) { x = b.x + d; y = b.y; } else if (d < b.w + b.h) { x = b.x + b.w; y = b.y + d - b.w; } else if (d < 2 * b.w + b.h) { x = b.x + b.w - (d - b.w - b.h); y = b.y + b.h; } else { x = b.x; y = b.y + b.h - (d - 2 * b.w - b.h); }
      var dx = (x - b.cx) / b.w, dy = (y - b.cy) / b.h * .92, m = Math.sqrt(dx * dx + dy * dy) || 1; E.x = x; E.y = y; E.nx = dx / m; E.ny = dy / m; return E;
    }
    /* light in front of the card fades as it nears the face: nothing covers it after the landing flash */
    function clear(x, y, pad) { if (!safe) return 1; var dx = Math.min(x - safe.x, safe.x + safe.w - x), dy = Math.min(y - safe.y, safe.y + safe.h - y), d = Math.min(dx, dy); return d <= 0 ? 1 : 1 - sm(0, pad || 14, d); }
    function drawP(p, dt) {
      p.t += dt; if (p.t < 0) return true; var q = p.t / p.life; if (q >= 1) return false;
      var L = p.front ? B.front : B.back, x, y, a, s, c = p.c, co, si;
      if (p.k === 'pull') { // drawn in: slow start, then it falls into the card; the trail follows the speed
        var e = Math.pow(q, 2.6), e2 = Math.pow(Math.max(0, q - .035), 2.6), r = p.r0 * (1 - e), r2 = p.r0 * (1 - e2), an = p.rot + p.w * e, an2 = p.rot + p.w * e2;
        x = p.b.cx + Math.cos(an) * r; y = p.b.cy + Math.sin(an) * r * 1.12; var X = p.b.cx + Math.cos(an2) * r2 - x, Y = p.b.cy + Math.sin(an2) * r2 * 1.12 - y, len = Math.sqrt(X * X + Y * Y) || .001;
        a = p.a * sm(0, .14, q) * sm(1, .9, q) * (.65 + .35 * Math.sin(p.ph + p.t * 17)); s = p.s * (1 - .35 * q); if (p.lut) c = pick(p.lut, p.hue + q * .5, tmpC);
        var st = Math.max(s, len * .75); X /= len; Y /= len;
        if (st > s * 1.8) L.quad(S.streak, x + X * st * .6, y + Y * st * .6, -X * st, -Y * st, -Y * s * .8, X * s * .8, c, c, a, solid, .7); else L.quad(S.dot, x, y, s, 0, 0, s, c, c, a, solid, .6);
        return true;
      }
      var dr = Math.exp(-p.drag * dt);
      if (p.k === 'leaf') { // a thin sheet in air: it swings, slides along its slope, and falls slower when flat
        var sw = Math.sin(p.ph + p.t * p.w), ease = sm(.12, .7, p.t); p.fl += p.vf * dt * (1 + 2.2 * Math.exp(-p.t * 3));
        p.vx = p.vx * dr + sw * p.glide * (1 - dr) * ease; p.vy = p.vy * dr + p.g * (1 - .5 * sw * sw) * (1 - dr) * ease; p.rot += (p.vr * Math.exp(-p.t * 2) + sw * .5) * dt;
      } else { p.vx *= dr; p.vy = p.vy * dr + p.g * dt; p.rot += p.vr * dt * (.25 + .75 * Math.exp(-p.t * 4)); }
      p.x += p.vx * dt; p.y += p.vy * dt; x = p.x; y = p.y; if (y > H + 30) return false;
      if (p.front) { var cl = clear(x, y); if (cl <= .01) return true; } else cl = 1;
      if (p.k === 'spark') {
        s = p.s * (q < .16 ? outCubic(q / .16) * 1.12 : lerp(1.12, 0, Math.pow((q - .16) / .84, 1.7))); a = p.a * sm(1, .8, q) * (p.tw ? 1 - p.tw * (.5 + .5 * Math.sin(p.ph + p.t * 21)) : 1) * cl; co = Math.cos(p.rot) * s; si = Math.sin(p.rot) * s;
        L.quad(p.sp, x, y, co, si, -si, co, c, c, a, solid, .85); if (p.s > 7) L.quad(S.glow, x, y, s * 1.7, 0, 0, s * 1.7, c, c, a * .4, solid, 0);
      } else if (p.k === 'streak') {
        var v = Math.sqrt(p.vx * p.vx + p.vy * p.vy) || 1, ln = Math.min(p.w, v * .13) * .5 + p.s * .6, ux = p.vx / v, uy = p.vy / v; a = p.a * sm(0, .06, q) * Math.pow(1 - q, 1.3) * cl;
        L.quad(S.streak, x - ux * ln, y - uy * ln, ux * ln, uy * ln, -uy * p.s, ux * p.s, c, c, a, solid, .8);
      } else if (p.k === 'leaf' || p.k === 'shard') {
        if (p.k === 'shard') p.fl += p.vf * dt * (.35 + .65 * Math.exp(-p.t * 2.4));
        var f = Math.cos(p.fl), gl = Math.pow(Math.abs(Math.cos(p.fl * .5 - .9 + p.ph)), 26), sq = Math.abs(f) * .94 + .06, d = c; a = p.a * sm(0, .05, q) * sm(1, .68, q) * cl; s = p.s * sm(0, .08, q);
        if (p.lut) { c = pick(p.lut, p.hue + p.fl * .11, tmpC); d = pick(p.lut, p.hue + .2 + p.fl * .11, tmpD); }
        co = Math.cos(p.rot); si = Math.sin(p.rot); var br = p.k === 'leaf' ? (p.lut ? .45 : .5) + .5 * Math.abs(f) : .3 + .55 * Math.abs(f);
        L.quad(p.sp, x, y, co * s, si * s, -si * s * sq * p.asp, co * s * sq * p.asp, c, d, a * br, p.k === 'leaf' && !p.lut ? .75 : solid, 0);
        if (gl > .03) { var gc = p.lut ? [c[0] * .4 + .6, c[1] * .4 + .6, c[2] * .4 + .6] : GOLDS[2]; L.quad(p.sp, x, y, co * s, si * s, -si * s * sq * p.asp, co * s * sq * p.asp, gc, gc, a * gl * (p.k === 'shard' ? .8 : .55), solid, 0); if (gl > .25) { var gs = s * (1.1 + 1.5 * gl); L.quad(S.glint, x, y, gs, 0, 0, gs, d, d, a * (gl - .25) * 1.15, solid, 1); } }
      } else if (p.k === 'bokeh') {
        a = p.a * sm(0, .16, q) * sm(1, .55, q) * (.72 + .28 * Math.sin(p.ph + p.t * p.w)) * cl; s = p.s * (.8 + .2 * outCubic(q * 3)) * (1 + .05 * Math.sin(p.ph + p.t * p.w * .8)); if (p.lut) { c = pick(p.lut, p.hue + p.t * .03, tmpC); d = pick(p.lut, p.hue + .12 + p.t * .03, tmpD); } else d = c;
        L.quad(p.sp, x, y, s, 0, 0, s, c, d, a, solid, 0);
      } else { // dust
        a = p.a * sm(0, .08, q) * sm(1, .5, q) * (.55 + .45 * Math.sin(p.ph + p.t * (5 + p.w * 4))) * cl; s = p.s; if (p.lut) c = pick(p.lut, p.hue, tmpC);
        L.quad(S.dot, x, y, s, 0, 0, s, c, c, a, solid, .7);
      }
      return true;
    }

    /* ---------- bands of light through points: pts = x y halfwidth r g b a z ---------- */
    function put(i, x, y, w, c, a, z) { i *= 8; pts[i] = x; pts[i + 1] = y; pts[i + 2] = w; pts[i + 3] = c[0]; pts[i + 4] = c[1]; pts[i + 5] = c[2]; pts[i + 6] = a; pts[i + 7] = z || 0; }
    function strip(sp, m, loop, h, both, lim) {
      for (var i = 0; i < m; i++) {
        var a = loop ? (i + m - 1) % m : Math.max(0, i - 1), b = loop ? (i + 1) % m : Math.min(m - 1, i + 1), dx = pts[b * 8] - pts[a * 8], dy = pts[b * 8 + 1] - pts[a * 8 + 1], l = Math.sqrt(dx * dx + dy * dy) || 1; nor[i * 2] = -dy / l; nor[i * 2 + 1] = dx / l;
      }
      for (i = 0; i < m - (loop ? 0 : 1); i++) { var j = (i + 1) % m; (both ? (pts[i * 8 + 7] + pts[j * 8 + 7] > 0 ? B.front : B.back) : B.front).seg(sp, pts, i * 8, j * 8, nor, solid, h, lim); }
    }
    /* the outline of the card grown by g px, from the bottom middle, clockwise: M points, twelve in each corner so it stays round.
       .s = place along the edge 0..1, .lim = how far light may reach inwards before it meets the light of the next side */
    var M = 128, CN = 12;
    function outline(b, g, more) {
      var o = new Float32Array(M * 2), x = b.x - g, y = b.y - g, w = b.w + 2 * g, h = b.h + 2 * g, r = b.r + g + (more || 0), a = w - 2 * r, v = h - 2 * r, k = Math.PI / 2 * r, T = 2 * (a + v) + 4 * k, free = M - 4 * CN, i = 0, run = 0, c, j;
      o.s = new Float32Array(M); o.lim = new Float32Array(M);
      function pt(X, Y, d, lim) { if (i < M) { o[i * 2] = X; o[i * 2 + 1] = Y; o.s[i] = d / T; o.lim[i++] = lim; } }
      var nh = Math.round(free * a / (2 * (a + v)) / 2), nv = (free - 4 * nh) / 2; // points of half a short side, points of a long side
      function side(x0, y0, x1, y1, m, len, half) { for (j = 0; j < m; j++) { var t = (j + (half < 0 ? 0 : .5)) / m, d = t * len, near = half < 0 ? len - d : half > 0 ? d : Math.min(d, len - d); pt(lerp(x0, x1, t), lerp(y0, y1, t), run + d, r + near); } run += len; }
      function corner(cx, cy, a0) { for (j = 0; j < CN; j++) { c = a0 + j / (CN - 1) * Math.PI / 2; pt(cx + Math.cos(c) * r, cy + Math.sin(c) * r, run + k * j / (CN - 1), r); } run += k; }
      side(x + w / 2, y + h, x + r, y + h, nh, a / 2, -1); corner(x + r, y + h - r, Math.PI / 2); side(x, y + h - r, x, y + r, Math.floor(nv), v, 0); corner(x + r, y + r, Math.PI);
      side(x + r, y, x + w / 2, y, nh, a / 2, 1); side(x + w / 2, y, x + w - r, y, nh, a / 2, -1); corner(x + w - r, y + r, -Math.PI / 2); side(x + w, y + r, x + w, y + h - r, Math.ceil(nv), v, 0); corner(x + w - r, y + h - r, 0); side(x + w - r, y + h, x + w / 2, y + h, nh, a / 2, 1);
      while (i < M) pt(x + w / 2 + (M - i) * .01, y + h, T, r + a / 2); return o;
    }
    function at(path, q) { q -= Math.floor(q); for (var i = 0; i < M - 1 && path.s[i + 1] < q; i++); var j = (i + 1) % M, t = clamp((q - path.s[i]) / ((j ? path.s[j] : 1) - path.s[i] || 1), 0, 1); E.x = lerp(path[i * 2], path[j * 2], t); E.y = lerp(path[i * 2 + 1], path[j * 2 + 1], t); return E; }
    function halo(L, b, g, c, a, h) { L.nine(S.rrglow, b.x - g, b.y - g, b.w + 2 * g, b.h + 2 * g, 60, g * 60 / 44, c, a, solid, h || 0); }
    function glow(L, x, y, rx, ry, c, a, h) { L.quad(S.glow, x, y, rx, 0, 0, ry, c, c, a, solid, h || 0); }
    /* an edge of light all round the card. f(q) sets colour and alpha through put */
    function rim(path, w, h, f) { for (var i = 0; i < M; i++) f(i, path.s[i], path[i * 2], path[i * 2 + 1], w); strip(S.prof, M, true, h, false, path.lim); }

    /* ---------- the build-up ---------- */
    function charge(id, rect, ms, o) {
      wake(); o = o || {}; var T = TIMES[id] ? TIMES[id].charge : 300; ms = ms || T; if (reduced()) return ms; tune();
      var b = box(rect), u = b.u, c = COL[id] || COL.C, i, k; safe = null; setHole(o.to ? null : b);
      if (id === 'C') act('charge', 1e9, function (t, d, f) { // a crisp slit of light that leaks from behind the top of the card
        var q = t / ms, e = sm(0, 1, q); halo(B.back, b, 26 * u + 10 * e, c.a, .6 * e * f, 0); glow(B.back, b.cx, b.y + 1, b.w * (.4 + .5 * e), 16 * u + 12 * e, WHITE, e * e * f, 1);
      });
      if (id === 'U') { act('charge', 1e9, function (t, d, f) { var q = clamp(t / ms, 0, 1); halo(B.back, b, 26 * u, c.a, .4 * sm(0, .8, q) * f); }); act('lamps', 1e9, function (t, d, f) { var q = t / ms; beams(b, 1, 1 - outCubic(q), .5 * sm(0, .8, q) * f); }); }
      if (id === 'R') {
        for (i = 0, k = n(16); i < k; i++) add({ k: 'pull', b: b, r0: (100 + rnd() * 110) * u, rot: i / k * TAU + rnd() * .3, w: 1.5, wait: rnd() * ms * .35, life: ms * .6, s: 4.6 * u, lut: PRISM, hue: rnd(), a: .95 });
        var pr = outline(b, 1.5);
        act('charge', 1e9, function (t, d, f) { var q = clamp(t / ms, 0, 1); halo(B.back, b, 26 * u, c.a, .2 * q * f); rim(pr, 3 + 9 * q, .12, function (i, s, x, y, w) { put(i, x, y, w * (.65 + .35 * Math.sin(s * TAU * 2 + t * .009)), pick(PRISM, s * 2 + t * .0012, tmpC), 1 * sm(.05, .7, q) * f); }); });
      }
      if (id === 'SR') act('charge', 1e9, function (t, d, f) { var q = t / ms; ribbons(b, q, 0, f); halo(B.back, b, 34 * u, pick(ERA, q * .6, tmpC), .4 * sm(.1, 1, q) * f); });
      if (id === 'UR') {
        dimTo(.76, ms * .34); dimCol = [.03, .017, .006];
        for (i = 0, k = n(110); i < k; i++) { var w = Math.pow(rnd(), .8) * .44; add({ k: 'pull', b: b, r0: 95 + rnd() * 150, rot: rnd() * TAU, w: .7 + rnd() * .8, wait: w * ms, life: (.8 - w) * ms * (.9 + rnd() * .1), s: 2.8 + rnd() * rnd() * 4.6, c: GOLDS[rnd() * 5 | 0] }); }
        var gp = outline(b, 1);
        act('charge', 1e9, function (t, d, f) { // the card takes the gold in, then goes almost dark for one beat
          var q = clamp(t / ms, 0, 1), e = sm(.12, .76, q) * (1 - .84 * sm(.78, .87, q)); halo(B.back, b, (26 + 34 * e) * u, c.a, .8 * e * f); glow(B.back, b.cx, b.cy, 150 * (.6 + .4 * e), 175 * (.6 + .4 * e), c.b, .5 * e * f);
          rim(gp, 1.7, .3, function (i, s, x, y, w) { put(i, x, y, w, GOLDS[0], (.25 + .5 * e) * sm(.2, .6, q) * f); });
        });
      }
      if (id === 'L') lineArt(o.to ? box(o.to) : b, ms, !!o.to);
      acts.forEach(function (a) { if (a.tag === 'charge' && a.off < 0) a.ms = id === 'L' ? 1e9 : ms; });
      return ms;
    }
    /* Stage: two lamps low on each side, cyan and magenta, that swing in on the card. Two wide soft cones, never a fan of rays. */
    function beams(b, e, open, a) {
      var y0 = H + 24, len = Math.max(H * .56, (y0 - b.cy) * .8);
      for (var s = -1; s < 2; s += 2) { var x0 = b.cx + s * W * .4, an = Math.atan2(b.cy - b.h * .1 - y0, b.cx + s * open * W * .75 - x0), dx = Math.cos(an), dy = Math.sin(an), wd = len * .3; B.back.quad(S.beam, x0 + dx * len * .92, y0 + dy * len * .92, -dy * wd, dx * wd, -dx * len, -dy * len, s < 0 ? COL.U.a : COL.U.b, s < 0 ? COL.U.a : COL.U.b, a * 1.5, solid, .25); }
    }
    /* Era: three ribbons on a helix round the card. open 0: wrapped; 1: far out, unrolled */
    function ribbons(b, q, open, f) {
      var K = 52, H2 = b.h * (1.12 + .7 * open), R = b.w * ((b.w > W * .45 ? .57 : .76) + .72 * open), u = b.u;
      for (var r = 0; r < 3; r++) {
        var head = open ? 1.5 : sm(0, 1, q) * 1.35 - r * .06, tail = open ? -.4 : head - 1.15, spin = q * 3.4 + r * TAU / 3;
        for (var i = 0; i < K; i++) {
          var s = i / (K - 1), th = s * TAU * (1.15 - .5 * open) + spin, z = Math.sin(th), x = b.cx + Math.cos(th) * R * (1 + .12 * Math.sin(s * 5 + r)), y = b.cy + H2 * (.5 - s) + z * R * (.2 + .1 * open) + (r - 1) * b.h * (.1 + .16 * open), tw = Math.cos(th * .8 + r * 2 + q * 2);
          var w = (3.5 + 13 * Math.abs(tw)) * u * (1 + .5 * open) * sm(0, .22, s) * sm(1, .78, s), a = sm(tail, tail + .3, s) * sm(head, head - .16, s) * (.55 + .6 * Math.abs(tw)) * (z > 0 ? 1 : .6) * f; if (open) a *= clear(x, y, 20);
          put(i, x, y, Math.max(.8, w), pick(ERA, r * .33 + s * .4 + q * .1, tmpC), a, z);
        }
        strip(S.silk, K, false, .1, true);
      }
    }
    /* Full Art: a hairline draws the card out of the black, two pens from the bottom that meet at the top; then the oil film runs in */
    function lineArt(b, ms, big) {
      var u = b.u, path = outline(b, 0); dimCol = [.006, .003, .012]; dimTo(.95, ms * .2);
      act('charge', 1e9, function (t, d, f) {
        var q = clamp(t / ms, 0, 1.2), pen = inOut((q - .1) / .42), flow = sm(.4, .82, q) * 1.25, rest = 1 - .72 * sm(.82, .93, q), i, s, side, wob;
        function pass(w, al, sp, h, white) {
          for (i = 0; i < M; i++) {
            s = path.s[i]; side = s < .5 ? s * 2 : (1 - s) * 2; wob = .5 + .5 * Math.sin(s * TAU * 3 - t * .0042); var on = sm(pen * 1.03, pen * 1.03 - .03, side) * (pen > 0 ? 1 : 0), fl = sm(flow, flow - .25, side), a = white ? al * on * (1 - .35 * fl) : al * fl * (.45 + .55 * wob);
            put(i, path[i * 2], path[i * 2 + 1], white ? w : w * (.55 + .45 * wob), white ? WHITE : pick(OIL, s * 2 + t * .00022, tmpC), a * f);
          }
          strip(sp, M, true, h, false, path.lim);
        }
        if (flow > 0) { pass(26 * u, .5 * rest, S.prof, 0, false); pass(5.5 * u, .95 * rest, S.prof, .25, false); } // two widths of colour under the hairline
        pass(1.5, .95 * (.45 + .55 * rest), S.prof, .5, true);
        if (pen > 0 && pen < 1) for (i = 0; i < 2; i++) { var e = at(path, i ? 1 - pen / 2 : pen / 2); var gs = 26 * u + 10; B.front.quad(S.glint, e.x, e.y, gs, 0, 0, gs, COL.L.b, COL.L.b, f * sm(1, .9, pen) + .0, solid, 1); glow(B.front, e.x, e.y, 34 * u, 34 * u, COL.L.a, .55 * f); }
        var m = sm(.5, .54, q) * sm(.68, .54, q); if (m > 0) B.front.quad(S.glint, b.cx, b.y, (40 + 70 * m) * u, 0, 0, 30 * u * m + 4, WHITE, WHITE, m * f, solid, 1); // the two pens meet
        if (big) { glow(B.back, b.cx, b.cy, b.w * .9, b.h * .75, pick(OIL, .22 + t * .00012, tmpC), .1 * sm(.45, .8, q) * rest * f); }
      });
    }

    /* ---------- the landing ---------- */
    /* white on the card only: full for 40 ms, gone at 118 ms */
    function flash(b, a, c) { if (opts.flash === false) return; act('flash', 118, function (t) { var o = b.w * .022 * (1 - sm(0, 60, t)); B.front.nine(S.fill, b.x - o, b.y - o, b.w + 2 * o, b.h + 2 * o, 24, b.r + o, c || WHITE, a * (t < 40 ? 1 : 1 - outCubic((t - 40) / 78) * .999), 1, 0); }); }
    function impact(id, rect) {
      wake(); var b = box(rect), u = b.u, c = COL[id] || COL.C; release('charge', 40); release('lamps', 120); setHole(b); safe = { x: b.x + b.w * .035, y: b.y + b.w * .035, w: b.w * .93, h: b.h - b.w * .07 };
      if (reduced()) { act('soft', 200, function (t) { halo(B.back, b, 46 * u, c.a, .5 * Math.sin(t / 200 * Math.PI)); }); return; }
      if (id === 'C') { flash(b, .82); act('hit', 420, function (t) { var q = t / 420, f = Math.pow(1 - q, 2); halo(B.back, b, (30 + 16 * outCubic(q)) * u, c.a, .95 * f, .6); }); }
      if (id === 'U') {
        flash(b, .84); act('hit', 900, function (t) {
          var q = t / 900, f = Math.pow(1 - q, 1.8), d = 13 * outExpo(q * 1.6) * u; beams(b, 1, .9 * outCubic(q), .72 * f);
          B.back.nine(S.rrglow, b.x - 46 * u - d, b.y - 40 * u, b.w + 92 * u, b.h + 80 * u, 60, 60 * u, c.a, .85 * f, solid, .1); B.back.nine(S.rrglow, b.x - 46 * u + d, b.y - 40 * u, b.w + 92 * u, b.h + 80 * u, 60, 60 * u, c.b, .85 * f, solid, .1);
        });
      }
      if (id === 'R') {
        flash(b, .86); var pr = outline(b, 1); act('hit', 900, function (t) {
          var q = t / 900, f = Math.pow(1 - q, 1.7), g = outExpo(q * 1.3); // the white light splits: a bright rim and a wide soft band of spectrum that leaves it
          halo(B.back, b, 34 * u, WHITE, .5 * f * f, .2);
          for (var k = 0; k < 2; k++) { rim(k ? outline(b, 1 + 34 * g * u, 46 * g * u) : pr, (k ? 18 + 20 * g : 4.5) * u, k ? 0 : .3, function (i, s, x, y, w) { put(i, x, y, w, pick(PRISM, s * 2 + q * .3 + k * .08, tmpC), (k ? .62 : .95) * f * f); }); }
        });
      }
      if (id === 'SR') {
        flash(b, .86, hex('#F6FFFB')); act('hit', 1700, function (t) { var q = t / 1700, f = Math.pow(1 - q, 1.5), o = inOut(.18 + q * .82) - inOut(.18); ribbons(b, 1 + outCubic(q) * .55, .02 + o, Math.pow(1 - q, 1.1)); halo(B.back, b, (44 + 20 * outCubic(q * 2)) * u, pick(ERA, .04 + q * .45, tmpC), .8 * f, .1); });
      }
      if (id === 'UR') {
        flash(b, .9, hex('#FFF6DC')); dim.plan.length = 0; dimTo(.62, 500); if (!opts.holdDim) dimTo(0, 1500, 2100); var gp = outline(b, 1);
        act('hit', 2600, function (t) { // the bloom opens warm and takes its time
          var q = t / 2600, r = sm(0, 90, t), f = r * (.66 * Math.exp(-t / 330) + .34 * Math.pow(1 - q, 1.6)), g = outCubic(t / 900);
          halo(B.back, b, (46 + 40 * g) * u, AMBER[0], .62 * f, .12); glow(B.back, b.cx, b.cy, b.w * (1.55 + .7 * g), b.h * (1.25 + .4 * g), AMBER[1], .95 * f); glow(B.back, b.cx, b.cy, b.w * (1.05 + .35 * g), b.h * (.88 + .2 * g), AMBER[2], .5 * f);
          rim(gp, 2.2 * u, .25, function (i, s, x, y, w) { var run = Math.pow(.5 + .5 * Math.cos((s - t / 1500 - .5) * TAU * 2), 14); put(i, x, y, w * (1 + run), GOLDS[0], clamp(f * .8 + run * .9 * Math.pow(1 - q, .8), 0, 1) * sm(70, 150, t)); });
        });
      }
      if (id === 'L') {
        flash(b, .92); dim.plan.length = 0; dimTo(.8, 700); if (!opts.holdDim) dimTo(0, 1900, 3300); var lp = outline(b, 0), D = Math.sqrt(W * W + H * H) * .56;
        // the bloom: five soft fields of oil colour round the card, one breath each, that slowly change place
        var F = [[-.55, -.4, .02], [.58, -.34, .3], [-.58, .5, .5], [.55, .6, .88], [0, -.66, .16]];
        act('hit', 6000, function (t) {
          var r = sm(0, 110, t), q = t / 6000, env = r * (.62 * Math.exp(-t / 420) + .38 * sm(1, .42, q)), g = outExpo(t / 1500);
          for (var i = 0; i < 5; i++) { var m = F[i], br = 1 + .16 * Math.sin(t * .00165 + i * 1.7) * sm(500, 1500, t), an = t * .00016; pick(OIL, m[2] + t * .00004, tmpC); glow(B.back, b.cx + (m[0] * Math.cos(an) - m[1] * Math.sin(an) * .6) * b.w * (.7 + .5 * g), b.cy + (m[1] * Math.cos(an) + m[0] * Math.sin(an) * .6) * b.h * (.7 + .45 * g), b.w * 1.02 * br, b.w * 1.12 * br, tmpC, .86 * env); }
          halo(B.back, b, (40 + 26 * g) * u, WHITE, .85 * r * Math.exp(-t / 260), .5);
          rim(lp, 3 * u, .35, function (i, s, x, y, w) { var wob = .5 + .5 * Math.sin(s * TAU * 3 - t * .0021); put(i, x, y, w * (.6 + .7 * wob), pick(OIL, s * 2 + .32 + t * .00022, tmpC), clamp(env * (.55 + .75 * wob) * 1.2, 0, 1) * sm(70, 150, t)); });
        });
        act('hit', 620, function (t) { // one shockwave, thin, with the film's colours along it
          var q = t / 620, e = outCubic(q * .96), R = lerp(b.w * .5, D * 1.12, e), a = Math.pow(1 - q, 1.5) * sm(0, 40, t), K = 96, i;
          for (i = 0; i < K; i++) { var s = i / K, x = b.cx + Math.cos(s * TAU) * R, y = b.cy + Math.sin(s * TAU) * R; put(i, x, y, (16 + 34 * e) * u, pick(OIL, s * 2 + q * .4, tmpC), a * .8 * clear(x, y, 10)); } strip(S.prof, K, true, .3);
          for (i = 0; i < K; i++) { pts[i * 8 + 2] = 1.6; pts[i * 8 + 6] *= .75; pts[i * 8 + 3] = pts[i * 8 + 4] = pts[i * 8 + 5] = 1; } strip(S.prof, K, true, 0);
        });
      }
    }

    function impactNow(id, rect) { impact(id, rect); pend = 0; draw(); }

    /* ---------- the particles ---------- */
    function burst(id, rect) {
      wake(); if (reduced()) return; var b = box(rect), u = b.u, c = COL[id] || COL.C, i, k, e, v, dr, D;
      if (!safe) safe = { x: b.x + b.w * .035, y: b.y + b.w * .035, w: b.w * .93, h: b.h - b.w * .07 };
      function sparks(m, near, far, size, cols, life, wait) { // stars pushed out of the edge, big ones few
        var off = rnd(); m = n(m); if (solid) cols = [c.a, c.b]; for (i = 0; i < m; i++) { e = edge(b, off + (i + rnd() * .7) / m); dr = 6 + rnd() * 2; D = lerp(near, far, Math.pow(rnd(), 1.4)) * u; var big = i % 4 === 0; add({ x: e.x, y: e.y, vx: e.nx * D * dr, vy: e.ny * D * dr, drag: dr, front: true, s: size * u * (big ? 1.25 : .45 + rnd() * .4), c: cols[i % cols.length], life: life * (.7 + rnd() * .5), wait: (wait || 0) * rnd(), rot: (rnd() - .5) * .5, vr: (rnd() - .5) * 2, tw: big ? 0 : .35 }); }
      }
      if (id === 'C') sparks(13, 16, 62, 11, [WHITE, c.a], 560);
      if (id === 'U') {
        k = n(12); for (i = 0; i < k; i++) { var s = i % 2 ? 1 : -1, an = (-.62 + (i / k) * 1.05) + (rnd() - .5) * .16; dr = 5; D = (90 + rnd() * 110) * u; add({ k: 'streak', x: b.cx + s * b.w * .5, y: b.cy + Math.sin(an) * b.h * .62, vx: Math.cos(an) * s * D * dr, vy: Math.sin(an) * D * dr, drag: dr, front: true, s: (4 + rnd() * 3) * u, w: 130 * u, c: s < 0 ? c.a : c.b, life: 460 + rnd() * 260, wait: rnd() * 40 }); }
        sparks(14, 20, 80, 11, [c.a, WHITE, c.b], 680, 60);
      }
      if (id === 'R') {
        k = n(30); for (i = 0; i < k; i++) { e = edge(b, (i + rnd()) / k); dr = 4 + rnd() * 1.4; D = (22 + 110 * Math.pow(rnd(), 1.2)) * u; add({ k: 'shard', sp: i % 2 ? S.shard : S.shard2, x: e.x, y: e.y, vx: e.nx * D * dr, vy: e.ny * D * dr, drag: dr, g: 26, front: true, s: (9 + 9 * rnd() * rnd() + (i % 5 === 0 ? 12 : 0)) * u, asp: .9, lut: PRISM, hue: rnd(), life: 1000 + rnd() * 650, rot: rnd() * TAU, vr: (rnd() - .5) * 5, vf: (rnd() < .5 ? -1 : 1) * (7 + rnd() * 7) }); }
        sparks(7, 24, 90, 10, [WHITE, hex('#CFE4FF')], 720, 90);
      }
      if (id === 'SR') {
        k = n(26); for (i = 0; i < k; i++) { e = edge(b, (i + rnd()) / k); dr = 3; D = (20 + 90 * rnd()) * u; add({ k: 'dust', x: e.x, y: e.y, vx: e.nx * D * dr + e.ny * 60 * u, vy: e.ny * D * dr - e.nx * 60 * u, drag: dr, g: -8, front: true, s: (2.2 + rnd() * 2.6) * u, lut: ERA, hue: rnd(), life: 1100 + rnd() * 750 }); }
        sparks(12, 26, 96, 13, [hex('#E6FFF6'), hex('#EBDDFF'), WHITE], 860, 160);
      }
      if (id === 'UR') {
        k = n(52); for (i = 0; i < k; i++) { // leaf: thrown up and out, stopped by the air, then it comes down at its own pace
          e = edge(b, .5 * (i + rnd()) / k * 1.7 - .175); dr = 3.4 + rnd() * 1.4; D = (30 + 105 * rnd()) * u; var up = (15 + 105 * rnd()) * u, dep = rnd(); add({ k: 'leaf', sp: i % 3 ? S.leaf : S.leaf2, x: e.x, y: e.y, vx: e.nx * D * dr, vy: (e.ny * D * .5 - up) * dr, drag: dr, g: lerp(44, 92, dep), glide: 30 + 44 * rnd(), w: 1.7 + rnd() * 1.5, front: dep > .4, s: lerp(5.5, 15, dep * dep) * u, asp: .75 + rnd() * .35, c: GOLDS[i % 5], a: lerp(.6, 1, dep), life: 2300 + rnd() * 1700, wait: rnd() * 70, rot: rnd() * TAU, vr: (rnd() - .5) * 7, vf: (rnd() < .5 ? -1 : 1) * (2.6 + rnd() * 2.8) });
        }
        k = n(70); for (i = 0; i < k; i++) { e = edge(b, rnd()); dr = 3.2; D = (20 + 180 * Math.pow(rnd(), 1.5)) * u; add({ k: 'dust', x: e.x, y: e.y, vx: e.nx * D * dr, vy: e.ny * D * dr - 40, drag: dr, g: 13, front: true, w: rnd(), s: (1.2 + rnd() * 1.7) * u, c: GOLDS[rnd() * 5 | 0], life: 1200 + rnd() * 2000 }); }
        sparks(8, 20, 90, 13, [GOLDS[2], GOLDS[0]], 1000, 260);
      }
      if (id === 'L') {
        k = n(42); for (i = 0; i < k; i++) { e = edge(b, (i + rnd()) / k); dr = 3.2 + rnd(); D = (40 + 150 * Math.pow(rnd(), 1.1)) * u; dep = rnd(); add({ k: 'leaf', sp: [S.leaf2, S.shard2, S.leaf][i % 3], x: e.x, y: e.y, vx: e.nx * D * dr, vy: e.ny * D * dr - 20, drag: dr, g: lerp(-9, 17, rnd()), glide: 16 + 16 * rnd(), w: .9 + rnd() * .9, front: dep > .35, s: lerp(5, 15, dep * dep) * u, asp: .7, lut: OIL, hue: rnd(), a: lerp(.6, 1, dep), life: 3000 + rnd() * 2300, rot: rnd() * TAU, vr: (rnd() - .5) * 4, vf: (rnd() < .5 ? -1 : 1) * (1.3 + rnd() * 1.5) }); }
        k = n(16); for (i = 0; i < k; i++) { e = edge(b, (i + .5 * rnd()) / k); D = (30 + rnd() * 110) * u; add({ k: 'bokeh', sp: S.bokeh, x: e.x + e.nx * 10, y: e.y + e.ny * 10, vx: e.nx * D * 1.7, vy: e.ny * D * 1.7, drag: 1.7, g: -3, s: (9 + 26 * rnd() * rnd()) * u, lut: OIL, hue: rnd(), a: .2 + .22 * rnd(), w: 1.2 + rnd() * .9, life: 4200 + rnd() * 1700, wait: 120 + rnd() * 500 }); }
        k = n(40); for (i = 0; i < k; i++) { e = edge(b, rnd()); D = (20 + 190 * Math.pow(rnd(), 1.3)) * u; add({ k: 'dust', x: e.x, y: e.y, vx: e.nx * D * 3, vy: e.ny * D * 3, drag: 3, g: -4, front: true, w: rnd() * .6, s: (1.2 + rnd() * 1.6) * u, lut: OIL, hue: rnd(), life: 1800 + rnd() * 2600 }); }
        sparks(12, 26, 120, 15, [WHITE, hex('#E9F6FF')], 1100, 420);
      }
    }

    /* ---------- two copies become one: a blade of light, white, bloom ---------- */
    function fuse(rect, ms, id, o2) {
      wake(); ms = ms || 520; var b = box(rect), to = o2 && o2.to ? box(o2.to) : b, grow = (o2 && o2.ms) || 190, u = b.u, c = id && id !== 'C' ? COL[id].a : WARM; release('charge', 60); safe = null; setHole(null);
      if (reduced()) { act('soft', 200, function (t) { halo(B.back, b, 46 * u, c, .5 * Math.sin(t / 200 * Math.PI)); }); return ms; }
      var hit = ms * .62, tail = 520;
      act('fuse', hit + tail, function (t) {
        var q = t / hit, a, o;
        if (t < hit + 20) { // the blade: it opens tall at once, stays thin, then swells
          o = outExpo(q * 2.4); var wd = b.w * (.02 + .04 * o + .008 * Math.sin(t * .05) + .1 * Math.pow(q, 4)), hh = b.h * .5 * (.2 + .98 * o), sw = Math.pow(clamp((q - .74) / .26, 0, 1), 2.4);
          glow(B.back, b.cx, b.cy, b.w * (.5 + .5 * q), b.h * (.6 + .15 * q), c, .8 * sm(0, .2, q)); glow(B.front, b.cx, b.cy, wd * 4.5, hh * 1.05, c, .5, 0);
          B.front.quad(S.blade, b.cx, b.cy, wd, 0, 0, hh, c, c, 1, solid, 1); B.front.quad(S.blade, b.cx, b.cy, wd * .7, 0, 0, hh * .98, WHITE, WHITE, 1, .9, 1); B.front.quad(S.glint, b.cx, b.cy - hh * .86, b.w * .26, 0, 0, b.w * .12, c, c, .6 * o, solid, 1); B.front.quad(S.glint, b.cx, b.cy + hh * .86, b.w * .26, 0, 0, b.w * .12, c, c, .6 * o, solid, 1);
          if (sw > 0 && opts.flash !== false) { var fw = b.w * sw; B.front.nine(S.fill, b.cx - fw / 2, b.y, fw, b.h, 24, b.r, WHITE, .9 * sw, 1, 0); }
        }
        if (t >= hit - 34) { // white on the card for less than 120 ms, the bloom outside lives longer
          var s = t - hit, g = 1 - Math.pow(1 - clamp(s / grow, 0, 1), 3), k = b; if (s > 0) { if (o2 && o2.follow) k = box(o2.follow()); else if (to !== b) k = { x: lerp(b.x, to.x, g), y: lerp(b.y, to.y, g), w: lerp(b.w, to.w, g), h: lerp(b.h, to.h, g), r: lerp(b.r, to.r, g) }; setHole(k); safe = k; }
          a = s < 0 ? 0 : s < 34 ? 1 : 1 - outCubic((s - 34) / 72); if (a > 0 && opts.flash !== false) B.front.nine(S.fill, k.x, k.y, k.w, k.h, 24, k.r, WHITE, .94 * a, 1, 0);
          var f = s < 0 ? 0 : Math.pow(1 - s / tail, 2); halo(B.back, k, (30 + 26 * outCubic(s / 300)) * to.u, c, f, .5); glow(B.back, to.cx, to.cy, to.w * 1.15, to.h * .9, c, .7 * f);
        }
      });
      for (var i = 0, k = n(22); i < k; i++) { var s = rnd() < .5 ? -1 : 1, D = (24 + 70 * rnd()) * u; add({ k: i % 3 ? 'dust' : 'spark', x: b.cx + s * 4, y: b.cy + (rnd() - .5) * b.h * .96, vx: s * D * 5, vy: (rnd() - .5) * 150 * u, drag: 5, front: true, s: (i % 3 ? 2.2 : 7) * u, c: i % 2 ? c : WHITE, life: 260 + rnd() * 240, wait: rnd() * hit * .75 }); }
      later(hit, function () { var e, m = n(14), i; for (i = 0; i < m; i++) { e = edge(to, (i + rnd() * .6) / m); var D = (24 + 60 * rnd()) * u; add({ x: e.x, y: e.y, vx: e.nx * D * 7, vy: e.ny * D * 7, drag: 7, front: true, s: (i % 3 ? 5 : 11) * u, c: i % 2 ? WHITE : c, life: 420 + rnd() * 260 }); } });
      return ms;
    }
    function later(ms, fn) { var done = false; act('fuse', ms + 1, function (t) { if (!done && t >= ms) { done = true; fn(); } }); }

    /* ---------- the loop: it runs only while something moves ---------- */
    function busy() { return live > 0 || acts.length > 0 || dim.plan.length > 0; }
    function wake() { if (!opts.manual && !raf) { last = 0; raf = requestAnimationFrame(tick); } }
    function tune() { if (opts.quality) { quality = opts.quality; return; } var q = slow > 14 ? .6 : 1; if (q !== quality && !opts.manual) { quality = q; resize(); } }
    function tick(ts) {
      raf = 0; var dt = last ? ts - last : 1000 / 60; last = ts; slow = clamp(slow + (dt > 24 ? 1 : -.5), 0, 40); step(Math.min(dt, 100) * api.speed);
      if (busy()) raf = requestAnimationFrame(tick); else rest();
    }
    function rest() { if (dim.v < .004 || opts.dim) { B.clear(); setHole(null); safe = null; } stats.particles = 0; stats.draws = 0; if (opts.onrest) opts.onrest(); }
    var pend = 0;
    function step(ms) {
      var t0 = performance.now(), i, a, d; now += ms; pend = ms;
      for (i = 0; i < dim.plan.length; i++) { d = dim.plan[i]; if (d.wait > 0) { d.wait -= ms; continue; } if (d.from === null) d.from = dim.v; d.t += ms; dim.v = lerp(d.from, d.v, sm(0, d.ms, d.t)); if (d.t >= d.ms) { dim.plan.splice(i, 1); i--; } }
      if (opts.dim) { if (Math.abs(dim.v - dim.shown) > .002 || (dim.v === 0 && dim.shown !== 0)) { opts.dim.style.opacity = dim.v.toFixed(3); dim.shown = dim.v; } }
      for (i = acts.length - 1; i >= 0; i--) { a = acts[i]; a.t += ms; if (a.off >= 0) a.off += ms; if (a.tag === 'charge' && a.off < 0 && a.t >= a.ms) { a.off = 0; a.len = 90; if (hole && !safe) hole.f = 90; } if (a.t >= a.dur || a.off >= a.len || a.t > 1e4 || (a.tag === 'lamps' && a.t > 3000)) acts.splice(i, 1); }
      if (hole && hole.f) { hole.f -= ms; if (hole.f <= 0) hole = null; else hole.a = hole.f / 90; }
      draw(); stats.frames++; stats.ms = performance.now() - t0; if (opts.manual && !busy()) rest();
    }
    function draw() {
      var i, a, dt = pend / 1000; pend = 0;
      if (!opts.dim && dim.v > .003) B.back.quad(S.px, W / 2, H / 2, W * 4, 0, 0, H * 4, dimCol, dimCol, Math.min(dim.v, .82), 1, 0); // no element behind the card: the canvas dims all but the card
      for (i = 0; i < acts.length; i++) { a = acts[i]; a.draw(a.t, a, a.off < 0 ? 1 : 1 - a.off / a.len); }
      for (i = 0; i < live; i++) if (!drawP(P[i], dt)) { live--; var p = P[i]; P[i] = P[live]; P[live] = p; i--; }
      stats.particles = live; stats.peak = Math.max(stats.peak, live); stats.quads = B.back.n + B.front.n;
      if (B.lost) { B.back.n = B.front.n = 0; return; }
      stats.draws = B.flush(hole); stats.peakDraws = Math.max(stats.peakDraws, stats.draws);
    }
    function stop() { acts.length = 0; live = 0; dim.plan.length = 0; dim.v = 0; dim.shown = 0; if (opts.dim) opts.dim.style.opacity = '0'; if (raf) { cancelAnimationFrame(raf); raf = 0; } safe = null; setHole(null); B.clear(); stats.particles = 0; stats.draws = 0; }
    /* the caller may tell where the card is while it flies (values it already has, no layout read) */
    /* for good: gives the WebGL context back at once (a browser allows few) */
    function destroy() { stop(); opts.dim = null; var e = B.gl && !B.lost && B.gl.getExtension('WEBGL_lose_context'); if (e) e.loseContext(); }
    function track(rect) { setHole(rect ? box(rect) : null, rect && rect.a); }
    /* plays the band across el (the card, position relative or absolute). Transform only, removes itself. */
    function sweep(el, id, o) {
      o = o || {}; if (reduced() || !el.animate) return null; var T = TIMES[id] || TIMES.C, wrap = document.createElement('div'), s = sweepSprite(id); wrap.className = 'kfx-sweep'; wrap.style.cssText = 'position:absolute;inset:0;overflow:hidden;pointer-events:none;border-radius:' + (o.radius || '4.2% / 2.7%'); s.style.cssText = 'position:absolute;left:0;top:-15%;width:62%;height:130%;will-change:transform;transform:translate3d(-190%,0,0) skewX(-22deg)'; wrap.appendChild(s); el.appendChild(wrap);
      var an = s.animate([{ transform: 'translate3d(-190%,0,0) skewX(-22deg)' }, { transform: 'translate3d(250%,0,0) skewX(-22deg)' }], { duration: o.ms || T.sweep, delay: o.delay || 0, easing: 'cubic-bezier(.35,.05,.35,1)', fill: 'both' }); an.onfinish = an.oncancel = function () { wrap.remove(); }; return an;
    }
    function sweepSprite(id) { return band(SWEEP[id] || (id in { white: 1, prismatic: 1, gold: 1 } ? id : 'white')); }

    var api = { resize: resize, charge: charge, impact: impactNow, burst: burst, fuse: fuse, sweepSprite: sweepSprite, sweep: sweep, track: track, stop: stop, destroy: destroy, step: step, stats: stats, speed: opts.speed || 1, canvas: canvas, renderer: B.kind, set: function (k, v) { opts[k] = v; } };
    Object.defineProperty(api, 'busy', { get: busy }); Object.defineProperty(api, 'running', { get: function () { return raf !== 0; } }); return api;
  }
  window.KFX = { create: create, TIMES: TIMES, SWEEP: SWEEP };
})();
