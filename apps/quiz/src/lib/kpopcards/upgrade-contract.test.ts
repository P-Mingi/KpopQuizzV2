// KpopCards CARDS-UPGRADE-1, hour 0: the frozen constants of upgrade-contract.ts equal the owner's decisions of 2026-12-08 (prices, the Full Art guarantee,
// the duplicate bias), and the flags, error codes, routes and pages of the contract are consistent with the rest of the code.
import { describe, expect, it } from 'vitest';

import { KC_ROUTE_PATTERNS, kcPath } from '../cards/kc-paths';
import { RARITIES, RARITY_LABEL, SHARDS } from '../cards/rules';
import { O1_FLAGS } from '../site/registry';

import { ERROR_STATUS, KC } from './contract';
import {
  CARD_VARIANTS, COPY_SHARDS, CRAFT_PRICES, DUP_BIAS_RULE, FULL_ART_GUARANTEE_PACKS, FULL_ART_PICK_ORDER, OPEN_PACKS, UPGRADE_COPY, UPGRADE_ERROR_STATUS, UPGRADE_FLAGS_OFF,
  UPGRADE_FLAG_NAMES, UPGRADE_LIMITS, UPGRADE_PAGES, UPGRADE_ROUTES, UPGRADE_SHARE_IMAGE, WELCOME_GIFTS, WISHLIST_CAP,
} from './upgrade-contract';

/** The bias a pack is drawn with, read from the frozen rule (the test's own reading, the rule itself has no logic). */
const biasOf = (packNo: number): number => (packNo <= DUP_BIAS_RULE.freeThroughPack ? 0 : DUP_BIAS_RULE.after);

describe('the owner decisions of 2026-12-08', () => {
  it('decision 3: craft prices Standard 100, Stage 150, Holo 300, Era 600, Gold 1500, Full Art 6400 (Full Art craftable)', () => {
    const byName = Object.fromEntries(RARITIES.map((r) => [RARITY_LABEL[r], CRAFT_PRICES[r]]));
    expect(byName).toEqual({ Standard: 100, Stage: 150, Holo: 300, Era: 600, Gold: 1500, 'Full Art': 6400 });
  });

  it('decision 4: a Full Art guarantee every 100 packs, picked wish list, then My group, then any missing, then random', () => {
    expect(FULL_ART_GUARANTEE_PACKS).toBe(100);
    expect([...FULL_ART_PICK_ORDER]).toEqual(['wish', 'group', 'missing', 'random']);
  });

  it('decision 2: bias 0 for the first 100 packs, then today\'s rule (126: the constant 0.35) from pack 101', () => {
    for (const n of [1, 2, 6, 50, 99, 100]) expect(biasOf(n), `pack ${n}`).toBe(0);
    for (const n of [101, 102, 150, 500, 5000]) expect(biasOf(n), `pack ${n}`).toBe(0.35);
    expect(DUP_BIAS_RULE.after).toBe(KC.DUP_BIAS);
  });

  it('decision 7: a converted copy gives today\'s SHARDS (C 1, U 2, R 5, SR 12, UR 30, L 80), Gold and Full Art included', () => {
    expect(COPY_SHARDS).toEqual({ C: 1, U: 2, R: 5, SR: 12, UR: 30, L: 80 });
    expect(COPY_SHARDS).toEqual(SHARDS);
  });

  it('section C: the wishlist cap is 100; Open all covers 2 to 5 packs', () => {
    expect(WISHLIST_CAP).toBe(100);
    expect(OPEN_PACKS).toEqual({ min: 1, max: 5, openAllFrom: 2 });
  });

  it('section E: the four new card types, the values of cards_catalog.variant (141)', () => {
    expect([...CARD_VARIANTS]).toEqual(['birthday', 'debut', 'quiz', 'fact']);
  });

  it('the welcome week is 7 gifts, days 1 to 7 in order, each a pack or shards', () => {
    expect(WELCOME_GIFTS.map((g) => g.day)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    for (const g of WELCOME_GIFTS) expect(g.packs + g.shards, `day ${g.day}`).toBeGreaterThan(0);
  });
});

describe('flags', () => {
  it('six server flags of lane CARDS, in O1_FLAGS right after NET_CARDS_SOCIAL_HIDDEN, all off by default', () => {
    const names = Object.values(UPGRADE_FLAG_NAMES);
    expect(names).toEqual(['NET_CARDS_V7_OPENING', 'NET_CARDS_RHYTHM', 'NET_CARDS_AUTO_SHARDS', 'NET_CARDS_INVITES', 'NET_CARDS_COLLECTOR', 'NET_CARDS_NEW_TYPES']);
    const at = O1_FLAGS.findIndex((f) => f.name === 'NET_CARDS_SOCIAL_HIDDEN');
    expect(O1_FLAGS.slice(at + 1, at + 7).map((f) => f.name)).toEqual(names);
    for (const n of names) expect(O1_FLAGS.find((f) => f.name === n)).toEqual({ name: n, scope: 'server', lane: 'CARDS', reserved: false });
    expect(Object.values(UPGRADE_FLAGS_OFF).every((v) => v === false)).toBe(true);
    expect(Object.keys(UPGRADE_FLAGS_OFF)).toEqual(Object.keys(UPGRADE_FLAG_NAMES));
  });
});

describe('errors, routes and pages', () => {
  it('every error code of the lot is in ERROR_STATUS with the same status', () => {
    for (const [code, status] of Object.entries(UPGRADE_ERROR_STATUS)) expect(ERROR_STATUS[code as keyof typeof ERROR_STATUS], code).toBe(status);
  });

  it('every new route is under /api/cards, unique, flag-gated, and every write has a known rate bucket', () => {
    const seen = new Set<string>();
    for (const [name, r] of Object.entries(UPGRADE_ROUTES)) {
      expect(r.path.startsWith('/api/cards/'), name).toBe(true);
      const id = `${r.method} ${r.path}`;
      expect(seen.has(id), id).toBe(false);
      seen.add(id);
      expect(Object.keys(UPGRADE_FLAG_NAMES), name).toContain(r.flag);
      if (r.method === 'POST') {
        expect('write' in r && r.write, name).toBe(true);
        const bucket = 'bucket' in r ? r.bucket : undefined;
        expect(bucket === 'write' || (bucket !== undefined && bucket in UPGRADE_LIMITS), `${name}: ${String(bucket)}`).toBe(true);
      }
    }
    expect(UPGRADE_SHARE_IMAGE.path).toBe('/api/cards/share/{n}');
  });

  it('the new pages are in the route map, and kcPath.open gives the same address as before for 1 and 5 packs', () => {
    expect(KC_ROUTE_PATTERNS).toContain(UPGRADE_PAGES.add);
    expect(KC_ROUTE_PATTERNS).toContain(UPGRADE_PAGES.wishlist);
    expect(kcPath.open('all')).toBe('/kpopcards/open/all');
    expect(kcPath.open('girls', 5)).toBe('/kpopcards/open/girls?packs=5');
    expect(kcPath.open('all', 3)).toBe('/kpopcards/open/all?packs=3');
    expect(kcPath.open('group')).toBe(UPGRADE_PAGES.openGroup);
    expect(kcPath.add('ABCD2345')).toBe('/kpopcards/add/ABCD2345');
    expect(kcPath.wishlist).toBe(UPGRADE_PAGES.wishlist);
  });

  it('the fixed texts carry no em dash, en dash or ellipsis', () => {
    for (const [k, v] of Object.entries(UPGRADE_COPY)) expect(v, k).not.toMatch(/[\u2013\u2014\u2026]|\.\.\./);
  });
});
