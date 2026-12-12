// Bunnyverse Cards, lot CARDS-LADDER-6 (phase 1, items 3 and 4): the Commons harvest for the subjects of the lot, in the order D1, and the check
// of the pending photos. Everything lands in out/ladder6/ (git-ignored). Network: the Commons API (commons-io.mts: 10 titles a request, one request a
// second, its User-Agent) and Wikidata for the age rule, in memory only (ladder6-wd.mts). No thumbnail is fetched here (ladder6-sheets.mts does it,
// after the age rule). No database, no connector, no secret.
//
//   tsx scripts/cards/ladder6-harvest.mts pending                       the 79 pending photos of the incomplete idols (B2.2)
//   tsx scripts/cards/ladder6-harvest.mts discover [--only a,b] [--no-delta]   the files of every subject: November's cache, the delta, the new subjects
//   tsx scripts/cards/ladder6-harvest.mts screen [--only a,b]           the automatic checks and the age rule, the files to look at (B2.3)
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { ageVerdict } from '../../src/lib/cards/age-rule';
import { licenceOk } from '../../src/lib/cards/photo-checks';
import {
  checkPending, cardWidth, isLive, pickToView, screenFile, slugOf, toHarvestFile, wantToView, keyOf,
  type Facts, type HarvestFile, type L6Card, type L6Entity, type L6Export, type L6Photo, type RawFile, type PendingFacts,
} from '../../src/lib/cards/ladder6';
import { REPO, api, arg, fileOfPage } from './commons-io.mts';
import { idolPerson, lineupOf, loadPeople, personOf, wd, type Lineup } from './ladder6-wd.mts';

const OUT = path.resolve(REPO, 'out/ladder6');
const NOV = path.join(os.homedir(), 'kpq-o1/archive/launch-prep-2026-11/refill');
const today = arg('--today') ?? new Date().toISOString().slice(0, 10);
const readJson = <T,>(f: string): T => JSON.parse(readFileSync(f, 'utf8')) as T;
const writeOut = (f: string, v: unknown): void => { mkdirSync(path.dirname(f), { recursive: true }); writeFileSync(f, JSON.stringify(v, null, 1), { mode: 0o600 }); };
const only = (arg('--only') ?? '').split(',').filter(Boolean);

/** A page address as a key: decoded, spaces as underscores (the export and the Nov table spell the same page two ways). */
export const pageKey = (u: string): string => { try { return decodeURIComponent(u).replace(/ /g, '_'); } catch { return u.replace(/ /g, '_'); } };

/* ---------- the Commons cache (answers with no personal data) ---------- */
const CC = path.join(OUT, 'cache/commons');
async function capi(params: Record<string, string>, fresh = false): Promise<any> {
  const key = createHash('sha1').update(JSON.stringify(Object.entries(params).sort())).digest('hex');
  const f = path.join(CC, `${key}.json`);
  if (!fresh && existsSync(f)) return readJson(f);
  const j = await api(params);
  mkdirSync(CC, { recursive: true });
  writeFileSync(f, JSON.stringify(j));
  return j;
}

const strip = (h: string | null | undefined): string => (h ?? '').replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&#0?39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();

