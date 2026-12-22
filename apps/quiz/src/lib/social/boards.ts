// SOCIAL-1: the Pinterest boards that have a feed (/feeds/pinterest/<board>.xml, S1d), a closed list in code named by the owner on 2026-12-22
// (kq-seo-lead condition 1). The import refuses a Pinterest draft whose account is not one of them; the feed answers 404 for any other name,
// before any read. A slug: lowercase letters and digits, single hyphens.
export const BOARD_SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** Board slug and the feed's channel title (English, player text). */
export const PINTEREST_BOARDS = {
  'kpop-quizzes': 'K-pop quizzes',
  'kpop-games': 'K-pop games',
  'stray-kids-quiz': 'Stray Kids quiz',
  'bts-quiz': 'BTS quiz',
  'cortis-quiz': 'CORTIS quiz',
} as const satisfies Record<string, string>;

export type Board = keyof typeof PINTEREST_BOARDS;

export const isBoard = (s: string): s is Board => BOARD_SLUG.test(s) && Object.prototype.hasOwnProperty.call(PINTEREST_BOARDS, s);
