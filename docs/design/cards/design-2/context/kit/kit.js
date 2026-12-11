// KpopCards reel UI kit: DOM builders for the real game's UI (cards, back, v7 pack, room, lobby, binder, v7 summary, phone bezel).
// ES module, no framework, no network: fonts and the mascot are local files next to this module, card photos are the paths of cards.json
// (resolved against the reel folder, one level up from this file). Every builder returns a detached DOM node sized in CSS pixels; append it,
// then await kitReady() before capturing a frame. Load kit.css on the page (it imports fonts.css).
// Sources: apps/quiz/src/components/cards/{card-art,lobby-view,binder-view,kc-shell,fav-star}.tsx, lib/cards/{rules,kc-themes,ui-palette,
// economy,ui-model}.ts, styles/cards/*.css, and the owner-validated v7 prototype pack-opening.html.

const HERE = new URL('./', import.meta.url);
let assetBase = new URL('../', import.meta.url);
/** Where card.file paths resolve from (default: the reel folder, the parent of ui/). */
export function setAssetBase(url) { assetBase = new URL(url, location.href); }
const MASCOT = new URL('./img/mascot.png', HERE).href;

/* ============================================================ the game's constants (lib/cards/rules.ts, kc-themes.ts) */
export const RARITIES = ['C', 'U', 'R', 'SR', 'UR', 'L'];
export const RARITY_LABEL = { C: 'Standard', U: 'Stage', R: 'Holo', SR: 'Era', UR: 'Gold', L: 'Full Art' };
export const EDITION_OF = { C: 'std', U: 'stage', R: 'holo', SR: 'era', UR: 'gold', L: 'full' };
export const RARITY_OF_EDITION = { std: 'C', stage: 'U', holo: 'R', era: 'SR', gold: 'UR', full: 'L' };
/** Rarity colours inside the dark cards, and as "r,g,b" for light (v7 TONE). */
export const RARITY_COLOR = { C: '#C9CEDB', U: '#4BE3A3', R: '#5DB2FF', SR: '#BE92FF', UR: '#FFC94D', L: '#FF76B6' };
export const TONE = { C: '201,206,219', U: '75,227,163', R: '93,178,255', SR: '190,146,255', UR: '255,201,77', L: '255,118,182' };
/** The light that leaves a torn pack (v7 LC): white-pink, warm for a Gold inside, pink for a Full Art. */
export const PACK_LIGHT = { none: '255,236,246', C: '255,236,246', U: '255,236,246', R: '255,236,246', SR: '255,236,246', UR: '255,206,96', L: '255,150,214' };
export const SHARDS = { C: 1, U: 2, R: 5, SR: 12, UR: 30, L: 80 };
export const THEMES = [
  { id: 'all', name: 'All idols', title: 'ALL IDOLS', c: ['#FF3E86', '#C55BFF', '#4CC9FF'] },
  { id: 'girls', name: 'Girl groups', title: 'GIRL GROUPS', c: ['#FF6FA8', '#FF8F6B', '#FFC94D'] },
  { id: 'boys', name: 'Boy groups', title: 'BOY GROUPS', c: ['#3D7BFF', '#7C5CFF', '#36D1C4'] },
  { id: 'solo', name: 'Soloists', title: 'SOLOISTS', c: ['#FFB23D', '#FF7A59', '#E8457A'] },
];
export const GOLD_C = ['#FFF1B8', '#F2B53A', '#B77A0E'];
export const KC = { STACK_CAP: 5, PERIOD_MIN: 10, PERIOD_MS: 600000, GOLD_BY_PACK: 30, GOLDEN_EVERY: 10, OPEN_MANY: 5, SHARD_PACK_COST: 50, TIMER_CAP: 40, CATALOG: 1050 };
/** Debut years of the groups in cards.json (public facts), used for the card's meta line when a card gives no debutYear (null hides it). */
export const GROUP_DEBUT = { BLACKPINK: 2016, aespa: 2020, 'Stray Kids': 2018, 'LE SSERAFIM': 2022, ATEEZ: 2018, ITZY: 2019, '(G)I-DLE': 2018, TWICE: 2015, IVE: 2021 };

/* ============================================================ small helpers */
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
function h(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }
const rarityOf = (card) => card.rarity || RARITY_OF_EDITION[card.edition] || 'C';
const editionOf = (card) => card.edition || EDITION_OF[rarityOf(card)];
const ri = (r) => RARITIES.indexOf(r);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (t) => t * t * (3 - 2 * t);

