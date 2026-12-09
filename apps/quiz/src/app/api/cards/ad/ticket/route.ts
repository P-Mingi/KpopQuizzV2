// Bunnyverse Cards: POST /api/cards/ad/ticket -> { ticket } before a rewarded ad, or 409 { error: 'limit' | 'disabled' }.
// Single use: ad/claim (50 kept shards) spends it once (ad/grant is retired). Ads are off (disabled) unless NET_CARDS_ADS is on and CARDS_ADS_PER_DAY is above 0.
// Launch polish: no ticket either (limit) once the player has had today's ads (CARDS_AD_REWARDS_PER_DAY, else CARDS_AD_PACKS_PER_DAY), so no ad is shown for nothing.
import { guard, json, limits } from '@/lib/cards/api';
import { adRewardsPerDay } from '@/lib/cards/ad-reward';
import { adsOffFor } from '@/lib/cards/ads-exclude';
import { cardsAdsOn } from '@/lib/cards/flags';
import { parisDayOf } from '@/lib/cards/rules';

import type { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest): Promise<NextResponse> {
  const g = await guard(req, { write: true });
  if (!g.ok) return g.res;
  // No ad for an admin or a Team account: the same answer as ads off. (A Team account is also stopped by the guard above, 403 editorial_account.)
  if (!cardsAdsOn() || (await adsOffFor(g.userId))) return json({ error: 'disabled' }, 409);
  const today = parisDayOf(Date.now());
  const { data: ev, error: ee } = await g.db.from('cards_ad_events').select('transaction_id').eq('user_id', g.userId).eq('paris_day', today).eq('granted', true);
  if (ee) return json({ error: 'server' }, 500);
  if (((ev ?? []) as unknown[]).length >= adRewardsPerDay({ CARDS_AD_REWARDS_PER_DAY: process.env.CARDS_AD_REWARDS_PER_DAY, CARDS_AD_PACKS_PER_DAY: process.env.CARDS_AD_PACKS_PER_DAY })) return json({ error: 'limit' }, 409);
  const { data, error } = await g.db.rpc('cards_issue_ticket', {
    p_user: g.userId,
    p_now: new Date().toISOString(),
    p_ads_limit: limits().ads,
  });
  if (error) return json({ error: 'server' }, 500);
  if (!data) return json({ error: 'limit' }, 409);
  return json({ ticket: data as string });
}
