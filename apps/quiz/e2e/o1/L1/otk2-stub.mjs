// Otakudle in two steps (lane OTK-E, owner request of 2026-11-26): a local stand-in for the Supabase REST endpoint, for the screenshots only. dle_day, dle_pool, dle_guess and dle_give_up of
// Otakudle with a small fixture pool shaped like the real play state of L42 (step fields, step2 cells, step2_columns). Every other call answers an empty list. The target is Kakashi Hatake.
//   STUB_PORT=4599 node e2e/o1/L1/otk2-stub.mjs
// STUB_SERIES=one-piece: the target is a One Piece character (STUB_TARGET, zoro by default) and step 2 has the 8 columns of One Piece (the wide board). STUB_TARGET picks another target. Genre keys are in lowercase, as the real data has them.
import http from 'node:http';

const PORT = Number(process.env.STUB_PORT || 4599);
const PLAYERS = Number(process.env.STUB_PLAYERS || 37);
const today = new Date().toISOString().slice(0, 10);
const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);

const NARUTO = { genres: ['action', 'adventure'], year: 1999, studio: ['Pierrot'] };
const E = (id, name, series, w, s2) => ({
  id, name, thumb: null, search: [name.toLowerCase()], s2,
  attrs: { series: { v: series }, genres: { v: w.genres }, year: { v: w.year }, studio: { v: w.studio } },
});
const BLEACH = { genres: ['action', 'supernatural'], year: 2001, studio: ['Pierrot'] };
const SPY = { genres: ['action', 'comedy'], year: 2019, studio: ['Wit Studio', 'CloverWorks'] };
let POOL = [
  E('naruto', 'Naruto Uzumaki', 'Naruto', NARUTO, { gender: 'male', village: 'Konoha', rank: [1, 'Academy student'], clans: ['Uzumaki'], arc: [1, 'Introduction'] }),
  E('sasuke', 'Sasuke Uchiha', 'Naruto', NARUTO, { gender: 'male', village: 'Konoha', rank: [1, 'Academy student'], clans: ['Uchiha'], arc: [1, 'Introduction'] }),
  E('sakura', 'Sakura Haruno', 'Naruto', NARUTO, { gender: 'female', village: 'Konoha', rank: [1, 'Academy student'], clans: ['None'], arc: [1, 'Introduction'] }),
  E('kakashi', 'Kakashi Hatake', 'Naruto', NARUTO, { gender: 'male', village: 'Konoha', rank: [3, 'Jonin'], clans: ['Hatake'], arc: [1, 'Introduction'] }),
  E('gaara', 'Gaara', 'Naruto', NARUTO, { gender: 'male', village: 'Suna', rank: [2, 'Genin'], clans: ['None'], arc: [4, 'Chunin Exams'] }),
  E('itachi', 'Itachi Uchiha', 'Naruto', NARUTO, { gender: 'male', village: 'Konoha', rank: [4, 'Missing-nin'], clans: ['Uchiha'], arc: [6, 'Retrieve Sasuke'] }),
  E('ichigo', 'Ichigo Kurosaki', 'Bleach', BLEACH, { gender: 'male' }),
  E('rukia', 'Rukia Kuchiki', 'Bleach', BLEACH, { gender: 'female' }),
  E('loid', 'Loid Forger', 'Spy x Family', SPY, { gender: 'male' }),
  E('anya', 'Anya Forger', 'Spy x Family', SPY, { gender: 'female' }),
  E('luffy', 'Monkey D. Luffy', 'One Piece', { genres: ['action', 'adventure', 'fantasy'], year: 1997, studio: ['Toei Animation'] }, { gender: 'male' }),
  E('light', 'Light Yagami', 'Death Note', { genres: ['mystery-thriller'], year: 2003, studio: ['Madhouse'] }, { gender: 'male' }),
  E('edward', 'Edward Elric', 'Fullmetal Alchemist', { genres: ['action', 'adventure', 'fantasy'], year: 2001, studio: ['Bones'] }, { gender: 'male' }),
];
const ATTRS = [['series', 'single', null], ['genres', 'multi', null], ['year', 'number', 2], ['studio', 'multi', null]].map(([key, kind, near]) => ({ key, kind, near }));
let STEP2 = [
  { key: 'gender', kind: 'single' },
  { key: 'village', kind: 'single', label: { en: 'Village', fr: 'Village' }, help: { en: 'Home village at the first appearance', fr: 'Village d’origine à la première apparition' } },
  { key: 'rank', kind: 'ordinal', label: { en: 'Rank', fr: 'Rang' }, help: { en: 'Ninja rank at the first appearance, arrows', fr: 'Rang ninja à la première apparition, flèches' } },
  { key: 'clans', kind: 'multi', label: { en: 'Clan', fr: 'Clan' }, help: { en: 'Clan of the character', fr: 'Clan du personnage' } },
  { key: 'arc', kind: 'ordinal', label: { en: 'First arc', fr: 'Premier arc' }, help: { en: 'Arc of the first appearance, arrows', fr: 'Arc de la première apparition, flèches' } },
];
const BASE_POOL = POOL, BASE_STEP2 = STEP2;
let SERIES_SLUG = 'naruto', SERIES_LABEL = 'Naruto', TARGET;
/** The game of the day: Naruto (the target kakashi) or One Piece (zoro, 8 columns in step 2). GET /__mode?series=one-piece or =naruto switches it and forgets every play. */
function setMode(op) {
  plays.clear();
  if (!op) {
    SERIES_SLUG = 'naruto'; SERIES_LABEL = 'Naruto'; POOL = BASE_POOL; STEP2 = BASE_STEP2;
    TARGET = POOL.find((e) => e.id === (process.env.STUB_TARGET || 'kakashi'));
    return;
  }
  SERIES_SLUG = 'one-piece'; SERIES_LABEL = 'One Piece';
  const OP = { genres: ['action', 'adventure', 'fantasy'], year: 1999, studio: ['Toei Animation'] };
  const c = (id, name, o) => E(id, name, 'One Piece', OP, { gender: o[0], affiliation: o[1], devil_fruit_type: o[2], haki: o[3], bounty: o[4], height_cm: o[5], sea_of_origin: o[6], debut_arc: [o[7], o[8]] });
  POOL = [
    c('luffy', 'Monkey D. Luffy', ['male', 'Straw Hat Pirates', 'Paramecia', ['armament', 'conqueror'], 3000000000, 174, 'East Blue', 1, 'Romance Dawn']),
    c('zoro', 'Roronoa Zoro', ['male', 'Straw Hat Pirates', 'none', ['armament', 'conqueror'], 1111000000, 181, 'East Blue', 1, 'Romance Dawn']),
    c('nami', 'Nami', ['female', 'Straw Hat Pirates', 'none', ['none'], 366000000, 170, 'East Blue', 1, 'Romance Dawn']),
    c('sanji', 'Sanji', ['male', 'Straw Hat Pirates', 'none', ['armament'], 1032000000, 180, 'North Blue', 2, 'Baratie']),
    c('usopp', 'Usopp', ['male', 'Straw Hat Pirates', 'none', ['observation'], 500000000, 174, 'East Blue', 1, 'Syrup Village']),
    c('chopper', 'Tony Tony Chopper', ['male', 'Straw Hat Pirates', 'Zoan', ['none'], 1000, 90, 'Grand Line', 3, 'Drum Island']),
    c('ace', 'Portgas D. Ace', ['male', 'Whitebeard Pirates', 'Logia', ['armament', 'conqueror'], 550000000, 185, 'South Blue', 5, 'Alabasta']),
    ...BASE_POOL.filter((e) => e.attrs.series.v !== 'One Piece' && e.attrs.series.v !== 'Naruto').slice(0, 4),
  ];
  STEP2 = [['gender', 'single'], ['affiliation', 'single'], ['devil_fruit_type', 'single'], ['haki', 'multi'], ['bounty', 'number'], ['height_cm', 'number'], ['sea_of_origin', 'single'], ['debut_arc', 'ordinal']].map(([key, kind]) => ({ key, kind }));
  TARGET = POOL.find((e) => e.id === (process.env.STUB_TARGET || 'zoro'));
}
const plays = new Map();
setMode(process.env.STUB_SERIES === 'one-piece');

