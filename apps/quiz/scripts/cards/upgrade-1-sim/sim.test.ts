// CARDS-UPGRADE-1 lane G: the simulation is deterministic and keeps the rules it measures. A small seeded case, a few seconds.
import { describe, expect, it } from 'vitest';

import { seededRng } from '../../../src/lib/kpopcards/mock-api';
import { CRAFT_PRICES, FULL_ART_GUARANTEE_PACKS } from '../../../src/lib/kpopcards/upgrade-contract';
import {
  CATALOG_COUNTS, CHECKPOINTS, RARITY_ORDER, behaviourAt, buildCatalog, mixSeed, playPlayer, rngOf, runScenario,
} from './sim-core';

describe('simulation of the upgrade economy', () => {
  const cat = buildCatalog();

  it('the generator is the one of mock-api.ts', () => {
    const a = rngOf(77);
    const b = seededRng(77);
    for (let i = 0; i < 200; i++) expect(a(1000)).toBe(b(1000));
  });

  it('the catalog has the live per-rarity counts and 1,050 cards', () => {
    expect(cat.cards.length).toBe(1050);
    for (const r of RARITY_ORDER) expect(cat.counts[r]).toBe(CATALOG_COUNTS[r]);
    expect(buildCatalog()).toBe(cat);
  });

  it('the same seed gives the same result, another seed another one', () => {
    const run = (seed: number) => runScenario(cat, { name: 't', behaviour: behaviourAt('mid'), players: 3, seed, maxPacks: 520 });
    const a = JSON.stringify(run(5));
    expect(JSON.stringify(run(5))).toBe(a);
    expect(JSON.stringify(run(6))).not.toBe(a);
  }, 60_000);

  it('invariants: no negative shards, distinct cards never above the catalog, crafts paid at the price', () => {
    for (const level of ['low', 'mid', 'high'] as const) {
      for (const size of [5, 13]) {
        const r = playPlayer(cat, { seed: mixSeed(9, size), behaviour: behaviourAt(level), groupSize: size, maxPacks: 520 });
        for (const n of CHECKPOINTS) {
          const s = r.snaps[n];
          expect(s, `${level} ${size} at ${n}`).toBeDefined();
          if (!s) continue;
          expect(s.freeHeld).toBeGreaterThanOrEqual(0);
          expect(s.keptHeld).toBeGreaterThanOrEqual(0);
          expect(s.freeEarned).toBeGreaterThanOrEqual(s.freeHeld);
          expect(s.keptEarned).toBeGreaterThanOrEqual(s.keptHeld);
          expect(s.distinct).toBeLessThanOrEqual(cat.cards.length);
          expect(s.distinct).toBe(s.pulled + s.crafted);
          expect(s.craftSpent).toBeGreaterThanOrEqual(s.crafted * CRAFT_PRICES.C);
          expect(s.packs).toBe(n);
        }
      }
    }
  }, 60_000);

  it('the Full Art guarantee is met by its pack: no run of 100 packs without a Full Art card', () => {
    const r = playPlayer(cat, { seed: mixSeed(3), behaviour: behaviourAt('high'), groupSize: 5, maxPacks: 1500 });
    let prev = 0;
    for (const p of r.fullArtPacks) {
      expect(p - prev).toBeLessThanOrEqual(FULL_ART_GUARANTEE_PACKS);
      prev = p;
    }
    expect(r.totalPacks - prev).toBeLessThan(FULL_ART_GUARANTEE_PACKS);
    for (const g of r.guaranteePacks) expect(r.fullArtPacks).toContain(g);
    // Each fire comes exactly 100 packs after the Full Art pack before it (or after the start).
    for (const g of r.guaranteePacks) {
      const before = r.fullArtPacks.filter((p) => p < g).pop() ?? 0;
      expect(g - before).toBe(FULL_ART_GUARANTEE_PACKS);
    }
  }, 60_000);

  it('without crafting the player never owns a card he did not pull', () => {
    const r = playPlayer(cat, { seed: mixSeed(4), behaviour: behaviourAt('mid'), groupSize: 5, maxPacks: 120, craft: false });
    const s = r.snaps[100];
    expect(s?.crafted).toBe(0);
    expect(s?.distinct).toBe(s?.pulled);
  });

  it('bias 0 up to pack 100 gives more new cards than the bias from pack 1', () => {
    const run = (biasFreeThrough: number) => runScenario(cat, { name: 'b', behaviour: behaviourAt('mid'), players: 12, seed: 11, maxPacks: 100, biasFreeThrough });
    expect(run(100).checkpoints[100]!.pulled.p50).toBeGreaterThan(run(0).checkpoints[100]!.pulled.p50);
  }, 60_000);
});
