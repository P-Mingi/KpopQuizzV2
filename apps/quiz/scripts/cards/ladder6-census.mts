// Bunnyverse Cards, lot CARDS-LADDER-6 (phase 1, items 1 and 2): reproduces the census of ORCH from the export of production (read 2026-12-10,
// out of git) and plans the live photos nobody uses with planSubject of 119. No network, no database. Writes out/ladder6/census.json (git-ignored).
//   ../../node_modules/.bin/tsx scripts/cards/ladder6-census.mts [--dir out/ladder6]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import {
  RARITIES, editionsInPacks, isLive, orderSubjects, planExisting, rankLive, slugOf, subjectsOf, unusedLivePhotos,
  type L6Card, type L6Entity, type L6Export, type L6Order,
} from '../../src/lib/cards/ladder6';
import { REPO, arg } from './commons-io.mts';

const dir = path.resolve(REPO, arg('--dir') ?? 'out/ladder6');
const read = <T,>(f: string): T => JSON.parse(readFileSync(path.join(dir, f), 'utf8')) as T;
const ents = read<L6Entity[]>('cards-entities-2026-12-10.json');
const exp = read<L6Export & { owned_by_card: unknown }>('cards-live-2026-12-10.json');
const order = read<L6Order>('order-2026-12-10.json');
const byId = new Map(ents.map((e) => [e.id, e]));
const cards = exp.catalog as L6Card[];

const idols = ents.filter((e) => e.kind === 'idol');
const groups = ents.filter((e) => e.kind === 'group');
const withCards = idols.filter((e) => cards.some((c) => c.entity_id === e.id));
const without = idols.filter((e) => !withCards.includes(e));
const six = idols.filter((e) => editionsInPacks(cards, e.id).length === 6);
const inc = idols.filter((e) => !e.age_lock && editionsInPacks(cards, e.id).length < 6);
let missing = 0, numbered = 0;
for (const e of inc) for (const r of RARITIES) {
  if (editionsInPacks(cards, e.id).includes(r)) continue;
  missing++;
  if (cards.some((c) => c.entity_id === e.id && c.rarity === r)) numbered++;
}
const golds = groups.filter((g) => editionsInPacks(cards, g.id).includes('UR'));

// the 26 live photos nobody uses
const unused = unusedLivePhotos(exp);
const unusedRows = unused.map((p) => {
  const e = byId.get(p.entity_id)!;
  return { photo: p.id, entity: p.entity_id, kind: e.kind, active: e.active, age_lock: e.age_lock, cards: cards.filter((c) => c.entity_id === e.id).length, slot: p.slot };
});
const idolUnused = unusedRows.filter((r) => r.kind === 'idol');
// ORCH's list of the integrator's 19: say which one differs. The candidates for the difference are the idols whose entity is not in the
// plain "inactive, no card" class, or that share a name with a group row, see the report lines below.
const odd = idolUnused.filter((r) => r.active || r.age_lock || r.cards > 0);

const subjects = orderSubjects(subjectsOf(ents, cards), ents, cards, order);
const pending = exp.photos.filter((p) => p.status === 'pending' && subjects.some((s) => s.entity === p.entity_id && s.kind === 'idol'));

// step 1: planSubject over the live photos of every subject
const step1 = subjects.map((s) => {
  const live = exp.photos.filter((p) => p.entity_id === s.entity && isLive(p));
  const pool = unused.filter((p) => p.entity_id === s.entity); // the photos on a card stay on their cards: only a photo nobody uses is planned
  const plan = pool.length ? planExisting(s.kind, pool, s.missing) : null;
  return {
    entity: s.entity, kind: s.kind, active: s.active, missing: s.missing, numbered: s.numbered, live: live.length, unusedLive: pool.map((p) => p.id),
    ranked: rankLive(live).map((p) => p.id), assign: plan?.assign ?? {}, dropped: plan?.dropped ?? s.missing, conflicts: plan?.conflicts ?? [],
  };
});

const census = {
  read_at: (exp as unknown as { read_at: string }).read_at,
  idols: { total: idols.length, withCards: withCards.length, withoutCards: without.length,
    withoutActive: without.filter((e) => e.active).length, withoutInactive: without.filter((e) => !e.active).length, withoutAgeLock: without.filter((e) => e.age_lock).length,
    six: six.length, incompleteOutsideAgeLock: inc.length, missingEditions: missing, missingWithNumber: numbered, missingNoNumber: missing - numbered },
  groups: { total: groups.length, withGold: golds.map((g) => g.id), ageLock: groups.filter((g) => g.age_lock).map((g) => g.id), inactive: groups.filter((g) => !g.active).length },
  maxCardNo: Math.max(...cards.map((c) => c.card_no)), maxPanoNo: Math.max(...exp.panoramas.map((z) => z.pano_no)), maxPhotoId: Math.max(...exp.photos.map((p) => p.id)),
  unusedLive: { total: unused.length, idols: idolUnused.length, groups: unusedRows.length - idolUnused.length, odd, rows: unusedRows },
  pending: { total: pending.length, idols: new Set(pending.map((p) => p.entity_id)).size, ids: pending.map((p) => p.id) },
  subjects: subjects.map((s) => ({ entity: s.entity, kind: s.kind, group: s.group, plays: s.plays, wishers: s.wishers, cardCount: s.cardCount, active: s.active, missing: s.missing, numbered: s.numbered })),
  step1,
};
mkdirSync(dir, { recursive: true });
writeFileSync(path.join(dir, 'census.json'), JSON.stringify(census, null, 1), { mode: 0o600 });

console.log(`idols ${idols.length}: with cards ${withCards.length}, without ${without.length} (active ${census.idols.withoutActive}, inactive ${census.idols.withoutInactive}, age_lock ${census.idols.withoutAgeLock}); six editions in the packs ${six.length}`);
console.log(`incomplete outside age_lock ${inc.length}: ${missing} missing editions, ${numbered} with a number out of the packs, ${missing - numbered} without`);
console.log(`groups ${groups.length}: Gold in the packs ${golds.map((g) => g.id).join(', ')}; age_lock ${census.groups.ageLock.join(', ') || 'none'}; inactive ${census.groups.inactive}`);
console.log(`max card_no ${census.maxCardNo}, max pano_no ${census.maxPanoNo}, max photo id ${census.maxPhotoId}`);
console.log(`live photos used by no card and no panorama: ${unused.length} (${idolUnused.length} idols, ${census.unusedLive.groups} groups); idols outside the plain class (active, age_lock or with cards): ${odd.length}`);
for (const r of unusedRows) console.log(`  photo ${r.photo} ${r.entity} active=${r.active} age_lock=${r.age_lock} cards=${r.cards} slot=${r.slot}`);
console.log(`pending photos of the incomplete idols: ${pending.length} in ${census.pending.idols} idols`);
console.log(`subjects of the lot: ${subjects.length} (${subjects.filter((s) => s.kind === 'idol').length} idols, ${subjects.filter((s) => s.kind === 'group').length} group Golds); first five: ${subjects.slice(0, 5).map((s) => `${slugOf(s.entity)}(${s.plays})`).join(', ')}`);
console.log(`step 1: ${step1.filter((s) => Object.keys(s.assign).length).length} subjects get an edition from a live photo nobody uses`);
