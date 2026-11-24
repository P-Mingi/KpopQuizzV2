// COMMUNITY-1, lane C (CMC). What a write RPC asks the route to do after the database write (CONTRACT.md section 4, "effects").
// Realtime (`n` pings, `k` kicks, `m` and `d` for chat rooms) is lane B's `send.ts` (`dispatch`): the default sender. A route of this lane
// never fails because a send failed, and never sends from a guess: only from the `effects` of the result (correction 8: the `n` ping of a
// reply to a comment is in `effects.pings` of `cm_comment`). A test registers its own sender and reads `lastEffects`.

import type { CmEffects } from '../contract.types';

import { dispatch } from './send';

export type EffectSender = (effects: CmEffects) => Promise<void>;

let sender: EffectSender | null = null;
let last: CmEffects | null = null;

/** Lane B registers its sender once (lib/community/server/send.ts); a test registers its own. */
export function setEffectSender(fn: EffectSender | null): void { sender = fn; }
export function lastEffects(): CmEffects | null { return last; }

export async function applyEffects(effects: CmEffects | undefined): Promise<void> {
  if (!effects) return;
  last = effects;
  try {
    await (sender ?? ((fx: CmEffects) => dispatch(fx)))(effects);
  } catch {
    // never fail the write
  }
}
