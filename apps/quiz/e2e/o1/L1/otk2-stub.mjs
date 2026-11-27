// Otakudle in two steps (lane OTK-E, owner request of 2026-11-26): a local stand-in for the Supabase REST endpoint, for the screenshots only. dle_day, dle_pool, dle_guess and dle_give_up of
// Otakudle with a small fixture pool shaped like the real play state of L42 (step fields, step2 cells, step2_columns). Every other call answers an empty list. The target is Kakashi Hatake.
//   STUB_PORT=4599 node e2e/o1/L1/otk2-stub.mjs
// STUB_SERIES=one-piece: the target is a One Piece character (STUB_TARGET, zoro by default) and step 2 has the 8 columns of One Piece (the wide board). STUB_TARGET picks another target. Genre keys are in lowercase, as the real data has them.
import http from 'node:http';

const PORT = Number(process.env.STUB_PORT || 4599);
let PLAYERS = Number(process.env.STUB_PLAYERS || 37);
// DLE4: the rank a win gets (solve_rank), the players today and the one board games (kpopdle-idol, otakudle-one-piece, otakudle-dragon-ball) for the live numbers.
// GET /__live?players=3&rank=2 sets both for the next calls (the rank is given to a play when it wins); STUB_RANK sets the first rank.
let RANK = Number(process.env.STUB_RANK || 5);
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