/** The focal point of a photo from its stem: "jennie-s2-50-25" is focal x 50 %, y 25 %. */
export function focal(stem) { const m = /-(\d{1,3})-(\d{1,3})$/.exec(stem || ''); return m ? [+m[1], +m[2]] : [50, 30]; }
/** The font size of a card name, as a share of the card width (ui-palette.ts nameSize). */
export function nameSize(name) { const l = String(name).length; return l <= 7 ? 13 : l <= 9 ? 11.5 : l <= 11 ? 10 : 8.6; }
function hash(s) { let x = 2166136261; for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619); } return x >>> 0; }
const NAMED = {
  BTS: { a: '#7C5CFF', b: '#160E3D', c: '#D9CCFF', dot: '#7C5CFF' }, BLACKPINK: { a: '#FF5C9E', b: '#1A0712', c: '#FFC6DC', dot: '#FF5C9E' },
  TWICE: { a: '#FF9E7A', b: '#4E1029', c: '#FFE0D2', dot: '#FF9E7A' }, SEVENTEEN: { a: '#F2B3C1', b: '#22305A', c: '#C4D3FF', dot: '#F2B3C1' },
  'Stray Kids': { a: '#FF5A36', b: '#140A0B', c: '#FFC2B0', dot: '#FF5A36' }, ATEEZ: { a: '#F2B04A', b: '#241605', c: '#FFE8B8', dot: '#F2B04A' },
  aespa: { a: '#6FDBFF', b: '#22177A', c: '#D2F6FF', dot: '#6FDBFF' }, ITZY: { a: '#FFD447', b: '#6A0F38', c: '#FFF3BC', dot: '#FFD447' },
  Kep1er: { a: '#B48CFF', b: '#24104A', c: '#EADDFF', dot: '#B48CFF' }, Soloists: { a: '#FFC24B', b: '#2B1A04', c: '#FFF0C2', dot: '#FFC24B' },
};
/** A group's colours as the game reads them for "group:<name>" (ui-palette.ts paletteFor): the named table, else the hashed hue. */
export function groupPalette(name) {
  if (NAMED[name]) return NAMED[name];
  const x = hash(`group:${name}`) % 360, x2 = (x + 250) % 360;
  return { a: `hsl(${x} 85% 66%)`, b: `hsl(${x2} 55% 11%)`, c: `hsl(${x} 100% 88%)`, dot: `hsl(${x} 70% 52%)` };
}
export const NEUTRAL = { a: '#8B93A7', b: '#15121F', c: '#DDE2EE' };
export function metaLine(card) {
  const y = card.debutYear === null ? null : (card.debutYear ?? GROUP_DEBUT[card.group] ?? null);
  return `${card.group ?? 'Soloist'}${y ? ` · ${y}` : ''}`;
}
export const fmtClock = (ms) => { const s = Math.ceil(Math.max(0, ms) / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export const fmtHours = (ms) => { const m = Math.floor(Math.max(0, ms) / 60000); return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`; };
export const pityProgress = (left) => (left == null ? 0 : clamp(((30 - left) / 29) * 100, 0, 100));

/* ============================================================ icons (the game's sprite, inlined) */
const GEM = {
  C: '<circle cx="12" cy="12" r="6.5"/>', U: '<path d="M12 3.5l7.5 8.5-7.5 8.5L4.5 12z"/>', R: '<path d="M12 2.5l2.8 6.7 6.7 2.8-6.7 2.8L12 21.5l-2.8-6.7L2.5 12l6.7-2.8z"/>',
  SR: '<path d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3-4.6-4.4 6.3-.9z"/>', UR: '<path d="M3.5 18.5h17l-1.4-10-4.6 4.2L12 5.5l-2.5 7.2-4.6-4.2zM4 20h16v1.5H4z"/>',
  L: '<path d="M10 2l1.9 6.1L18 10l-6.1 1.9L10 18l-1.9-6.1L2 10l6.1-1.9zM18.5 13.5l1 2.5 2.5 1-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1z"/>',
};
export const gem = (r, cls = '') => `<svg${cls ? ` class="${cls}"` : ''} viewBox="0 0 24 24" aria-hidden="true">${GEM[r]}</svg>`;
const ICO = {
  pack: '<path d="M7 3h10l1 3v13l-1 2H7l-1-2V6z"/><path d="M6 7h12M6 17h12"/>',
  binder: '<path d="M5 4a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1z"/><path d="M5 7h2M5 12h2M5 17h2M10 8h6M10 12h6"/>',
  goals: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r=".9"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.4a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.1-2.4 3.7M12 17.2v.3"/>',
  sound: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
  filter: '<path d="M4 6.5h16M7 12h10M10 17.5h4"/>', check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  heart: '<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.4a4.3 4.3 0 0 1 7.5 2.4C19.5 15.4 12 20 12 20z"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7M10 17h4"/>',
  bell: '<path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>', chev: '<path d="M6 9l6 6 6-6"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>', prev: '<path d="M15 6l-6 6 6 6"/>', next: '<path d="M9 6l6 6-6 6"/>',
  star: '<path d="M12 3.4l2.65 5.37 5.93.86-4.29 4.18 1.01 5.9L12 16.93l-5.3 2.79 1.01-5.9-4.29-4.18 5.93-.86z"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  ad: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 9.5v5l4.5-2.5z"/>',
};
export const ico = (name, cls = 'ico') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICO[name]}</svg>`;

/* ============================================================ the card */
/**
 * cardFace(card, {w}): the front of a card (card-art.tsx CardFront). card: a cards.json row ({num, rarity, edition, name, group, stem, file}),
 * optionally {src} (a photo URL that wins over file), {debutYear} (null hides the year), {rate} (the Full Art odds, default "0.3%").
 * opts: w (px, default 287 = the v7 card on a phone), full (true: keep the meta line under 150 px, as the v7 summary), stamp (true: the NEW stamp),
 * glow (0 to 1), tilt ({x,y} in -1..1), palette ({a,b,c} for the no-photo look), look ('v7': the v7 opening's finish, see NOTES), className.
 */
export function cardFace(card, opts = {}) {
  const r = rarityOf(card), ed = editionOf(card), w = opts.w ?? 287;
  const p = opts.palette || NEUTRAL;
  const [fx, fy] = focal(card.stem);
  const src = card.src || (card.file ? new URL(card.file, assetBase).href : null);
  const rate = r === 'L' ? (card.rate ?? '0.3%') : null;
  const mono = String(card.name).replace(/\./g, ' ').split(/[\s-]+/).filter(Boolean);
  const mg = (mono.length > 1 ? mono[0][0] + mono[1][0] : String(card.name).slice(0, 2)).toUpperCase();
  const el = h(`<div class="kc kc-card card r-${r} ed-${ed} k-idol${opts.full ? '' : ' cq'}${opts.look === 'v7' ? ' v7' : ''}${src ? '' : ' nophoto'}${opts.className ? ` ${opts.className}` : ''}" style="width:${w}px;--a:${p.a};--b:${p.b};--c:${p.c};--glow:${opts.glow ?? 0}" data-num="${esc(card.num)}">
    <i class="c-halo"></i>
    <div class="c-in">
      ${ed === 'full' ? '<i class="c-rim"></i>' : ''}
      <div class="c-art"><i class="c-bg"></i><i class="c-mono">${esc(mg)}</i><i class="c-fig"></i>${src ? `<img class="c-photo" alt="" draggable="false" decoding="sync" style="object-position:${fx}% ${fy}%">` : ''}<i class="c-foil"></i></div>
      <div class="c-plate">
        <b class="c-name" style="--nf:${nameSize(card.name)}cqi">${esc(card.name)}</b>
        <div class="c-rar rc-${r}">${gem(r)}<span>${RARITY_LABEL[r]}</span>${rate ? `<em>${esc(rate)}</em>` : ''}</div>
        <div class="c-meta"><span>${esc(metaLine(card))}</span><span class="c-no">${esc(String(card.num).slice(4))}</span></div>
      </div>
      <i class="c-frame"></i><i class="c-sheen"></i><i class="c-sweep"></i><i class="c-glare"></i>
    </div>
    ${opts.stamp ? '<span class="kc-stamp">NEW</span>' : ''}
  </div>`);
  const img = el.querySelector('.c-photo');
  if (img) {
    img.addEventListener('error', () => { el.classList.add('nophoto'); img.remove(); }, { once: true });
    img.src = src;
  }
  el.kcSize = { w, h: Math.round((w * 85) / 55) };
  if (opts.tilt) setTilt(el, opts.tilt.x, opts.tilt.y);
  return el;
}

/** Lean a card (or a pack made by packNode) toward a pointer at tx, ty in -1..1, its foil, glare and highlight sliding (v7 frame loop). */
export function setTilt(el, tx = 0, ty = 0, glare = 1) {
  if (el.kcPack) { el.kcPack.setTilt(tx, ty); return el; }
  const s = el.style;
  s.setProperty('--rx', `${(-ty * 10).toFixed(2)}deg`); s.setProperty('--ry', `${(tx * 13).toFixed(2)}deg`);
  s.setProperty('--fx', `${(tx * 16).toFixed(1)}%`); s.setProperty('--fy', `${(ty * 12).toFixed(1)}%`);
  s.setProperty('--gx', `${(tx * 28).toFixed(1)}%`); s.setProperty('--gy', `${(ty * 22).toFixed(1)}%`); s.setProperty('--go', String(glare));
  return el;
}

/** cardBack({w}): the back of every card, the Bunnyverse rabbit and the name of the game. */
export function cardBack(opts = {}) {
  const w = opts.w ?? 287;
  const el = h(`<div class="kc kc-back cback" style="width:${w}px"><span class="bm"><img src="${MASCOT}" alt="" width="128" height="128" draggable="false"></span><span class="bt">KPOPCARDS</span></div>`);
  el.kcSize = { w, h: Math.round((w * 85) / 55) };
  return el;
}

/** The tags under a revealed card (v7): the edition, then New or "+1 copy · x2 · worth 1 shard". */
export function revealTags(card, { isNew = true, copies = 1 } = {}) {
  const r = rarityOf(card);
  return h(`<div class="kc kc-tags"><span class="tag t-${r}">${gem(r)}${RARITY_LABEL[r]}</span>${isNew ? '<span class="tag new">New</span>' : `<span class="tag dup">+1 copy · x${copies} · worth ${SHARDS[r]} shard${SHARDS[r] > 1 ? 's' : ''}</span>`}</div>`);
}

/** hintNode(bold, rest): the hint line of the v7 opening, e.g. hintNode('Swipe the card away', 'for the next one \u00B7 1 of 5'). */
export function hintNode(bold = '', rest = '') { return h(`<p class="kc kc-hint">${bold ? `<b>${esc(bold)}</b> ` : ''}${esc(rest)}</p>`); }
/** The v7 hints, word for word (touch screens). */
export const HINTS = {
  pack: ['Swipe across the top', 'to open \u00B7 or press and hold'], shines: ['Something shines', '\u00B7 swipe the top to open'],
  tearing: ['Keep tearing', '\u00B7 or tap to finish'], next: (i, n) => ['Swipe the card away', `${i < n ? 'for the next one' : 'to see your pull'} \u00B7 ${i} of ${n}`],
  sr: ['Era', 'or better'], ur: ['Gold', 'or better'], l: ['Full Art', 'on its way'],
};

/* ============================================================ the v7 pack */
const NS = 16, TY = 13.5, TA = 1.6, SER = 1.1, SH = TY + TA + 0.5;
const pct = (v) => `${(+v).toFixed(3)}%`;
function polyWhole() { const T = NS * 2, p = []; for (let i = 0; i <= T; i++) p.push(`${pct((i / T) * 100)} ${pct(i % 2 ? 0 : SER)}`); for (let i = T; i >= 0; i--) p.push(`${pct((i / T) * 100)} ${pct(100 - (i % 2 ? 0 : SER))}`); return `polygon(${p.join(',')})`; }
function polyBody() { const p = []; for (let i = 0; i < NS; i++) p.push(`${pct((i / NS) * 100)} ${pct(TY - TA)}`, `${pct(((i + 0.5) / NS) * 100)} ${pct(TY + TA)}`); p.push(`100% ${pct(TY - TA)}`); const T = NS * 2; for (let i = T; i >= 0; i--) p.push(`${pct((i / T) * 100)} ${pct(100 - (i % 2 ? 0 : SER))}`); return `polygon(${p.join(',')})`; }
function polyStrip() { const y = (v) => pct((v / SH) * 100); return `polygon(0% ${y(SER)},25% 0%,50% ${y(SER)},75% 0%,100% ${y(SER)},100% ${y(TY - TA)},50% ${y(TY + TA)},0% ${y(TY - TA)})`; }
const spark4 = (l, t, s, o) => `<svg class="spark4" style="left:${l}%;top:${t}%;width:${s}cqi;height:${s}cqi;opacity:${o}" viewBox="0 0 10 10"><path d="M5 0Q5 5 10 5Q5 5 5 10Q5 5 0 5Q5 5 5 0Z"/></svg>`;
const faceHTML = (title, extra = '') => `<div class="pf" ${extra}><i class="ring"></i>${spark4(12, 22, 7, 0.9)}${spark4(80, 52, 5, 0.75)}${spark4(18, 74, 4, 0.6)}${spark4(76, 20, 3.5, 0.7)}<span class="word">Kpop<b>Cards</b></span><span class="title">${esc(title)}</span><span class="count">5 CARDS</span><i class="crimp t"></i><i class="crimp b"></i><i class="holo"></i><i class="spec"></i></div>`;

/**
 * packNode({golden, w, theme, title, colors, rarity, floor}): the v7 pack (front, edges, back, crimps, holographic foil, 16 strips that tear,
 * the light from the mouth, five card backs inside). Size: w px wide (default 234, the v7 phone size), height w / 0.625.
 * The node carries a controller at node.kcPack (also returned methods on the node): setTilt, setFloat, setTear, setFlap, setLight, setBloom,
 * setHalo, setRarity, setEmerge, and node.parts. CSS variables: --tear, --light, --bloom, --halo, --emerge, --lc, --fx/--fy/--gx/--gy.
 */
export function packNode(opts = {}) {
  const w = opts.w ?? 234, hgt = Math.round(w / 0.625);
  const golden = !!opts.golden;
  const theme = THEMES.find((t) => t.id === (opts.theme || 'all')) || THEMES[0];
  const c = opts.colors || (golden ? GOLD_C : theme.c);
  const title = opts.title || (golden ? 'GOLDEN PACK' : theme.title);
  let strips = '';
  for (let i = 0; i < NS; i++) strips += `<div class="pk-strip" style="left:calc(${i} * var(--packW) / ${NS});width:calc(var(--packW) / ${NS} + ${i < NS - 1 ? 0.6 : 0}px);height:calc(var(--packH) * ${SH / 100});clip-path:${polyStrip()}">${faceHTML(title, `style="width:var(--packW);height:var(--packH);left:calc(${-i} * var(--packW) / ${NS})"`)}</div>`;
  let em = '';
  for (let i = 0; i < 5; i++) em += `<div style="transform:translate(${(i - 2) * 0.8}px,${-i * 1.6}px)"></div>`;
  const el = h(`<div class="kc kc-pack${golden ? ' golden' : ''}${opts.floor === false ? ' nofloor' : ''}" style="--packW:${w}px;--packH:${hgt}px;--p1:${c[0]};--p2:${c[1]};--p3:${c[2]}">
    <i class="halo"></i><i class="bloom"></i><i class="pk-shadow"></i><div class="pk-refl">${faceHTML(title)}</div>
    <div class="pk-float"><div class="pk-obj">
      <div class="pk-backf"></div><div class="pk-inner"></div>
      <div class="emerge">${em}</div>
      <i class="pk-edge l"></i><i class="pk-edge r"></i>
      <div class="pk-front"><i class="pk-glow"></i>
        <div class="pk-whole" style="clip-path:${polyWhole()}">${faceHTML(title)}</div>
        <div class="pk-body" style="clip-path:${polyBody()}">${faceHTML(title)}</div>
        <div class="pk-strips">${strips}</div>
        <div class="perf"></div><i class="tearfront"></i>
      </div></div>
      <i class="mouth"></i>
    </div>
  </div>`);
  const q = (s) => el.querySelector(s);
  // the five backs inside the pack, as cardBack nodes (the width of the emerge box)
  el.querySelectorAll('.emerge > div').forEach((d) => d.appendChild(cardBack({ w: Math.round(w * 0.84) })));
  const parts = { float: q('.pk-float'), obj: q('.pk-obj'), front: q('.pk-front'), whole: q('.pk-whole'), body: q('.pk-body'), stripsBox: q('.pk-strips'), strips: [...el.querySelectorAll('.pk-strip')], tearfront: q('.tearfront'), mouth: q('.mouth'), bloom: q('.bloom'), halo: q('.halo'), emerge: q('.emerge'), shadow: q('.pk-shadow'), refl: q('.pk-refl'), perf: q('.perf'), glow: q('.pk-glow') };
  const foils = [q('.pk-whole > .pf'), q('.pk-body > .pf')];
  const st = { tear: 0, dir: 1 };
  const api = {
    parts,
    /** Lean toward tx, ty in -1..1 (v7: rotateX -12°, rotateY 16° at full lean), the foil and the highlight slide. calm 0 freezes the lean (opening). */
    setTilt(tx = 0, ty = 0, calm = 1) {
      parts.obj.style.transform = `rotateX(${(-ty * 12 * calm).toFixed(2)}deg) rotateY(${(tx * 16 * calm).toFixed(2)}deg)`;
      for (const f of foils) { f.style.setProperty('--fx', `${(tx * 14).toFixed(1)}%`); f.style.setProperty('--fy', `${(ty * 10).toFixed(1)}%`); f.style.setProperty('--gx', `${(tx * 26).toFixed(1)}%`); f.style.setProperty('--gy', `${(ty * 20).toFixed(1)}%`); }
      return el;
    },
    /** The idle float and breath at time t (ms), as the v7 loop: ±6 px, ±0.7°, its floor shadow and reflection follow. */
    setFloat(t = 0) {
      const fy = Math.sin(t * 0.00131) * 6, fr = Math.sin(t * 0.00103) * 0.7, fs = 1 + Math.sin(t * 0.00131 + 1.57) * 0.006;
      parts.float.style.transform = `translate3d(0,${fy.toFixed(2)}px,0) rotate(${fr.toFixed(2)}deg) scale(${fs.toFixed(4)})`;
      parts.shadow.style.transform = `scale(${(1 + fy * 0.012).toFixed(3)})`; parts.shadow.style.opacity = (0.85 + fy * 0.02).toFixed(2);
      parts.refl.style.transform = `translate3d(0,${(-fy * 2).toFixed(1)}px,0)`;
      return el;
    },
    /** The tear along the perforation, p 0 to 1, dir 1 (left to right) or -1: the strips peel one after the other (v7 setTear), the tear front glows. */
    setTear(p = 0, dir = st.dir) {
      st.tear = clamp(p, 0, 1); st.dir = dir;
      el.style.setProperty('--tear', st.tear.toFixed(4));
      el.classList.toggle('torn', st.tear > 0);
      const f = st.tear * NS;
      for (let i = 0; i < NS; i++) {
        const k = dir > 0 ? i : NS - 1 - i, s = parts.strips[i];
        const l = clamp((f - k) / 2.6, 0, 1), e = smooth(l), far = clamp((f - k - 2.6) / 8, 0, 1);
        s.style.transform = l <= 0 ? '' : `translate3d(${dir * -e * far * 3}px,${-e * hgt * (0.018 + far * 0.02)}px,0) rotateX(${e * 34}deg) rotate(${dir * -(e * 3 + far * 7)}deg)`;
      }
      const x = (dir > 0 ? st.tear : 1 - st.tear) * w;
      parts.tearfront.style.transform = `translate3d(${x}px,0,0)`;
      parts.tearfront.style.opacity = st.tear > 0 && st.tear < 1 ? '1' : '0';
      return el;
    },
    /** The flap after a complete tear, t seconds after the pop: a ballistic arc and a spin, gone by 0.75 s (v7 completeTear, fixed velocities). */
    setFlap(t = 0, dir = st.dir) {
      const s = parts.stripsBox; s.style.transformOrigin = '50% 8%';
      if (t <= 0) { s.style.transform = ''; s.style.opacity = '1'; return el; }
      const vx = dir * 240, vy = -620, vr = dir * 340, g = 2300;
      const x = vx * t, y = vy * t + 0.5 * g * t * t, r = vr * t;
      s.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,30px) rotate(${r.toFixed(1)}deg) rotateX(${Math.min(60, t * 160).toFixed(1)}deg)`;
      s.style.opacity = String(clamp(1 - (t - 0.32) / 0.35, 0, 1));
      return el;
    },
    /** The beam of light from the mouth, 0 to 1 (v7 peaks at 1 then fades; it is scaled from 0.15 up). */
    setLight(v = 0) { el.style.setProperty('--light', clamp(v, 0, 1.2).toFixed(3)); return el; },
    /** The round bloom at the mouth, 0 to 1 (v7: from scale .25 at full opacity to 1.35 at zero: drive it with 1 - progress). */
    setBloom(v = 0) { el.style.setProperty('--bloom', clamp(v, 0, 1.2).toFixed(3)); return el; },
    /** The pulsing halo of a pack that holds a Gold or a Full Art ("Something shines"), 0 to 1. */
    setHalo(v = 0) { el.style.setProperty('--halo', clamp(v, 0, 1).toFixed(3)); return el; },
    /** The colour of the light: a rarity (C..L, 'none') from PACK_LIGHT, or an "r,g,b" string. tone:true uses the rarity's own colour (TONE). */
    setRarity(r = 'none', tone = false) { el.style.setProperty('--lc', /,/.test(r) ? r : (tone && TONE[r]) || PACK_LIGHT[r] || PACK_LIGHT.none); return el; },
    /** The five backs rising out of the mouth, 0 to 1 (0.6 of the pack height at 1). */
    setEmerge(p = 0) { el.classList.toggle('open', p > 0); el.style.setProperty('--emerge', clamp(p, 0, 1.2).toFixed(4)); return el; },
  };
  el.kcPack = api; Object.assign(el, api);
  el.kcSize = { w, h: hgt };
  api.setRarity(opts.rarity || 'none');
  api.setTilt(0, 0);
  return el;
}

/* ============================================================ the v7 room and rays */
/** roomNode({w, h, tone, motes}): the dark 3D room of the v7 opening (bokeh, spotlight cone, floor line, warm tint, dim), w x h px (default 390 x 844).
 *  CSS vars: --tone (r,g,b of the floor glow), --floorY, --cy (the centre of the rings), --tint, --dim, --spot, --px/--py (bokeh parallax). */
export function roomNode(opts = {}) {
  const w = opts.w ?? 390, hh = opts.h ?? 844;
  const n = opts.motes ?? Math.round((w * hh) / 18000);
  let motes = '';
  for (let i = 0; i < n; i++) { const a = hash(`m${i}`), b = hash(`n${i}`); motes += `<i style="left:${(a % 1000) / 10}%;top:${(b % 1000) / 10}%;opacity:${(0.1 + ((a >> 10) % 40) / 100).toFixed(2)};transform:scale(${(0.5 + ((b >> 10) % 60) / 100).toFixed(2)})"></i>`; }
  const el = h(`<div class="kc kc-room" style="width:${w}px;height:${hh}px;inset:auto;--tone:${opts.tone ? TONE[opts.tone] || opts.tone : '255,118,182'}${opts.floorY ? `;--floorY:${opts.floorY}` : ''}${opts.cy ? `;--cy:${opts.cy}` : ''}">
    <div class="room"></div>
    <div class="r-far">
      <i style="--c:rgba(255,92,158,.55);left:-6%;top:6%;width:46cqmax;height:46cqmax"></i>
      <i style="--c:rgba(124,92,255,.5);right:-10%;top:-4%;width:52cqmax;height:52cqmax"></i>
      <i style="--c:rgba(76,201,255,.35);left:30%;top:52%;width:40cqmax;height:40cqmax"></i>
      <i style="--c:rgba(255,194,75,.18);right:12%;top:40%;width:22cqmax;height:22cqmax"></i>
      <i style="--c:rgba(255,118,182,.25);left:8%;bottom:-8%;width:30cqmax;height:30cqmax"></i>
    </div>
    <div class="r-spot"></div><div class="r-floor"></div><div class="motes">${motes}</div><div class="r-tint"></div><div class="r-dim"></div>
  </div>`);
  el.kcSize = { w, h: hh };
  el.setParallax = (tx = 0, ty = 0) => { el.style.setProperty('--px', `${(-tx * 22).toFixed(1)}px`); el.style.setProperty('--py', `${(-ty * 14).toFixed(1)}px`); return el; };
  el.setTone = (r) => { el.style.setProperty('--tone', TONE[r] || r); return el; };
  return el;
}

/** raysNode({kind, size}): the god rays behind a card or a pack (v7): kind 'gold', 'prism' (Full Art), 'white' (the pack's light) or a rarity
 *  (its TONE). Centre it with left/top: the node is a size x size square with negative margins. --spin turns it (also animated unless .kc-manual). */
export function raysNode(opts = {}) {
  const k = opts.kind || 'gold', size = opts.size ?? 1400;
  const cls = k === 'prism' || k === 'L' ? ' prism' : k === 'white' || k === 'none' ? ' white' : k === 'gold' || k === 'UR' ? '' : ' tone';
  const el = h(`<div class="kc kc-rays${cls}" style="--size:${size}px${TONE[k] ? `;--tone:${TONE[k]}` : ''}"><i></i></div>`);
  el.kcSize = { w: size, h: size };
  return el;
}

/* ============================================================ phone pieces */
const SAFE = (s) => `--safe-top:${s.safeTop ?? 47}px;--safe-bottom:${s.safeBottom ?? 34}px`;
const TABS = [['lobby', 'Lobby', 'pack'], ['collection', 'Collection', 'binder'], ['missions', 'Missions', 'goals'], ['ranking', 'Ranking', 'trophy'], ['help', 'Help', 'help']];
function topBar(s) {
  const initial = (s.handle || 'mingi').charAt(0).toUpperCase();
  return `<header class="top"><div class="wrap">
    <span class="brand"><span class="brand-in"><img class="kc-ico" src="${MASCOT}" alt="" width="26" height="26"><span class="kc-word">Kpop<b>Cards</b></span></span>${ico('chev', 'ico chev')}</span>
    <div class="wallet">
      <span class="pill">${ico('pack')}<span class="num"><b>${s.stock}</b>/${s.cap}</span></span>
      <span class="iconbtn">${ico('bell')}${s.bell ? `<span class="dot">${s.bell}</span>` : ''}</span>
      <span class="avatar"><span class="av">${esc(initial)}</span></span>
    </div></div></header>`;
}
function bottomNav(cur, badges = {}) {
  return `<nav class="bottomnav">${TABS.map(([id, label, icon]) => `<a class="${id === cur ? 'cur' : ''}">${ico(icon)}${label}${badges[id] ? `<span class="badge">${badges[id]}</span>` : ''}</a>`).join('')}</nav>`;
}
function screenRoot(cls, s, inner) {
  const el = h(`<div class="kc kc-screen ${cls}" style="${SAFE(s)}">${inner}</div>`);
  el.kcSize = { w: 390, h: 844 };
  return el;
}

/* ============================================================ the lobby */
const LOBBY_DEFAULTS = {
  handle: 'mingi', stock: 3, cap: 5, shards: 23, bell: 1, newCards: 0, claimable: 0,
  nextMs: 4 * 60000 + 12000, timerUsed: 12, timerCap: 40, midMs: 7 * 3600000 + 12 * 60000, pityLeft: 18, toGolden: 3, golden: false,
  theme: 'all', daily: { name: 'TWICE' }, dailyUsed: false, themeCards: { all: 1050 }, boost: true, ads: true,
  scroll: 0, packTilt: null, pressed: null, safeTop: 47, safeBottom: 34,
};
function lobbyHTML(s) {
  const full = s.stock >= s.cap, golden = !!s.golden;
  const th = THEMES.find((t) => t.id === s.theme) || THEMES[0];
  const c = golden ? GOLD_C : th.c, title = golden ? 'GOLDEN PACK' : th.title;
  const dash = full ? 0 : (125.66 * (s.nextMs / KC.PERIOD_MS)).toFixed(2);
  const stack = Array.from({ length: Math.max(s.cap, s.stock) }, (_, i) => `<i class="${i < s.stock ? 'on' : ''}"></i>`).join('');
  const openLabel = s.stock > 0 ? 'Open a pack' : s.shards >= KC.SHARD_PACK_COST ? `Open with ${KC.SHARD_PACK_COST} shards` : `Next pack in ${fmtClock(s.nextMs)}`;
  const dp = s.daily ? groupPalette(s.daily.name) : null;
  const gl = golden ? 'Golden next' : `Golden in ${s.toGolden}`;
  const tilt = s.packTilt ? `--rx:${(-s.packTilt.y * 12).toFixed(2)}deg;--ry:${(s.packTilt.x * 12).toFixed(2)}deg;` : '';
  return `${topBar(s)}
  <div class="kc-scroll" style="--scroll:${s.scroll};padding-top:calc(var(--safe-top) + 65px)">
    <header class="wrap kc-intro"><h1 class="kc-h1"><span class="kc-wm">Kpop<b>Cards</b></span><small class="kc-sub">free K-pop photocard game</small></h1></header>
    <div class="wrap packs2">
      <div class="p-head2"><h2 class="h1">Your packs</h2></div>
      <div class="stage">
        ${s.toGolden != null || golden ? `<span class="golden-chip">${gem('UR', 'gem')}<span>${gl}</span></span>` : ''}
        <span class="pack float${golden ? ' golden' : ''}" style="--p1:${c[0]};--p2:${c[1]};--p3:${c[2]};${tilt}"><span class="pk"><span class="pk-face"></span><span class="pk-crimp t"></span><span class="pk-crimp b"></span></span><span class="pk-body"><span class="pk-word">Kpop<b>Cards</b></span><span class="pk-title">${title}</span></span><span class="pk-count">5 CARDS</span></span>
        <i class="stage-floor"></i>
        <div class="stackrow"><div class="stack">${stack}</div><p class="stack-label"><b class="num">${s.stock}</b> of ${s.cap} packs ready${s.stock > s.cap ? ' (with bonus packs)' : ''}</p></div>
        <div class="openrow"><span class="btn-primary xl${s.pressed === 'open' ? ' pressed' : ''}">${openLabel}</span><span class="btn-x5${s.stock < KC.OPEN_MANY ? ' off' : ''}${s.pressed === 'open5' ? ' pressed' : ''}">Open ${KC.OPEN_MANY}</span></div>
        <div class="ichips">
          <span class="ichip"><span class="ring"><svg viewBox="0 0 48 48"><circle class="bg" cx="24" cy="24" r="20"/><circle class="fg" cx="24" cy="24" r="20" stroke-dasharray="125.66" stroke-dashoffset="${dash}"/></svg></span><span class="ct"><b class="num">${full ? 'Stack full' : fmtClock(s.nextMs)}</b><small>${full ? 'open one to start the timer' : 'next free pack'}</small></span></span>
          <span class="ichip"><span class="moon">${ico('moon')}</span><span class="ct"><b class="num">${fmtHours(s.midMs)}</b><small>stack full again, your time</small></span></span>
          ${s.pityLeft != null ? `<span class="ichip gold"><span class="moon gold">${gem('UR', 'gem')}</span><span class="ct"><b class="num">${s.pityLeft <= 1 ? 'Next pack' : `${s.pityLeft} packs`}</b><small><u>${s.pityLeft <= 1 ? 'brings a sure Gold' : 'to a sure Gold'}</u></small></span><span class="pity"><i style="width:${pityProgress(s.pityLeft).toFixed(1)}%"></i></span></span>` : ''}
        </div>
      </div>
      <section class="shelf">
        <div class="shelf-head"><h2 class="h2">Choose your pack</h2><span>Same odds in every pack</span></div>
        <div class="shelf-row">
          ${s.daily ? `<div class="sp daily" style="--p1:${dp.a};--p2:#B48CFF;--p3:${dp.c}"><span class="ribbon2">${s.dailyUsed ? 'Opened today' : 'Free today'}</span><span class="sp-pack"><span>${esc(s.daily.name)}</span></span><b>Pack of the day</b><small>${esc(s.daily.name)} only · ${s.dailyUsed ? 'a new one at midnight' : `${fmtHours(s.midMs)} left`}</small><span class="sp-go${s.dailyUsed ? ' off' : ''}">${s.dailyUsed ? 'Opened' : 'Open free'}</span></div>` : ''}
          ${THEMES.map((t) => `<div class="sp${s.theme === t.id ? ' sel' : ''}" style="--p1:${t.c[0]};--p2:${t.c[1]};--p3:${t.c[2]}"><span class="sp-pack"><span>${t.title}</span></span><b>${t.name}</b><small>${s.themeCards[t.id] != null ? `${s.themeCards[t.id]} cards` : 'Themed pack'}</small><span class="sp-sel">${s.theme === t.id ? `${ico('check')}Selected` : 'Choose'}</span></div>`).join('')}
        </div>
      </section>
      ${s.boost ? `<section class="boost">
        <div class="boost-head"><h2 class="h2">Can&apos;t wait?</h2><span>Three ways to get more</span></div>
        <div class="tiles">
          ${s.ads ? `<div class="tile ad"><span class="ribbon">Free</span><span class="t-ico">${ico('ad')}</span><h3>Watch an ad</h3><p class="big"><span>+1</span><small>pack</small></p><p>Watch an ad, get 1 pack. You choose to watch.</p><div class="t-act"><span class="btn-ad"><span class="play"><svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z"/></svg></span><span>Watch an ad</span></span></div></div>` : ''}
          <div class="tile sh"><span class="t-ico">${gem('R', 'gem')}</span><h3>Use ${KC.SHARD_PACK_COST} shards</h3><p class="big"><span>${s.shards}</span><small>of ${KC.SHARD_PACK_COST}</small></p><span class="sh-bar"><i style="width:${Math.min(100, (s.shards / KC.SHARD_PACK_COST) * 100)}%"></i></span><p>${s.shards >= KC.SHARD_PACK_COST ? 'Ready to open a pack' : `${KC.SHARD_PACK_COST - s.shards} more to open a pack`}</p><div class="t-act"><span class="btn-sh${s.shards >= KC.SHARD_PACK_COST ? '' : ' off'}">${s.shards >= KC.SHARD_PACK_COST ? 'Open a pack' : 'Not enough shards yet'}</span></div></div>
          <div class="tile nt"><span class="t-ico">${ico('bell')}</span><h3>Notify me</h3><p>One notification when your ${s.cap} packs are ready. Never between 22:00 and 08:00.</p><div class="t-act"><span class="btn-nt">Turn on</span></div></div>
        </div>
        <p class="craft-hint">Missing a card? Craft it with shards from its page in the binder.</p>
      </section>` : ''}
    </div>
  </div>
  ${bottomNav('lobby', { collection: s.newCards, missions: s.claimable })}`;
}
/**
 * lobbyScreen(state): the lobby on a 390 x 844 phone (top bar, the KpopCards header, "Your packs" stage with the pack, the stack of packs ready,
 * Open a pack / Open 5, the three chips: next pack timer, midnight refill, sure Gold; then "Choose your pack" with the pack of the day, and
 * "Can't wait?"), the tab bar. state: see LOBBY_DEFAULTS. node.update(patch) re-renders; node.parts: pack, open, open5, stack, timer, daily, scroll.
 */
export function lobbyScreen(state = {}) {
  let s = { ...LOBBY_DEFAULTS, ...state };
  const el = screenRoot('kc-lobby', s, lobbyHTML(s));
  const bind = () => { el.parts = { pack: el.querySelector('.pack'), open: el.querySelector('.btn-primary.xl'), open5: el.querySelector('.btn-x5'), stack: [...el.querySelectorAll('.stack i')], timer: el.querySelector('.ichip .ct b'), daily: el.querySelector('.sp.daily'), scroll: el.querySelector('.kc-scroll'), stage: el.querySelector('.stage') }; };
  bind();
  el.update = (patch = {}) => { s = { ...s, ...patch }; el.innerHTML = lobbyHTML(s); el.setAttribute('style', SAFE(s)); bind(); return el; };
  el.state = () => ({ ...s });
  el.setScroll = (px) => { el.parts.scroll.style.setProperty('--scroll', String(px)); return el; };
  return el;
}

/* ============================================================ the binder */
function pocketHTML(slot) {
  if (!slot) return '<div class="pw"><span class="pocket empty"></span><div class="pw-foot"></div></div>';
  if (slot.missing) {
    const m = slot.missing, r = m.rarity || 'C';
    return `<div class="pw"><span class="pocket"><span class="miss"><span class="mno">${esc(m.num)}</span><span class="mic gc-${r}">${gem(r)}</span><span><span class="mnm">${esc(m.name)}</span><span class="med">${RARITY_LABEL[r]}</span></span></span></span><div class="pw-foot">${slot.wished != null ? `<span class="want${slot.wished ? ' on' : ''}">${ICO_SVG_HEART}</span>` : ''}</div></div>`;
  }
  return `<div class="pw"><span class="pocket" data-num="${esc(slot.card.num)}"></span><div class="pw-foot">${slot.copies > 1 ? `<span class="chip-n">×${slot.copies}</span>` : ''}${slot.isNew ? '<span class="chip-new">New</span>' : ''}<span class="star${slot.fav ? ' on' : ''}"><svg viewBox="0 0 24 24">${ICO.star}</svg></span></div></div>`;
}
const ICO_SVG_HEART = `<svg viewBox="0 0 24 24">${ICO.heart}</svg>`;
const BINDER_DEFAULTS = {
  handle: 'mingi', stock: 3, cap: 5, bell: 1, newCards: 0, claimable: 0,
  section: { name: 'Stray Kids' }, sections: null, page: 0, pages: 1, own: 27, total: 1050, kinds: null, extras: 6, done: false,
  slots: [], scroll: 'page', safeTop: 47, safeBottom: 34,
};
/** The scroll (px) that brings the binder page right under the top bar (measured at the default texts; the kinds line adds 28 px). */
const binderPageScroll = (s) => 417 + (s.kinds ? 28 : 0);
/**
 * binderScreen(state): the Collection on a 390 x 844 phone: "Collection", the count and its bar, the tools (search, Binder | Grid, Filters,
 * Recycle), the group index as a row of chips, one binder page of 9 pockets (3 x 3) with owned cards (real photos), New and copies chips, the
 * favourite star, and missing slots (number, gem, name, edition), the page turner, the tab bar.
 * state.slots: up to 9 of {card, isNew, copies, fav} (owned), {missing:{name, num, rarity}, wished} (missing), or null (an empty pocket).
 * node.parts.pockets: the 9 pocket elements (the card node is inside an owned one); node.setProgress(own) updates the count and the bar.
 */
export function binderScreen(state = {}) {
  const s = { ...BINDER_DEFAULTS, ...state };
  if (s.scroll === 'page') s.scroll = binderPageScroll(s);
  const slots = Array.from({ length: 9 }, (_, i) => s.slots[i] ?? null);
  const sec = s.section, col = sec.color || groupPalette(sec.name).dot;
  const sections = s.sections || [{ name: sec.name, own: slots.filter((x) => x && x.card).length, total: slots.filter(Boolean).length, cur: true }];
  const pctOf = (o) => (s.total ? Math.round((o / s.total) * 1000) / 10 : 0);
  const el = screenRoot('kc-binder', s, `${topBar(s)}
  <div class="kc-scroll" style="--scroll:${s.scroll};padding-top:calc(var(--safe-top) + 65px)">
    <div class="wrap page">
      <div class="b-head">
        <div><h1 class="h1">Collection</h1><p class="lede">Your binder, one page per group. Tap any card to see it in full.</p></div>
        <div class="b-progress"><div class="lbl"><span><b class="num kc-own">${s.own}</b> of <b class="num">${s.total}</b> cards</span><span class="num kc-pct">${pctOf(s.own)}%</span></div><span class="bar"><i class="kc-bar" style="width:${pctOf(s.own)}%"></i></span>${s.kinds ? `<div class="b-kinds">${esc(s.kinds)}</div>` : ''}</div>
      </div>
      <div class="b-tools">
        <div class="seg"><span class="on">Binder</span><span>Grid</span></div>
        <span class="search">${ico('search')}<span>Search an idol or a group</span></span>
        <span class="btn-quiet fbtn">${ico('filter')}Filters</span>
        <div class="b-actions"><span class="btn-outline">${s.extras ? `Recycle ${s.extras} extras` : 'No extras to recycle'}</span></div>
      </div>
      <div class="b-body">
        <nav class="idx">${sections.map((x) => `<span class="ix${x.cur ? ' cur' : ''}" style="--t:${x.color || groupPalette(x.name).dot}"><i></i><span>${esc(x.name)}</span><small>${x.own}/${x.total}</small></span>`).join('')}</nav>
        <div>
          <div class="spread single"><div class="page2${s.done ? ' done' : ''}">
            <div class="p-head"><b><i style="background:${col}"></i>${esc(sec.name)}${s.done ? `<span class="p-done">${ico('check')}Complete</span>` : ''}</b><span>Page ${s.page + 1}</span></div>
            <div class="pockets">${slots.map(pocketHTML).join('')}</div>
          </div></div>
          <div class="b-nav"><span class="btn-quiet">${ico('prev')}</span><span class="pg">Page ${s.page + 1} of ${s.pages}</span><span class="btn-quiet">${ico('next')}</span></div>
        </div>
      </div>
    </div>
  </div>
  ${bottomNav('collection', { collection: s.newCards, missions: s.claimable })}`);
  // the owned cards, as cardFace nodes (the pocket's width: 390 - 2*16 - 2*12 - 2*16 = 302, 3 columns, gaps of 8)
  const cw = Math.floor((302 - 16) / 3);
  const pockets = [...el.querySelectorAll('.pocket')];
  slots.forEach((x, i) => { if (x && x.card) pockets[i].appendChild(cardFace(x.card, { w: cw, palette: x.palette })); });
  el.parts = { pockets, cards: [...el.querySelectorAll('.pocket .kc-card')], own: el.querySelector('.kc-own'), pct: el.querySelector('.kc-pct'), bar: el.querySelector('.kc-bar'), scroll: el.querySelector('.kc-scroll'), page: el.querySelector('.page2') };
  el.setProgress = (own) => { el.parts.own.textContent = String(own); el.parts.pct.textContent = `${pctOf(own)}%`; el.parts.bar.style.width = `${pctOf(own)}%`; return el; };
  el.pocketSize = { w: cw, h: Math.round((cw * 85) / 55) };
  /** Scroll so the binder page sits under the top bar (measured; the node must be in the document). */
  el.scrollToPage = () => { const top = el.parts.page.parentElement.getBoundingClientRect().top - el.parts.scroll.getBoundingClientRect().top; const bar = el.querySelector('.top').getBoundingClientRect().height; el.setScroll(Math.round(top - bar)); return el; };
  el.setScroll = (px) => { el.parts.scroll.style.setProperty('--scroll', String(px)); return el; };
  return el;
}

/* ============================================================ the v7 summary */
/** The order of the summary row: the best card in the centre, the others in draw order around it (v7 bestIndex: no spotlight when all share one rarity). */
export function summaryOrder(cards) {
  let b = 0, lo = 9;
  cards.forEach((c, i) => { const r = ri(rarityOf(c.card)); lo = Math.min(lo, r); if (r > ri(rarityOf(cards[b].card))) b = i; });
  const bi = ri(rarityOf(cards[b].card)) > lo ? b : -1;
  let order = cards.map((_, i) => i);
  if (bi >= 0) { order = order.filter((i) => i !== bi); order.splice(Math.floor(cards.length / 2), 0, bi); }
  return { order, best: bi, bestPos: bi >= 0 ? order.indexOf(bi) : -1 };
}
/** The v7 phone geometry of the summary (summaryGeom), on a vw x vh area under the HUD. */
export function summaryGeom(n, bestPos, vw = 390, vh = 763, hudH = 60) {
  const w = Math.round(Math.min(124, vw * 0.3)), hh = Math.round(w / 0.647);
  const gap = Math.min(w * 0.58, (vw / 2 - 14 - w * 0.56) / 2);
  const lift = 34, bs = 1.22, titleH = 64, chipsH = vw < 420 ? 80 : 42, actH = 56;
  const block = titleH + 26 + (hh * bs - hh) / 2 + lift + hh + 26 + 30 + chipsH + 18 + actH;
  const top = Math.max(hudH + 10, hudH + (vh - hudH - 20 - block) / 2);
  const rowY = top + titleH + 26 + (hh * bs - hh) / 2 + lift + hh / 2;
  const pos = [];
  for (let k = 0; k < n; k++) {
    const o = k - (n - 1) / 2, best = k === bestPos;
    pos.push({ x: vw / 2 + o * gap, y: rowY + Math.abs(o) * Math.abs(o) * 6 - (best ? lift : 0), rot: best ? 0 : o * 5, s: best ? bs : 1, z: best ? 20 : 10 - Math.abs(o) });
  }
  return { w, h: hh, pos, titleY: top, totY: rowY + hh / 2 + 30 + 14, actY: rowY + hh / 2 + 30 + chipsH + 18 + 14, rowY, lift };
}
/**
 * summaryScreen(cards, opts): the end of an opening (v7) on a 390 x 844 phone: the room, the HUD (binder, shards, sound), "4 new cards for your
 * collection", the five cards in a fan with the best one held up under a spotlight cone (its glow, a pool of light, rays for Gold and Full Art),
 * New or "x2 spare" chips, the counts (new, spares and their shards, best edition), Open another and Binder.
 * cards: 5 of {card, isNew, copies}. opts: {shards, safeTop, safeBottom, rays (default: Gold and Full Art)}.
 * node.parts: title, cone, pool, rays, cards[] ({el, card, best, end:{x,y,rot,s}} with el the .sc button holding the cardFace), tot, act, room.
 */
export function summaryScreen(cards, opts = {}) {
  const s = { safeTop: 47, safeBottom: 34, ...opts };
  const { order, best, bestPos } = summaryOrder(cards);
  const vh = 844 - s.safeTop - s.safeBottom;
  const geo = summaryGeom(cards.length, bestPos, 390, vh, 60);
  const oy = s.safeTop;
  const newN = cards.filter((c) => c.isNew).length, dupN = cards.length - newN;
  const dupVal = cards.filter((c) => !c.isNew).reduce((a, c) => a + SHARDS[rarityOf(c.card)], 0);
  const bestCard = cards.reduce((b, c) => (ri(rarityOf(c.card)) > ri(rarityOf(b.card)) ? c : b), cards[0]);
  const br = rarityOf(bestCard.card);
  const shards = s.shards ?? dupVal;
  const el = screenRoot('dark kc-sum', s, `
    <div class="hud"><div class="hud-r">
      <span class="icon-btn">${ICO_SVG(ICO.binder)}</span>
      <span class="hpill">${gem('R')}<b>${shards}</b><small>shards</small></span>
      <span class="icon-btn">${ICO_SVG(ICO.sound)}</span>
    </div></div>
    <h2 class="sum-title" style="top:${geo.titleY + oy}px">${s.title || (newN ? `${newN} new card${newN > 1 ? 's' : ''} for your collection` : 'Only copies this time')}</h2>
    <i class="sum-cone"></i><i class="sum-pool"></i>
    <div class="sum-tot" style="top:${geo.totY + oy}px"><span class="tot"><b>${newN}</b>new</span>${dupN ? `<span class="tot">${gem('R')}<b>${dupN}</b>spare${dupN > 1 ? 's' : ''}, worth ${dupVal} shard${dupVal > 1 ? 's' : ''}</span>` : ''}<span class="tot">Best: <b class="rt-${br}">${RARITY_LABEL[br]}</b></span></div>
    <div class="sum-act" style="top:${geo.actY + oy}px"><span class="btn-primary">${ICO_SVG(ICO.pack)}Open another</span><span class="btn-outline">${ICO_SVG(ICO.binder)}Binder</span></div>`);
  el.style.setProperty('--tone', TONE[bestPos >= 0 ? br : 'L']);
  const room = roomNode({ w: 390, h: 844, tone: bestPos >= 0 ? br : 'L', floorY: `${Math.round(geo.rowY + oy + geo.h / 2 + 40)}px`, cy: `${Math.round(geo.rowY + oy)}px` });
  el.prepend(room);
  let rays = null;
  if (bestPos >= 0 && ri(br) >= 4 && s.rays !== false) {
    rays = raysNode({ kind: br === 'L' ? 'prism' : 'gold', size: 1100 });
    rays.style.left = `${geo.pos[bestPos].x}px`; rays.style.top = `${geo.pos[bestPos].y + oy}px`; rays.style.opacity = '0.18';
    room.after(rays);
  }
  const cone = el.querySelector('.sum-cone'), pool = el.querySelector('.sum-pool');
  const list = [];
  order.forEach((ci, k) => {
    const c = cards[ci], p = geo.pos[k], r = rarityOf(c.card);
    const b = h(`<div class="sc${k === bestPos ? ' best' : ''}" style="width:${geo.w}px;z-index:${p.z};--sg:${GLOW[r]}"><i class="sc-glow"></i><span class="chip ${c.isNew ? 'new' : 'dup'}">${c.isNew ? 'New' : `x${c.copies || 2} spare`}</span></div>`);
    b.insertBefore(cardFace(c.card, { w: geo.w, full: true, look: s.look ?? 'v7' }), b.querySelector('.chip'));
    const end = { x: p.x - geo.w / 2, y: p.y - geo.h / 2 + oy, rot: p.rot, s: p.s };
    b.style.transform = `translate3d(${end.x}px,${end.y}px,0) rotate(${end.rot}deg) scale(${end.s})`;
    el.appendChild(b);
    list.push({ el: b, card: c, best: k === bestPos, end });
  });
  if (bestPos >= 0) {
    const p = geo.pos[bestPos];
    cone.style.left = `${p.x}px`; cone.style.top = `${Math.max(0, p.y - geo.h * 1.6) + oy}px`; cone.style.height = `${geo.h * 2.4}px`;
    pool.style.left = `${p.x}px`; pool.style.top = `${p.y + (geo.h * p.s) / 2 + geo.lift - 22 + oy}px`;
  } else { cone.style.display = 'none'; pool.style.display = 'none'; }
  el.parts = { room, rays, cone, pool, title: el.querySelector('.sum-title'), tot: el.querySelector('.sum-tot'), act: el.querySelector('.sum-act'), cards: list, geo };
  return el;
}
const GLOW = { C: 'rgba(201,206,219,.7)', U: 'rgba(75,227,163,.7)', R: 'rgba(93,178,255,.75)', SR: 'rgba(190,146,255,.8)', UR: 'rgba(255,201,77,.9)', L: 'rgba(255,118,182,.9)' };
const ICO_SVG = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;

/* ============================================================ the phone */
/**
 * phoneFrame(node, {dark, time, scale}): a minimal modern phone bezel (no brand) around a 390 x 844 screen: a dynamic island, the status bar
 * (time, signal, wifi, battery) in the screen's safe top (47 px), the home indicator. dark: white status icons (default: read from the screen's
 * .dark class). scale: wrap the phone in a box of the scaled size (scaled()). node.parts.screen is the screen slot.
 */
export function phoneFrame(node, opts = {}) {
  const dark = opts.dark ?? node.classList.contains('dark');
  const el = h(`<div class="kc kc-phone${dark ? ' dark' : ''}">
    <i class="ph-btn a"></i><i class="ph-btn b"></i><i class="ph-btn c"></i><i class="ph-btn d"></i>
    <div class="ph-screen">
      <div class="ph-status"><span>${esc(opts.time || '9:41')}</span><span class="st-r">
        <svg width="18" height="12" viewBox="0 0 18 12"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="5.5" width="3" height="6.5" rx="1"/><rect x="10" y="3" width="3" height="9" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/></svg>
        <svg width="16" height="12" viewBox="0 0 16 12"><path d="M8 2.6c2.3 0 4.4.9 6 2.4l1.2-1.3C13.3 1.9 10.8.8 8 .8S2.7 1.9.8 3.7L2 5c1.6-1.5 3.7-2.4 6-2.4zm0 3.5c1.3 0 2.5.5 3.5 1.3l1.2-1.3C11.4 5 9.8 4.3 8 4.3S4.6 5 3.3 6.1l1.2 1.3c1-.8 2.2-1.3 3.5-1.3zm0 3.4c.4 0 .8.1 1.1.4L8 11.2 6.9 9.9c.3-.3.7-.4 1.1-.4z"/></svg>
        <svg width="27" height="13" viewBox="0 0 27 13"><rect x=".5" y=".5" width="23" height="12" rx="3.5" fill="none" stroke="currentColor" stroke-opacity=".4"/><rect x="2" y="2" width="20" height="9" rx="2"/><path d="M25 4.5v4c.8-.3 1.3-1.1 1.3-2s-.5-1.7-1.3-2z" fill-opacity=".45"/></svg>
      </span></div>
      <i class="ph-island"></i><i class="ph-home"></i>
    </div>
  </div>`);
  el.querySelector('.ph-screen').prepend(node);
  el.kcSize = { w: 416, h: 870 };
  el.parts = { screen: el.querySelector('.ph-screen'), node };
  return opts.scale ? scaled(el, opts.scale) : el;
}

/** scaled(node, s): a box of the node's size times s (node.kcSize, or {w,h}), the node scaled inside it from its top left corner. */
export function scaled(node, s, size = node.kcSize) {
  const box = document.createElement('div');
  box.className = 'kc-scaled';
  box.style.width = `${Math.round(size.w * s)}px`; box.style.height = `${Math.round(size.h * s)}px`;
  node.style.transform = `scale(${s})`;
  box.appendChild(node);
  box.kcInner = node; box.kcSize = { w: size.w * s, h: size.h * s };
  return box;
}

/** kitReady(root): resolves when the kit's fonts are loaded and every image under root has loaded or failed (a missing photo falls back). */
export async function kitReady(root = document) {
  await Promise.all(['900 72px Archivo', '800 16px "DM Sans"', '500 12px "Martian Mono"'].map((f) => document.fonts.load(f).catch(() => null)));
  await document.fonts.ready;
  const imgs = [...root.querySelectorAll('img')];
  await Promise.all(imgs.map((img) => (img.complete ? null : new Promise((res) => { img.addEventListener('load', res, { once: true }); img.addEventListener('error', res, { once: true }); }))));
  await Promise.all(imgs.filter((i) => i.isConnected && i.naturalWidth).map((i) => (i.decode ? i.decode().catch(() => null) : null)));
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
}
