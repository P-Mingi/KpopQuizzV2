// Bunnyverse Cards, lot CARDS-LADDER-6: writes docs/pending-migrations/cards/143-ladder6.sql and its rollback, and
// docs/design/cards/data/lot9/photos.json (the new photos and the fallback rows, read by the publish workflow by source page), from the export of
// production of 2026-12-10, the census and the merged eye-review verdicts (all under out/ladder6, git-ignored: they never enter the repository).
// No network, no database. It also writes out/ladder6/plan.json (the report tables) and prints the counts.
//   tsx scripts/cards/gen-ladder6-sql.mts [--count-same-day]   (the count of the owner, (d): nothing is written)
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { publicJson } from '../../src/lib/cards/harvest-checks';
import {
  RARITIES, cardWidth, editionsInPacks, isLive, orderSubjects, screenFile, slugOf, subjectsOf, toHarvestFile, type L6Card, type L6Entity, type L6Export, type L6Order, type L6Photo,
} from '../../src/lib/cards/ladder6';
import { planGroup, planIdol, type Cand } from '../../src/lib/cards/ladder6-plan';
import { buildLadder6, LADDER6_DAY, type L6Data, type L6NewPhoto, type L6Unit } from '../../src/lib/cards/ladder6-sql';

import type { Rarity } from '../../src/lib/cards/photocheck-plan';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const OUT = path.join(REPO, 'out/ladder6');
const SQL = path.join(REPO, 'docs/pending-migrations/cards');
const LOT9 = path.join(REPO, 'docs/design/cards/data/lot9');
const read = (f: string): any => JSON.parse(readFileSync(f, 'utf8'));

interface Photo extends L6Photo {
  author: string | null; author_url: string | null; licence: string | null; licence_url: string | null; share_alike: boolean | null; file_url: string | null;
}
const exp = read(path.join(OUT, 'cards-live-2026-12-10.json')) as L6Export & { photos: Photo[] };
const ents = read(path.join(OUT, 'cards-entities-2026-12-10.json')) as L6Entity[];
const order = read(path.join(OUT, 'order-2026-12-10.json')) as L6Order;
const merged = (() => { try { return read(path.join(OUT, 'merged.json')) as Record<string, any[]>; } catch { return {} as Record<string, any[]>; } })();
const byEntity = new Map(ents.map((e) => [e.id, e]));
const sameDay = process.argv.includes('--count-same-day');

const subjects = orderSubjects(subjectsOf(ents, exp.catalog), ents, exp.catalog, order);
const EVENT_NO = /\b(age|aged|born|years? old|year-old|birthday)\b|\d{1,2}[- ]year/i;
const eventOf = (desc: string | null | undefined): string | null => {
  const d = (desc ?? '').replace(/\s+/g, ' ').trim();
  return d === '' || EVENT_NO.test(d) ? null : d.slice(0, 140);
};

interface Row { entity: string; kind: string; activeBefore: boolean; before: Rarity[]; after: Rarity[]; added: Rarity[]; dropped: Rarity[]; why: string[]; fallback: Array<{ rarity: Rarity; how: string; zoom: number | null }>; skipped: string | null; activated: boolean; candidates: number; liveCount: number; okCount: number }
const rowsOut: Row[] = [];
const sameDayCands = new Map<string, Cand[]>();
if (sameDay) {
  // The count of the owner, (d): files that the checks refuse ONLY because they are of the same day as a live photo of the subject (every other check,
  // the identity check included, passes). They are not reviewed: look 3, window at the centre. The age rule is not re-run (a file of the day of an
  // approved photo passes it on that date), so the count is an upper bound. Nothing is applied.
  const labels = read(path.join(OUT, 'labels.json')) as Record<string, string[]>;
  const known = new Set(exp.photos.map((p) => p.sha1).filter(Boolean) as string[]);
  for (const s of subjects) {
    if (s.kind !== 'idol') continue;
    let raw: any;
    try { raw = read(path.join(OUT, 'files', `${s.entity.replace(':', '-')}.json`)); } catch { continue; }
    const e = byEntity.get(s.entity)!;
    const days = new Set(exp.photos.filter((p) => p.entity_id === s.entity && isLive(p)).map((p) => p.event_date).filter(Boolean) as string[]);
    const others = ents.filter((o) => o.kind === 'idol' && o.id !== s.entity && e.group_id && o.group_id === e.group_id).flatMap((o) => labels[o.id] ?? [o.name]);
    const facts = { knownPages: new Set<string>(), knownSha1: known, liveDays: [], leftOut: new Set<string>(), refused: new Set<string>(), names: labels[s.entity] ?? [e.name], others };
    const list: Cand[] = [];
    for (const r of raw.files as any[]) {
      const hf = toHarvestFile(r);
      const sc = screenFile('idol', hf, facts as any);
      if (!sc.ok || !hf.date || !days.has(hf.date)) continue;
      list.push({ ref: `d${list.length}`, kind: 'new', id: null, key: `${slugOf(s.entity)}-d${list.length}`.slice(0, 60), look: 3, stage: false, day: hf.date, w: hf.w, h: hf.h, fx: 50, fy: 30, zoom: null, px: cardWidth('idol', hf.w, hf.h), parts: null });
    }
    sameDayCands.set(s.entity, list);
  }
}
const units: L6Unit[] = [];
const lot9: Record<string, any[]> = {};
const names = new Map(ents.map((e) => [e.id, e.name]));
let created = 0, panoramas = 0, photosAdded = 0, kept = 0, activated = 0, twinsAdded = 0;
let maxCard = exp.catalog.reduce((m, c) => Math.max(m, c.card_no), 0);
let maxPano = exp.panoramas.reduce((m, z) => Math.max(m, z.pano_no), 0);
const base = { maxCard, maxPano };