/** The Commons answer for titles (ten a request): the RawFile of each, with a 600 px thumbnail address. */
export async function fetchRaw(titles: string[], via: Record<string, string> = {}): Promise<Map<string, RawFile>> {
  const out = new Map<string, RawFile>();
  for (let i = 0; i < titles.length; i += 10) {
    const batch = titles.slice(i, i + 10);
    const acc = new Map<string, RawFile>();
    const alias = new Map<string, string>();
    let cont: Record<string, string> = {};
    for (;;) {
      const j = await capi({
        action: 'query', titles: batch.join('|'), redirects: '1', prop: 'imageinfo|categories|templates', iiprop: 'url|size|sha1|mime|extmetadata', iiurlwidth: '600',
        iiextmetadatafilter: 'Artist|LicenseShortName|LicenseUrl|DateTimeOriginal|ImageDescription|ObjectName', cllimit: 'max', tllimit: 'max', tlnamespace: '10', ...cont,
      });
      for (const n of j.query?.normalized ?? []) alias.set(n.from, n.to);
      for (const n of j.query?.redirects ?? []) alias.set(n.from, n.to);
      for (const pg of j.query?.pages ?? []) {
        const cur: RawFile = acc.get(pg.title) ?? {
          title: pg.title, page: `https://commons.wikimedia.org/wiki/${encodeURI(String(pg.title).replace(/ /g, '_'))}`, url: '', thumb: null, tw: 0, th: 0, w: 0, h: 0, sha1: '', mime: null,
          artist: null, licence: null, licenceUrl: null, dateOriginal: null, desc: '', cats: [], tpls: [], via: via[pg.title] ?? '',
        };
        const ii = pg.imageinfo?.[0];
        if (ii) {
          const md = ii.extmetadata ?? {};
          Object.assign(cur, {
            url: ii.url ?? '', thumb: ii.thumburl ?? null, tw: ii.thumbwidth ?? 0, th: ii.thumbheight ?? 0, w: ii.width ?? 0, h: ii.height ?? 0, sha1: ii.sha1 ?? '', mime: ii.mime ?? null,
            artist: md.Artist?.value ?? null, licence: md.LicenseShortName?.value ?? null, licenceUrl: md.LicenseUrl?.value ?? null, dateOriginal: md.DateTimeOriginal?.value ?? null,
            desc: strip(md.ImageDescription?.value) || strip(md.ObjectName?.value),
          });
        }
        for (const c of pg.categories ?? []) cur.cats.push(c.title);
        for (const t of pg.templates ?? []) cur.tpls.push(t.title);
        acc.set(pg.title, cur);
      }
      if (!j.continue) break;
      cont = j.continue;
    }
    for (const t of batch) {
      const to = alias.get(alias.get(t) ?? t) ?? alias.get(t) ?? t;
      const r = acc.get(to) ?? acc.get(t);
      if (r && r.url) out.set(t, r);
    }
  }
  return out;
}

/** The files and the sub-categories of a category, in one request a page (cmtype file|subcat). */
async function listCat(cat: string, fresh = false): Promise<{ files: string[]; subcats: string[] }> {
  const files: string[] = [], subcats: string[] = [];
  let cont: Record<string, string> = {};
  for (;;) {
    const j = await capi({ action: 'query', list: 'categorymembers', cmtitle: cat, cmtype: 'file|subcat', cmlimit: '500', ...cont }, fresh);
    for (const x of j.query?.categorymembers ?? []) (x.ns === 14 ? subcats : files).push(x.title as string);
    if (!j.continue || files.length >= 1500) break;
    cont = j.continue;
  }
  return { files, subcats };
}

/* ---------- the data ---------- */
const ents = readJson<L6Entity[]>(path.join(OUT, 'cards-entities-2026-12-10.json'));
const exp = readJson<L6Export>(path.join(OUT, 'cards-live-2026-12-10.json'));
const census = readJson<{ subjects: Array<{ entity: string; kind: 'idol' | 'group'; group: string | null; plays: number; wishers: number; active: boolean; missing: string[]; numbered: string[] }> }>(path.join(OUT, 'census.json'));
const entOf = new Map(ents.map((e) => [e.id, e]));
const cards = exp.catalog as L6Card[];

/** The November table (REFILL): its eyes' verdict per Commons page, and per pending photo id. */
function novemberTable(): { byPage: Map<string, { verdict: string; reason: string; look: string }>; byPending: Map<number, string> } {
  const byPage = new Map<string, { verdict: string; reason: string; look: string }>();
  const byPending = new Map<number, string>();
  const f = path.join(NOV, 'refill.csv');
  if (!existsSync(f)) return { byPage, byPending };
  const parse = (l: string): string[] => { const o: string[] = []; let c = '', q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === ',' && !q) { o.push(c); c = ''; } else c += ch; } o.push(c); return o; };
  for (const line of readFileSync(f, 'utf8').split('\n').slice(1)) {
    if (!line.trim()) continue;
    const r = parse(line.replace(/\r$/, ''));
    const verdict = r[3] ?? '';
    if (r[1] === 'new') byPage.set(pageKey(r[2]!), { verdict, reason: r[4] ?? '', look: r[5] ?? '' });
    else if (/^pending \d+$/.test(r[1] ?? '')) byPending.set(Number(r[1]!.split(' ')[1]), `${verdict}: ${r[4] ?? ''}`);
  }
  return { byPage, byPending };
}

