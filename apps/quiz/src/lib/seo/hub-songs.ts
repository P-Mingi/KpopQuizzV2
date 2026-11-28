// SEO-2B, A1-08, A4-05 and A4-14 (rulebook 1.1, 1.3, 8.2, 15): "{group} discography quiz", "{group} songs quiz", "{group} song test" and "{group}
// album quiz" have one owner, the hub /{group}-quiz, in its section "{Group} songs and albums quizzes" (#songs; TARGETS.md, check S2B-ADV-02). Each
// group is under the 300 impressions a group variant needs for its own page (illit 329, twice 191, seventeen 185, enhypen 151 in 3 months for
// "discography quiz"), the hub already ranks for them (A4-14: "twice discography quiz" at position 4.72) and its head names songs and albums
// (A4-05, A4-14). So no new URL, and no /q/ page takes the cluster words: the section lists the group's song and album quizzes (a filter of the
// hub's own list by topic, read from the titles, lib/hubs/topics.ts, never from a typed label), each linked by its own card title, and its first
// sentence points to an album or discography quiz only when one names its albums or discography, again by its own title. Pure module.

import { topicOf } from '@/lib/hubs/topics';

/** What the section needs of a published quiz of the hub. */
export interface SongsQuiz { slug: string; title: string; total_completions: number; play_count: number }

/** Under this many song or album quizzes the hub has no section (min-gate: no one-line section). */
export const SONGS_MIN = 2;
/** The most the section lists (the full list stays the hub's quiz list). */
export const SONGS_MAX = 6;
/** The id of the section: the cluster's place on the hub (TARGETS.md, "{group} discography quiz"). */
export const SONGS_SECTION_ID = 'songs';

/** A title that names the albums or the discography (an EP is an album format); "tracks" or "b-sides" alone do not. */
const ALBUM_WORDS = /\b(discography|albums?|eps?)\b/i;

export interface SongsSection<Q extends SongsQuiz = SongsQuiz> {
  title: string;
  /** The most played quiz whose title names the albums or the discography, or null when none does (the sentence then names none). */
  discography: Q | null;
  /** The song and album quizzes, most played first, at most SONGS_MAX. */
  quizzes: Q[];
  /** All of them (the count the sentence prints is the length of the published list it reads). */
  total: number;
}

const plays = (q: SongsQuiz): number => q.total_completions || q.play_count;

export function songsSection<Q extends SongsQuiz>(name: string, list: readonly Q[]): SongsSection<Q> | null {
  const songs = list.filter((q) => topicOf(q.title) === 'songs').sort((a, b) => plays(b) - plays(a) || a.slug.localeCompare(b.slug));
  if (songs.length < SONGS_MIN) return null;
  const discography = songs.find((q) => ALBUM_WORDS.test(q.title)) ?? null;
  return { title: `${name} songs and albums quizzes`, discography, quizzes: songs.slice(0, SONGS_MAX), total: songs.length };
}
