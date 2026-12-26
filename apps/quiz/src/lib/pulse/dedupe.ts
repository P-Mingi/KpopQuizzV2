// PU-1: one song, several database entries. The rule (read in the database, 2026-12-26): same artist and same title, ignoring
// case and extra spaces. Versions in brackets (feat., remix, live, solo) keep their own line: the clip can differ. A song
// credited to two artists is merged only through the closed list below, never on the title alone.

export interface SongRef {
  id: string;
  title: string;
  artist: string;
  groupSlug: string | null;
}

export interface SongTally {
  listens: number;
  correct: number;
  /** Answer times of the correct answers only, in ms. */
  ms: number[];
}

export interface MergedSong extends SongTally {
  key: string;
  title: string;
  artist: string;
  groupSlug: string | null;
  ids: string[];
}

export function normalise(text: string): string {
  return text.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
}

export function songKey(artist: string, title: string): string {
  return `${normalise(artist)}|${normalise(title)}`;
}

/** Closed list of songs credited to two artists. */
export const SHARED_SONGS: ReadonlyArray<{ title: string; artists: readonly string[]; label: string }> = [
  { title: 'ICONIC BY MISTAKE', artists: ['LE SSERAFIM', 'KATSEYE'], label: 'LE SSERAFIM, KATSEYE' },
];

function mergeKey(artist: string, title: string): { key: string; label: string | null } {
  const t = normalise(title);
  const a = normalise(artist);
  const shared = SHARED_SONGS.find((s) => normalise(s.title) === t && [...s.artists, s.label].some((x) => normalise(x) === a));
  return shared ? { key: songKey(shared.label, shared.title), label: shared.label } : { key: songKey(artist, title), label: null };
}

/**
 * Merges the entries of a song: the listens are added and the answer times put together, so the median and the
 * threshold are read after the merge. Title and artist are those of the most listened entry.
 */
export function mergeSongs(tallies: ReadonlyMap<string, SongTally>, refs: ReadonlyMap<string, SongRef>): MergedSong[] {
  const out = new Map<string, MergedSong & { best: number }>();
  for (const [id, t] of [...tallies].sort((a, b) => a[0].localeCompare(b[0]))) {
    const ref = refs.get(id);
    if (!ref) continue;
    const { key, label } = mergeKey(ref.artist, ref.title);
    let m = out.get(key);
    if (!m) {
      m = { key, title: ref.title, artist: label ?? ref.artist, groupSlug: ref.groupSlug, ids: [], listens: 0, correct: 0, ms: [], best: -1 };
      out.set(key, m);
    }
    if (t.listens > m.best) Object.assign(m, { best: t.listens, title: ref.title, artist: label ?? ref.artist, groupSlug: ref.groupSlug });
    m.ids.push(id);
    m.listens += t.listens;
    m.correct += t.correct;
    for (const ms of t.ms) m.ms.push(ms);
  }
  return [...out.values()].map(({ best: _best, ...m }) => m);
}

/** Same title under different artists, left apart: the admin checks them. */
export function sameTitleApart(songs: readonly MergedSong[]): Array<{ title: string; artists: string[] }> {
  const byTitle = new Map<string, MergedSong[]>();
  for (const s of songs) byTitle.set(normalise(s.title), [...(byTitle.get(normalise(s.title)) ?? []), s]);
  return [...byTitle.values()]
    .filter((list) => list.length > 1)
    .map((list) => ({ title: list[0]!.title, artists: list.map((s) => s.artist).sort() }))
    .sort((a, b) => a.title.localeCompare(b.title));
}
