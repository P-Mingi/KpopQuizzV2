// Run O1, lot SEO-2B (SEO2): a local stand-in for the Supabase REST API of kpopquiz.org and OtakuQuiz, so the heads (title, meta description, H1, Open Graph,
// canonical, robots) of the hubs SEO-2B changes can be rendered by a local server before and after the change. It is not a database: the rows below live in
// memory, nothing leaves the machine and no remote database is read or written. Every count here is a fixture value, never a real one.
//   node e2e/o1/SEO2/head-fixture.mjs [port]            (default 3126; CORTIS_NAME=CORTIS serves the row as the owner renames it on the merge day)
// The PostgREST subset: `col=eq.v`, `col=in.(a,b)`, `limit`, `offset`, the Range header, HEAD with `Prefer: count=exact`, and the single-object Accept header.
// Any other table answers an empty list (the hub reads that are not part of the head degrade to "no block", as they do on a failed read).
import { createServer } from 'node:http';

const PORT = Number(process.argv[2] ?? 3126);
const CORTIS_NAME = process.env.CORTIS_NAME ?? 'Cortis';

// slug, name, fandom_name, published quizzes, extra drafts the stored counter also counts
const KPOP = [
  ['illit', 'ILLIT', 'GLLIT', 21, 2], ['cortis', CORTIS_NAME, 'FANDOM', 15, 1], ['seventeen', 'SEVENTEEN', 'CARAT', 14, 3], ['stray-kids', 'Stray Kids', 'STAY', 42, 4],
  ['bts', 'BTS', 'ARMY', 40, 5], ['babymonster', 'BABYMONSTER', 'MONSTIEZ', 14, 2], ['aespa', 'aespa', 'MY', 20, 1], ['twice', 'TWICE', 'ONCE', 20, 2],
  ['newjeans', 'NewJeans', 'Bunnies', 14, 1], ['ateez', 'ATEEZ', 'ATINY', 18, 2], ['ive', 'IVE', 'DIVE', 11, 1], ['enhypen', 'ENHYPEN', 'ENGENE', 16, 2],
  ['blackpink', 'BLACKPINK', 'BLINK', 20, 4], ['le-sserafim', 'LE SSERAFIM', 'FEARNOT', 12, 1], ['katseye', 'KATSEYE', 'EYEKON', 9, 0],
];
// slug, name (the groups row), title_en, aliases (the series row, as L04-K1-series.sql stores them), published quizzes
const ANIME = [
  ['demon-slayer', 'Demon Slayer: Kimetsu no Yaiba', 'Demon Slayer: Kimetsu no Yaiba', ['Demon Slayer'], 6],
  ['frieren', "Frieren: Beyond Journey's End", "Frieren: Beyond Journey's End", [], 5],
  ['attack-on-titan', 'Attack on Titan', 'Attack on Titan', ['AoT', 'Shingeki no Kyojin'], 7],
  ['naruto', 'Naruto', 'Naruto', [], 8],
];

const NOW = Date.parse('2026-11-20T12:00:00Z');
const iso = (h) => new Date(NOW - h * 3_600_000).toISOString();
const levels = ['easy', 'medium', 'hard'];

const groups = [];
const quizzes = [];
const series = [];
KPOP.forEach(([slug, name, fandom, published, drafts], i) => {
  const id = i + 1;
  groups.push({
    id, name, slug, fandom_name: fandom, display_color: '#d13a6e', text_color: '#ffffff', logo_url: null, quiz_count: published + drafts, total_plays: 5000 + id,
    seo_intro: null, is_custom: false, needs_review: false, created_by_user: false, created_at: '2024-01-01T00:00:00Z', generation: null, inception_date: null, site_id: 'kpop',
  });
  for (let q = 0; q < published + drafts; q++) quizzes.push(quizRow(id, slug, name, fandom, q, q < published ? 'published' : 'draft', 'kpop'));
});
ANIME.forEach(([slug, name, title, aliases, published], i) => {
  const id = 101 + i;
  groups.push({
    id, name, slug, fandom_name: 'Fans', display_color: '#c2410c', text_color: '#ffffff', logo_url: null, quiz_count: published, total_plays: 900 + id,
    seo_intro: null, is_custom: false, needs_review: false, created_by_user: false, created_at: '2024-01-01T00:00:00Z', generation: null, site_id: 'anime',
  });
  series.push({
    group_id: id, type: 'anime_manga', title_en: title, title_native: null, title_romaji: null, aliases, studios: [{ name: 'Studio' }], director: null, authors: [], magazine: null,
    publisher: null, anime_start_year: 2019, anime_end_year: null, manga_start_year: 2016, manga_end_year: null, status: 'airing', episodes: 20, seasons: 2, volumes: null, chapters: null,
    official_url: null, wikidata_qid: null, tier: 'A', published: true,
  });
  for (let q = 0; q < published; q++) quizzes.push(quizRow(id, slug, name, 'Fans', q, 'published', 'anime'));
});

