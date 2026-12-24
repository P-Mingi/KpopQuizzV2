// Bunnyverse Cards, lane B: the ads context of one request, decided on the server (country from the platform header, flags from the env).
// The pages of lane U call it and pass the result to the ad components as a prop. Off or unconfigured: `enabled: false` and nothing is rendered.
import { headers } from 'next/headers';

import { communityOn } from '@/lib/community/flags';
import { adsKnownMinor } from '@/lib/community/server/ads-minor';
import { SITE_ID } from '@/lib/site/registry';

import { adsContext } from './ads';
import { sessionUserId } from './api';
import { adsOffFor } from './ads-exclude';

import type { AdsContext } from './ads';

/**
 * Does the site KNOW this player is under 18? LOT-F F1: with NET_COMMUNITY on, the age band of the community profile decides (lib/community/server/ads-minor.ts):
 * any band under 18 is a minor, a failed read is a minor, signed out or no community profile is not known. NET_COMMUNITY off: false, and nothing is called
 * (no session read, no database read), so the page is today's, byte for byte. The band itself never leaves that module.
 */
async function playerKnownMinor(): Promise<boolean> {
  if (!communityOn()) return false;
  let uid: string | null = null;
  try { uid = await sessionUserId(); } catch { uid = null; }
  return adsKnownMinor(uid);
}

export async function readAdsContext(): Promise<AdsContext> {
  let country: string | null = null;
  try { country = (await headers()).get('x-vercel-ip-country'); } catch { country = null; }
  const ctx = adsContext({
    NET_CARDS_ADS: process.env.NET_CARDS_ADS,
    NEXT_PUBLIC_NET_CARDS_ADS: process.env.NEXT_PUBLIC_NET_CARDS_ADS,
    NEXT_PUBLIC_ADSENSE_PUB_ID: process.env.NEXT_PUBLIC_ADSENSE_PUB_ID,
    NEXT_PUBLIC_CARDS_BANNER_SLOT: process.env.NEXT_PUBLIC_CARDS_BANNER_SLOT,
    NEXT_PUBLIC_CARDS_ADS_TEST: process.env.NEXT_PUBLIC_CARDS_ADS_TEST,
    CARDS_H5_ADS: process.env.CARDS_H5_ADS,
    NET_QUIZ_SIDE_AD_CONSENT_REGIONS: process.env.NET_QUIZ_SIDE_AD_CONSENT_REGIONS,
  }, country, SITE_ID, { knownMinor: await playerKnownMinor() });
  // No ad for an admin and none for a Team account: nothing is drawn (the binder banner, the rewarded button) and the ticket route refuses the same people.
  if (!ctx.enabled) return ctx;
  let uid: string | null = null;
  try { uid = await sessionUserId(); } catch { uid = null; }
  return (await adsOffFor(uid)) ? { ...ctx, enabled: false } : ctx;
}
