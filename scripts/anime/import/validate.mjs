#!/usr/bin/env node
// OtakuQuiz import lot 2026-12 (owner request of 2026-12-20): checks the rewritten quizzes of docs/anime/import/2026-12.
//
//   node scripts/anime/import/validate.mjs [group-slug ...] [--bundles <dir>] [--final]
//
// The lot is a set of quizzes rewritten from an owner supplied question list. By owner decision the questions carry no
// fact ids and no sources, so they do not go through scripts/anime/editorial/check.mjs (C2 to C4 need verified facts) and
// do not sit in docs/anime/data. This file holds the checks that still apply: shape, text hygiene (no dash, no emoji),
// distinct options, quoted lines, unique slugs and titles and, when the folder of source bundles is given (--bundles, not
// kept in the repo), the copy guard: a rewritten question may not repeat the wording of the question it comes from.
// --final also needs an account on every quiz, a known creator and a series file (or an existing series) for every group.
// Exit 0 when nothing fails, 1 otherwise.

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DASH_RE, EMOJI_RE, containment, diceTrigrams, longestRun, normalize, quotedSegments, walkStrings, words } from '../editorial/lib/text.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
export const LOT = join(ROOT, 'docs/anime/import/2026-12');
const DATA = join(ROOT, 'docs/anime/data');
export const KINDS = ['character', 'quote', 'arc', 'episode', 'music', 'ability', 'production', 'manga', 'odd_one_out', 'lore'];
const QUIZ_KEYS = ['site', 'account', 'group_slug', 'title', 'slug', 'description', 'quiz_type', 'difficulty', 'language', 'title_gives_nothing_away', 'questions'];
const BAD_TITLE = /\b(quiz|trivia|basics|test)\s*$/i;

const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));

export function readLot(only = []) {
  const dir = join(LOT, 'quizzes');
  const out = [];
  for (const g of readdirSync(dir).sort()) {
    if (only.length && !only.includes(g)) continue;
    for (const f of readdirSync(join(dir, g)).filter((x) => x.endsWith('.json')).sort()) out.push({ dir: g, file: `${g}/${f}`, name: f.slice(0, -5), quiz: readJson(join(dir, g, f)) });
  }
  return out;
}

