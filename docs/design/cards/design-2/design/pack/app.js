// The prototype's shell: picks the card module (?cards=kit|A|B|F, default F, the final module; falling back to the kit adapter), loads the six photos, builds the
// scenarios, the scenario panel, the lobby view (?view=lobby) and the hands-free autoplay (?scenario=gold&autoplay=1) used for capture.
import { Opening } from './opening.js';
import { Audio } from './audio.js';
import { K, later, wait, setSpeed } from './engine.js';
import { Lobby } from './lobby.js';

const Q = new URLSearchParams(location.search);
const ASSET = new URL('../../context/', location.href).href;
const app = document.getElementById('app');
const panel = document.getElementById('panel');

async function loadCards(which) {
  if (which === 'A' || which === 'B' || which === 'F') {
    try { const m = await import(`../cards/${which}/cards.js`); return { M: m, id: which, note: '' }; }
    catch (e) { console.warn(`cards ${which} not found, using the kit adapter`); const m = await import('./kit-adapter.js'); return { M: m, id: 'kit', note: `Direction ${which} is not there yet: showing today's cards.` }; }
  }
  const m = await import('./kit-adapter.js'); return { M: m, id: 'kit', note: '' };
}

const { M, id: cardsId, note } = await loadCards(Q.get('cards') || 'F');
M.setAssetBase(ASSET);
const rows = await (await fetch('../../context/photos.json')).json();
const row = (name) => rows.find((r) => r.name.toLowerCase() === name.toLowerCase());
/* The editions of each idol the player owned before this opening (the collecting line, C1 section 5 item 1): a card adds its own. */
const OWNED = { Winter: ['C', 'U'], Miyeon: ['C'], Felix: ['C', 'U'], Hyunjin: ['C', 'U', 'R'], Yeji: ['C', 'U', 'R'], 'Bang Chan': ['C', 'U', 'R', 'SR'] };
const ORDER = ['C', 'U', 'R', 'SR', 'UR', 'L'];
const P = (name, rarity, isNew = true, copies = 1, firstLine = '') => ({ ...row(name), rarity, isNew, copies: isNew ? 1 : copies, firstLine, has: ORDER.filter((r) => r === rarity || (OWNED[name] || []).includes(r)) });

/* The cards come in draw order (the server's); the opening sorts them in ascending rarity, so the best is always last. */
export const SCEN = {
  everyday: { label: 'Everyday pack', note: 'no Holo or better', cards: [P('Winter', 'C'), P('Miyeon', 'U'), P('Felix', 'C', false, 2), P('Hyunjin', 'C'), P('Yeji', 'U')], stock: 3, shards: 23, progress: ['aespa 3 of 24 (+1)', 'Stray Kids 8 of 42 (+1)'] },
  holo: { label: 'Holo pull', note: 'a Holo, a copy that breaks', cards: [P('Felix', 'R', true, 1, 'New best for Stray Kids'), P('Winter', 'C'), P('Hyunjin', 'U'), P('Yeji', 'C', false, 3), P('Miyeon', 'C')], stock: 3, shards: 23, progress: ['Stray Kids 9 of 42 (+2)'] },
  era: { label: 'Era pull', note: 'an Era, a Holo spare kept', cards: [P('Winter', 'C'), P('Hyunjin', 'SR', true, 1, 'Your rarest card so far'), P('Miyeon', 'U', false, 2), P('Felix', 'R', false, 2), P('Yeji', 'C')], stock: 2, shards: 23, progress: ['Stray Kids 9 of 42 (+1)', 'Era row 1 of 5 (+1)'] },
  gold: { label: 'Gold pull', note: 'the pack holds a Gold', cards: [P('Winter', 'C'), P('Yeji', 'UR', true, 1, 'Your first Gold'), P('Hyunjin', 'R'), P('Felix', 'C', false, 2), P('Miyeon', 'U')], stock: 3, shards: 23, progress: ['ITZY 4 of 31 (+1)', 'Gold row 1 of 5 (+1)'] },
  fullart: { label: 'Full Art pull', note: 'the rarest edition', cards: [P('Winter', 'C'), P('Miyeon', 'U'), P('Bang Chan', 'L', true, 1, 'Your first Full Art'), P('Felix', 'C', false, 2), P('Hyunjin', 'SR')], stock: 3, shards: 23, progress: ['Stray Kids 10 of 42 (+3)', 'Full Art row 1 of 4 (+1)'] },
  golden: { label: 'Golden pack', note: 'every 10th pack', golden: true, cards: [P('Winter', 'C'), P('Hyunjin', 'U'), P('Yeji', 'C'), P('Miyeon', 'U', false, 2), P('Felix', 'R', true, 1, 'New best for Stray Kids')], stock: 2, shards: 23, progress: ['Stray Kids 9 of 42 (+2)'] },
  open5: {
    label: 'Open 5', note: '25 cards, one swipe', multi: true, shards: 23,
    cards: [
      P('Winter', 'C'), P('Miyeon', 'C', false, 2), P('Felix', 'U'), P('Hyunjin', 'C'), P('Yeji', 'C', false, 2),
      P('Bang Chan', 'R'), P('Winter', 'U'), P('Miyeon', 'U', false, 2), P('Felix', 'C', false, 3), P('Hyunjin', 'C'),
      P('Yeji', 'UR', true, 1, 'Your first Gold'), P('Winter', 'C', false, 2), P('Miyeon', 'R'), P('Felix', 'SR'), P('Hyunjin', 'U'),
      P('Bang Chan', 'U', false, 2), P('Winter', 'R', false, 2), P('Miyeon', 'C'), P('Felix', 'U'), P('Hyunjin', 'SR', true, 1),
      P('Yeji', 'C'), P('Bang Chan', 'C', false, 2), P('Winter', 'U'), P('Miyeon', 'R'), P('Felix', 'C', false, 4),
    ],
  },
};

