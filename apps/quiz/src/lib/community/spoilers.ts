// COMMUNITY-1, lane C (CMC). Spoiler covers on an anime post (plan 8.5, board S10).
// A post carries `spoiler_arc_ord` (null = "No spoilers"). A reader is covered when their `series_progress.arc_ord` is below it,
// or unknown, and a signed-out reader is always covered. "Reveal" uncovers one post, once, on this device.

export type CoverState = 'none' | 'covered' | 'revealed' | 'ahead';

export interface CoverInput {
  /** The post's spoiler line (arc order), or null for "No spoilers". */
  postArcOrd: number | null;
  /** The reader's arc order for the series: a number, or null when unknown. */
  readerArcOrd: number | null;
  signedIn: boolean;
  /** "Reveal" was tapped for this post on this device. */
  revealed: boolean;
}

/** Whether the reader's progress reaches the post's line. A signed-out reader and an unknown progress never do. */
export function progressReaches(postArcOrd: number | null, readerArcOrd: number | null, signedIn: boolean): boolean {
  if (postArcOrd === null) return true;
  if (!signedIn || readerArcOrd === null) return false;
  return readerArcOrd >= postArcOrd;
}

/**
 * none = no line on the post; covered = the text is in the HTML but under the cover; revealed = covered but the reader tapped
 * Reveal; ahead = the reader is at or past the line, nothing covered.
 */
export function coverState(i: CoverInput): CoverState {
  if (i.postArcOrd === null) return 'none';
  if (progressReaches(i.postArcOrd, i.readerArcOrd, i.signedIn)) return 'ahead';
  return i.revealed ? 'revealed' : 'covered';
}

/** "Spoilers up to: Egghead" (the chip), "No spoilers" when there is no line. */
export function spoilerChip(arcName: string | null): string {
  return arcName ? `Spoilers up to: ${arcName}` : 'No spoilers';
}

/** "Spoilers up to Egghead." (the sentence on the cover). */
export function coverSentence(arcName: string): string {
  return `Spoilers up to ${arcName}.`;
}

const KEY = 'cm_revealed';

/** The post ids revealed on this device (localStorage; every access is guarded). */
export function readRevealed(storage: Pick<Storage, 'getItem'> | null): number[] {
  try {
    const raw = storage?.getItem(KEY);
    if (!raw) return [];
    const v: unknown = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((n): n is number => Number.isInteger(n)).slice(-500) : [];
  } catch {
    return [];
  }
}

export function writeRevealed(storage: Pick<Storage, 'getItem' | 'setItem'> | null, postId: number): void {
  try {
    if (!storage) return;
    const cur = readRevealed(storage);
    if (!cur.includes(postId)) storage.setItem(KEY, JSON.stringify([...cur, postId].slice(-500)));
  } catch {
    // private window or blocked storage: the reveal then lasts for the page only
  }
}

/** Inline spoilers of chat and comments: `||text||` (plan 8.5). Returns text and spoiler runs in order. */
export function splitInlineSpoilers(text: string): Array<{ text: string; spoiler: boolean }> {
  const out: Array<{ text: string; spoiler: boolean }> = [];
  const re = /\|\|([^|]+?)\|\|/g;
  let last = 0;
  for (let m = re.exec(text); m !== null; m = re.exec(text)) {
    if (m.index > last) out.push({ text: text.slice(last, m.index), spoiler: false });
    out.push({ text: m[1] ?? '', spoiler: true });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last), spoiler: false });
  return out;
}
