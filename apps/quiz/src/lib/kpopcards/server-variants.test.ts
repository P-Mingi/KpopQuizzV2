// CARDS-UPGRADE-1 (ORCH at integration, lane E's request 2): the server side of the cards of the day of a new type. The catalog lists them in `variants`
// only with NET_CARDS_NEW_TYPES on (lib/cards/catalog.ts); worldFrom keeps them apart from `cards`; plansFor adds the birthday, debut and fact cards to
// the pool of a pack of every idol (never a quiz card); the open answer finds a drawn one. With no variants the pool is today's, card for card.
import { describe, expect, it } from 'vitest';

import { buildFixtureCatalog } from '@/lib/cards/ui-fixture';
import { emptyPlayer, lobbyState } from './model';
import { fixtureWorld, seededRng } from './mock-api';
import { openResponseFrom, plansFor, worldFrom } from './server';

import type { CatalogPayload } from '@/lib/cards/types';
import type { UiCard } from '@/lib/cards/ui-types';
import type { World } from './model';

const NOW = Date.parse('2026-12-09T12:00:00Z');
const REQ = { source: 'stock', theme: 'all' } as const;

function withVariants(): { w: World; fact: UiCard; quiz: UiCard } {
  const w = fixtureWorld(buildFixtureCatalog());
  const base = w.cards.find((c) => c.kind === 'idol' && c.rarity === 'C')!;
  const top = Math.max(...w.cards.map((c) => c.n));
  const fact: UiCard = { ...base, n: top + 1, num: `BV1-${top + 1}`, variant: 'fact' };
  const quiz: UiCard = { ...base, n: top + 2, num: `BV1-${top + 2}`, variant: 'quiz' };
  return { w: { ...w, variants: [fact, quiz] }, fact, quiz };
}

const drawn = (w: World, packs: number, seed: number): number[] =>
  (plansFor(w, REQ, null, packs, seededRng(seed), 'all') ?? []).flatMap((p) => [...p.c, p.g, p.u]).filter((n): n is number => n !== null);

describe('the cards of the day of a new type on the server', () => {
  it('worldFrom keeps the variants of the catalog apart from the cards, and lists none when the catalog has none', () => {
    const { w, fact } = withVariants();
    const cat = { cards: w.cards, entities: buildFixtureCatalog().entities, variants: [fact] } as unknown as Pick<CatalogPayload, 'cards' | 'entities'> & Partial<Pick<CatalogPayload, 'variants'>>;
    const out = worldFrom(cat, new Map());
    expect(out.variants?.map((c) => c.n)).toEqual([fact.n]);
    expect(out.cards.some((c) => c.n === fact.n)).toBe(false);
    expect(worldFrom({ ...cat, variants: [] }, new Map()).variants).toBeUndefined();
  });

  it('a fact card of the day can come out of a pack of every idol; a quiz card never does', () => {
    const { w, fact, quiz } = withVariants();
    const ns = drawn(w, 3000, 11);
    expect(ns).toContain(fact.n);
    expect(ns).not.toContain(quiz.n);
  });

  it('with no variants the plans are the plans of today, card for card', () => {
    const { w } = withVariants();
    const plain: World = { ...w };
    delete plain.variants;
    expect(drawn({ ...plain, variants: [] }, 200, 5)).toEqual(drawn(plain, 200, 5));
  });

  it('the open answer finds a drawn card of the day (its edition, its shards when it is a copy)', () => {
    const { w, fact } = withVariants();
    const state = lobbyState({ w, p: emptyPlayer(NOW, 'ada'), now: NOW, odds: false });
    const card = { n: fact.n, isNew: false, completesPair: false, golden: false, guarantee: false };
    const j = { replayed: false, finished: [], owned_before: 10, owned_after: 10,
      packs: [{ id: 'p1', pack_no: 1, source: 'stock' as const, theme: 'all' as const, group: null, golden: false, guarantee: false, new_count: 0, cards: [card] }] };
    const r = openResponseFrom(w, j, state);
    expect(r.packs[0]!.cards[0]!.edition).toBe(fact.edition);
    expect(r.summary.copies).toBe(1);
    expect(r.summary.copiesShards).toBeGreaterThan(0);
  });
});