const audio = new Audio();
const events = [];
const listeners = [];
const onEvent = (e) => { events.push(e); for (const l of [...listeners]) l(e); };
const match = (pred, e) => (typeof pred === 'string' ? e.name === pred : pred(e));
/** resolves on the next matching event; with `since` (an index in the log) an event already logged after it counts too */
const waitEvent = (pred, timeout = 30000, since = null) => new Promise((res, rej) => {
  if (since != null) { const hit = events.slice(since).find((e) => match(pred, e)); if (hit) { res(hit); return; } }
  const f = (e) => { if (match(pred, e)) { listeners.splice(listeners.indexOf(f), 1); res(e); } };
  listeners.push(f); setTimeout(() => rej(new Error(`timeout ${pred}`)), timeout);
});

let op = null, lobby = null, current = Q.get('scenario') || 'gold';
const rmFlag = () => Q.get('rm') === '1' || panel.querySelector('#rm')?.checked;
function setRM(on) { document.documentElement.classList.toggle('rm', on); app.classList.toggle('rm', on); const o = app.querySelector('.op'); if (o) o.classList.toggle('rm', on); }

function showOpening(name, extra = {}) {
  current = name;
  if (lobby) { lobby.destroy(); lobby = null; }
  if (!op) {
    app.innerHTML = '<div id="opening"></div>';
    op = new Opening(app.querySelector('#opening'), { M, audio, assetBase: ASSET, onEvent, onExit: () => showLobby() });
    window.__kc.op = op;
  }
  setRM(!!rmFlag());
  for (const b of panel.querySelectorAll('[data-s]')) b.classList.toggle('on', b.dataset.s === name);
  return op.start({ ...SCEN[name], ...extra });
}
function showLobby() {
  if (op) { op.reset(); op = null; }
  app.innerHTML = '';
  lobby = new Lobby(app, { stock: +(Q.get('stock') || 5), toGolden: +(Q.get('golden') || 3), onOpen: (opts) => showOpening(opts.golden ? 'golden' : 'everyday', { stock: opts.stock - 1, arrive: 'rise' }), onOpen5: () => showOpening('open5') });
  window.__kc.lobby = lobby;
  for (const b of panel.querySelectorAll('[data-s]')) b.classList.toggle('on', b.dataset.s === 'lobby');
}

