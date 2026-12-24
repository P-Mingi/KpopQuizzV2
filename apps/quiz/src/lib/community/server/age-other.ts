// LOT-F F5x: the age class of ANOTHER person (the recipient of a public chat text). Server only: it uses the service-role client and must never be
// imported from client code.
// Why not ads-minor.ts `adsAgeOf`: that one reads through the signed-in session, and the policy cm_profiles_select_own only lets a user read their OWN
// row, so for a recipient it always answered "no row" in production and the engine never knew a minor. Here the row is read with the service role.
// Only the coarse kind ever leaves this file (`adult`, `minor` or `none`), never the band. A read that fails or finds nothing is `none`/throws and the
// callers turn it into "unknown" (fail closed).
import { fakeCommunityIfWanted } from './rpc';

import type { AdsAge } from './ads-minor';

export type OtherAgeBandReader = (userId: string) => Promise<string | null>;

// one import shared by concurrent reads (the recipient and the author are read together)
let supabaseModule: Promise<typeof import('@/lib/supabase/server')> | undefined;

async function defaultReader(userId: string): Promise<string | null> {
  const fake = await fakeCommunityIfWanted();
  if (fake) return fake.cmProfiles.get(userId)?.age_band ?? null;
  const { createServiceRoleClient } = await (supabaseModule ??= import('@/lib/supabase/server'));
  const db = createServiceRoleClient();
  const { data, error } = await db.from('cm_profiles').select('age_band').eq('user_id', userId).limit(1);
  if (error) throw new Error('age_read_failed');
  const row = (data ?? [])[0] as { age_band?: unknown } | undefined;
  return typeof row?.age_band === 'string' ? row.age_band : null;
}

let reader: OtherAgeBandReader = defaultReader;
/** A test replaces the reader (null restores it). Never used by production code. */
export function useOtherAgeBandReader(r: OtherAgeBandReader | null): void { reader = r ?? defaultReader; }

/** The class of one account, whoever is signed in. `none`: no community profile. Throws when the read fails. */
export async function otherAgeOf(userId: string): Promise<AdsAge> {
  const band = await reader(userId);
  if (band === null) return 'none';
  return band === '18p' ? 'adult' : 'minor';
}
