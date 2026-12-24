// LOT-F F1: does the site KNOW this account is under 18, for the ad requests. Server only.
// The age band lives in cm_profiles.age_band (own row readable by its owner, policy cm_profiles_select_own). It is read here and never leaves this file:
// callers get a yes or no, never the band (no response, log or analytics event holds it).
//   - NET_COMMUNITY off: false, and nothing is read (no session, no database call).
//   - Signed out, or signed in with no community profile (never onboarded): not known, false.
//   - Any band other than 18p (u13, 13_14, 15_17, or a value this code does not know): minor.
//   - A failed read: minor (fail closed).
import { communityOn } from '../flags';

import { fakeCommunityIfWanted } from './rpc';

/** `none`: no community profile. `adult`: 18p. `minor`: any other band. Throws when the read fails. */
export type AdsAge = 'none' | 'adult' | 'minor';

export type AgeBandReader = (userId: string) => Promise<string | null>;

async function defaultReader(userId: string): Promise<string | null> {
  const fake = await fakeCommunityIfWanted();
  if (fake) return fake.cmProfiles.get(userId)?.age_band ?? null;
  const { createServerClient } = await import('@/lib/supabase/server');
  const db = await createServerClient();
  const { data, error } = await db.from('cm_profiles').select('age_band').eq('user_id', userId).limit(1);
  if (error) throw new Error('age_read_failed');
  const row = (data ?? [])[0] as { age_band?: unknown } | undefined;
  return typeof row?.age_band === 'string' ? row.age_band : null;
}

let reader: AgeBandReader = defaultReader;
/** A test replaces the reader (null restores it). Never used by production code. */
export function useAgeBandReader(r: AgeBandReader | null): void { reader = r ?? defaultReader; }

/** The class of one account. Throws when the read fails; the callers below turn that into "minor". */
export async function adsAgeOf(userId: string): Promise<AdsAge> {
  const band = await reader(userId);
  if (band === null) return 'none';
  return band === '18p' ? 'adult' : 'minor';
}

/**
 * The one answer the ad layer needs: true for a known minor, a failed read included. False for flag off (zero calls), signed out and no community profile.
 * `userId` is the verified user, or null.
 */
export async function adsKnownMinor(userId: string | null): Promise<boolean> {
  if (!communityOn()) return false;
  if (!userId) return false;
  try {
    return (await adsAgeOf(userId)) === 'minor';
  } catch {
    return true;
  }
}
