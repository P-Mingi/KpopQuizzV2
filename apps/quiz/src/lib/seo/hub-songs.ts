// SEO-2B, A1-08 and A4-05 (rulebook 1.3, 8.2): "{group} discography quiz" has no owner (illit 329 impressions, twice 191, seventeen 185, enhypen
// 151 in 3 months), under the 300 a group variant needs for its own page. So no new URL: the hub gets a section "{Group} songs and albums quizzes"
// (audit A4-05, a filter of its own quizzes by topic) whose first sentence links the group's most played song or album quiz with the anchor
// "{Group} discography quiz" (audit A1-08), the target TARGETS.md names for the cluster. The topic is read from the quiz titles (lib/hubs/topics.ts),
// never from a typed label. Pure module.

import { topicOf } from '@/lib/hubs/topics';

/** What the section needs of a published quiz of the hub. */
export interface SongsQuiz { slug: string; title: string; total_completions: number; play_count: number }

/** Under this many song or album quizzes the hub has no section (min-gate: no one-line section). */
export const SONGS_MIN = 2;
/** The most the section lists (the full list stays the hub's quiz list). */
export const SONGS_MAX = 6;

const ALBUM_WORDS = /\b(discography|albums?|eps?|b-sides?|tracks?)\b/i;

export interface SongsSection<Q extends SongsQuiz = SongsQuiz> {
  title: string;
  /** The quiz the "{Group} discography quiz" anchor links: the most played one that names albums or the discography, else the most played song quiz. */
  discography: Q;
  /** The song and album quizzes, most played first, at most SONGS_MAX. */
  quizzes: Q[];
  /** All of them (the count the sentence prints is the length of the published list it reads). */
  total: number;
}

const plays = (q: SongsQuiz): number => q.total_completions || q.play_count;

export function songsSection<Q extends SongsQuiz>(name: string, list: readonly Q[]): SongsSection<Q> | null {
  const songs = list.filter((q) => topicOf(q.title) === 'songs').sort((a, b) => plays(b) - plays(a) || a.slug.localeCompare(b.slug));
  if (songs.length < SONGS_MIN) return null;
  const discography = songs.find((q) => ALBUM_WORDS.test(q.title)) ?? songs[0]!;
  return { title: `${name} songs and albums quizzes`, discography, quizzes: songs.slice(0, SONGS_MAX), total: songs.length };
}

/** The anchor of the cluster (TARGETS.md, "{group} discography quiz"). */
export const discographyAnchor = (name: string): string => `${name} discography quiz`;