function quizRow(groupId, slug, name, fandom, q, status, site) {
  return {
    id: `00000000-0000-4000-8000-${String(groupId * 1000 + q).padStart(12, '0')}`, title: `${name} fixture quiz ${q + 1}`, slug: `${slug}-fixture-${q + 1}`,
    quiz_type: 'multiple_choice', difficulty: levels[q % 3], language: 'en', play_count: 900 - q * 10, total_score_sum: 300, total_completions: 30, like_count: 3,
    question_count: 8, created_at: iso(q * 5 + groupId), cover_image_url: null, first_question: `Question one about ${name}?`, group_id: groupId, status, site_id: site,
    spoiler_arc_ord: null, spoiler_scope: null, creator_id: 'u-mingi', settings: { timer: false, timer_seconds: 15, shuffle: false, show_answers: true },
    questions: Array.from({ length: 8 }, (_, k) => ({ question: `Question ${k + 1} about ${name}?`, options: ['One', 'Two', 'Three', 'Four'], correct: 0 })),
    groups: { name, slug, display_color: '#d13a6e', text_color: '#ffffff', fandom_name: fandom, logo_url: null },
    profiles: { username: 'mingi', avatar_url: null, avatar_bg: '#222222', avatar_text: '#ffffff', xp: 10 },
  };
}

const TABLES = { groups, quizzes, series };

function filterRows(rows, params) {
  let out = rows;
  for (const [k, v] of params.entries()) {
    if (['select', 'order', 'limit', 'offset', 'or', 'and'].includes(k)) continue;
    const eq = /^eq\.(.*)$/.exec(v);
    const inn = /^in\.\((.*)\)$/.exec(v);
    if (eq) out = out.filter((r) => (k in r ? String(r[k]) === eq[1] : true));
    else if (inn) out = out.filter((r) => (k in r ? inn[1].split(',').map((x) => x.replace(/^"|"$/g, '')).includes(String(r[k])) : true));
  }
  return out;
}

createServer((req, res) => {
  const url = new URL(req.url ?? '/', `http://127.0.0.1:${PORT}`);
  const send = (status, body, extra = {}) => {
    res.writeHead(status, { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-expose-headers': 'content-range', ...extra });
    res.end(req.method === 'HEAD' ? undefined : JSON.stringify(body));
  };
  req.resume();
  req.on('end', () => {
    if (!url.pathname.startsWith('/rest/v1/')) return send(404, { message: 'not found' });
    if (url.pathname.startsWith('/rest/v1/rpc/')) return send(404, { message: 'no function here', code: 'PGRST202' });
    const table = url.pathname.slice('/rest/v1/'.length);
    const all = TABLES[table];
    if (!all) return send(200, [], { 'content-range': '*/0' });
    const rows = filterRows(all, url.searchParams);
    const range = /^(\d+)-(\d+)$/.exec(String(req.headers.range ?? ''));
    const offset = range ? Number(range[1]) : Number(url.searchParams.get('offset') ?? 0);
    const limit = range ? Number(range[2]) - Number(range[1]) + 1 : Number(url.searchParams.get('limit') ?? rows.length);
    const page = rows.slice(offset, offset + (Number.isFinite(limit) && limit > 0 ? limit : rows.length));
    const cr = { 'content-range': page.length ? `${offset}-${offset + page.length - 1}/${rows.length}` : `*/${rows.length}` };
    if (/pgrst\.object/.test(String(req.headers.accept ?? ''))) {
      return page.length === 1 ? send(200, page[0], cr) : send(406, { code: 'PGRST116', details: `The result contains ${page.length} rows`, hint: null, message: 'JSON object requested, multiple (or no) rows returned' }, cr);
    }
    return send(200, page, cr);
  });
}).listen(PORT, '127.0.0.1', () => console.log(`head fixture on http://127.0.0.1:${PORT} (cortis row: ${CORTIS_NAME})`));
