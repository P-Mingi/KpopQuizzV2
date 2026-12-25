// ADSENSE-2 A5: OtakuQuiz prints no play count under 10 plays. Every other site keeps its numbers as they are.

import { SITE_ID } from '@/lib/site/registry';

export const ANIME_MIN_PLAYS_SHOWN = 10;

/** True when this play count may be written on a page of this build. */
export function showPlays(plays: number): boolean {
  return SITE_ID !== 'anime' || plays >= ANIME_MIN_PLAYS_SHOWN;
}

/** The count under which a quiz card says "New" instead: the card's own threshold, or 10 on OtakuQuiz. */
export function newBelow(own: number): number {
  return SITE_ID === 'anime' ? Math.max(own, ANIME_MIN_PLAYS_SHOWN) : own;
}
