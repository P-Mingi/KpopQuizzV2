#!/usr/bin/env node
// OtakuQuiz import lot 2026-12: writes the generated files of the lot from lot-data.mjs.
//
//   node scripts/anime/import/build.mjs
//
// Writes docs/anime/import/2026-12/series/<slug>.json (the basic sheet of each new series), creators.json (the 30 new
// Team personas), their avatar and header SVG (docs/anime/creators and apps/quiz/public/brand/anime/creators: original
// shapes in the site colours, never a character or artwork), and sets the "account" of every quiz file of the lot from
// DESKS (dealt in turn, in slug order). Safe to run again: the same data gives the same bytes.

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CREATORS, DESKS, SERIES } from './lot-data.mjs';
import { hash32 } from '../editorial/lib/text.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const LOT = join(ROOT, 'docs/anime/import/2026-12');
const write = (p, text) => { mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, text); };
const username = (n) => `oq_creator_${n}`;

// ---- series
for (const s of SERIES) {
  if (existsSync(join(ROOT, 'docs/anime/data/series', `${s.slug}.json`))) throw new Error(`${s.slug} is already a series of docs/anime/data`);
  const doc = {
    $comment: 'OtakuQuiz import lot 2026-12 (owner request of 2026-12-20): the basic sheet of a new series. No arc, no character, no theme. Written from general knowledge without a source check (owner decision for this lot); a field that was not known for sure is left out.',
    group: { slug: s.slug, name: s.name, site: 'anime', display_color: s.color, text_color: '#FFFFFF' },
    series: { title_en: s.name, ...s.series, tier: 'C', published: true },
    arcs: [], characters: [], themes: [],
  };
  const { type, title_en, ...rest } = doc.series;
  doc.series = { type, title_en, ...rest };
  write(join(LOT, 'series', `${s.slug}.json`), JSON.stringify(doc, null, 2) + '\n');
}

// ---- creators and their SVG
const INK = '#14162B'; const PAPER = ['#FBD9BF', '#FFF4EA']; const TONES = ['#3B3F8F', '#F26B21', '#14162B'];
function avatar(u) {
  const h = hash32(`${u}:avatar`);
  const bg = PAPER[h % 2]; const [a, b, c] = [TONES[(h >> 1) % 3], TONES[((h >> 1) + 1) % 3], TONES[((h >> 1) + 2) % 3]];
  const shapes = [
    `<polygon points="64,16 112,100 16,100" fill="${a}"/><circle cx="64" cy="76" r="16" fill="${b}"/><rect x="20" y="20" width="22" height="22" fill="${c}"/>`,
    `<rect x="18" y="18" width="60" height="92" fill="${a}"/><circle cx="82" cy="52" r="30" fill="${b}"/><rect x="82" y="86" width="28" height="24" fill="${c}"/>`,
    `<circle cx="64" cy="64" r="44" fill="${a}"/><rect x="64" y="20" width="44" height="44" fill="${b}"/><circle cx="46" cy="82" r="12" fill="${c}"/>`,
    `<rect x="16" y="56" width="96" height="56" fill="${a}"/><circle cx="44" cy="44" r="26" fill="${b}"/><polygon points="76,16 112,16 112,52" fill="${c}"/>`,
    `<polygon points="16,112 64,16 112,112" fill="${a}"/><rect x="50" y="70" width="28" height="42" fill="${b}"/><circle cx="96" cy="32" r="14" fill="${c}"/>`,
  ][(h >> 4) % 5];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" role="img" aria-label="Team creator avatar ${u}"><rect width="128" height="128" fill="${bg}"/>${shapes}</svg>\n`;
}
function header(u) {
  let h = hash32(`${u}:header`);
  const next = (n) => { h = (Math.imul(h, 1664525) + 1013904223) >>> 0; return h % n; };
  const fills = ['#FBD9BF', '#FFF4EA', '#F26B21'];
  let out = '';
  for (let i = 0; i < 6; i += 1) {
    const x = 79 + i * 190; const y = 60 + next(130); const size = 44 + next(72); const fill = fills[next(3)];
    out += i % 2 === 0 ? `<rect x="${x}" y="${y}" width="${size}" height="${size}" fill="${fill}" fill-opacity="0.85"/>` : `<circle cx="${x}" cy="${y}" r="${Math.round(size / 2.5)}" fill="${fill}" fill-opacity="0.85"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 300" role="img" aria-label="Team creator header ${u}"><rect width="1200" height="300" fill="${INK}"/>${out}</svg>\n`;
}
const creators = CREATORS.map((c) => {
  const u = username(c.n);
  if (c.display_name.length > 40 || c.bio.length > 160 || c.beat.length > 80 || c.style.voice.length > 280) throw new Error(`${u}: a text is too long`);
  if (c.kind === 'series' && (c.groups.length < 1 || c.groups.length > 3)) throw new Error(`${u}: a series creator has 1 to 3 groups`);
  for (const dir of [join(ROOT, 'docs/anime/creators'), join(ROOT, 'apps/quiz/public/brand/anime/creators')]) {
    write(join(dir, `${u}-avatar.svg`), avatar(u)); write(join(dir, `${u}-header.svg`), header(u));
  }
  return { site: 'anime', kind: c.kind, username: u, display_name: c.display_name, bio: c.bio, beat: c.beat, groups: c.groups, style: c.style,
    avatar: `public/brand/anime/creators/${u}-avatar.svg`, header: `public/brand/anime/creators/${u}-header.svg` };
});
const first = JSON.parse(readFileSync(join(ROOT, 'docs/anime/data/creators.json'), 'utf8')).creators;
for (const c of creators) {
  if (first.some((f) => f.username === c.username || f.display_name === c.display_name)) throw new Error(`${c.username}: username or display name already used by the first Team accounts`);
}
write(join(LOT, 'creators.json'), JSON.stringify({
  $comment: 'OtakuQuiz import lot 2026-12 (owner request of 2026-12-20): 30 more Team creators (oq_creator_31 to 60), same shape as docs/anime/data/creators.json (creator-profile.schema.json). Editorial personas with the Team badge, off every board, like the first 30. Their SVG sources sit in docs/anime/creators and are served from apps/quiz/public/brand/anime/creators.',
  creators,
}, null, 1) + '\n');

// ---- the account of each quiz
let dealt = 0;
const qdir = join(LOT, 'quizzes');
for (const g of existsSync(qdir) ? readdirSync(qdir).sort() : []) {
  const desk = DESKS[g];
  if (!desk) throw new Error(`no desk for group ${g}`);
  readdirSync(join(qdir, g)).filter((f) => f.endsWith('.json')).sort().forEach((f, i) => {
    const p = join(qdir, g, f);
    const { site, account: _old, ...rest } = JSON.parse(readFileSync(p, 'utf8'));
    write(p, JSON.stringify({ site, account: desk[i % desk.length], ...rest }, null, 1) + '\n');
    dealt += 1;
  });
}
console.log(`build: ${SERIES.length} series, ${creators.length} creators, ${dealt} quizzes signed`);
