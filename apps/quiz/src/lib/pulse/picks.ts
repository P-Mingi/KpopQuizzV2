// PU-1: the song each fandom picks, from the This or that votes of the month. Pure. The words are "most picked in our
// duels": the figure is what our players did, never what a fandom thinks.

import { validVotes } from '@/lib/duel/bradley-terry';

import { normalise } from './dedupe';
import { isExcluded } from './exclusions';

import type { FansPickedVote } from '@/lib/duel/fans-picked';

export const MIN_QUESTION_VOTES = 500;
export const MIN_SONG_DUELS = 60;

export interface PickQuestion {
  groupSlug: string;
  group: string;
  songs: Array<{ id: string; title: string }>;
  /** The whole vote log of the question; the month is cut here. */
  votes: readonly FansPickedVote[];
}

export interface PulsePick {
  group: string;
  groupSlug: string;
  title: string;
  /** Duels won over duels played by the song, 0 to 1. */
  share: number;
  duels: number;
  wins: number;
  /** Valid votes of the group's question in the month. */
  votes: number;
}

export function computePicks(input: {
  questions: readonly PickQuestion[];
  /** ms since epoch, month window [start, end) */
  start: number;
  end: number;
  /** voter hashes of the team accounts */
  excludedVoters: ReadonlySet<string>;
  /** database ids held out by the blind test side (excluded or under the rate floor) */
  heldIds: ReadonlySet<string>;
  /** `artist|title` keys held out, matched with the group name as the artist */
  heldKeys: ReadonlySet<string>;
}): PulsePick[] {
  const out: PulsePick[] = [];
  for (const q of input.questions) {
    const votes = validVotes(q.songs.map((s) => s.id), q.votes)
      .filter((v) => v.at >= input.start && v.at < input.end && !(v.voterHash !== null && input.excludedVoters.has(v.voterHash)));
    if (votes.length < MIN_QUESTION_VOTES) continue;
    const best = q.songs
      .filter((s) => !input.heldIds.has(s.id) && !isExcluded(q.group, s.title) && !input.heldKeys.has(`${normalise(q.group)}|${normalise(s.title)}`))
      .map((s) => {
        let duels = 0;
        let wins = 0;
        for (const v of votes) {
          if (v.a !== s.id && v.b !== s.id) continue;
          duels += 1;
          if (v.winner === s.id) wins += 1;
        }
        return { title: s.title, duels, wins, share: duels ? wins / duels : 0 };
      })
      .filter((s) => s.duels >= MIN_SONG_DUELS)
      .sort((a, b) => b.share - a.share || b.duels - a.duels || a.title.localeCompare(b.title))[0];
    if (best) out.push({ group: q.group, groupSlug: q.groupSlug, votes: votes.length, ...best });
  }
  return out.sort((a, b) => b.share - a.share || b.duels - a.duels || a.group.localeCompare(b.group));
}
