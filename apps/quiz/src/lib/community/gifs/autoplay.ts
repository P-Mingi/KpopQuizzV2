// COMMUNITY-1 lane B, GIFs (plan 17.7): when a tile may play by itself. Pure, so the table of 17.14 tests it.

export interface AutoplayInput {
  /** `cm_profiles.gif_autoplay`. */
  setting: boolean;
  /** `matchMedia('(prefers-reduced-motion: reduce)')`. */
  reducedMotion: boolean;
  /** `navigator.connection.saveData` or `(prefers-reduced-data: reduce)`. */
  saveData: boolean;
  /** 0 to 1, from the IntersectionObserver. */
  visibleRatio: number;
  /** How many tiles of this list already play. */
  playing: number;
  /** The tab is hidden (the tile pauses). */
  hidden?: boolean;
  /** A spoiler tile that was not tapped never plays. */
  coveredSpoiler?: boolean;
}

export const MAX_PLAYING = 3;
export const MIN_VISIBLE = 0.5;

export function shouldAutoplay(i: AutoplayInput): boolean {
  if (!i.setting || i.reducedMotion || i.saveData) return false;
  if (i.hidden || i.coveredSpoiler) return false;
  if (i.visibleRatio < MIN_VISIBLE) return false;
  return i.playing < MAX_PLAYING;
}
