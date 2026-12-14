// Bunnyverse Cards, lane B: the ads context of one request, decided on the server (country from the platform header, flags from the env).
// The pages of lane U call it and pass the result to the ad components as a prop. Off or unconfigured: `enabled: false` and nothing is rendered.
import { headers } from 'next/headers';

import { communityOn } from '@/lib/community/flags';
import { SITE_ID } from '@/lib/site/registry';
import { createServerClient } from '@/lib/supabase/server';

import { adsContext } from './ads';
import { sessionUserId } from './api';
import { adsOffFor } from './ads-exclude';

import type { AdsContext } from './ads';

/**
 * Does the site KNOW this player is under 18? Without the community the site holds no age of any player (no birth date, no age question at sign-up), so
 * nobody is a known minor: false, and NO database call, so production is unchanged while NET_COMMUNITY is off.
 * With NET_COMMUNITY on, the community asks for a month and year of birth when someone joins and keeps only a private age band in cm_profiles (C01-core.sql:
 * 'u13', '13_14', '15_17', '18p'). The signed-in player's own row is read with their own session (policy cm_profiles_select_own); any band other than '18p'
 * is a known minor. A player with no row, or no session, has told us no age: not a known minor. If the read FAILS (auth server, table missing, network),
 * the answer is true when the community is on: fail closed for a minor, so the ads stay non personalised rather than personalised by mistake (CM-1b CMB2:
 * the privacy draft promises no personalised ads for a player known to be under 18).
 */
export async function playerKnownMinor(): Promise<boolean> {
  if (!communityOn()) return false;
  try {
    const supabase = await createServerClient();
    const { data: auth } = await supabase.auth.getUser();
    const uid = auth?.user?.id;
    if (!uid) return false;
    const { data, error } = await supabase.from('cm_profiles').select('age_band').eq('user_id', uid).maybeSingle();
    if (error) return true;
    const band = (data as { age_band?: unknown } | null)?.age_band;
    return band === undefined || band === null ? false : band !== '18p';
  } catch {
    return true;
  }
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
  }, country, SITE_ID, { knownMinor: await playerKnownMinor() });
  // No ad for an admin and none for a Team account: nothing is drawn (the binder banner, the rewarded button) and the ticket route refuses the same people.
  if (!ctx.enabled) return ctx;
  let uid: string | null = null;
  try { uid = await sessionUserId(); } catch { uid = null; }
  return (await adsOffFor(uid)) ? { ...ctx, enabled: false } : ctx;
}
