// CARDS-V4 (lot V4-B): the timing table of the v4 opening and its pure rules. The frozen times of the brief (tap to first card 1900 ms; Standard 700,
// Stage 750, Holo 1000, Era 1300, Gold 1800, Full Art 2400; fusion 880; summary 900) are what the kit's verify.cjs measured on a 60 fps virtual clock:
// here the same table, frame by frame. The real copy count of a duplicate (server count, else the wallet, the same card twice, unknown: no number).
import fs from 'node:fs';

import { describe, expect, it } from 'vitest';

import { CUT, FAN, FUSE, HOLD, MAX_FLASHES, SUM, T, cardTags4, copyCounts, fanOrder, fanTag, firstStillMs, flashGate, flashWhite, fuses, nextStillMs, revealPlan, worthLine4 } from './opening4-plan';
import { cardTags } from './opening-plan-v7';
import type { RowV7 } from './opening-plan-v7';

import type { Rarity } from './types';

/** A timeline that lasts `ms` ends on the first 60 fps frame at or after it (the engine runs on rAF). */
const frames = (ms: number): number => Math.ceil(ms / (1000 / 60) - 1e-9) * (1000 / 60);
const near = (ms: number): number => Math.round(ms / 50) * 50;

describe('the frozen times of the v4 opening', () => {
  it('a card from the tap that sends the last one down to the next one still, per edition', () => {
    const want: Record<Rarity, number> = { C: 700, U: 750, R: 1000, SR: 1300, UR: 1800, L: 2400 };
    for (const [r, ms] of Object.entries(want) as [Rarity, number][]) expect(near(frames(nextStillMs(r)))).toBe(ms);
  });
  it('the rip, the throw of the five backs and the first card add up to 1900 ms, three timelines on frames', () => {
    const chain = frames(CUT) + frames(FAN) + frames(revealPlan('C', true, false).D);
    expect(near(chain + 1000 / 60)).toBe(1900);
    expect(firstStillMs('C')).toBe(CUT + FAN + revealPlan('C', true, false).D);
  });
  it('the fusion is 880 ms after a hold, the summary 900 ms', () => {
    expect(FUSE).toBe(880);
    expect(SUM).toBe(900);
    const p = revealPlan('C', false, true);
    expect(p.total - p.D).toBe(HOLD + FUSE);
  });
  it('every moment of a card comes in order: deck in place, leave, land, still', () => {
    for (const r of Object.keys(T) as Rarity[]) {
      const p = revealPlan(r, false, false);
      expect(p.A).toBeLessThan(p.X);
      expect(p.X).toBeLessThan(p.L);
      expect(p.L).toBeLessThan(p.D);
      expect(p.total).toBe(p.D);
    }
  });
  it('a rarer card never lands faster than a commoner one', () => {
    const order: Rarity[] = ['C', 'U', 'R', 'SR', 'UR', 'L'];
    for (let i = 1; i < order.length; i++) expect(nextStillMs(order[i]!)).toBeGreaterThan(nextStillMs(order[i - 1]!));
  });
});

