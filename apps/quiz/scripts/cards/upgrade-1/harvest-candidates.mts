// CARDS-UPGRADE-1 lane F: writes the candidate lists of licensed photos under docs/design/cards/data/upgrade-1/.
//   ../../node_modules/.bin/tsx scripts/cards/upgrade-1/harvest-candidates.mts --cache <dir outside the repo> [--offline] [--today YYYY-MM-DD]
//
// Network (the only one): the Wikimedia Commons public API through scripts/cards/commons-io.mts as it is (its User-Agent, one request a second,
// ten titles a request), metadata only. No image, original or thumbnail is ever downloaded. Nothing else is read: no other site.
// A member is found by the Commons category whose Wikidata id is the member's (the QIDs of lot6/subjects.json); the files of that category and
// of its sub-categories are the candidates. `--offline` rebuilds the lists from the cache only. The cache holds Commons metadata only and
// stays outside the repository. Nothing is published or approved: the owner validates photos in the admin.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { REPO, api, arg, commonsInfo, outsideRepo } from '../commons-io.mts';
import type { CommonsInfo } from '../../../src/lib/cards/photo-checks';
import {
  TARGET_GROUPS, classifyFile, creditLine, heldOf, publicJson, reportOf, rosterOf, settleMember,
  type DataSubject, type Member, type MemberReport, type RepoData, type Row, type SubjectRow,
} from './candidates-core.mts';

const DATA = path.join(REPO, 'docs/design/cards/data');
export const OUT = path.join(DATA, 'upgrade-1');
const MAX_FILES = 400;
const MAX_SUBCATS = 40;

const readJson = <T,>(f: string): T => JSON.parse(readFileSync(f, 'utf8')) as T;
export function loadRepoData(): RepoData {
  return {
    subjects: readJson<SubjectRow[]>(path.join(DATA, 'lot6/subjects.json')),
    lot6: readJson<{ subjects: DataSubject[] }>(path.join(DATA, 'lot6/photos.json')).subjects,
    lot3: readJson<{ subjects: DataSubject[] }>(path.join(DATA, 'photos.json')).subjects,
    lot8: readJson<{ subjects: DataSubject[] }>(path.join(DATA, 'lot8/photos.json')).subjects,
  };
}

interface MemberCache { category: string | null; titles: string[]; info: CommonsInfo[] }

/** The Commons category whose Wikidata id is this member's: name guesses first, then a category search. */
async function findCategory(m: Member): Promise<string | null> {
  const probe = async (titles: string[]): Promise<string | null> => {
    for (let i = 0; i < titles.length; i += 10) {
      const j = await api({ action: 'query', titles: titles.slice(i, i + 10).join('|'), prop: 'pageprops', ppprop: 'wikibase_item', redirects: '1' });
      const hit = (j.query?.pages ?? []).find((p: { pageprops?: { wikibase_item?: string } }) => p.pageprops?.wikibase_item === m.qid);
      if (hit) return hit.title as string;
    }
    return null;
  };
  const n = m.name;
  const guesses = [n, `${n} (singer)`, `${n} (rapper)`, `${n} (dancer)`, `${n} (entertainer)`, `${n} (${m.groupName})`, `${n} (musician)`, `${n} (South Korean singer)`, `${n} (idol)`]
    .map((t) => `Category:${t}`);
  const g = await probe(guesses);
  if (g) return g;
  const found = new Set<string>();
  for (const q of [`${n} ${m.groupName}`, n]) {
    const j = await api({ action: 'query', list: 'search', srsearch: q, srnamespace: '14', srlimit: '20' });
    for (const s of j.query?.search ?? []) found.add(s.title as string);
  }
  const viaName = await probe([...found]);
  if (viaName) return viaName;
  // last resort: the categories of the files Commons finds for the name and the group
  const files: string[] = [];
  const j = await api({ action: 'query', list: 'search', srsearch: `${n} ${m.groupName}`, srnamespace: '6', srlimit: '30' });
  for (const s of j.query?.search ?? []) files.push(s.title as string);
  const infos = await commonsInfo(files);
  const cats = new Set<string>();
  for (const i of infos.values()) for (const c of i.categories) cats.add(c);
  return probe([...cats]);
}

