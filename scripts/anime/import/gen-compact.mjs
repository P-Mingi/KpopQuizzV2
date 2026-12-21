#!/usr/bin/env node
// OtakuQuiz import lot 2026-12: the quizzes of I03 in a compact transport form, for sending through a chat tool where
// the 1 MB of the I03 files is too much text. Same rows, same guards, same conflict clause as I03; each quiz travels as a
// JSON array and its questions are rebuilt into the I03 jsonb by SQL. prove-compact.sh proves the rows are identical.
//
//   node scripts/anime/import/gen-compact.mjs <out dir> [max bytes, default 95000]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildLot } from './gen-sql.mjs';

const out = process.argv[2];
const MAX = Number(process.argv[3] || 60_000);
// hashes.json (tag -> md5 of the data as Postgres prints the jsonb) is written by hash-compact.sh; with it, each file
// refuses to write when one character of its data was changed on the way.
const HASHES = existsSync(join(out || '.', 'hashes.json')) ? JSON.parse(readFileSync(join(out, 'hashes.json'), 'utf8')) : null;
if (!out) {
  console.error('usage: gen-compact.mjs <out dir> [max bytes]');
  process.exit(2);
}
mkdirSync(out, { recursive: true });
const lot = buildLot();
const PFX = 'oq_creator_';

const qrow = (x) => {
  const keys = Object.keys(x).sort().join(',');
  if (keys !== 'correct,kind,options,question,spoiler' && keys !== 'correct,kind,question,spoiler') throw new Error(`unexpected question keys ${keys}`);
  if (Object.keys(x.spoiler).sort().join(',') !== 'arc,scope') throw new Error('unexpected spoiler keys');
  const r = [x.question, x.options ?? null, x.correct, x.kind];
  if (!(x.spoiler.arc === 0 && x.spoiler.scope === 'both')) r.push(x.spoiler.arc, x.spoiler.scope);
  return r;
};
const row = (q) => {
  if (!q.account.startsWith(PFX)) throw new Error(`account ${q.account}`);
  return [q.account.slice(PFX.length), q.group_slug, q.title, q.slug, q.quiz_type, q.difficulty, q.question_count, q.spoiler_arc_ord ?? null, q.spoiler_scope ?? null, q.questions.map(qrow)];
};
const L = (xs) => xs.map((s) => `'${s.replace(/'/g, "''")}'`).join(',');

// one question per line, so the files can be read and sent in parts
const dataText = (rows) => '[\n' + rows.map((r) => JSON.stringify(r.slice(0, 9)).slice(0, -1) + ',[\n' + r[9].map((x) => JSON.stringify(x)).join(',\n') + ']]').join(',\n') + '\n]';
const sql = (tag, rows) => {
  const data = dataText(rows);
  if (JSON.stringify(JSON.parse(data)) !== JSON.stringify(rows)) throw new Error('data text does not round trip');
  writeFileSync(join(out, `${tag}.json`), data);
  const hash = HASHES ? HASHES[tag] : null;
  if (HASHES && !hash) throw new Error(`no hash for ${tag}`);
  if (data.includes('$j$')) throw new Error('data holds the dollar quote');
  const accts = [...new Set(rows.map((r) => PFX + r[0]))];
  const groups = [...new Set(rows.map((r) => r[1]))];
  const D = '$' + tag + '$';
  return [
    `do ${D}`,
    `declare d jsonb := $j$${data}$j$;`,
    'begin',
    "  perform set_config('lock_timeout', '5s', true);",
    `  if (select count(*) from public.profiles p join public.editorial_accounts a on a.user_id = p.id where a.site_id = 'anime' and a.active and p.username in (${L(accts)})) <> ${accts.length} then raise exception '${tag}: a Team account of the lot is missing (apply I01 first)'; end if;`,
    `  if (select count(*) from public.groups where site_id = 'anime' and slug in (${L(groups)})) <> ${groups.length} then raise exception '${tag}: a series group is missing (apply I02 first)'; end if;`,
    `  if exists (select 1 from public.quizzes q where q.slug in (select r->>3 from jsonb_array_elements(d) r) and (q.site_id <> 'anime' or q.creator_id not in (select id from public.profiles where username in (${L(accts)})))) then raise exception '${tag}: a quiz slug of the lot already belongs to another account or site'; end if;`,
    hash ? `  if jsonb_array_length(d) <> ${rows.length} or md5(d::text) <> '${hash}' then raise exception '${tag}: data damaged on the way, nothing written'; end if;` : `  if jsonb_array_length(d) <> ${rows.length} then raise exception '${tag}: data damaged'; end if;`,
    '  insert into public.quizzes (creator_id, group_id, title, slug, quiz_type, questions, difficulty, status, question_count, site_id, spoiler_arc_ord, spoiler_scope)',
    '  select p.id, g.id, r->>2, r->>3, r->>4,',
    "    (select jsonb_agg(jsonb_build_object('question', x->0, 'correct', x->2, 'kind', x->3, 'spoiler', jsonb_build_object('arc', coalesce(x->4, '0'::jsonb), 'scope', coalesce(x->5, '\"both\"'::jsonb)))",
    "       || case when jsonb_typeof(x->1) = 'array' then jsonb_build_object('options', x->1) else '{}'::jsonb end order by o) from jsonb_array_elements(r->9) with ordinality e(x, o)),",
    "    r->>5, 'published', (r->>6)::int, 'anime', (r->>7)::int, r->>8",
    `  from jsonb_array_elements(d) r join public.profiles p on p.username = '${PFX}' || (r->>0) join public.groups g on g.slug = r->>1 and g.site_id = 'anime'`,
    "  on conflict (slug) do update set group_id = excluded.group_id, title = excluded.title, quiz_type = excluded.quiz_type, questions = excluded.questions, difficulty = excluded.difficulty, question_count = excluded.question_count, spoiler_arc_ord = excluded.spoiler_arc_ord, spoiler_scope = excluded.spoiler_scope where quizzes.site_id = 'anime' and quizzes.creator_id = excluded.creator_id and (quizzes.group_id, quizzes.title, quizzes.quiz_type, quizzes.questions, quizzes.difficulty, quizzes.question_count, quizzes.spoiler_arc_ord, quizzes.spoiler_scope) is distinct from (excluded.group_id, excluded.title, excluded.quiz_type, excluded.questions, excluded.difficulty, excluded.question_count, excluded.spoiler_arc_ord, excluded.spoiler_scope);",
    'end',
    `${D};`,
    '',
  ].join('\n');
};

const parts = [];
let cur = [];
let size = 0;
for (const q of lot.quizzes) {
  const r = row(q);
  const n = Buffer.byteLength(JSON.stringify(r));
  if (cur.length && size + n > MAX - 4000) {
    parts.push(cur);
    cur = [];
    size = 0;
  }
  cur.push(r);
  size += n;
}
if (cur.length) parts.push(cur);
parts.forEach((rows, i) => {
  const tag = `oqc${String(i + 1).padStart(2, '0')}`;
  writeFileSync(join(out, `${tag}.sql`), sql(tag, rows));
});
console.log(`gen-compact: ${parts.length} files, ${lot.quizzes.length} quizzes, ${HASHES ? 'with' : 'WITHOUT'} data hashes -> ${out}`);
