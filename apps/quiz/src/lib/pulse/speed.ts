// PU-1: the songs recognised fastest in the blind test, from bt_runs.songs. Pure.

import { mergeSongs, sameTitleApart } from './dedupe';
import { MIN_CORRECT_RATE, isCleared, isExcluded } from './exclusions';

import type { MergedSong, SongRef, SongTally } from './dedupe';

export const MIN_LISTENS = 200;
export const TOP_SPEED = 8;

export interface BtRunRow {
  created_at: string;
  is_test?: boolean;
  user_agent_class?: string | null;
  songs: unknown;
}

export interface PulseSong {
  title: string;
  artist: string;
  groupSlug: string | null;
  /** Median time of the correct answers, ms. */
  ms: number;
  /** Correct answers over all listens, 0 to 1. */
  rate: number;
  listens: number;
}

export interface SpeedReview {
  excluded: Array<{ artist: string; title: string; listens: number }>;
  lowRate: Array<{ artist: string; title: string; listens: number; rate: number }>;
  merged: Array<{ artist: string; title: string; entries: number; listens: number }>;
  notMerged: Array<{ title: string; artists: string[] }>;
}

export interface SpeedResult {
  songs: PulseSong[];
  hard: PulseSong | null;
  /** Title answers counted, every song included. */
  answers: number;
  /** First and last counted day, 'YYYY-MM-DD'; null when nothing was counted. */
  from: string | null;
  to: string | null;
  /** Database ids of every entry held out (excluded or under the rate floor). */
  heldIds: Set<string>;
  review: SpeedReview;
}

export function median(values: readonly number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return Math.round(s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2);
}

/** Title questions only; test runs and bots never count; an artist question never counts. */
export function tallyRuns(rows: readonly BtRunRow[], refs: ReadonlyMap<string, SongRef>): { tallies: Map<string, SongTally>; answers: number; from: string | null; to: string | null } {
  const tallies = new Map<string, SongTally>();
  let answers = 0;
  let from: string | null = null;
  let to: string | null = null;
  for (const row of rows) {
    if (row.is_test || row.user_agent_class === 'bot' || !Array.isArray(row.songs)) continue;
    for (const raw of row.songs as Array<Record<string, unknown> | null>) {
      if (!raw || raw.kind !== 'title' || typeof raw.song_id !== 'string' || !refs.has(raw.song_id)) continue;
      let t = tallies.get(raw.song_id);
      if (!t) tallies.set(raw.song_id, (t = { listens: 0, correct: 0, ms: [] }));
      t.listens += 1;
      answers += 1;
      if (raw.correct === true && typeof raw.ms === 'number' && Number.isFinite(raw.ms)) {
        t.correct += 1;
        t.ms.push(raw.ms);
      }
      const day = row.created_at.slice(0, 10);
      if (from === null || day < from) from = day;
      if (to === null || day > to) to = day;
    }
  }
  return { tallies, answers, from, to };
}

const view = (s: MergedSong): PulseSong => ({
  title: s.title,
  artist: s.artist,
  groupSlug: s.groupSlug,
  ms: median(s.ms),
  rate: s.correct / s.listens,
  listens: s.listens,
});

export function computeSpeed(rows: readonly BtRunRow[], refs: ReadonlyMap<string, SongRef>): SpeedResult {
  const { tallies, answers, from, to } = tallyRuns(rows, refs);
  const merged = mergeSongs(tallies, refs);
  const heldIds = new Set<string>();
  const review: SpeedReview = { excluded: [], lowRate: [], merged: [], notMerged: sameTitleApart(merged) };
  const eligible: PulseSong[] = [];

  // Excluded songs are held out whether or not they were heard this month.
  for (const ref of refs.values()) if (isExcluded(ref.artist, ref.title)) heldIds.add(ref.id);

  for (const s of merged) {
    if (s.ids.length > 1) review.merged.push({ artist: s.artist, title: s.title, entries: s.ids.length, listens: s.listens });
    if (isExcluded(s.artist, s.title)) {
      review.excluded.push({ artist: s.artist, title: s.title, listens: s.listens });
      for (const id of s.ids) heldIds.add(id);
      continue;
    }
    if (s.listens < MIN_LISTENS) continue;
    const rate = s.correct / s.listens;
    if (rate < MIN_CORRECT_RATE && !isCleared(s.artist, s.title)) {
      review.lowRate.push({ artist: s.artist, title: s.title, listens: s.listens, rate });
      for (const id of s.ids) heldIds.add(id);
      continue;
    }
    if (s.ms.length > 0) eligible.push(view(s));
  }

  const byListens = (a: { listens: number; title: string }, b: { listens: number; title: string }): number => b.listens - a.listens || a.title.localeCompare(b.title);
  review.excluded.sort(byListens);
  review.lowRate.sort(byListens);
  review.merged.sort(byListens);
  const songs = [...eligible].sort((a, b) => a.ms - b.ms || b.rate - a.rate || a.title.localeCompare(b.title)).slice(0, TOP_SPEED);
  const hard = [...eligible].sort((a, b) => a.rate - b.rate || byListens(a, b))[0] ?? null;
  return { songs, hard, answers, from, to, heldIds, review };
}
