// LOT-F F3 point 2: who a public chat text is written to, and the age band of that person and of the author, for the engine (`FilterContext.recipient`
// and `author`). Server only. The band is read once here (age-other.ts, service role, `cm_profiles.age_band`) and only ever becomes `minor`, `adult` or
// nothing: it never reaches a response, a message, a span, a journal row or a log (the engine keeps it too).
//
// Public chat: the recipient is the person replied to or, without a reply, the only person mentioned; with none or several the recipient is left
// undefined (no age rule, today's behaviour). With a target the recipient is always set: a read that fails, or a person without a community profile,
// gives `unknown`, so the sender cannot tell the bands apart (AGE-ORACLE). A read never blocks a send and is never logged. In a DM (a later lot) the same read gives `unknown` instead, which the engine treats as a minor
// (`dmAgeKind`).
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

/**
 * The user a chat text is written to. `replyTo` (a message id) wins: its author. Else the only mention that resolved to a member, when the
 * text holds exactly one candidate. Never the author themselves. Never throws.
 */
export async function recipientOf(o: { authorId: string; replyTo?: number; mentions: ReadonlyMap<string, { user_id: string }>; mentionCount: number }): Promise<string | null> {
  if (o.replyTo !== undefined) {
    try {
      const m = await cmService().call('cm_message_out', { p_message: o.replyTo });
      const id = m?.author?.id;
      if (id) return id === o.authorId ? null : id;
    } catch { /* the reply could not be read: fall back to the mentions */ }
  }
  if (o.mentionCount === 1 && o.mentions.size === 1) {
    const id = [...o.mentions.values()][0]!.user_id;
    return id === o.authorId ? null : id;
  }
  return null;
}

/** `{ recipient, author }` of the filter context for a public chat text. Both omitted without a recipient (no age read at all). */
export async function ageContextFor(authorId: string, recipientId: string | null): Promise<{ recipient?: AgeBandKind; author?: AgeBandKind }> {
  if (!recipientId) return {};
  const [recipient, author] = await Promise.all([publicAgeKind(recipientId), publicAgeKind(authorId)]);
  // A target with no profile, or a failed read, is `unknown`: judged like any other target, escalated like a minor (invisible).
  return { recipient: recipient ?? 'unknown', ...(author ? { author } : {}) };
}