async function members(cat: string, type: 'file' | 'subcat', limit: number): Promise<string[]> {
  const out: string[] = [];
  let cont: Record<string, string> = {};
  for (;;) {
    const j = await api({ action: 'query', list: 'categorymembers', cmtitle: cat, cmtype: type, cmlimit: '500', ...cont });
    for (const x of j.query?.categorymembers ?? []) out.push(x.title as string);
    if (!j.continue || out.length >= limit) break;
    cont = j.continue;
  }
  return out.slice(0, limit);
}

async function fetchMember(m: Member): Promise<MemberCache> {
  const category = await findCategory(m);
  if (!category) return { category: null, titles: [], info: [] };
  const titles = new Set(await members(category, 'file', MAX_FILES));
  const subs = await members(category, 'subcat', MAX_SUBCATS);
  for (const s of subs) {
    if (titles.size >= MAX_FILES) break;
    for (const t of await members(s, 'file', 100)) titles.add(t);
  }
  const list = [...titles].slice(0, MAX_FILES);
  const info = await commonsInfo(list);
  return { category, titles: list, info: list.map((t) => info.get(t) as CommonsInfo) };
}

const SOURCES = 'Wikimedia Commons public API (categorymembers, imageinfo, extmetadata, categories, templates, pageprops), metadata only, no image downloaded; the member is the Commons category whose Wikidata id is the member\'s; the age and the catalog come from the data already in the repository (lots 3, 6 and 8)';
const RULES = 'Licences CC0, public domain, CC BY, CC BY-SA, KOGL Type 1 (never NC or ND), author named, no deletion request, jpeg png or webp, window at least 320 px; adult members only (the 18 rule of lot 2 unchanged: an adult subject of lot 6, and a photo date the data of the game proves adult); a file listed under two members is not a solo photo; one occasion keeps its largest file; a Commons personality rights warning or an open licence review is a candidate for the owner to decide; every candidate needs the owner\'s look (no thumbnail was fetched); nothing is approved or published';

