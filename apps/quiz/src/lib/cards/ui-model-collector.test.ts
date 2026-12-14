// CARDS-UPGRADE-1 lane D: the pure views of the collector screens (card numbers, the Era line, the copy stamp, the set rows, the wishlist line, the
// review plan, the panorama line, the toploaders). The texts are UPGRADE_COPY as written, with no em dash, en dash, ellipsis or emoji.
import { describe, expect, it } from 'vitest';

import { UPGRADE_COPY } from '@/lib/kpopcards/upgrade-contract';

import { buildFixtureCatalog } from './ui-fixture';
import { NO_FILTERS, buildSlim, filterPanos, ownedMap } from './ui-model';
import { REVIEW_DEFAULTS, detailNumber, eraLine, groupSets, lookingForLine, numberLine, pageShowcase, panoMissingLine, pulledLine, recycleConfirm, reviewButton, reviewByEdition, reviewFromConvert, reviewFromOwned, reviewPlan, seriesOf, seriesTotals, serialOf, setRowLine, toploaderChoices, wishGroups, wishRows, yearOf } from './ui-model-collector';

import type { ReviewLine } from './ui-model-collector';
import type { SlimCard } from './ui-types';

const slim = buildSlim(buildFixtureCatalog());
const BAD = /[\u2014\u2013\u2026]/u;

describe('card numbers (C2#5, D-18)', () => {
  it('reads the series and the serial of a set number', () => {
    expect(seriesOf('BV1-0042')).toBe(1);
    expect(serialOf('BV1-0042')).toBe(42);
    expect(seriesOf('P-0001')).toBeNull();
  });
  it('the total of a series is the cards of that series in the loaded catalog, retired included', () => {
    const t = seriesTotals({ cards: slim.cards, retired: slim.retired });
    expect(t.get(1)).toBe(slim.cards.length + slim.retired.length);
    const more = seriesTotals({ cards: slim.cards, retired: [...slim.retired, { ...slim.cards[0]!, n: 99999, num: 'BV1-9999' }] });
    expect(more.get(1)).toBe(t.get(1)! + 1);
  });
  it('prints "S1 · 042/1050" and the detail tag', () => {
    const t = new Map([[1, 1050]]);
    expect(numberLine('BV1-0042', t)).toBe('S1 · 042/1050');
    expect(numberLine('BV1-0042', new Map())).toBeNull();
    expect(numberLine('P-0001', t)).toBeNull();
    expect(detailNumber('BV1-0042', t)).toBe('BV1-0042 · Series 1 · 42 of 1,050');
    expect(detailNumber('P-0001', t)).toBe('P-0001');
  });
  it('a total counted at a smaller catalog gives the smaller number (no silent invention)', () => {
    expect(numberLine('BV1-0007', new Map([[1, 40]]))).toBe('S1 · 007/40');
  });
});

describe('the Era line (C2#4)', () => {
  it('prints the year and the event, and drops what the data does not give', () => {
    expect(eraLine('KCON LA', 2019)).toBe('ERA · 2019 · KCON LA');
    expect(eraLine(null, 2019)).toBe('ERA · 2019');
    expect(eraLine('', null)).toBe('ERA');
    expect(eraLine('Seoul Music Awards Ceremony', 2021)).toMatch(/^ERA · 2021 · [A-Z]{2,9}$/);
  });
  it('reads a year from an ISO date', () => {
    expect(yearOf('2019-08-24')).toBe(2019);
    expect(yearOf('nope')).toBeNull();
    expect(yearOf(null)).toBeNull();
  });
});

describe('the copy stamp (C2#3)', () => {
  it('"Pulled 3 Dec 2026 · pack 41"', () => {
    expect(pulledLine({ firstAt: '2026-12-03T12:00:00Z', packNo: 41, how: 'pack' })).toBe('Pulled 3 Dec 2026 · pack 41');
    expect(pulledLine({ firstAt: '2026-12-03T12:00:00Z', packNo: null, how: 'pack' })).toBe('Pulled 3 Dec 2026');
    expect(pulledLine({ firstAt: '2026-12-03T12:00:00Z', packNo: null, how: 'craft' })).toBe('Crafted 3 Dec 2026');
  });
  it('nothing for a missing card or a demo card', () => {
    expect(pulledLine(null)).toBeNull();
    expect(pulledLine({ firstAt: '2026-12-03T12:00:00Z', packNo: 1, how: 'demo' })).toBeNull();
    expect(pulledLine({ firstAt: 'x', packNo: 1, how: 'pack' })).toBeNull();
  });
});

