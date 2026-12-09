// KpopCards CARDS-UPGRADE-1, lane C (NET_CARDS_INVITES): /kpopcards/add/<code>, the page behind an invite link (C1 #5). A 404 while the flag is off or when the code is not 8
// characters of the invite alphabet. Always noindex (a person's link, never a search result). The inviter's nickname and up to 3 of their cards come from readPeek.
import { notFound } from 'next/navigation';

import { RhythmInviteLanding } from '@/components/cards/rhythm-invite-landing';
import { cardsFixtureOn, cardsOn } from '@/lib/cards/ui-flag';
import { inviteCodeOk } from '@/lib/cards/rhythm-view';
import { upgradeFlags } from '@/lib/cards/upgrade-flags';
import { robotsFor } from '@/lib/site/indexing';

import type { InvitePeek } from '@/lib/kpopcards/upgrade-contract';
import type { Metadata } from 'next';

// Open-ended hub page: rendered per request, dynamicParams = true (as c/[num]).
export const dynamic = 'force-dynamic';
export const dynamicParams = true;

interface Props { params: Promise<{ code: string }> }

/** The inviter's public peek. Lane A's server-upgrade.ts will give invitePeek(code); until it exists the fixture build answers a fixed example and any other build a link that does not work. */
async function readPeek(code: string): Promise<InvitePeek> {
  if (cardsFixtureOn()) return { code, valid: true, nickname: 'mingi', cards: [] };
  return { code, valid: false, nickname: null, cards: [] };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { code } = await params;
  if (!cardsOn() || !upgradeFlags().invites || !inviteCodeOk(code)) notFound();
  return { title: 'Add a friend on KpopCards', robots: robotsFor(false) };
}

export default async function InviteLandingPage({ params }: Props): Promise<React.ReactElement> {
  const { code } = await params;
  if (!cardsOn() || !upgradeFlags().invites || !inviteCodeOk(code)) notFound();
  return <RhythmInviteLanding peek={await readPeek(code)} />;
}
