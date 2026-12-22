// CARDS-UPGRADE-1 (lanes D and I): the collector part of the page model, numbers, sets, wishlist, review of copies, toploaders. Moved out of
// ui-model.ts at the final gates: ui-model.ts is read by the KpopCards bridge of the kpopquiz.org group pages (components/cards-bridge),
// and this part (with the upgrade contract it reads) must not grow the JS of those pages. Pure, like ui-model.ts.
import { UPGRADE_COPY } from '../kpopcards/upgrade-contract';
import { RARITIES, RARITY_LABEL, SHARDS } from './rules';
import { eventShort } from './ui-palette';

import type { Edition, OwnedEntry, Rarity } from './types';
import type { SlimCard, SlimCatalog, SlimPano } from './ui-types';

const EDITION_NAME: Record<Edition, string> = { std: RARITY_LABEL.C, stage: RARITY_LABEL.U, holo: RARITY_LABEL.R, era: RARITY_LABEL.SR, gold: RARITY_LABEL.UR, full: RARITY_LABEL.L };

/* ------------------------------------------------------------------------------------------------------------------------------
 * CARDS-UPGRADE-1, lane D (NET_CARDS_COLLECTOR): the pure views of the collector screens. Nothing here reads a flag: the screens decide when to call.
 * ------------------------------------------------------------------------------------------------------------------------------ */

/** The series of a set number: 'BV1-0042' is series 1. null for anything else. */
export function seriesOf(num: string): number | null {
  const m = /^BV(\d+)-\d+$/.exec(num);
  return m ? Number(m[1]) : null;
}

/** The serial of a set number inside its series: 'BV1-0042' is 42. */
export function serialOf(num: string): number | null {
  const m = /^BV\d+-(\d+)$/.exec(num);
  return m ? Number(m[1]) : null;
}

/**
 * Decision D-18: the total of a series is the count of the series' cards in the loaded catalog, in packs plus out of packs (retired). No column says
 * when a series closes, so the total grows when the catalog grows; the report says so.
 */
export function seriesTotals(cat: Pick<SlimCatalog, 'cards' | 'retired'>): Map<number, number> {
  const out = new Map<number, number>();
  for (const c of [...cat.cards, ...(cat.retired ?? [])]) {
    const s = seriesOf(c.num);
    if (s !== null) out.set(s, (out.get(s) ?? 0) + 1);
  }
  return out;
}

const pad3 = (n: number): string => String(n).padStart(3, '0');
const thousands = (n: number): string => n.toLocaleString('en-US');

/** C2#5: the line the plate prints, "S1 · 042/1050". null when the number or its series total is not known (the plate then keeps today's "0042"). */
export function numberLine(num: string, totals: ReadonlyMap<number, number>): string | null {
  const s = seriesOf(num);
  const k = serialOf(num);
  const t = s === null ? undefined : totals.get(s);
  return s === null || k === null || !t ? null : `S${s} · ${pad3(k)}/${t}`;
}

/** C2#5: the detail tag, "BV1-0042 · Series 1 · 42 of 1,050". */
export function detailNumber(num: string, totals: ReadonlyMap<number, number>): string {
  const s = seriesOf(num);
  const k = serialOf(num);
  const t = s === null ? undefined : totals.get(s);
  return s === null || k === null || !t ? num : `${num} · Series ${s} · ${k} of ${thousands(t)}`;
}

/** C2#4: what an Era card prints along its edge, "ERA · 2019 · KCON LA" (the photo's year and event). Each part the data does not give is left out. */
export function eraLine(eventName: string | null | undefined, year: number | null | undefined): string {
  const name = (eventName ?? '').trim();
  const short = name === '' ? null : name.length <= 16 ? name.toUpperCase() : eventShort(name);
  return ['ERA', year ? String(year) : null, short].filter((x): x is string => !!x).join(' · ');
}

/** The year of an ISO date string, null when it does not parse. */
export function yearOf(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const t = new Date(iso);
  return Number.isNaN(t.getTime()) ? null : t.getUTCFullYear();
}

const SHORT_DATE = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', day: 'numeric', month: 'short', year: 'numeric' });

/** C2#3: the copy stamp of the back: "Pulled 3 Dec 2026 · pack 41", "Crafted 3 Dec 2026". null for a card the player does not own, or a demo card. */
export function pulledLine(yours: { firstAt: string; packNo: number | null; how: 'pack' | 'craft' | 'demo' } | null | undefined): string | null {
  if (!yours || yours.how === 'demo') return null;
  const t = new Date(yours.firstAt);
  if (Number.isNaN(t.getTime())) return null;
  const date = SHORT_DATE.format(t).replace(/\bSept\b/, 'Sep');
  if (yours.how === 'craft') return `Crafted ${date}`;
  return yours.packNo ? UPGRADE_COPY.pulled.replace('{date}', date).replace('{n}', String(yours.packNo)) : `Pulled ${date}`;
}

