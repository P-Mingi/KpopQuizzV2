// KpopCards CARDS-UPGRADE-1 (hour 0, seam S0): how a screen reads the lot's flags and the client of the lot's new routes. Always through these hooks,
// never `useCards().upgrade` directly: a component test written before the lot mocks the provider with a context that has neither field, and the
// hooks read that as every flag off and no client, which is today's UI (docs/design/cards/upgrade-1/CONTRACT.md section 6).
import { UPGRADE_FLAGS_OFF } from '@/lib/kpopcards/upgrade-contract';

import { useCards } from './cards-provider';

import type { KpopCardsUpgradeApi, UpgradeFlags } from '@/lib/kpopcards/upgrade-contract';
import type { CardsCtx } from './cards-provider';

/** The effective flags of the lot (all off when the provider does not carry them). */
export function useUpgrade(): UpgradeFlags {
  return (useCards() as Partial<CardsCtx>).upgrade ?? UPGRADE_FLAGS_OFF;
}

/** The client of the lot's new routes (lane A wires it in the provider: the mock in a development fixture, the fetch client otherwise); null until then. */
export function useUpgradeApi(): KpopCardsUpgradeApi | null {
  return (useCards() as Partial<CardsCtx>).kcu ?? null;
}

/** The Friends panel shows when NET_CARDS_SOCIAL_HIDDEN is off, or when NET_CARDS_INVITES is on (spec B: the panel comes back with the invite link).
 *  The "Everyone" ranking keeps following NET_CARDS_SOCIAL_HIDDEN alone. */
export function friendsPanelOn(socialHidden: boolean, flags: UpgradeFlags): boolean {
  return !socialHidden || flags.invites;
}