const arr = (v) => (Array.isArray(v) ? v : [v]);
function compare(kind, near, a, b) {
  if (kind === 'number' || kind === 'ordinal') {
    if (a === b) return { status: 'correct', arrow: null };
    return { status: kind === 'number' && Math.abs(a - b) <= near ? 'near' : 'wrong', arrow: b > a ? 'up' : 'down' };
  }
  const x = arr(a), y = arr(b);
  if (x.length === y.length && x.every((i) => y.includes(i))) return { status: 'correct', arrow: null };
  return { status: x.some((i) => y.includes(i)) && kind === 'multi' ? 'near' : 'wrong', arrow: null };
}
const raw = (e, key) => { const v = e.s2[key]; return Array.isArray(v) && typeof v[0] === 'number' ? v[0] : v; };
const value = (e, key) => { const v = e.s2[key]; return Array.isArray(v) && typeof v[0] === 'number' ? { v: v[0], l: v[1] } : { v }; };
function state(p) {
  const over = p.status !== 'playing';
  const errors = p.guesses.length - (p.status === 'won' ? 1 : 0);
  const sameSeries = (id) => POOL.find((e) => e.id === id).attrs.series.v === TARGET.attrs.series.v;
  const guesses = p.guesses.map((id) => {
    const g = POOL.find((e) => e.id === id);
    const out = { id, result: ATTRS.map((a) => ({ key: a.key, ...compare(a.kind, a.near, g.attrs[a.key].v, TARGET.attrs[a.key].v) })) };
    if (sameSeries(id)) out.step2 = STEP2.map((c) => ({ key: c.key, ...compare(c.kind, null, raw(g, c.key === 'arc' || c.key === 'rank' ? c.key : c.key), raw(TARGET, c.key)), value: value(g, c.key) }));
    return out;
  });
  const first = p.guesses.findIndex(sameSeries) + 1;
  const base = {
    date: today, game_no: 19, status: p.status, guesses, hints: errors >= 5 ? [{ key: 'voice_actor_ja', value: 'Kazuhiko Inoue' }] : [],
    target: over ? { id: TARGET.id, name: TARGET.name, attrs: TARGET.attrs, thumb: null } : null, stats: null, solve_rank: p.rank ?? null, players_today: PLAYERS,
  };
  if (!first) return { ...base, step: 1 };
  return {
    ...base, step: 2, series: SERIES_SLUG, series_label: SERIES_LABEL, step1_guesses: first, step2_guesses: p.guesses.filter(sameSeries).length,
    step2_total: POOL.filter((e) => e.attrs.series.v === SERIES_LABEL).length, step2_columns: STEP2,
  };
}
const send = (res, code, body) => {
  res.writeHead(code, { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' });
  res.end(JSON.stringify(body));
};
http.createServer((req, res) => {
  if (req.method === 'OPTIONS') return send(res, 204, {});
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => {
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/__mode') { setMode(url.searchParams.get('series') === 'one-piece'); return send(res, 200, { series: SERIES_SLUG }); }
    const m = /\/rest\/v1\/rpc\/(\w+)/.exec(url.pathname);
    if (!m) return send(res, 200, url.pathname.includes('/auth/') ? {} : []);
    const a = body ? JSON.parse(body) : {};
    const key = a.p_token ?? 'anon';
    if (m[1] === 'dle_pool') return send(res, 200, { game: 'otakudle', universe: 'anime', attributes: ATTRS, entities: POOL.map(({ id, name, search, attrs, thumb }) => ({ id, name, search, attrs, thumb })) });
    if (m[1] === 'dle_day') {
      const p = plays.get(key);
      return send(res, 200, {
        game: 'otakudle', now: new Date().toISOString(), date: today, game_no: 19, seconds_left: 39000,
        yesterday: { date: yesterday, game_no: 18, answer: { id: 'luffy', name: 'Monkey D. Luffy', attrs: POOL.find((e) => e.id === 'luffy').attrs, thumb: null } },
        stats: null, players_today: PLAYERS, play: p ? state(p) : null,
      });
    }
    if (m[1] === 'dle_guess') {
      const p = plays.get(key) ?? { guesses: [], status: 'playing', rank: null };
      if (p.status === 'playing' && !p.guesses.includes(a.p_entity)) {
        p.guesses.push(a.p_entity);
        if (a.p_entity === TARGET.id) { p.status = 'won'; p.rank = 5; }
      }
      plays.set(key, p);
      return send(res, 200, state(p));
    }
    if (m[1] === 'dle_give_up') { const p = plays.get(key); p.status = 'given_up'; return send(res, 200, state(p)); }
    return send(res, 200, null);
  });
}).listen(PORT, '127.0.0.1', () => console.log('stub on', PORT));
