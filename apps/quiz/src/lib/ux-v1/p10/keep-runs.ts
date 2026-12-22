// UX-1 T9: the end of "Keep these N quizzes, sign in". Back on /me signed in, the passport's actions call this once:
// the existing claim (POST /api/claim-runs, the same payload as the quiz page's "Sign in to save") puts this
// browser's runs on the account. Client only (reads this browser's id; never creates one).

import { peekAnonId } from '@/lib/anon-id';
import { BASE_PATH } from '@/lib/site/client-base-path';

import type { ClaimRefusal } from '@/lib/analytics';

export type KeepOutcome =
  | { kind: 'kept'; moved: number }
  | { kind: 'refused'; reason: ClaimRefusal };

export async function keepDeviceRuns(doFetch: typeof fetch = fetch): Promise<KeepOutcome> {
  const anonId = peekAnonId();
  try {
    const res = await doFetch(`${BASE_PATH}/api/claim-runs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(anonId ? { anonId } : {}),
    });
    if (res.status === 401) return { kind: 'refused', reason: 'sign_in_required' };
    if (res.status === 403) return { kind: 'refused', reason: 'anon_id_mismatch' };
    if (!res.ok) return { kind: 'refused', reason: 'error' };
    const d = (await res.json()) as { claimed?: { plays?: unknown }; reason?: unknown };
    const moved = typeof d?.claimed?.plays === 'number' && d.claimed.plays > 0 ? d.claimed.plays : 0;
    if (moved > 0) return { kind: 'kept', moved };
    return { kind: 'refused', reason: d?.reason === 'no_browser_id' ? 'no_browser_id' : 'nothing_to_claim' };
  } catch {
    return { kind: 'refused', reason: 'error' };
  }
}
