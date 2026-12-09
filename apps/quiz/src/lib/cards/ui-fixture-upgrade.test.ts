// CARDS-UPGRADE-1 review fix R1-3: CARDS_UI_FIXTURE_UPGRADE=1 adds one Full Art card and one fact variant card at the end of the fixture catalog; off, nothing changes.
import { afterEach, describe, expect, it, vi } from 'vitest';

import { buildFixtureCatalog, fixtureCatalog, withUpgradeCards } from './ui-fixture';

afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

describe('withUpgradeCards', () => {
  const base = buildFixtureCatalog();
  const lifted = withUpgradeCards(base);
  it('appends exactly two cards after the last number and moves no other card', () => {
    expect(lifted.cards.length).toBe(base.cards.length + 2);
    expect(lifted.cards.slice(0, base.cards.length)).toEqual(base.cards);
    expect(lifted.cards.slice(base.cards.length).map((c) => c.n)).toEqual([base.cards.length + 1, base.cards.length + 2]);
  });
  it('one is a Full Art card, the other a fact card, of two different subjects with a photo', () => {
    const [a, b] = lifted.cards.slice(base.cards.length);
    expect(a!.rarity).toBe('L');
    expect(a!.edition).toBe('full');
    expect(a!.variant).toBeUndefined();
    expect(b!.variant).toBe('fact');
    expect(a!.entity).not.toBe(b!.entity);
    expect(a!.photo).not.toBeNull();
    expect(lifted.entities.find((e) => e.id === a!.entity)!.lockReasons.L).toBeUndefined();
  });
  it('the base catalog is not touched', () => {
    expect(base.cards.some((c) => c.rarity === 'L')).toBe(false);
    expect(base.cards.some((c) => c.variant)).toBe(false);
  });
});

describe('the env flag', () => {
  it('off: the fixture catalog is the plain one', async () => {
    vi.resetModules();
    const m = await import('./ui-fixture');
    expect(m.fixtureCatalog().cards).toEqual(buildFixtureCatalog({ pairs: false, full: false, pano: false }).cards);
    expect(fixtureCatalog().cards.some((c) => c.variant)).toBe(false);
  });
  it('on: the two cards are there', async () => {
    vi.stubEnv('CARDS_UI_FIXTURE_UPGRADE', '1');
    vi.resetModules();
    const m = await import('./ui-fixture');
    const cs = m.fixtureCatalog().cards;
    expect(cs.filter((c) => c.rarity === 'L').length).toBe(1);
    expect(cs.filter((c) => c.variant === 'fact').length).toBe(1);
  });
});