describe('the set views of a group (C2#6, display only)', () => {
  const sec = slim.sections.find((s) => s.ns.length >= 8 && !s.panos)!;
  const cards = sec.ns.map((n) => slim.cards.find((c) => c.n === n)!);
  it('has a base set, one set per member, one row per edition and the group set', () => {
    const none = groupSets(cards, sec.name, new Map())!;
    expect(none.base.own).toBe(0);
    expect(none.base.total).toBe(cards.filter((c) => c.rarity === 'C').length);
    expect(none.group.total).toBe(cards.length);
    expect(none.members.reduce((a, m) => a + m.total, 0)).toBe(cards.filter((c) => c.kind !== 'group').length);
    expect(none.editions.reduce((a, e) => a + e.total, 0)).toBe(cards.length);
    const all = groupSets(cards, sec.name, new Map(cards.map((c) => [c.n, 1])))!;
    expect(all.group.done).toBe(true);
    expect(all.base.done).toBe(true);
    expect(all.editions.every((e) => e.done)).toBe(true);
  });
  it('the row line is "NAME Holo row: 4 of 8"', () => {
    const g = groupSets(cards, 'ATEEZ', new Map())!;
    const holo = g.editions.find((e) => e.id === 'ed-R');
    if (holo) expect(setRowLine(holo)).toBe(`ATEEZ Holo row: 0 of ${holo.total}`);
    expect(setRowLine({ id: 'x', title: 'ATEEZ Holo row', own: 4, total: 8, done: false })).toBe('ATEEZ Holo row: 4 of 8');
    expect(groupSets([], 'X', new Map())).toBeNull();
  });
});

describe('the wishlist page (C2#7)', () => {
  it('"Looking for: 12 cards · 2,180 shards to craft them"', () => {
    expect(lookingForLine(12, 2180)).toBe('Looking for: 12 cards · 2,180 shards to craft them');
    expect(UPGRADE_COPY.lookingFor).toContain('Looking for');
  });
  const items = [
    { n: 1, num: 'BV1-0001', name: 'A', edition: 'holo' as const, group: 'G', craft: 300, issued: true },
    { n: 2, num: 'BV1-0002', name: 'B', edition: 'std' as const, group: 'G', craft: 100, issued: true },
    { n: 3, num: 'BV1-0003', name: 'C', edition: 'full' as const, group: null, craft: null, issued: false },
  ];
  it('keeps the server order, or the cheapest craft first with the card that cannot be crafted last', () => {
    expect(wishRows(items, 150, 'added').map((r) => r.n)).toEqual([1, 2, 3]);
    expect(wishRows(items, 150, 'craft').map((r) => r.n)).toEqual([2, 1, 3]);
  });
  it('says which card the free shards can craft now, and names the edition', () => {
    const r = wishRows(items, 150, 'added');
    expect(r.map((x) => x.canCraft)).toEqual([false, true, false]);
    expect(r[0]!.edition).toBe('Holo');
    expect(r[2]!.edition).toBe('Full Art');
  });
});