/* ---------- pending (B2.2) ---------- */
async function stepPending(): Promise<void> {
  const subj = new Set(census.subjects.filter((s) => s.kind === 'idol').map((s) => s.entity));
  const pend = exp.photos.filter((p) => p.status === 'pending' && subj.has(p.entity_id));
  const nov = novemberTable();
  const titles = pend.map((p) => fileOfPage(p.source_page)).filter((t): t is string => !!t).map((t) => `File:${t}`);
  const raw = await fetchRaw(titles);
  await loadPeople(pend.map((p) => entOf.get(p.entity_id)!.qid).filter((q): q is string => !!q));
  const all = exp.photos;
  const rows = pend.map((p) => {
    const file = fileOfPage(p.source_page);
    const r = file ? raw.get(`File:${file}`) : undefined;
    const h = r ? toHarvestFile(r) : null;
    const qid = entOf.get(p.entity_id)!.qid;
    const person = qid ? idolPerson(qid) : null;
    const age = person ? ageVerdict({ kind: 'idol', photo_date: p.event_date, photo_precision: 'day', lineup_complete: true, people: [person] }, today) : null;
    const dup = all.find((q) => q.id !== p.id && ((q.sha1 && q.sha1 === p.sha1) || pageKey(q.source_page) === pageKey(p.source_page)));
    const same = all.find((q) => q.id !== p.id && q.entity_id === p.entity_id && isLive(q) && q.event_date === p.event_date);
    const facts: PendingFacts = {
      photo: p as L6Photo,
      commons: h ? { found: true, licenceOk: licenceOk(h.licence), authorNamed: !!h.author, deletion: h.deletion, imageFile: /^image\/(jpeg|png|webp)$/.test(h.mime ?? ''), reviewOpen: h.reviewOpen, sha1: h.sha1 } : null,
      agePass: age === null ? null : age.ok, duplicateOf: dup?.id ?? null, sameDayAs: same?.id ?? null, novemberEyes: nov.byPending.get(p.id) ?? null,
    };
    const v = checkPending(facts);
    // the verdict file keeps no age and no date of anyone: pass or fail on the photo date only
    return { ...v, page: p.source_page, event_date: p.event_date, novemberEyes: facts.novemberEyes, thumb: r?.thumb ?? null, w: p.source_width, h: p.source_height };
  });
  writeOut(path.join(OUT, 'pending-verdicts.json'), rows);
  const c = (v: string) => rows.filter((r) => r.verdict === v).length;
  console.log(`pending photos ${rows.length} in ${new Set(rows.map((r) => r.entity)).size} idols: auto ${c('auto')}, review ${c('review')}, fail ${c('fail')}`);
  const why: Record<string, number> = {};
  for (const r of rows) for (const x of r.reasons) { const k = x.replace(/\d+/g, 'N').slice(0, 80); why[k] = (why[k] ?? 0) + 1; }
  console.log(Object.entries(why).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, n]) => `  ${n} ${k}`).join('\n'));
}

/* ---------- discover ---------- */
interface SubjectFiles { entity: string; roots: string[]; cats: string[]; qid: string | null; files: RawFile[]; note?: string }
const subjectFile = (entity: string): string => path.join(OUT, 'files', `${entity.replace(':', '-')}.json`);

/** The Commons category of a person from Wikidata (P373, then the sitelink), found by name when neither is there. Group: found by name, its
 *  item must say it is Korean. */