/** C2#6 (display only, decision D-17): one row of a group's set views. */
export interface SetRow { id: string; title: string; own: number; total: number; done: boolean }
export interface GroupSets {
  /** The Standard of each member plus the Standard photo of the group. */
  base: SetRow;
  /** Every issued edition of one member, in the order the group's cards come. */
  members: SetRow[];
  /** One row per edition the group holds: "ATEEZ Holo row: 4 of 8". */
  editions: SetRow[];
  /** Everything issued for the group (its panorama crowns it). */
  group: SetRow;
}

const setRow = (id: string, title: string, cards: readonly SlimCard[], owned: ReadonlyMap<number, unknown>): SetRow => {
  const own = cards.filter((c) => owned.has(c.n)).length;
  return { id, title, own, total: cards.length, done: cards.length > 0 && own === cards.length };
};

/**
 * C2#6: the three layers of one group, from the cards of its binder section. Display only: no reward is attached (D-17, the economy G simulates is
 * unchanged). null for a section with no card.
 */
export function groupSets(cards: readonly SlimCard[], name: string, owned: ReadonlyMap<number, unknown>): GroupSets | null {
  if (cards.length === 0) return null;
  const members = new Map<string, SlimCard[]>();
  for (const c of cards) {
    if (c.kind === 'group') continue;
    const l = members.get(c.entity);
    if (l) l.push(c); else members.set(c.entity, [c]);
  }
  const base = [...cards.filter((c) => c.kind !== 'group' && c.rarity === 'C'), ...cards.filter((c) => c.kind === 'group' && c.rarity === 'C')];
  const editions: SetRow[] = [];
  for (const r of RARITIES) {
    const of = cards.filter((c) => c.rarity === r);
    if (of.length) editions.push(setRow(`ed-${r}`, `${name} ${RARITY_LABEL[r]} row`, of, owned));
  }
  return {
    base: setRow('base', `${name} base set`, base, owned),
    members: [...members.entries()].map(([id, cs]) => setRow(id, cs[0]!.name, cs, owned)),
    editions,
    group: setRow('group', `${name} group set`, cards, owned),
  };
}

/** The line of one set row: "ATEEZ Holo row: 4 of 8". */
export function setRowLine(r: SetRow): string {
  return `${r.title}: ${r.own} of ${r.total}`;
}

/* ---- the wishlist page (C2#7) ---- */

export interface WishRow { n: number; num: string; name: string; edition: string; group: string | null; craft: number | null; issued: boolean; canCraft: boolean }
export type WishSort = 'added' | 'craft';

/** "Looking for: 12 cards · 2,180 shards to craft them". The shards are the craft prices of the cards in packs. */
export function lookingForLine(count: number, shardsToCraft: number): string {
  return UPGRADE_COPY.lookingFor.replace('{n}', String(count)).replace('{s}', thousands(shardsToCraft));
}

/** The rows of the page: the server's order (oldest first) or the cheapest craft first (a card that cannot be crafted last). */
export function wishRows(items: readonly { n: number; num: string; name: string; edition: Edition; group: string | null; craft: number | null; issued: boolean }[], freeShards: number, sort: WishSort): WishRow[] {
  const rows = items.map((x, k) => ({ x, k, r: { n: x.n, num: x.num, name: x.name, edition: EDITION_NAME[x.edition], group: x.group, craft: x.craft, issued: x.issued, canCraft: x.craft !== null && x.issued && freeShards >= x.craft } }));
  if (sort === 'craft') rows.sort((a, b) => (a.x.craft ?? Infinity) - (b.x.craft ?? Infinity) || a.k - b.k);
  return rows.map((q) => q.r);
}

/* ---- the review of copies (C2#8, D7) ---- */

export interface ReviewLine {
  n: number;
  name: string;
  group: string | null;
  rarity: Rarity;
  /** Extra copies (copies - 1). */
  extras: number;
  /** What all of them are worth. */
  shards: number;
}
export interface ReviewOptions {
  /** "Keep 1 duplicate of Holo and up" (on by default). */
  keepSpare: boolean;
  /** "Keep duplicates of my wishlist groups". */
  keepWishGroups: boolean;
}
export const REVIEW_DEFAULTS: ReviewOptions = { keepSpare: true, keepWishGroups: false };
const SPARE_FROM: readonly Rarity[] = ['R', 'SR', 'UR', 'L'];

/** The local list of extras for the plain recycle (a Gold or Full Art extra is never recycled in bulk, as the server does since 110). */
export function reviewFromOwned(cards: readonly SlimCard[], owned: ReadonlyMap<number, OwnedEntry>): ReviewLine[] {
  const out: ReviewLine[] = [];
  for (const c of cards) {
    const o = owned.get(c.n);
    if (!o || o.copies < 2 || c.rarity === 'UR' || c.rarity === 'L') continue;
    out.push({ n: c.n, name: c.name, group: c.group, rarity: c.rarity, extras: o.copies - 1, shards: (o.copies - 1) * SHARDS[c.rarity] });
  }
  return out;
}

