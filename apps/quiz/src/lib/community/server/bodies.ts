// COMMUNITY-1, lane C (CMC). The strict request bodies of the lane's routes (contract.types.ts: PostBodyIn, CommentBodyIn, ...).
import { arr, bool, int, iso, json, nullable, obj, oneOf, opt, str } from './cm-shape';

export const postBody = obj({
  flair: str({ min: 1, max: 32 }),
  title: str({ min: 1, max: 200 }),
  body: json,
  summary: opt(str({ max: 700 })),
  cover: opt(nullable(json)),
  spoiler_arc_ord: opt(nullable(int({ min: 0, max: 10000 }))),
  search_opt_in: opt(bool),
  poll: opt(obj({ options: arr(str({ min: 1, max: 200 }), { min: 2, max: 6 }), closes_at: iso })),
});

/** PATCH of a post: the same fields (a flair change is a staff action, a poll cannot be added later), both optional here. */
export const postEditBody = obj({
  flair: opt(str({ min: 1, max: 32 })),
  title: str({ min: 1, max: 200 }),
  body: json,
  summary: opt(nullable(str({ max: 700 }))),
  cover: opt(nullable(json)),
  spoiler_arc_ord: opt(nullable(int({ min: 0, max: 10000 }))),
  search_opt_in: opt(bool),
});

export const gifInput = obj({ p: oneOf(['klipy', 'fixture'] as const), id: str({ min: 1, max: 64, re: /^[A-Za-z0-9_-]+$/ }), alt: opt(str({ max: 100 })), spoiler: opt(bool) });

export const commentBody = obj({ parent_id: opt(int({ min: 1 })), body: opt(str({ min: 1, max: 4000 })), gif: opt(gifInput) });
export const editBody = obj({ body: str({ min: 0, max: 4000 }), remove_gif: opt(bool) });
export const heartBody = obj({ target_type: oneOf(['post', 'comment'] as const), target_id: int({ min: 1 }), on: bool });
export const voteBody = obj({ option_id: int({ min: 0, max: 100 }) });
export const blocksBody = obj({ other: str({ re: /^[0-9a-f-]{36}$/i }), kind: oneOf(['mute', 'block'] as const), on: bool });
export const requestBody = obj({ target: str({ min: 1, max: 80, re: /^[a-z0-9-]+$/ }), on: bool, would_moderate: opt(bool) });
export const eventBody = obj({
  space: int({ min: 1 }), id: opt(int({ min: 1 })), kind: oneOf(['office_hours', 'quiz_night', 'comeback', 'episode', 'other'] as const),
  title: str({ min: 1, max: 120 }), body: opt(str({ max: 700 })), starts_at: iso, ends_at: iso, channel: opt(int({ min: 1 })),
  live_room_code: opt(str({ min: 1, max: 12, re: /^[A-Z0-9]+$/ })), status: opt(oneOf(['scheduled', 'cancelled', 'done'] as const)),
});