/** The one board games of DLE4: an invented pool each, the attributes in the order of the page columns, the target and the keys of the compare. */
const O = (id, name, a) => ({ id, name, thumb: null, search: [name.toLowerCase()], a });
const ONE_BOARD = {
  'kpopdle-idol': {
    attrs: [['gender', 'single'], ['group', 'single'], ['agency', 'single'], ['nationality', 'single'], ['birth', 'number', 2], ['debut', 'number', 1], ['generation', 'number'], ['role', 'single']],
    pool: [
      O('i-hana', 'Hana Seo', ['female', 'Starlit', 'Northstar Ent', 'Korea', 2001, 2020, 4, 'leader']),
      O('i-yuri', 'Yuri Han', ['female', 'Starlit', 'Northstar Ent', 'Japan', 2003, 2020, 4, 'maknae']),
      O('i-mingi', 'Mingi', ['male', 'Moonbeam', 'Harbor Music', 'Korea', 2000, 2018, 3, 'leader']),
      O('i-jiho', 'Jiho Park', ['male', 'Moonbeam', 'Harbor Music', 'Korea', 2002, 2018, 3, 'none']),
      O('i-sora', 'Sora Lim', ['female', 'Paper Kites', 'Lantern Co', 'Thailand', 1999, 2016, 3, 'none']),
      O('i-dara', 'Dara Kwon', ['female', 'Paper Kites', 'Lantern Co', 'Korea', 1998, 2016, 3, 'leader']),
    ],
    target: 'i-yuri',
  },
  'otakudle-one-piece': {
    attrs: [['gender', 'single'], ['affiliation', 'single'], ['devil_fruit_type', 'single'], ['haki', 'multi'], ['bounty', 'number', 0], ['height_cm', 'number', 0], ['sea_of_origin', 'single'], ['debut_arc', 'number', 0]],
    pool: [
      O('luffy', 'Monkey D. Luffy', ['male', 'Straw Hat Pirates', 'Paramecia', ['armament', 'conqueror'], 3000000000, 174, 'East Blue', 1]),
      O('zoro', 'Roronoa Zoro', ['male', 'Straw Hat Pirates', 'none', ['armament', 'conqueror'], 1111000000, 181, 'East Blue', 1]),
      O('nami', 'Nami', ['female', 'Straw Hat Pirates', 'none', ['none'], 366000000, 170, 'East Blue', 1]),
      O('sanji', 'Sanji', ['male', 'Straw Hat Pirates', 'none', ['armament'], 1032000000, 180, 'North Blue', 2]),
      O('ace', 'Portgas D. Ace', ['male', 'Whitebeard Pirates', 'Logia', ['armament', 'conqueror'], 550000000, 185, 'South Blue', 5]),
    ],
    target: 'zoro',
  },
  'otakudle-dragon-ball': {
    attrs: [['gender', 'single'], ['race', 'single'], ['affiliation', 'multi'], ['home_planet', 'single'], ['universe', 'number', 0], ['debut_series', 'number', 0], ['debut_saga', 'number', 0], ['alignment_at_debut', 'single']],
    pool: [
      O('goku', 'Son Goku', ['male', 'Saiyan', ['Z Fighters'], 'Vegeta', 7, 1, 1, 'good']),
      O('vegeta', 'Vegeta', ['male', 'Saiyan', ['Z Fighters', 'Saiyan Army'], 'Vegeta', 7, 2, 2, 'evil']),
      O('piccolo', 'Piccolo', ['male', 'Namekian', ['Z Fighters'], 'Namek', 7, 1, 1, 'evil']),
      O('bulma', 'Bulma', ['female', 'Human', ['Capsule Corporation'], 'Earth', 7, 1, 1, 'good']),
      O('frieza', 'Frieza', ['male', 'Frieza Race', ['Frieza Force'], 'Unknown', 7, 2, 3, 'evil']),
    ],
    target: 'bulma',
  },
};
const oneState = (game, p) => {
  const G = ONE_BOARD[game];
  const target = G.pool.find((e) => e.id === G.target);
  const over = p.status !== 'playing';
  const guesses = p.guesses.map((id) => {
    const g = G.pool.find((e) => e.id === id);
    return { id, result: G.attrs.map(([key, kind, near], i) => ({ key, ...compare(kind === 'number' ? 'number' : kind, near ?? 0, g.a[i], target.a[i]) })) };
  });
  const attrsOf = (e) => Object.fromEntries(G.attrs.map(([key], i) => [key, { v: e.a[i] }]));
  return {
    date: today, game_no: 7, status: p.status, guesses, hints: [],
    target: over ? { id: target.id, name: target.name, attrs: attrsOf(target), thumb: null } : null, stats: null, solve_rank: p.rank ?? null, players_today: PLAYERS,
  };
};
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
    if (url.pathname === '/__live') {
      if (url.searchParams.has('players')) PLAYERS = Number(url.searchParams.get('players'));
      if (url.searchParams.has('rank')) RANK = Number(url.searchParams.get('rank'));
      plays.clear();
      return send(res, 200, { players: PLAYERS, rank: RANK });
    }
    if (url.pathname === '/__mode') { setMode(url.searchParams.get('series') === 'one-piece'); return send(res, 200, { series: SERIES_SLUG }); }
    const m = /\/rest\/v1\/rpc\/(\w+)/.exec(url.pathname);
    if (!m) return send(res, 200, url.pathname.includes('/auth/') ? {} : []);
    const a = body ? JSON.parse(body) : {};
    const key = `${a.p_game ?? 'otakudle'}:${a.p_token ?? 'anon'}`;
    const one = ONE_BOARD[a.p_game];
    if (one) {
      const G = one;
      const target = G.pool.find((e) => e.id === G.target);
      const attrsOf = (e) => Object.fromEntries(G.attrs.map(([k], i) => [k, { v: e.a[i] }]));
      if (m[1] === 'dle_pool') return send(res, 200, { game: a.p_game, universe: a.p_game === 'kpopdle-idol' ? 'kpop' : 'anime', attributes: G.attrs.map(([k, kind, near]) => ({ key: k, kind, near: near ?? null })), entities: G.pool.map((e) => ({ id: e.id, name: e.name, search: e.search, attrs: attrsOf(e), thumb: null })) });
      if (m[1] === 'dle_day') {
        const p = plays.get(key);
        return send(res, 200, { game: a.p_game, now: new Date().toISOString(), date: today, game_no: 7, seconds_left: 39000, yesterday: { date: yesterday, game_no: 6, answer: { id: target.id, name: target.name, attrs: attrsOf(target), thumb: null } }, stats: null, players_today: PLAYERS, play: p ? oneState(a.p_game, p) : null });
      }
      if (m[1] === 'dle_guess') {
        const p = plays.get(key) ?? { guesses: [], status: 'playing', rank: null };
        if (p.status === 'playing' && !p.guesses.includes(a.p_entity)) {
          p.guesses.push(a.p_entity);
          if (a.p_entity === G.target) { p.status = 'won'; p.rank = RANK; }
        }
        plays.set(key, p);
        return send(res, 200, oneState(a.p_game, p));
      }
      if (m[1] === 'dle_give_up') { const p = plays.get(key); p.status = 'given_up'; return send(res, 200, oneState(a.p_game, p)); }
      return send(res, 200, null);
    }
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
        if (a.p_entity === TARGET.id) { p.status = 'won'; p.rank = RANK; }
      }
      plays.set(key, p);
      return send(res, 200, state(p));
    }
    if (m[1] === 'dle_give_up') { const p = plays.get(key); p.status = 'given_up'; return send(res, 200, state(p)); }
    return send(res, 200, null);
  });
}).listen(PORT, '127.0.0.1', () => console.log('stub on', PORT));