for (const s of subjects) {
  const e = byEntity.get(s.entity)!;
  const slug = slugOf(s.entity);
  const rows = exp.photos.filter((p) => p.entity_id === s.entity);
  const live = rows.filter(isLive);
  const cards = exp.catalog.filter((c) => c.entity_id === s.entity);
  const inPacksCards = cards.filter((c) => c.in_packs && c.photo_id !== null);
  const inPacks = new Set(inPacksCards.map((c) => c.photo_id!));
  const photoById = new Map(rows.map((p) => [p.id, p]));
  const inPackDays = new Set(inPacks.size ? [...inPacks].map((id) => photoById.get(id)?.event_date ?? '').filter(Boolean) : []);
  const liveSlots = new Set(live.map((p) => p.slot));
  const freeSlotList = [1, 2, 3, 4, 5, 6].filter((n) => !liveSlots.has(n));
  const okFiles = (merged[s.entity] ?? []).filter((o) => o.v === 'OK');
  const before = editionsInPacks(cards, s.entity);
  const rec: Row = { entity: s.entity, kind: s.kind, activeBefore: e.active, before, after: before, added: [], dropped: [], why: [], fallback: [], skipped: null, activated: false, candidates: okFiles.length, liveCount: live.length, okCount: okFiles.length };
  const slugKey = (p: string, i: number): string => `${slug}-${p}${i}`.replace(/[^a-z0-9-]/g, '-').slice(0, 60);
  let k = 0;
  const unit = (editions: L6Unit['editions'], add: L6NewPhoto[], finalR: Rarity[], activate: boolean): L6Unit => {
    const old = e.lock_reasons ?? {};
    const gone = editions.map((x) => x.rarity).filter((r) => r in old);
    const lock = gone.length ? { old, new: Object.fromEntries(Object.entries(old).filter(([r]) => !gone.includes(r as Rarity))) } : null;
    return {
      entity: s.entity,
      photos: rows.map((p) => ({ id: p.id, status: p.status, slot: p.slot, fx: p.focal_x, fy: p.focal_y })),
      cards: cards.map((c) => ({ no: c.card_no, rarity: c.rarity, part: c.part, photo: c.photo_id, in_packs: c.in_packs })),
      panos: exp.panoramas.filter((z) => z.entity_id === s.entity).map((z) => ({ no: z.pano_no, photo: z.photo_id })),
      lock, activate, approve: [], add, editions, final: finalR,
    };
  };
  const newPhoto = (c: Cand, f: any, slot: number, twinOf: Photo | null): L6NewPhoto => {
    const src = twinOf ?? null;
    return {
      key: c.key!, slot, page: src ? src.source_page : f.page, url: src ? src.file_url! : f.url, sha1: src ? src.sha1! : f.sha1, author: (src ? src.author : f.author) ?? 'unknown',
      author_url: src ? src.author_url : f.author_url ?? null, licence: (src ? src.licence : f.licence)!, licence_url: (src ? src.licence_url : f.licenceUrl ?? f.licence_url)!,
      share_alike: (src ? src.share_alike : f.share_alike) === true, date: (src ? src.event_date : f.date)!, event: src ? src.event_name : eventOf(f.desc), stage: c.stage,
      quality: c.look, fx: c.fx, fy: c.fy, zoom: c.zoom, width: c.w, height: c.h, parts: c.parts, twin: src !== null,
      note: src ? 'Ladder 6 (143): a second framing of the same photo (centre shift or zoom), the owner yes of 2026-12-10' : `Ladder 6 (143): eye review ${LADDER6_DAY}, look ${c.look}`,
    };
  };

  if (s.kind === 'idol') {
    const fileCands: Cand[] = okFiles.map((o, i) => ({
      ref: `n${i}`, kind: 'new', id: null, key: slugKey('n', i + 1), look: o.look!, stage: o.stage === true, day: o.file.date ?? null, w: o.file.w, h: o.file.h, fx: o.fx!, fy: o.fy!,
      zoom: null, px: cardWidth('idol', o.file.w, o.file.h), parts: null,
    }));
    const fileOf = new Map(fileCands.map((c, i) => [c.ref, okFiles[i].file]));
    const liveIn = live.map((p) => ({ id: p.id, look: p.quality ?? 3, stage: p.stage, day: p.event_date, w: p.source_width, h: p.source_height, fx: p.focal_x, fy: p.focal_y, sha1: p.sha1 }));
    const plan = planIdol({
      missing: s.missing, live: liveIn, inPacks, inPackDays, files: sameDay ? [...fileCands, ...(sameDayCands.get(s.entity) ?? [])] : fileCands, freeSlots: freeSlotList.length, twins: !sameDay || process.argv.includes('--with-twins'), allowSameDay: sameDay,
      rowsOf: (sha) => rows.filter((p) => p.sha1 === sha).length,
    });
    const assigned = Object.entries(plan.assign) as Array<[Rarity, Cand]>;
    rec.dropped = plan.dropped;
    rec.why = plan.dropped.map((r) => `${r}: ${plan.lock[r] === 'size' ? 'no photo with an honest 2x' : 'no good photo left'}`);
    if (!e.active && plan.dropped.length > 0) { rec.skipped = `inactive idol, ${plan.dropped.length} editions short: stays inactive and out of the SQL`; rowsOut.push(rec); continue; }
    if (assigned.length === 0) { rec.skipped = 'no edition can be filled'; rowsOut.push(rec); continue; }
    const slots = [...freeSlotList];
    const add: L6NewPhoto[] = [];
    const editions: L6Unit['editions'] = [];
    let ti = 0;
    for (const [rarity, c] of assigned.sort((a, b) => RARITIES.indexOf(a[0]) - RARITIES.indexOf(b[0]))) {
      if (c.kind === 'live') { editions.push({ rarity, photo: c.id! }); continue; }
      const slot = slots.shift()!;
      if (c.kind === 'new') { add.push(newPhoto(c, fileOf.get(c.ref) ?? {}, slot, null)); editions.push({ rarity, photo: c.key! }); photosAdded++; continue; }
      ti++;
      const twin: Cand = { ...c, key: slugKey('t', ti) };
      add.push(newPhoto(twin, null, slot, photoById.get(c.src!) as Photo));
      editions.push({ rarity, photo: twin.key! });
      rec.fallback.push({ rarity, how: c.how!, zoom: c.zoom });
      photosAdded++; twinsAdded++;
    }
    for (const x of editions) { const c = cards.find((q) => q.rarity === x.rarity); if (c) kept++; else created++; }
    rec.added = editions.map((x) => x.rarity);
    rec.after = RARITIES.filter((r) => before.includes(r) || rec.added.includes(r));
    const act = !e.active && rec.dropped.length === 0;
    rec.activated = act;
    if (act) activated++;
    units.push(unit(editions, add, rec.after, act));
    for (const a of add) if (!a.twin || true) (lot9[s.entity] ??= []).push(a);
  } else {
    const fixed = (() => { const n = new Set(cards.filter((c) => c.rarity === 'UR').map((c) => c.part)).size; return n > 0 ? n : null; })();
    const fileCands: Cand[] = okFiles.map((o, i) => {
      const parts = (o.parts === 3 ? 3 : 2) as 2 | 3;
      return { ref: `n${i}`, kind: 'new', id: null, key: slugKey('n', i + 1), look: o.look!, stage: false, day: o.file.date ?? null, w: o.file.w, h: o.file.h, fx: o.fx!, fy: o.fy!, zoom: null, px: cardWidth('group', o.file.w, o.file.h, parts), parts };
    });
    const pick = planGroup({
      fixedParts: fixed, live: live.map((p) => ({ id: p.id, look: p.quality ?? 3, day: p.event_date, w: p.source_width, h: p.source_height, parts: p.parts })), inPacks, inPackDays, files: fileCands, freeSlots: freeSlotList.length,
    });
    if (!pick.pick) { rec.dropped = ['UR']; rec.why = [`UR: ${pick.why}`]; rowsOut.push(rec); continue; }
    const c = pick.pick;
    const add: L6NewPhoto[] = [];
    if (c.kind === 'new') { add.push(newPhoto(c, okFiles[Number(c.ref.slice(1))].file, freeSlotList[0]!, null)); photosAdded++; }
    const parts = pick.parts!;
    units.push(unit([{ rarity: 'UR', photo: c.kind === 'new' ? c.key! : c.id!, parts }], add, [...before, 'UR'] as Rarity[], false));
    const have = cards.filter((q) => q.rarity === 'UR').length;
    if (have > 0) kept += have; else created += parts;
    if (!exp.panoramas.some((z) => z.entity_id === s.entity && z.rarity === 'UR')) panoramas++;
    rec.added = ['UR']; rec.after = [...before, 'UR'] as Rarity[];
    for (const a of add) (lot9[s.entity] ??= []).push(a);
  }
  rowsOut.push(rec);
}

