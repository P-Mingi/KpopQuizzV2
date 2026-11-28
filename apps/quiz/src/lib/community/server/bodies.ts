// COMMUNITY-1, lane C (CMC). The strict request bodies of the lane's routes (contract.types.ts: PostBodyIn, CommentBodyIn, ...), on lane D's `shape.ts`.
import { isoTime, nested, pattern, uuid } from './body-checks';
import { any, arr, bool, int, lit, nullable, obj, opt, str } from './shape';

export const postBody = obj({
  flair: str(1, 32),
  title: str(1, 200),
  body: any,
  summary: opt(str(0, 700)),
  cover: opt(nullable(any)),
  spoiler_arc_ord: opt(nullable(int(0, 10000))),
  series_group_id: opt(nullable(int(1))),
  search_opt_in: opt(bool),
  poll: opt(nested(obj({ options: arr(str(1, 200), 2, 6), closes_at: isoTime }))),
});

/** PATCH of a post: the same fields (a flair change is a staff action, a poll cannot be added later). */
export const postEditBody = obj({
  flair: opt(str(1, 32)),
  title: str(1, 200),
  body: any,
  summary: opt(nullable(str(0, 700))),
  cover: opt(nullable(any)),
  spoiler_arc_ord: opt(nullable(int(0, 10000))),
  search_opt_in: opt(bool),
});

export const gifInput = obj({ p: lit('klipy', 'fixture'), id: pattern(/^[A-Za-z0-9_-]+$/, 1, 64), alt: opt(str(0, 100)), spoiler: opt(bool) });

export const commentBody = obj({ parent_id: opt(int(1)), body: opt(str(1, 4000)), gif: opt(nested(gifInput)) });
export const editBody = obj({ body: str(0, 4000), remove_gif: opt(bool), post_id: opt(int(1)) });
export const heartBody = obj({ target_type: lit('post', 'comment'), target_id: int(1), on: bool });
export const voteBody = obj({ option_id: int(0, 100) });
export const blocksBody = obj({ other: uuid, kind: lit('mute', 'block'), on: bool });
export const requestBody = obj({ target: pattern(/^[a-z0-9-]+$/, 1, 80), on: bool, would_moderate: opt(bool) });
export const eventBody = obj({
  space: int(1), id: opt(int(1)), kind: lit('office_hours', 'quiz_night', 'comeback', 'episode', 'other'),
  title: str(1, 120), body: opt(str(0, 700)), starts_at: isoTime, ends_at: isoTime, channel: opt(int(1)),
  live_room_code: opt(pattern(/^[A-Z0-9]+$/, 1, 12)), status: opt(lit('scheduled', 'cancelled', 'done')), spoiler_room: opt(bool), cancel_note: opt(str(0, 140)),
});

export const onboardBody = obj({ birth_ym: pattern(/^\d{4}-\d{2}-01$/), rules_version: int(1), bell_mentions: opt(bool), digest_weekly: opt(bool) });
export const prefsBody = obj({ bell_mentions: opt(bool), digest_weekly: opt(bool), gif_autoplay: opt(bool), space: opt(int(1)), space_notif: opt(lit('mentions', 'none')) });
export const rulesBody = obj({ version: int(1) });
// Invite codes are base64url (admin-handlers.ts): letters, digits, '-' and '_' (security review F19).
export const INVITE_CODE = /^[A-Za-z0-9_-]+$/;
export const joinBody = obj({ invite_code: opt(pattern(INVITE_CODE, 4, 64)) });
export const redeemBody = obj({ code: pattern(INVITE_CODE, 4, 64) });
export const remindBody = obj({ on: bool });
export const pinBody = obj({ on: bool });
