// COMMUNITY-1, lane C (CMC). The label of a space as fans read it. Rule: `cm_spaces.fandom_name` is the full label ("STAY space", "ARMY space"),
// so a label that already ends with "space" is never given a second one. A lounge is its name. A fandom space without a fandom name is "{name} space".
import type { CmSpaceView } from './contract.types';

export function spaceLabel(s: Pick<CmSpaceView, 'kind' | 'name' | 'fandom_name'>): string {
  if (s.kind === 'lounge') return s.name;
  const f = s.fandom_name?.trim();
  if (f && /\bspace$/i.test(f)) return f;
  return `${f || s.name} space`;
}

/** The fandom word without the label's "space": "STAY space" gives "STAY", a fandom space without one gives its name. For "Because you play STAY quizzes". */
export function fandomWord(s: Pick<CmSpaceView, 'name' | 'fandom_name'>): string {
  const f = s.fandom_name?.trim();
  return f ? f.replace(/\s+space$/i, '') || s.name : s.name;
}

/** The label of a space that may be missing (an event whose space is not in the list): '' then. */
export function spaceLabelOf(s: Pick<CmSpaceView, 'kind' | 'name' | 'fandom_name'> | undefined): string {
  return s ? spaceLabel(s) : '';
}

/** CM-7: only the Lounge itself carries the name of the site's Lounge. The other spaces of kind lounge (Dance covers, Today's board, News, Announcements) keep their own name. */
export const isTheLounge = (s: { kind: string; slug: string }): boolean => s.kind === 'lounge' && s.slug === 'lounge';
