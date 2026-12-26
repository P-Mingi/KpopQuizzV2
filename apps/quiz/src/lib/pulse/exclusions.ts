// PU-1: songs kept out of every public section of the Pulse (speed, "a hard one", headline candidates, duel picks).
// The list is versioned here, by key (artist, title), so every database entry of the song goes with it.
// A line is removed only after the owner has listened to the clips.

import { songKey } from './dedupe';

export const EXCLUDED_SONGS: ReadonlyArray<{ artist: string; title: string }> = [
  { artist: 'KATSEYE', title: 'That Way' },
  { artist: 'KATSEYE', title: 'Hootie Frutti' },
];

/** Under this correct rate a song is held out until the owner has listened to its clip (25% is chance). */
export const MIN_CORRECT_RATE = 0.35;

/** Songs under MIN_CORRECT_RATE whose clip the owner has checked: they may be published. Empty until then. */
export const CLEARED_LOW_RATE: ReadonlyArray<{ artist: string; title: string }> = [];

const excluded = new Set(EXCLUDED_SONGS.map((s) => songKey(s.artist, s.title)));
const cleared = new Set(CLEARED_LOW_RATE.map((s) => songKey(s.artist, s.title)));

export const isExcluded = (artist: string, title: string): boolean => excluded.has(songKey(artist, title));
export const isCleared = (artist: string, title: string): boolean => cleared.has(songKey(artist, title));