export function validate({ only = [], bundles = null, final = false } = {}) {
  const errors = []; const notes = [];
  const all = readLot();
  const seenSlug = new Map(); const seenTitle = new Map();
  const existingSlugs = new Set(); const existingTitles = [];
  for (const g of readdirSync(join(DATA, 'quizzes'))) for (const f of readdirSync(join(DATA, 'quizzes', g)).filter((x) => x.endsWith('.json'))) {
    const q = readJson(join(DATA, 'quizzes', g, f)); existingSlugs.add(q.slug); existingTitles.push(normalize(q.title));
  }
  const creators = existsSync(join(LOT, 'creators.json')) ? new Set(readJson(join(LOT, 'creators.json')).creators.map((c) => c.username)) : new Set();
  const groupOk = (g) => g === 'anime-mix' || existsSync(join(DATA, 'series', `${g}.json`)) || existsSync(join(LOT, 'series', `${g}.json`));
  for (const { quiz: q, file } of all) {
    if (seenSlug.has(q.slug)) errors.push(`${file}: slug also used by ${seenSlug.get(q.slug)}`); else seenSlug.set(q.slug, file);
    const t = normalize(q.title ?? '');
    if (seenTitle.has(t)) errors.push(`${file}: title also used by ${seenTitle.get(t)}`); else seenTitle.set(t, file);
  }
  const groups = [...new Set(all.map((x) => x.dir))].filter((g) => !only.length || only.includes(g));
  for (const g of groups) {
    const items = all.filter((x) => x.dir === g);
    const bundle = bundles && existsSync(join(bundles, `${g}.json`)) ? readJson(join(bundles, `${g}.json`)) : null;
    const srcById = new Map((bundle?.questions ?? []).map((s) => [s.id, s]));
    const used = new Map();
    for (const { quiz: q, file, name } of items) {
      const err = (m) => errors.push(`${file}: ${m}`);
      for (const k of Object.keys(q)) if (!QUIZ_KEYS.includes(k)) err(`unknown key ${k}`);
      if (q.site !== 'anime') err('site must be anime');
      if (q.group_slug !== g) err(`group_slug ${q.group_slug} differs from the folder`);
      if (q.slug !== name || !/^[a-z0-9-]{1,80}$/.test(q.slug ?? '')) err('slug must equal the file name, a to z, 0 to 9 and hyphens, at most 80');
      if (existingSlugs.has(q.slug)) err('slug already used by a quiz of docs/anime/data');
      if (typeof q.title !== 'string' || q.title.length < 5 || q.title.length > 100) err('title must be 5 to 100 characters');
      else {
        if (BAD_TITLE.test(q.title)) err('title ends like "X quiz", "X trivia" or "X basics"');
        if (existingTitles.includes(normalize(q.title))) err('title already used by a quiz of docs/anime/data');
        for (const st of bundle?.source_quiz_titles ?? []) if (normalize(st).length >= 12 && diceTrigrams(normalize(q.title), normalize(st)) >= 0.8) err(`title too close to a source title (${st})`);
      }
      if (typeof q.description !== 'string' || q.description.length < 20 || q.description.length > 300) err('description must be 20 to 300 characters');
      if (!['multiple_choice', 'true_false'].includes(q.quiz_type)) err('quiz_type must be multiple_choice or true_false');
      if (!['easy', 'medium', 'hard'].includes(q.difficulty)) err('bad difficulty');
      if (q.language !== 'en' || q.title_gives_nothing_away !== true) err('language must be en and title_gives_nothing_away true');
      if (final) { if (!creators.has(q.account)) err(`account ${q.account} is not in creators.json`); if (!groupOk(g)) err(`no series file for ${g}`); }
      if (!Array.isArray(q.questions) || q.questions.length < 5 || q.questions.length > 12) { err('5 to 12 questions needed'); continue; }
      walkStrings(q, (s, path) => {
        if (DASH_RE.test(s)) err(`${path}: dash or double hyphen`);
        if (EMOJI_RE.test(s)) err(`${path}: emoji`);
        if (/[\n\r\t\u{fffd}]/u.test(s) || s !== s.trim() || / {2}/.test(s)) err(`${path}: line break, tab, broken character or stray space`);
      });
      let quotes = 0; let trues = 0;
      q.questions.forEach((x, i) => {
        const at = `question ${i + 1}`;
        const keys = q.quiz_type === 'true_false' ? ['question', 'correct', 'kind', 'spoiler', 'src'] : ['question', 'options', 'correct', 'kind', 'spoiler', 'src'];
        for (const k of Object.keys(x)) if (!keys.includes(k)) err(`${at}: unknown key ${k}`);
        if (typeof x.question !== 'string' || x.question.length < 12 || x.question.length > 300) { err(`${at}: question must be 12 to 300 characters`); return; }
        if (!KINDS.includes(x.kind)) err(`${at}: bad kind`);
        if (!x.spoiler || !Number.isInteger(x.spoiler.arc) || x.spoiler.arc < 0 || !['anime', 'manga', 'both'].includes(x.spoiler.scope)) err(`${at}: bad spoiler tag`);
        else if (bundle && x.spoiler.arc > 0 && !(bundle.arcs ?? []).some((a) => a.ord === x.spoiler.arc)) err(`${at}: arc ${x.spoiler.arc} is not an arc of the series`);
        if (q.quiz_type === 'true_false') { if (typeof x.correct !== 'boolean') err(`${at}: correct must be true or false`); else if (x.correct) trues += 1; }
        else {
          if (!Array.isArray(x.options) || x.options.length !== 4 || x.options.some((o) => typeof o !== 'string' || o.length < 1 || o.length > 120)) { err(`${at}: 4 options of 1 to 120 characters needed`); return; }
          if (new Set(x.options.map((o) => normalize(o))).size !== 4) err(`${at}: options are not distinct`);
          if (!Number.isInteger(x.correct) || x.correct < 0 || x.correct > 3) err(`${at}: correct must be 0 to 3`);
        }
        for (const seg of quotedSegments(x.question)) { const n = words(seg).length; if (n >= 4) { quotes += 1; if (n > 10) err(`${at}: quoted line of more than 10 words`); } }
        if (!Array.isArray(x.src) || x.src.length < 1) { err(`${at}: src (source question ids) missing`); return; }
        for (const id of x.src) {
          if (used.has(id)) err(`${at}: source ${id} already used by ${used.get(id)}`); else used.set(id, `${file} q${i + 1}`);
          if (!bundle) continue;
          const s = srcById.get(id);
          if (!s) { err(`${at}: unknown source id ${id}`); continue; }
          const a = words(x.question); const b = words(s.question);
          if (a.length >= 6) {
            const c = containment(a, b, 4); const run = longestRun(a, b);
            if (c >= 0.5) err(`${at}: wording too close to source ${id} (4-gram containment ${c.toFixed(2)})`);
            if (run >= 8) err(`${at}: ${run} words in a row copied from source ${id}`);
          }
        }
      });
      if (quotes > 1) err(`${quotes} quoted lines (at most 1 per quiz)`);
      if (q.quiz_type === 'true_false' && (trues === 0 || trues === q.questions.length)) err('a true or false quiz needs both true and false statements');
      if (q.quiz_type === 'multiple_choice') {
        const pos = [0, 0, 0, 0]; q.questions.forEach((x) => { if (Number.isInteger(x.correct)) pos[x.correct] += 1; });
        if (Math.max(...pos) > Math.ceil(q.questions.length * 0.5)) err(`the right answer sits too often in the same position (${pos.join(' ')})`);
      }
    }
    if (bundle) {
      const rp = join(LOT, 'reports', `${g}.json`);
      const dropped = existsSync(rp) ? new Set((readJson(rp).dropped ?? []).map((d) => d.id)) : new Set();
      const missing = bundle.questions.filter((s) => !used.has(s.id) && !dropped.has(s.id)).map((s) => s.id);
      const both = bundle.questions.filter((s) => used.has(s.id) && dropped.has(s.id)).map((s) => s.id);
      if (missing.length) errors.push(`${g}: ${missing.length} source questions neither used nor listed as dropped in reports/${g}.json (${missing.slice(0, 12).join(', ')}${missing.length > 12 ? ', ...' : ''})`);
      if (both.length) errors.push(`${g}: used and dropped at once: ${both.join(', ')}`);
      notes.push(`${g}: ${items.length} quizzes, ${items.reduce((n, x) => n + (x.quiz.questions?.length ?? 0), 0)} questions, ${used.size} of ${bundle.questions.length} source questions used, ${dropped.size} dropped`);
    } else notes.push(`${g}: ${items.length} quizzes, ${items.reduce((n, x) => n + (x.quiz.questions?.length ?? 0), 0)} questions`);
  }
  return { errors, notes };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2);
  const bi = argv.indexOf('--bundles');
  const bundles = bi >= 0 ? resolve(argv[bi + 1]) : null;
  const only = argv.filter((a, i) => !a.startsWith('--') && (bi < 0 || i !== bi + 1));
  const { errors, notes } = validate({ only, bundles, final: argv.includes('--final') });
  for (const n of notes) console.log(n);
  for (const e of errors) console.log(`FAIL ${e}`);
  console.log(errors.length ? `${errors.length} failures` : 'OK: 0 failures');
  process.exit(errors.length ? 1 : 0);
}
