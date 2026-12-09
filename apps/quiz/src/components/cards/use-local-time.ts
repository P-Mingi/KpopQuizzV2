'use client';

// KpopCards: the local clock after the mount. `null` on the server and on the first client render (so the HTML never differs between the two:
// no hydration mismatch), then the zone of the browser. Display only; the server keeps its Paris day.
import { useEffect, useState } from 'react';

import { clockIn, localZone, weekdayIn } from '@/lib/cards/local-time';

export interface LocalWhen { time: string; weekday: string; zone: string }

/** The local time and weekday of `at` (ms since epoch), or null until the page has mounted (or while `at` is null). */
export function useLocalWhen(at: number | null): LocalWhen | null {
  const [zone, setZone] = useState<string | null>(null);
  useEffect(() => { setZone(localZone()); }, []);
  if (zone === null || at === null) return null;
  return { time: clockIn(at, zone), weekday: weekdayIn(at, zone), zone };
}
