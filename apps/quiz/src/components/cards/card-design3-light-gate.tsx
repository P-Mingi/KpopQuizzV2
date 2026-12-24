'use client';

// CARDS-DESIGN-3 (D2): the only piece of the light the Cards layout imports, and only draws while NET_CARDS_DESIGN3 is on. It draws nothing; once mounted it fetches
// the watcher (card-design3-light.ts) as its own chunk, so with the flag off not one byte of the light is in the page, and with it on the engine itself
// (public/cards-d3/foil.js) is fetched only when a focused card is about to be lit.
import { useEffect } from 'react';

export function Design3LightGate(): null {
  useEffect(() => {
    let stop: (() => void) | null = null;
    let gone = false;
    void import('./card-design3-light').then((m) => { if (!gone) stop = m.startLight(); }).catch(() => {});
    return () => { gone = true; stop?.(); };
  }, []);
  return null;
}
