// LOT-F F3 point 2: who a public chat text is written to, and the age band of that person and of the author, for the engine (`FilterContext.recipient`
// and `author`). Server only. The band is read once here (age-other.ts, service role, `cm_profiles.age_band`) and only ever becomes `minor`, `adult` or
// nothing: it never reaches a response, a message, a span, a journal row or a log (the engine keeps it too).
//
// Public chat (AGE-ORACLE): a text has a target as soon as it replies to someone else or holds at least one mention, however many and whether or
// not each one resolves to a member. With a target the recipient is always set: a mention that resolves to no member, a person without a community
// profile and a failed read all give `unknown`, so the sender cannot tell the bands apart (no membership oracle either). The band the engine gets is the
// youngest of the reply target and the mentions (minor, then unknown, then adult): it only steers what the sender cannot see. A read never blocks a
// send and is never logged. In a DM (a later lot) the same read gives `unknown` instead, which the engine treats as a minor (`dmAgeKind`).
import { otherAgeOf } from './age-other';
import { cmService } from './rpc';

import type { AgeBandKind } from '../filters';

/** One person: `minor` (any band under 18), `adult` (18 and over), `undefined` when there is no profile or the read failed. Never throws. */
export async function publicAgeKind(userId: string): Promise<AgeBandKind | undefined> {
  try {
    const a = await otherAgeOf(userId);
    return a === 'none' ? undefined : a;
  } catch {
    return undefined;
  }
}

/** DM use: a missing profile or a failed read is `unknown` (the engine treats it as `minor`). Never throws. */
export async function dmAgeKind(userId: string): Promise<AgeBandKind> {
  try {
    const a = await otherAgeOf(userId);
    return a === 'none' ? 'unknown' : a;
  } catch {
    return 'unknown';
  }
}

/** At most this many distinct people are read per text; the rest count as `unknown` (as loud as a minor), so a crowd of mentions hides nobody. */
export const TARGET_READ_CAP = 5;

/** Who a public chat text is written to: nobody (`target` false), or a target with the members found (`ids`) and whether some mention resolved to nobody. */
export interface Targets { target: boolean; ids: string[]; unresolved: boolean }
const NOBODY: Targets = { target: false, ids: [], unresolved: false };

/**
 * Who a chat text is written to. `replyTo` (a message id): its author, unless that is the author themselves. Every mention is a target too: the members
 * the mentions resolved to (never the author), and `unresolved` when some mention is no member. Never throws.
 */
export async function recipientOf(o: { authorId: string; replyTo?: number; mentions: ReadonlyMap<string, { user_id: string }>; mentionCount: number }): Promise<Targets> {
  const ids = new Set<string>();
  let target = false;
  if (o.replyTo !== undefined) {
    try {
      const m = await cmService().call('cm_message_out', { p_message: o.replyTo });
      const id = m?.author?.id;
      if (id && id !== o.authorId) { ids.add(id); target = true; }
    } catch { /* the reply could not be read: the mentions decide */ }
  }
  if (o.mentionCount >= 1) {
    target = true;
    for (const v of o.mentions.values()) if (v.user_id !== o.authorId) ids.add(v.user_id);
  }
  if (!target) return NOBODY;
  return { target: true, ids: [...ids].sort(), unresolved: o.mentionCount > o.mentions.size };
}

/** The youngest of some bands: `minor` first, then `unknown`, then `adult` (the engine escalates minor and unknown alike). */
export function youngestOf(kinds: readonly AgeBandKind[]): AgeBandKind {
  return kinds.includes('minor') ? 'minor' : kinds.includes('unknown') ? 'unknown' : 'adult';
}

/** `{ recipient, author }` of the filter context for a public chat text. Both omitted without a target (no age read at all). A bare id is one target. */
export async function ageContextFor(authorId: string, to: Targets | string | null): Promise<{ recipient?: AgeBandKind; author?: AgeBandKind }> {
  const t: Targets = to === null ? NOBODY : typeof to === 'string' ? { target: true, ids: [to], unresolved: false } : to;
  if (!t.target) return {};
  const read = t.ids.slice(0, TARGET_READ_CAP);
  const [bands, author] = await Promise.all([Promise.all(read.map((id) => publicAgeKind(id))), publicAgeKind(authorId)]);
  // A person with no profile, a failed read, a mention that is no member and the people past the cap are `unknown`: judged like any other target, escalated like a minor (invisible).
  const kinds: AgeBandKind[] = bands.map((b) => b ?? 'unknown');
  if (t.unresolved || t.ids.length > TARGET_READ_CAP || kinds.length === 0) kinds.push('unknown');
  return { recipient: youngestOf(kinds), ...(author ? { author } : {}) };
}
