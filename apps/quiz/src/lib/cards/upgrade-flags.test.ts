// KpopCards CARDS-UPGRADE-1, hour 0: the one reader of the lot's flags (lib/cards/upgrade-flags.ts) and its single dependency rule.
import { describe, expect, it } from 'vitest';

import { UPGRADE_FLAGS_OFF, UPGRADE_FLAG_NAMES } from '@/lib/kpopcards/upgrade-contract';

import { upgradeFlags } from './upgrade-flags';

import type { UpgradeFlagKey } from '@/lib/kpopcards/upgrade-contract';

describe('upgradeFlags', () => {
  it('no variable set: every flag off, the same answer as UPGRADE_FLAGS_OFF', () => {
    expect(upgradeFlags({})).toEqual(UPGRADE_FLAGS_OFF);
  });

  it('each flag alone, with flagOn\'s convention (1 or true on, anything else off)', () => {
    for (const k of Object.keys(UPGRADE_FLAG_NAMES) as UpgradeFlagKey[]) {
      const on = upgradeFlags({ [UPGRADE_FLAG_NAMES[k]]: '1' });
      const expected = k === 'autoShards' ? UPGRADE_FLAGS_OFF : { ...UPGRADE_FLAGS_OFF, [k]: true };
      expect(on, k).toEqual(expected);
      expect(upgradeFlags({ [UPGRADE_FLAG_NAMES[k]]: '0' }), k).toEqual(UPGRADE_FLAGS_OFF);
      expect(upgradeFlags({ [UPGRADE_FLAG_NAMES[k]]: 'yes' }), k).toEqual(UPGRADE_FLAGS_OFF);
    }
  });

  it('NET_CARDS_AUTO_SHARDS reads as off without NET_CARDS_V7_OPENING, on with it', () => {
    expect(upgradeFlags({ NET_CARDS_AUTO_SHARDS: '1' }).autoShards).toBe(false);
    expect(upgradeFlags({ NET_CARDS_AUTO_SHARDS: 'true', NET_CARDS_V7_OPENING: 'true' })).toEqual({ ...UPGRADE_FLAGS_OFF, autoShards: true, v7Opening: true });
  });

  it('all six on', () => {
    const all = Object.fromEntries(Object.values(UPGRADE_FLAG_NAMES).map((n) => [n, '1']));
    expect(Object.values(upgradeFlags(all)).every(Boolean)).toBe(true);
  });
});