describe('the real copy count of a duplicate', () => {
  it('the server count wins', () => {
    expect(copyCounts([{ n: 7, isNew: false, copy: 4 }], () => 9)).toEqual([{ before: 3, after: 4 }]);
  });
  it('without it, the wallet after the open', () => {
    expect(copyCounts([{ n: 7, isNew: false }], () => 3)).toEqual([{ before: 2, after: 3 }]);
  });
  it('the same card twice in one pack counts x1 to x2, then x2 to x3', () => {
    const rows = [{ n: 7, isNew: false }, { n: 3, isNew: true }, { n: 7, isNew: false }];
    expect(copyCounts(rows, (n) => (n === 7 ? 3 : 1))).toEqual([{ before: 1, after: 2 }, null, { before: 2, after: 3 }]);
  });
  it('a new card and its copy in the same pack: the copy reads x1 to x2', () => {
    const rows = [{ n: 7, isNew: true }, { n: 7, isNew: false }];
    expect(copyCounts(rows, () => 2)).toEqual([null, { before: 1, after: 2 }]);
  });
  it('unknown or not adding up: no number', () => {
    expect(copyCounts([{ n: 7, isNew: false }], () => undefined)).toEqual([null]);
    expect(copyCounts([{ n: 7, isNew: false }], () => 1)).toEqual([null]);
    expect(copyCounts([{ n: 7, isNew: false, copy: 0 }], () => undefined)).toEqual([null]);
  });
  it('a demo pack and a copy turned into shards: no number', () => {
    expect(copyCounts([{ n: 7, isNew: false }], () => 5, { demo: true })).toEqual([null]);
    expect(copyCounts([{ n: 7, isNew: false, converted: true }], () => 5)).toEqual([null]);
  });
  it('a copy turned into shards does not count in the copies still to come', () => {
    const rows = [{ n: 7, isNew: false }, { n: 7, isNew: false, converted: true }];
    expect(copyCounts(rows, () => 2)).toEqual([{ before: 1, after: 2 }, null]);
  });
});

describe('the words under a card and on the fan', () => {
  it('a duplicate with a count shows +1 copy and the count before', () => {
    expect(cardTags4({ r: 'R', isNew: false }, { before: 2, after: 3 })).toEqual([{ kind: 'ed', text: 'Holo' }, { kind: 'dup', text: '+1 copy' }, { kind: 'cnt', text: 'x2' }]);
    expect(fanTag({ r: 'R', isNew: false }, { before: 2, after: 3 })).toBe('x3');
  });
  it('unknown count: +1 copy with no number', () => {
    const t = cardTags4({ r: 'R', isNew: false }, null);
    expect(t.map((x) => x.kind)).toEqual(['ed', 'dup']);
    expect(t.some((x) => /x\d/.test(x.text))).toBe(false);
    expect(fanTag({ r: 'R', isNew: false }, null)).toBe('+1 copy');
  });
  it('new, the guarantees and a completed pair keep today\'s words', () => {
    const t = cardTags4({ r: 'UR', isNew: true, pity: true, pair: true }, null);
    expect(t.map((x) => x.text)).toEqual(['Gold', 'New', 'Completes the pair', 'Gold guarantee']);
  });
  it('a demo card shows only its edition and never fuses', () => {
    expect(cardTags4({ r: 'C', isNew: false }, null, { demo: true })).toEqual([{ kind: 'ed', text: 'Standard' }]);
    expect(fuses({ r: 'C', isNew: false }, { demo: true })).toBe(false);
    expect(fuses({ r: 'C', isNew: false, converted: true })).toBe(false);
    expect(fuses({ r: 'C', isNew: false })).toBe(true);
    expect(fuses({ r: 'C', isNew: true })).toBe(false);
  });
  it('no player word carries a dash, an ellipsis or an emoji', () => {
    const all = [cardTags4({ r: 'L', isNew: true, fullArtGuarantee: true, pair: true, pity: true }, null), cardTags4({ r: 'SR', isNew: false, converted: true, shards: 3 }, null)].flat().map((x) => x.text).join(' ');
    expect(all).not.toMatch(/[\u2013\u2014\u2026]|\p{Extended_Pictographic}/u);
  });
});

describe('the summary fan', () => {
  it('the best card in the middle, the others in order around it', () => {
    expect(fanOrder(['C', 'U', 'R', 'SR', 'L'])).toEqual({ best: 4, pos: [-2, -1, 1, 2, 0] });
    expect(fanOrder(['C', 'UR', 'C', 'C', 'C'])).toEqual({ best: 1, pos: [-2, 0, -1, 1, 2] });
  });
  it('a tie keeps the first of the best', () => {
    expect(fanOrder(['R', 'R', 'C', 'C', 'C']).best).toBe(0);
  });
});