describe('the review of copies (C2#8, D7)', () => {
  const lines: ReviewLine[] = [
    { n: 1, name: 'A', group: 'G1', rarity: 'C', extras: 3, shards: 3 },
    { n: 2, name: 'B', group: 'G2', rarity: 'R', extras: 2, shards: 10 },
    { n: 3, name: 'C', group: 'G1', rarity: 'U', extras: 1, shards: 2 },
    { n: 4, name: 'D', group: null, rarity: 'UR', extras: 1, shards: 30 },
  ];
  it('the texts are the spec\'s', () => {
    expect(reviewButton(34)).toBe('Review 34 duplicates');
    expect(reviewButton(1)).toBe('Review 1 duplicate');
    expect(recycleConfirm(21, 38)).toBe('Recycle 21 cards for 38 shards');
    expect(BAD.test(reviewButton(1) + recycleConfirm(1, 1))).toBe(false);
  });
  it('recycle mode keeps one spare of Holo and up by default', () => {
    const p = reviewPlan(lines, REVIEW_DEFAULTS, 'recycle', new Set());
    expect(p.items).toEqual([{ n: 1, give: 3, shards: 3 }, { n: 2, give: 1, shards: 5 }, { n: 3, give: 1, shards: 2 }]);
    expect(p.cards).toBe(5);
    expect(p.shards).toBe(10);
  });
  it('with the spare toggle off every extra goes', () => {
    const p = reviewPlan(lines, { keepSpare: false, keepWishGroups: false }, 'recycle', new Set());
    expect(p.cards).toBe(7);
    expect(p.shards).toBe(45);
  });
  it('wishlist groups keep their spares, and an unticked line is left alone', () => {
    const p = reviewPlan(lines, { keepSpare: false, keepWishGroups: true }, 'recycle', new Set(['G1']), new Set([2]));
    expect(p.items.map((x) => x.n)).toEqual([4]);
  });
  it('convert mode never converts half a line: a line that keeps a spare stays whole', () => {
    const p = reviewPlan(lines, REVIEW_DEFAULTS, 'convert', new Set());
    expect(p.items.map((x) => x.n)).toEqual([1, 3]);
    expect(p.cards).toBe(4);
    const all = reviewPlan(lines, { keepSpare: false, keepWishGroups: false }, 'convert', new Set());
    expect(all.cards).toBe(7);
    expect(all.shards).toBe(45);
  });
  it('never gives more than the extras and never a negative number', () => {
    for (const keepSpare of [true, false]) for (const mode of ['recycle', 'convert'] as const) {
      const p = reviewPlan(lines, { keepSpare, keepWishGroups: false }, mode, new Set());
      for (const it2 of p.items) { const l = lines.find((x) => x.n === it2.n)!; expect(it2.give).toBeGreaterThan(0); expect(it2.give).toBeLessThanOrEqual(l.extras); expect(it2.shards).toBeGreaterThanOrEqual(0); }
    }
  });
  it('the local list leaves out Gold, Full Art and cards with one copy; the convert list follows the server lines', () => {
    const cs = slim.cards.slice(0, 40);
    const own = ownedMap(cs.map((c) => ({ n: c.n, copies: 2, fav: false, at: '2026-12-01T00:00:00Z' })));
    const l = reviewFromOwned(cs, own);
    expect(l.every((x) => x.rarity !== 'UR' && x.rarity !== 'L' && x.extras === 1)).toBe(true);
    const byN = new Map(slim.cards.map((c) => [c.n, c]));
    const cv = reviewFromConvert([{ n: cs[0]!.n, extras: 2, shards: 4 }, { n: 123456, extras: 1, shards: 1 }, { n: cs[1]!.n, extras: 0, shards: 0 }], byN);
    expect(cv.map((x) => x.n)).toEqual([cs[0]!.n]);
  });
  it('groups the lines by edition, Standard first', () => {
    expect(reviewByEdition(lines).map((g) => g.rarity)).toEqual(['C', 'U', 'R', 'UR']);
  });
  it('wishlist groups come from the wished cards', () => {
    const byN = new Map<number, Pick<SlimCard, 'group'>>([[1, { group: 'G1' }], [2, { group: null }]]);
    expect([...wishGroups([1, 2, 3], byN)]).toEqual(['G1']);
  });
});

describe('panoramas and toploaders (C2#9)', () => {
  const pano = { cards: [10, 11, 12], parts: 3 as const, rarity: 'R' as const };
  it('a missing panorama says what is missing, as the spec words it', () => {
    expect(panoMissingLine(pano, new Map([[10, 1], [11, 1]]))).toBe('2 of 3 parts. Missing: part 3/3, Holo.');
    expect(panoMissingLine(pano, new Map())).toBe('0 of 3 parts. Missing: part 1/3, Holo; part 2/3, Holo; part 3/3, Holo.');
  });
  it('Favorites shows the starred panoramas only when the caller passes them', () => {
    const panos = slim.panos;
    if (panos.length === 0) return;
    const f = { ...NO_FILTERS, show: 'fav' as const };
    const own = new Set(panos.map((p) => p.p));
    expect(filterPanos(panos, f, own)).toEqual([]);
    expect(filterPanos(panos, f, own, new Set([panos[0]!.p])).map((p) => p.p)).toEqual([panos[0]!.p]);
  });
  it('the toploader choices are the owned cards, the rarest first', () => {
    const cs = slim.cards.slice(0, 60);
    const ch = toploaderChoices(cs, new Map(cs.map((c) => [c.n, 1])));
    expect(ch.length).toBe(60);
    const order = ['C', 'U', 'R', 'SR', 'UR', 'L'];
    for (let i = 1; i < ch.length; i++) expect(order.indexOf(ch[i - 1]!.rarity)).toBeGreaterThanOrEqual(order.indexOf(ch[i]!.rarity));
    expect(toploaderChoices(cs, new Map())).toEqual([]);
  });
  it('the player page shows the toploaders when chosen, else the showcase', () => {
    expect(pageShowcase([1], [2, 3])).toEqual([1]);
    expect(pageShowcase([], [2, 3])).toEqual([2, 3]);
    expect(pageShowcase(undefined, [2, 3])).toEqual([2, 3]);
  });
});
