'use client';

import { useMemo, useSyncExternalStore } from 'react';

import { readPlayedToday, TODAY_EVENT } from './today-state';

import type { TodayGame } from './today-state';

function subscribe(cb: () => void): () => void {
  window.addEventListener('storage', cb);
  window.addEventListener(TODAY_EVENT, cb);
  return () => { window.removeEventListener('storage', cb); window.removeEventListener(TODAY_EVENT, cb); };
}

/** The games of `games` played today on this device. Empty on the server and during hydration (the first-visit state), then the real list. */
export function useTodayPlayed(games: readonly TodayGame[]): TodayGame[] {
  const key = games.join(' ');
  const raw = useSyncExternalStore(subscribe, () => readPlayedToday(key ? (key.split(' ') as TodayGame[]) : []).join(' '), () => '');
  return useMemo(() => (raw ? (raw.split(' ') as TodayGame[]) : []), [raw]);
}
