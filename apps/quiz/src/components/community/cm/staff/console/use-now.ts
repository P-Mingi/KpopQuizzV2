'use client';

import { useEffect, useState } from 'react';

/** The current time, read after mount so the server render and the first client render agree. A seed (tests) is used as is. */
export function useNow(seed?: number): number {
  const [now, setNow] = useState(seed ?? 0);
  useEffect(() => {
    if (seed === undefined) setNow(Date.now());
  }, [seed]);
  return now;
}