// the numbers each Verify line expects, on the export alone
const idolsDone = rowsOut.filter((r) => r.kind === 'idol' && r.added.length > 0);
const sixAfter = (kind: string): number => rowsOut.filter((r) => r.kind === kind && r.after.length === 6).length;
const data: L6Data = {
  checked_on: LADDER6_DAY, export: 'cards-live-2026-12-10.json (production of 2026-12-10)', units,
  expect: { units: units.length, created, panoramas, photos: photosAdded, approved: 0, activated, kept, maxCard: base.maxCard + created, maxPano: base.maxPano + panoramas, inPacksAfterPublish: null },
};
const idolsAll = ents.filter((x) => x.kind === 'idol');
const summary = {
  subjects: subjects.length, units: units.length, idolsTouched: idolsDone.length, groupGolds: units.filter((u) => u.entity.startsWith('group:')).length, created, kept, photosAdded, twinsAdded, activated,
  idolsWithSixAfterOfAllNonLocked: idolsAll.filter((x) => !x.age_lock).filter((x) => { const r = rowsOut.find((q) => q.entity === x.id); const cs = exp.catalog.filter((c) => c.entity_id === x.id); return (r ? r.after.length : editionsInPacks(cs, x.id).length) === 6 && (x.active || r?.activated); }).length,
  fallbackShift: rowsOut.flatMap((r) => r.fallback).filter((f) => f.how === 'shift').length, fallbackZoom: rowsOut.flatMap((r) => r.fallback).filter((f) => f.how === 'zoom').length,
  stillIncompleteIdols: rowsOut.filter((r) => r.kind === 'idol' && r.dropped.length > 0).length,
  sixIdolsReached: sixAfter('idol'),
};
if (sameDay) {
  console.log('SAME-DAY mode (no new file, no twin): ', JSON.stringify({ ...summary }));
} else {
  const out = buildLadder6(data);
  writeFileSync(path.join(SQL, '143-ladder6.sql'), out.sql);
  writeFileSync(path.join(SQL, '143-ladder6.rollback.sql'), out.rollback);
  mkdirSync(LOT9, { recursive: true });
  const lot9File = {
    checked_on: LADDER6_DAY,
    rules: 'the rules of 119 (lane PHOTOCHECK, 2026-11-17) and of lot CARDS-LADDER-6 (run O1, 2026-12): a free Commons licence with a named author, the age rule on the photo date, the eye review of 2026-12-11, one occasion per edition; a fallback row is a second framing of the photo of its source page (its zoom is part of the file stem)',
    sources: 'Wikimedia Commons API (categories, imageinfo, extmetadata, thumbnails) and Wikidata (names and the dates the age rule needs, read in memory, never written)',
    subjects: Object.entries(lot9).map(([entity, list]) => ({
      slug: slugOf(entity), name: names.get(entity), kind: byEntity.get(entity)!.kind, end_year: null,
      photos: list.map((n) => ({
        source: 'commons', page: n.page, file: decodeURIComponent(String(n.page).replace(/^.*\/wiki\/File:/, '')).replace(/_/g, ' '), url: n.url, width: n.width, height: n.height, sha1: n.sha1,
        author: n.author, author_url: n.author_url, licence: n.licence, licence_url: n.licence_url, share_alike: n.share_alike, date: n.date, date_precision: 'day', event: n.event, stage: n.stage,
        quality: n.quality, focal: { x: n.fx, y: n.fy }, ...(n.zoom ? { zoom: n.zoom } : {}), source_path: null, news_only: false, slot: n.slot, status: 'approved', parts: n.parts, review: [], reasons: [],
        age: { ok: true, reason: null },
      })),
    })),
    left_out: [],
  };
  writeFileSync(path.join(LOT9, 'photos.json'), publicJson(lot9File));
  writeFileSync(path.join(OUT, 'plan.json'), JSON.stringify({ summary, rows: rowsOut, base, expect: data.expect }));
  console.log(`wrote 143 (${out.units} subjects, ${out.sql.length} bytes; rollback ${out.rollback.length} bytes) and lot9/photos.json`, JSON.stringify(summary));
}