async function main(): Promise<void> {
  const cacheDir = arg('--cache');
  if (!cacheDir) { console.error('usage: tsx scripts/cards/upgrade-1/harvest-candidates.mts --cache <dir> [--offline] [--today YYYY-MM-DD]'); process.exit(2); }
  if (!outsideRepo(cacheDir)) throw new Error('refused: the cache must stay outside the repository');
  const offline = process.argv.includes('--offline');
  const today = arg('--today') ?? new Date().toISOString().slice(0, 10);
  mkdirSync(cacheDir, { recursive: true });
  const data = loadRepoData();
  const roster = rosterOf(data);

  const cache = new Map<string, MemberCache>();
  for (const m of roster.filter((x) => x.adult)) {
    const f = path.join(cacheDir, `${m.slug}.json`);
    if (existsSync(f)) { cache.set(m.slug, readJson<MemberCache>(f)); continue; }
    if (offline) throw new Error(`--offline: no cache for ${m.slug}`);
    console.log(`reading Commons for ${m.slug}`);
    const c = await fetchMember(m);
    writeFileSync(f, JSON.stringify(c));
    cache.set(m.slug, c);
    console.log(`  ${c.category ?? 'no category'}: ${c.titles.length} files`);
  }

  // how many members list each file
  const listedUnder = new Map<string, number>();
  for (const c of cache.values()) for (const t of new Set(c.titles)) listedUnder.set(t, (listedUnder.get(t) ?? 0) + 1);

  mkdirSync(OUT, { recursive: true });
  const reports: Array<{ m: Member; r: MemberReport }> = [];
  for (const group of TARGET_GROUPS) {
    const gm = roster.filter((m) => m.group === group);
    const groupName = gm[0]?.groupName ?? group;
    const outMembers: unknown[] = [];
    for (const m of gm) {
      const held = heldOf(data, m.slug);
      const c = cache.get(m.slug);
      const rows: Row[] = c ? c.titles.map((t, i) => classifyFile(t, c.info[i], { member: m, today, held, listedUnder })) : [];
      settleMember(rows, held);
      rows.filter((r) => r.verdict !== 'out').forEach((r) => {
        const n = held.live + held.pending + (r.rank ?? 1);
        r.credit_line = creditLine({ id: 0, slot: Math.min(n, 6), author: r.author, authorUrl: r.author_url, licence: r.licence, licenceUrl: r.licence_url, shareAlike: r.share_alike, source: 'commons' } as never);
      });
      const rep = reportOf(m, c?.category ?? null, rows, held);
      reports.push({ m, r: rep });
      outMembers.push({
        ...rep,
        candidates_list: rows.filter((r) => r.verdict !== 'out').sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0)).map((r) => ({
          rank: r.rank, file: r.file, page: r.page, verdict: r.verdict, licence: r.licence, licence_url: r.licence_url, share_alike: r.share_alike,
          author: r.author, author_url: r.author_url, credit_line: r.credit_line, date: r.date, date_precision: r.date_precision,
          width: r.width, height: r.height, window_width: r.window_width, small_2x: r.small_2x, sha1: r.sha1, fits_free_slots: r.fits_free_slots, look: r.look,
        })),
        out_list: rows.filter((r) => r.verdict === 'out').map((r) => ({ file: r.file, reasons: r.reasons })),
      });
    }
    writeFileSync(path.join(OUT, `${group}.json`), publicJson({ checked_on: today, rules: RULES, sources: SOURCES, group, name: groupName, members: outMembers }));
  }
  writeFileSync(path.join(OUT, 'SUMMARY.md'), summaryOf(reports, today));
  const t = reports.reduce((a, { r }) => ({ c: a.c + r.candidates, v: a.v + r.candidates_review, o: a.o + r.out }), { c: 0, v: 0, o: 0 });
  console.log(`done: ${t.c} candidates, ${t.v} candidates for the owner's decision, ${t.o} out`);
}

export function summaryOf(reports: Array<{ m: Member; r: MemberReport }>, today: string): string {
  const L: string[] = [
    '# CARDS-UPGRADE-1 lane F: candidate photos, summary', '',
    `Read on ${today}. Generated by apps/quiz/scripts/cards/upgrade-1/harvest-candidates.mts. Counts only: nothing here is approved or published, and nothing about anyone's age except "adult" or "excluded (minor or unknown age)".`, '',
    'CORTIS and ILLIT stay without photo cards.', '',
  ];
  for (const g of TARGET_GROUPS) {
    const rs = reports.filter((x) => x.m.group === g);
    L.push(`## ${rs[0]?.m.groupName ?? g}`, '', '| Member | Status | Held live | Held pending | Free slots | Files read | Candidates | For the owner to decide | Out | New cards possible |', '|---|---|---|---|---|---|---|---|---|---|');
    for (const { r } of rs) L.push(`| ${r.name} | ${r.status} | ${r.held_live} | ${r.held_pending} | ${r.free_slots} | ${r.files_read} | ${r.candidates} | ${r.candidates_review} | ${r.out} | ${r.new_cards_possible} |`);
    const s = (k: keyof MemberReport): number => rs.reduce((a, { r }) => a + (r[k] as number), 0);
    L.push(`| Total | | ${s('held_live')} | ${s('held_pending')} | ${s('free_slots')} | ${s('files_read')} | ${s('candidates')} | ${s('candidates_review')} | ${s('out')} | ${s('new_cards_possible')} |`, '');
  }
  const by: Record<string, number> = {};
  for (const { r } of reports) for (const [k, v] of Object.entries(r.out_by_reason)) by[k] = (by[k] ?? 0) + v;
  L.push('## Files out, by reason (a file can have several)', '');
  for (const [k, v] of Object.entries(by).sort((a, b) => b[1] - a[1])) L.push(`- ${k}: ${v}`);
  L.push('');
  return L.join('\n');
}

import { fileURLToPath } from 'node:url';
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => { console.error(String(e?.message ?? e)); process.exit(1); });
}
