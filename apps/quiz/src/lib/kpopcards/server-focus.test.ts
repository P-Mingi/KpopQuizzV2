// CARDS-UPGRADE-1 (ORCH, review R1-1): the server plans of the group pack. cards_open (132) refuses a group pack ('pack') whose card 2 or 4 is not a card of
// My group when the group has a card in packs of that card's rarity; plansFor must draw them so. The other sources keep today's plans, rng call for rng call.
import { describe, expect, it } from 'vitest';

import { buildFixtureCatalog } from '@/lib/cards/ui-fixture';
import { groupCards, poolCards } from './model';
import { fixtureWorld, seededRng } from './mock-api';
import { indexPool, planKcPack } from './draw';
import { plansFor } from './server';

const FOCUS = { source: 'focus', theme: 'all' } as const;

describe('the plans of the group pack', () => {
  const w = fixtureWorld(buildFixtureCatalog());
  const groups = w.entities.filter((e) => e.kind === 'group' && groupCards(w, e.id).length > 0);
  const rarityOf = new Map(w.cards.map((c) => [c.n, c.rarity] as const));

  it('the fixture has groups to test', () => {
    expect(groups.length).toBeGreaterThan(1);
  });

  it('cards 2 and 4 are cards of My group whenever the group has a card of their rarity, the rule cards_open checks', () => {
    let fromGroup = 0;
    for (const g of groups) {
      const mine = new Set(groupCards(w, g.id).map((c) => c.n));
      const rarities = new Set(groupCards(w, g.id).map((c) => c.rarity));
      for (let seed = 1; seed <= 60; seed++) {
        const plans = plansFor(w, FOCUS, null, 2, seededRng(seed), 'all', g.id);
        expect(plans).not.toBeNull();
        for (const p of plans!) {
          expect(p.c).toHaveLength(5);
          for (const k of [1, 3]) {
            const n = p.c[k]!;
            if (mine.has(n)) fromGroup++;
            else expect(rarities.has(rarityOf.get(n)!), `group ${g.id}, seed ${seed}, card ${k + 1} (${n}) is not the group's though it has its rarity`).toBe(false);
          }
        }
      }
    }
    expect(fromGroup).toBeGreaterThan(0);
  });

  it('a group pack without the stored group gives no plan (the server answers group_none first)', () => {
    expect(plansFor(w, FOCUS, null, 1, seededRng(1), 'all', null)).toBeNull();
  });

  it('the other packs are drawn as before: a pack of the stack is the plan of the whole pool, card for card', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const all = indexPool(poolCards(w));
      const rng = seededRng(seed);
      const before = [planKcPack(all, all, rng), planKcPack(all, all, rng), planKcPack(all, all, rng)];
      expect(plansFor(w, { source: 'stock', theme: 'all' }, null, 3, seededRng(seed), 'all', groups[0]!.id)).toEqual(before);
    }
  });
});
