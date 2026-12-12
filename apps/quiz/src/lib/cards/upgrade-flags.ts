// KpopCards CARDS-UPGRADE-1 (hour 0, seam S0): the ONE reader of the lot's six flags (docs/design/cards/upgrade-1/CONTRACT.md section 6). Server only:
// the kpopcards layout hands the answer to the provider (the pages read it with components/cards/use-upgrade.ts useUpgrade()), and lane A's routes
// call it per request. Every flag is off by default (flagOn: '1' or 'true' is on). A flag listed in UPGRADE_FLAG_NEEDS reads as off while what it needs
// is off (NET_CARDS_AUTO_SHARDS needs NET_CARDS_V7_OPENING), so the server and every screen always agree.
import { flagOn } from '@/lib/site/registry';

import { UPGRADE_FLAG_NEEDS } from '@/lib/kpopcards/upgrade-contract';

import type { UpgradeFlagKey, UpgradeFlags } from '@/lib/kpopcards/upgrade-contract';

export interface UpgradeEnv {
  readonly NET_CARDS_V7_OPENING?: string | undefined;
  readonly NET_CARDS_RHYTHM?: string | undefined;
  readonly NET_CARDS_AUTO_SHARDS?: string | undefined;
  readonly NET_CARDS_INVITES?: string | undefined;
  readonly NET_CARDS_COLLECTOR?: string | undefined;
  readonly NET_CARDS_NEW_TYPES?: string | undefined;
}

/** The effective flags of the lot. */
export function upgradeFlags(env: UpgradeEnv = process.env as UpgradeEnv): UpgradeFlags {
  const raw: Record<UpgradeFlagKey, boolean> = {
    v7Opening: flagOn(env.NET_CARDS_V7_OPENING),
    rhythm: flagOn(env.NET_CARDS_RHYTHM),
    autoShards: flagOn(env.NET_CARDS_AUTO_SHARDS),
    invites: flagOn(env.NET_CARDS_INVITES),
    collector: flagOn(env.NET_CARDS_COLLECTOR),
    newTypes: flagOn(env.NET_CARDS_NEW_TYPES),
  };
  const out = { ...raw };
  for (const k of Object.keys(raw) as UpgradeFlagKey[]) {
    const needs = UPGRADE_FLAG_NEEDS[k];
    if (out[k] && needs && !needs.every((d) => raw[d])) out[k] = false;
  }
  return Object.freeze(out);
}