async function resolveRoot(e: L6Entity, groupName: string | null): Promise<{ root: string | null; qid: string | null; note?: string }> {
  let qid = e.qid;
  if (!qid && e.kind === 'group') {
    // a group has no qid in the export: the Wikidata item whose label is its name and whose description says a Korean group
    const found = await wd({ action: 'wbsearchentities', search: e.name, language: 'en', type: 'item', limit: '10' });
    const same = (found.search ?? []).filter((x: any) => String(x.label ?? '').toLowerCase() === e.name.toLowerCase() || (x.aliases ?? []).some((a: string) => a.toLowerCase() === e.name.toLowerCase()));
    const hit = same.find((x: any) => /korea/i.test(x.description ?? '') && /group|band|duo|trio/i.test(x.description ?? ''));
    if (hit) qid = hit.id as string;
    else return { root: null, qid: null, note: 'no Wikidata item found for the group by name' };
  }
  if (qid) {
    const j = await wd({ action: 'wbgetentities', ids: qid, props: 'claims|sitelinks' });
    const ent = j.entities?.[qid];
    const p373 = ent?.claims?.P373?.[0]?.mainsnak?.datavalue?.value as string | undefined;
    if (p373) return { root: `Category:${p373}`, qid };
    const cw = ent?.sitelinks?.commonswiki?.title as string | undefined;
    if (cw?.startsWith('Category:')) return { root: cw, qid };
  }
  if (e.kind === 'group') return { root: null, qid, note: 'the Wikidata item has no Commons category' };
  const n = e.name;
  const guesses = e.kind === 'group'
    ? [n, `${n} (group)`, `${n} (band)`, `${n} (South Korean group)`, `${n} (South Korean band)`, `${n} (girl group)`, `${n} (boy band)`, `${n} (K-pop group)`]
    : [n, `${n} (singer)`, `${n} (rapper)`, `${n} (dancer)`, `${n} (entertainer)`, `${n} (${groupName ?? ''})`, `${n} (South Korean singer)`, `${n} (musician)`];
    const cap = (x: string): string => x.charAt(0).toUpperCase() + x.slice(1).toLowerCase();
  const names = [...new Set(guesses.flatMap((g) => [g, cap(g.replace(/\s*\(.*$/, '')) + (/\(.*$/.exec(g)?.[0] ? ` ${/\(.*$/.exec(g)![0]}` : '')]))];
  // a category found by a Commons search of the name is tried last
  for (const q of [`${n} ${groupName ?? ''}`.trim(), n]) {
    const found = await capi({ action: 'query', list: 'search', srsearch: q, srnamespace: '14', srlimit: '10' });
    for (const x of found.query?.search ?? []) names.push(String(x.title).replace(/^Category:/, ''));
  }
  for (let i = 0; i < names.length; i += 10) {
    const j = await capi({ action: 'query', titles: names.slice(i, i + 10).map((g) => `Category:${g}`).join('|'), prop: 'pageprops', ppprop: 'wikibase_item', redirects: '1' });
    for (const pg of j.query?.pages ?? []) {
      const item = pg.pageprops?.wikibase_item as string | undefined;
      if (!item || pg.missing) continue;
      if (qid && item !== qid) continue;
      if (!qid) {
        const w = await wd({ action: 'wbgetentities', ids: item, props: 'descriptions|claims', languages: 'en' });
        const d = (w.entities?.[item]?.descriptions?.en?.value ?? '') as string;
        const kr = (w.entities?.[item]?.claims?.P495 ?? w.entities?.[item]?.claims?.P17 ?? []).some((c: any) => c.mainsnak?.datavalue?.value?.id === 'Q884');
        if (!/korea|k-pop|kpop/i.test(d) && !kr) continue;
        qid = item;
      }
      return { root: pg.title as string, qid };
    }
  }
  return { root: null, qid, note: 'no Commons category found by name' };
}

async function crawl(root: string, fresh: boolean, known: Set<string>): Promise<{ titles: string[]; via: Record<string, string>; cats: string[] }> {
  const stem = root.replace(/^Category:/, '').replace(/\s*\(.*\)\s*$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
  const cats = new Set<string>([root]);
  const queue: Array<[string, number]> = [[root, 0]];
  const via: Record<string, string> = {};
  const titles: string[] = [];
  while (queue.length && cats.size < 80 && titles.length < 800) {
    const [c, depth] = queue.shift()!;
    const lc = await listCat(c, fresh);
    for (const t of lc.files) if (!(t in via)) { via[t] = c; if (!known.has(t)) titles.push(t); }
    if (depth >= 2) continue;
    for (const s of lc.subcats) {
      if (cats.has(s)) continue;
      const k = s.replace(/^Category:/, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
      if (!k.includes(stem) || /members of|albums|singles|discography|logos|filmography|songs|videos/i.test(s)) continue;
      cats.add(s);
      queue.push([s, depth + 1]);
    }
  }
  return { titles, via, cats: [...cats] };
}

async function stepDiscover(): Promise<void> {
  const noDelta = process.argv.includes('--no-delta');
  const list = census.subjects.filter((s) => !only.length || only.includes(slugOf(s.entity)));
  let n = 0;
  for (const s of list) {
    n++;
    const e = entOf.get(s.entity)!;
    const f = subjectFile(s.entity);
    if (existsSync(f)) { console.log(`[${n}/${list.length}] ${s.entity}: done already`); continue; }
    const novF = path.join(NOV, 'refill/files', `${slugOf(s.entity)}.json`);
    const nov = existsSync(novF) ? readJson<{ roots: string[]; cats: string[]; files: any[] }>(novF) : null;
    const groupName = e.kind === 'idol' && e.group_id ? entOf.get(e.group_id)?.name ?? null : null;
    const res: SubjectFiles = { entity: s.entity, roots: [], cats: [], qid: e.qid, files: [] };
    const known = new Set<string>();
    if (nov) {
      res.roots = nov.roots; res.cats = nov.cats;
      for (const x of nov.files) { if (x.missing) continue; res.files.push({ title: x.title, page: x.page, url: x.url, thumb: x.thumb, tw: x.tw, th: x.th, w: x.w, h: x.h, sha1: x.sha1, mime: x.mime, artist: x.artist, licence: x.licence, licenceUrl: x.licenceUrl, dateOriginal: x.dateOriginal, desc: x.desc || x.objectName || '', cats: x.cats, tpls: x.tpls, via: x.via }); known.add(x.title); }
      if (!noDelta) {
        // the delta: the categories of the current years and the ones with no year, and the sub-categories of the roots, listed again
        const fresh = nov.cats.filter((c) => !/\b(19|20)\d{2}\b/.test(c) || /\b202[56]\b/.test(c));
        const via: Record<string, string> = {};
        const add: string[] = [];
        const cats = new Set(nov.cats);
        for (const r of nov.roots) for (const sc of (await listCat(`Category:${r}`, true)).subcats) if (!cats.has(sc) && /\b202[56]\b/.test(sc)) { cats.add(sc); fresh.push(sc); }
        for (const c of fresh) for (const t of (await listCat(c, true)).files) if (!known.has(t) && !(t in via)) { via[t] = c; add.push(t); }
        res.cats = [...cats];
        if (add.length) for (const [t, r] of await fetchRaw(add, via)) { res.files.push(r); known.add(t); }
        console.log(`[${n}/${list.length}] ${s.entity}: ${res.files.length} cached files, ${add.length} new on Commons`);
      } else console.log(`[${n}/${list.length}] ${s.entity}: ${res.files.length} cached files`);
    } else {
      const r = await resolveRoot(e, groupName);
      res.qid = r.qid; res.note = r.note;
      if (r.root) {
        const c = await crawl(r.root, false, known);
        res.roots = [r.root.replace(/^Category:/, '')]; res.cats = c.cats;
        for (const [, raw] of await fetchRaw(c.titles, c.via)) res.files.push(raw);
      }
      console.log(`[${n}/${list.length}] ${s.entity}: ${r.root ?? 'NO CATEGORY'}, ${res.files.length} files`);
    }
    writeOut(f, res);
  }
}

/* ---------- screen ---------- */
interface Pick { key: string; title: string; page: string; thumb: string | null; url: string; w: number; h: number; sha1: string; date: string | null; author: string | null; author_url: string | null;
  licence: string | null; licence_url: string | null; share_alike: boolean; desc: string; via: string; score: number; stagey: boolean; posed: boolean; crowdy: boolean; still: boolean;
  doubts: string[]; november: string | null; cardPx: number }

async function stepScreen(): Promise<void> {
  const list = census.subjects.filter((s) => !only.length || only.includes(slugOf(s.entity)));
  const nov = novemberTable();
  const lotPages = new Set<string>();
  for (const f of ['photos.json', 'lot6/photos.json', 'lot8/photos.json']) {
    const j = readJson<{ subjects: Array<{ photos: Array<{ page: string }> }> }>(path.join(REPO, 'docs/design/cards/data', f));
    for (const s of j.subjects) for (const p of s.photos) lotPages.add(pageKey(p.page));
  }
  const knownPages = new Set(exp.photos.map((p) => pageKey(p.source_page)));
  const knownSha1 = new Set(exp.photos.map((p) => p.sha1).filter((x): x is string => !!x));
  const leftOut = new Set([...lotPages].filter((p) => !knownPages.has(p)));
  const refused = new Set([...nov.byPage].filter(([, v]) => v.verdict.startsWith('REPLACE')).map(([k]) => k));
  // the other subjects' root categories: a file listed under two people is not a solo photo
  const rootsOf = new Map<string, string[]>();
  for (const s of census.subjects) { const f = subjectFile(s.entity); if (existsSync(f)) rootsOf.set(s.entity, readJson<SubjectFiles>(f).roots.map((r) => `Category:${r}`)); }
  const allRoots = new Set([...rootsOf.values()].flat());

  // the people of the age rule, in memory
  const qids: string[] = [];
  for (const s of list) { const q = entOf.get(s.entity)!.qid; if (q && s.kind === 'idol') qids.push(q); }
  await loadPeople(qids);
  const lineups = new Map<string, Lineup | null>();
  const wdF = path.join(NOV, 'refill/groups-wd.json');
  const groupsWd: Record<string, { item: string }> = existsSync(wdF) ? readJson(wdF) : {};

  const labelsF = path.join(OUT, 'labels.json');
  const labelsOf: Record<string, string[]> = existsSync(labelsF) ? readJson(labelsF) : {};
  const summary: Array<Record<string, unknown>> = [];
  let n = 0;
  for (const s of list) {
    n++;
    const f = subjectFile(s.entity);
    if (!existsSync(f)) { console.log(`[${n}/${list.length}] ${s.entity}: not discovered`); continue; }
    const sf = readJson<SubjectFiles>(f);
    if (!sf.qid && s.kind === 'group') sf.qid = groupsWd[s.entity]?.item ?? null;
    const e = entOf.get(s.entity)!;
    const live = exp.photos.filter((p) => p.entity_id === s.entity && isLive(p));
    const fixedParts = s.kind === 'group' ? (new Set(cards.filter((c) => c.entity_id === s.entity && c.rarity === 'UR').map((c) => c.part)).size || null) : null;
    // identity (2026-12-11): the names of the subject and of the other people of its group, from labels.json (ladder6-labels.mts)
    const idNames = labelsOf[s.entity] ?? [e.name];
    const idOthers = [...entOf.values()].filter((o) => o.kind === 'idol' && o.id !== s.entity && e.group_id && o.group_id === e.group_id).flatMap((o) => labelsOf[o.id] ?? [o.name]);
    const facts: Facts = { knownPages, knownSha1, liveDays: live.map((p) => ({ day: p.event_date ?? '', event: p.event_name })), leftOut, refused, ...(s.kind === 'idol' && labelsOf[s.entity] ? { names: idNames, others: idOthers } : {}) };
    let lineup: Lineup | null = null;
    if (s.kind === 'group' && sf.qid) {
      if (!lineups.has(sf.qid)) lineups.set(sf.qid, await lineupOf(sf.qid));
      lineup = lineups.get(sf.qid)!;
    }
    const reasonCount: Record<string, number> = {};
    const ok: Array<Pick & { age: boolean }> = [];
    for (const raw of sf.files) {
      const h: HarvestFile = toHarvestFile(raw);
      const sc = screenFile(s.kind, { ...h, page: pageKey(h.page) }, facts, fixedParts ?? 2);
      const own = rootsOf.get(s.entity) ?? [];
      const others = raw.cats.filter((c) => allRoots.has(c) && !own.includes(c)).length;
      const reasons = [...sc.reasons];
      if (sc.ok) {
        // the age rule on the photo date: last, on the files that passed the rest
        let photoDate = h.date!;
        if (h.still) photoDate = new Date(Date.parse(photoDate) - 90 * 86_400_000).toISOString().slice(0, 10);
        let verdict: ReturnType<typeof ageVerdict> | null = null;
        if (s.kind === 'idol') {
          const person = sf.qid ? idolPerson(sf.qid) : null;
          if (person) verdict = ageVerdict({ kind: 'idol', photo_date: photoDate, photo_precision: 'day', lineup_complete: true, people: [person] }, today);
        } else if (lineup) verdict = ageVerdict({ kind: 'group', photo_date: photoDate, photo_precision: 'day', lineup_complete: lineup.complete, people: lineup.people }, today);
        if (!verdict) reasons.push('age rule: no person or lineup to read');
        else if (!verdict.ok) reasons.push(`age rule: ${verdict.reason}`);
      }
      for (const r of reasons) { const k = r.replace(/\([^)]*\)/g, '').replace(/\d+/g, 'N').trim(); reasonCount[k] = (reasonCount[k] ?? 0) + 1; }
      if (reasons.length === 0) {
        const nv = nov.byPage.get(pageKey(raw.page));
        const crowdy = sc.crowdy || others > 0;
        ok.push({
          key: keyOf(h.sha1), title: h.title, page: h.page, thumb: h.thumb, url: h.url, w: h.w, h: h.h, sha1: h.sha1, date: h.date, author: h.author, author_url: h.author_url,
          licence: h.licence, licence_url: h.licence_url, share_alike: h.share_alike, desc: h.desc.slice(0, 240), via: h.via, stagey: sc.stagey, posed: sc.posed, crowdy, still: h.still,
          score: sc.score + (nv && /^OK/.test(nv.verdict) ? 3 : 0) - (others > 0 ? 1 : 0), doubts: [...sc.doubts, ...(others > 0 ? ['also listed under another person of the lot'] : [])],
          november: nv ? `${nv.verdict}${nv.look ? ` look ${nv.look}` : ''}: ${nv.reason}`.slice(0, 160) : null, cardPx: cardWidth(s.kind, h.w, h.h, s.kind === 'group' ? (fixedParts ?? 2) : 1), age: true,
        });
      }
    }
    const need = s.missing.length;
    const want = wantToView(need);
    const picks = pickToView(ok, want);
    const reserve = pickToView(ok.filter((o) => !picks.includes(o)), want * 2);
    writeOut(path.join(OUT, 'screened', `${s.entity.replace(':', '-')}.json`), {
      entity: s.entity, kind: s.kind, qid: sf.qid, need, missing: s.missing, numbered: s.numbered, fixedParts, files: sf.files.length, passed: ok.length, note: sf.note ?? null,
      lineupComplete: lineup ? lineup.complete : null, picks, reserve, why: reasonCount,
    });
    summary.push({ entity: s.entity, kind: s.kind, need, files: sf.files.length, passed: ok.length, picked: picks.length, reserve: reserve.length });
    console.log(`[${n}/${list.length}] ${s.entity}: need ${need}, ${sf.files.length} files, ${ok.length} pass, ${picks.length} to view`);
  }
  if (!only.length) writeOut(path.join(OUT, 'screened-summary.json'), summary);
}

const step = process.argv[2];
if (step === 'pending') await stepPending();
else if (step === 'discover') await stepDiscover();
else if (step === 'screen') await stepScreen();
else { console.error('usage: ladder6-harvest.mts pending | discover | screen'); process.exit(2); }