describe('the flash gate (never more than 3 white flashes in any second)', () => {
  it('lets 3 flashes through in one second, blocks the 4th and the 5th with no white at all, then opens again', () => {
    let times: number[] = [];
    const whites: number[] = [];
    for (const at of [0, 100, 200, 300, 900]) {
      const g = flashGate(times, at);
      times = g.times;
      whites.push(flashWhite(g.ok, 1));
    }
    expect(MAX_FLASHES).toBe(3);
    expect(whites).toEqual([1, 1, 1, 0, 0]);
    const later = flashGate(times, 1001);
    expect(later.ok).toBe(true);
    expect(flashWhite(later.ok, 0.9)).toBe(0.9);
  });
  it('a burst of flashes at 60 fps for 2 seconds never plays more than 3 whites in any one second, and a blocked one plays none', () => {
    let times: number[] = [];
    const played: number[] = [];
    for (let k = 0; k < 120; k++) {
      const at = k * (1000 / 60);
      const g = flashGate(times, at);
      times = g.times;
      const w = flashWhite(g.ok, 1);
      expect(w === 0 || w === 1).toBe(true);
      if (w > 0) played.push(at);
    }
    for (const t of played) expect(played.filter((x) => x >= t && x - t < 1000).length).toBeLessThanOrEqual(3);
    expect(played.length).toBe(6);
  });
  it('the stage asks the gate for every flash and plays nothing when it is blocked (no dimmer white)', () => {
    const src = fs.readFileSync(new URL('../../components/cards/o4-stage.ts', import.meta.url), 'utf8');
    expect(src).not.toMatch(/flash\(\)\s*\?/);
    expect(src.match(/flashWhite\(flash\(\), /g)?.length).toBe(4);
    expect(src).toMatch(/function flash\(\): boolean \{ const g = flashGate\(flashes, performance\.now\(\)\);/);
  });
});

describe('the shards line under a kept duplicate (Mingi 2026-12-26: put back beside the count of the merge)', () => {
  const v7 = (r: Rarity, copy: number): RowV7 => ({ r, isNew: false, copy, converted: false, shards: 0, kept: true, wished: false, fullArtGuarantee: false, pity: false, pair: false, name: 'A' });
  it('says today\'s words with the value of one copy of the edition', () => {
    expect(worthLine4({ r: 'R', isNew: false })).toBe('Duplicate kept · worth 5 shards');
    expect(worthLine4({ r: 'C', isNew: false, copy: 0 })).toBe('Duplicate kept · worth 1 shard');
    // Mingi 2026-12-26 (second decision): the line drops the count, the chip says it
    expect(worthLine4({ r: 'L', isNew: false, copy: 3 })).toBe('Duplicate kept · worth 80 shards');
  });
  it('is word for word the line of today\'s opening for the same card without its count, for every edition and copy; today\'s line keeps its count', () => {
    for (const r of ['C', 'U', 'R', 'SR', 'UR', 'L'] as const) for (const copy of [0, 2, 5]) {
      const today = cardTags(v7(r, 0), false).find((t) => t.kind === 'dup')!.text;
      expect(worthLine4({ r, isNew: false, copy }), `${r} ${copy}`).toBe(today);
      expect(worthLine4({ r, isNew: false, copy })).not.toMatch(/x\d/);
    }
    expect(cardTags(v7('U', 2), false).find((t) => t.kind === 'dup')!.text).toBe('Duplicate kept · x2 · worth 2 shards');
  });
  it('sits beside the real count of the merge, which stays (the number, else +1 copy)', () => {
    expect(cardTags4({ r: 'R', isNew: false }, { before: 2, after: 3 }).map((t) => t.text)).toEqual(['Holo', '+1 copy', 'x2']);
    expect(cardTags4({ r: 'R', isNew: false }, null).map((t) => t.text)).toEqual(['Holo', '+1 copy']);
    expect(worthLine4({ r: 'R', isNew: false })).not.toBe('');
  });
  it('is absent for a new card, a copy the server turned into shards, and a demo', () => {
    expect(worthLine4({ r: 'R', isNew: true })).toBe('');
    expect(worthLine4({ r: 'R', isNew: false, converted: true, shards: 5 })).toBe('');
    expect(worthLine4({ r: 'R', isNew: false }, { demo: true })).toBe('');
  });
});
