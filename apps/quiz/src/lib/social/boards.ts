// SOCIAL-1: the Pinterest boards that have a feed (/feeds/pinterest/<board>.xml, S1d), a closed list in code. The import refuses a Pinterest
// draft whose account is not one of them, the feed answers 404 for any other name. A slug: lowercase letters and digits, single hyphens.
// EMPTY until the owner names the boards (kq-seo-lead condition 1 on S1d): every Pinterest draft is refused at import meanwhile.
export const BOARD_SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export const PINTEREST_BOARDS: readonly string[] = [];

export const isBoard = (s: string): boolean => BOARD_SLUG.test(s) && PINTEREST_BOARDS.includes(s);