/* ---------------------------------------------------------------- the panel */
panel.innerHTML = `
  <button class="ptab" type="button" aria-expanded="false" aria-controls="pbody">Scenes</button>
  <div class="pbody" id="pbody">
    <p class="ph">KpopCards pack, D2 prototype</p>
    <div class="plist">${Object.entries(SCEN).map(([k, s]) => `<button type="button" data-s="${k}"><b>${s.label}</b><span>${s.note}</span></button>`).join('')}
      <button type="button" data-s="lobby"><b>Lobby</b><span>the hand of waiting packs</span></button></div>
    <label class="pt"><input type="checkbox" id="rm"> Reduced motion</label>
    <label class="pt"><input type="checkbox" id="hap" checked> Haptics (Android)</label>
    <p class="pc">Cards: <a href="?cards=kit">kit</a> <a href="?cards=A">A</a> <a href="?cards=B">B</a> <a href="?cards=F">F</a> · now <b>${cardsId}</b>${note ? `<br>${note}` : ''}</p>
    <p class="pc">Sound: the speaker button, off by default. Hold to speed up: the button, or F. Reveal all: the button, or Escape.</p>
    <p class="pc credit">Photos: Wikimedia Commons, CC BY. ${rows.map((r) => `${r.name}: ${r.author}`).join('; ')}.</p>
  </div>`;
panel.querySelector('.ptab').addEventListener('click', () => { const o = panel.classList.toggle('open'); panel.querySelector('.ptab').setAttribute('aria-expanded', String(o)); });
for (const b of panel.querySelectorAll('[data-s]')) b.addEventListener('click', () => { panel.classList.remove('open'); if (b.dataset.s === 'lobby') showLobby(); else showOpening(b.dataset.s); });
panel.querySelector('#rm').checked = Q.get('rm') === '1';
panel.querySelector('#rm').addEventListener('change', (e) => { setRM(e.target.checked); if (op) op.start({ ...SCEN[current] }); });
panel.querySelector('#hap').addEventListener('change', (e) => { audio.haptics = e.target.checked; });
if (Q.get('ui') === '0' || Q.get('autoplay') === '1') panel.hidden = true;

/* ---------------------------------------------------------------- autoplay: a hands-free player for capture */
async function autoplay(name, since = 0) {
  const sc = SCEN[name];
  await waitEvent('stage', 30000, since);
  await wait(Q.get('pace') === '0' ? 0 : 1000);
  if (sc.multi) {
    // one finger across the row of packs
    const packs = op.multiPacks; for (let k = 0; k < packs.length; k++) { later(k * 90, () => op.tearMini(packs[k])); }
    await waitEvent('summary:ready');
  } else {
    // a finger swipes across the top, left to right, in 520 ms
    op.beginTear(1);
    await new Promise((res) => { const t0 = K.t; const f = () => { const k = Math.min(1, (K.t - t0) / 520); const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; op.moveTear(e * 1.02, 0.9); if (k < 1 && op.phase === 'tearing') requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
    op.au.tearStop();
    // the viewer's pace after a card is shown (?pace=0 measures the animation alone: the player swipes the instant a card can go)
    const pk = Q.get('pace') != null ? +Q.get('pace') : 1;
    const pace = Object.fromEntries(Object.entries({ C: 260, U: 300, R: 650, SR: 850, UR: 1200, L: 1700 }).map(([k, v]) => [k, v * pk]));
    for (let i = 0; i < op.cards.length; i++) {
      await waitEvent(`shown:${i}`);
      await wait(pace[op.cards[i].rarity]);
      // the swipe: the card follows a finger for 140 ms, then flies
      op.dragStart();
      const dragMs = pk === 0 ? 1 : 140;
      await new Promise((res) => { const t0 = K.t; const f = () => { const k = Math.min(1, (K.t - t0) / dragMs); op.dragMove(150 * k * k, -30 * k); if (k < 1) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
      op.dragEnd(150, -30, 1.6, -0.3);
    }
    await waitEvent('summary:ready');
  }
  window.__autoDone = true;
  onEvent({ name: 'auto:done', t: K.t });
}

window.__kc = { K, SCEN, events, waitEvent, showOpening, showLobby, audio, setSpeed, get op() { return op; }, set op(v) { op = v; } };
if (Q.get('view') === 'lobby') showLobby();
else {
  const since = events.length;
  await showOpening(SCEN[current] ? current : 'gold');
  if (Q.get('autoplay') === '1') autoplay(current, since);
}
window.__ready = true;