/** The list of the one-time conversion, from the server's preview (its lines hold every unlocked extra, Gold and Full Art included). */
export function reviewFromConvert(lines: readonly { n: number; extras: number; shards: number }[], byN: ReadonlyMap<number, SlimCard>): ReviewLine[] {
  const out: ReviewLine[] = [];
  for (const l of lines) {
    const c = byN.get(l.n);
    if (c && l.extras > 0) out.push({ n: l.n, name: c.name, group: c.group, rarity: c.rarity, extras: l.extras, shards: l.shards });
  }
  return out;
}

/** The groups the player's wishlist cards belong to (a card without a group has none). */
export function wishGroups(wished: readonly number[], byN: ReadonlyMap<number, Pick<SlimCard, 'group'>>): Set<string> {
  const out = new Set<string>();
  for (const n of wished) { const g = byN.get(n)?.group; if (g) out.add(g); }
  return out;
}

export interface ReviewItem { n: number; give: number; shards: number }
export interface ReviewPlan { items: ReviewItem[]; cards: number; shards: number }

/**
 * What a confirm of the sheet would do. `mode` 'recycle': one extra copy at a time, so a "spare" is one copy of the line left out. `mode` 'convert':
 * the server converts every extra of a listed card, so a spare cannot be partial: a line that keeps a spare is left out whole (its extras stay and can
 * be recycled as today). `off` holds the lines the player unticked.
 */
export function reviewPlan(lines: readonly ReviewLine[], opts: ReviewOptions, mode: 'recycle' | 'convert', wishGroupSet: ReadonlySet<string>, off: ReadonlySet<number> = new Set()): ReviewPlan {
  const items: ReviewItem[] = [];
  for (const l of lines) {
    if (off.has(l.n)) continue;
    if (opts.keepWishGroups && l.group && wishGroupSet.has(l.group)) continue;
    const spare = opts.keepSpare && SPARE_FROM.includes(l.rarity);
    const give = mode === 'convert' ? (spare ? 0 : l.extras) : l.extras - (spare ? 1 : 0);
    if (give <= 0) continue;
    items.push({ n: l.n, give, shards: Math.round((l.shards / l.extras) * give) });
  }
  return { items, cards: items.reduce((a, x) => a + x.give, 0), shards: items.reduce((a, x) => a + x.shards, 0) };
}

/** "Review 34 duplicates" ("Review 1 duplicate") and "Recycle 21 cards for 38 shards" (the texts of the spec; UX-1 GLOSS: duplicates, W6). */
export function reviewButton(extrasCount: number): string {
  return UPGRADE_COPY.reviewExtras.replace('{n}', String(extrasCount)).replace(/^Review 1 duplicates$/, 'Review 1 duplicate');
}
export function recycleConfirm(cards: number, shards: number): string {
  return UPGRADE_COPY.recycleFor.replace('{n}', String(cards)).replace('{s}', String(shards));
}

/** The lines of the sheet grouped by edition, Standard first. */
export function reviewByEdition(lines: readonly ReviewLine[]): { rarity: Rarity; lines: ReviewLine[] }[] {
  return RARITIES.map((r) => ({ rarity: r, lines: lines.filter((l) => l.rarity === r) })).filter((g) => g.lines.length > 0);
}

/* ---- panoramas and toploaders (C2#9) ---- */

/** "2 of 3 parts. Missing: part 3/3, Holo." for a panorama the player does not hold. */
export function panoMissingLine(pano: Pick<SlimPano, 'cards' | 'parts' | 'rarity'>, owned: ReadonlyMap<number, unknown>): string {
  const missing = pano.cards.map((n, k) => ({ n, k })).filter((x) => !owned.has(x.n));
  const have = pano.cards.length - missing.length;
  if (missing.length === 0) return `${have} of ${pano.parts} parts. You hold every part.`;
  return UPGRADE_COPY.panoMissing.replace('{k}', String(have)).replace('{n}', String(pano.parts)).replace('{list}', missing.map((x) => `part ${x.k + 1}/${pano.parts}, ${RARITY_LABEL[pano.rarity]}`).join('; '));
}

/** The cards a player may put in a toploader: the owned ones, the rarest first, then by number. */
export function toploaderChoices(cards: readonly SlimCard[], owned: ReadonlyMap<number, unknown>): SlimCard[] {
  return cards.filter((c) => owned.has(c.n)).sort((a, b) => RARITIES.indexOf(b.rarity) - RARITIES.indexOf(a.rarity) || a.n - b.n);
}

/** The three cards a player page shows: the toploaders when the player chose some, else the starred showcase of today. */
export function pageShowcase<T>(toploaders: readonly T[] | undefined, showcase: readonly T[]): readonly T[] {
  return toploaders && toploaders.length > 0 ? toploaders : showcase;
}
