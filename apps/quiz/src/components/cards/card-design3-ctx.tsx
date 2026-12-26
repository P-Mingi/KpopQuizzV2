'use client';

// CARDS-DESIGN-3: whether the cards are drawn in the new design. The Cards layout reads NET_CARDS_DESIGN3 on the server (lib/cards/design3-flag.ts) and the
// provider puts it here; a card drawn outside the provider (a test, a static render) reads false, which is today's card. No other state.
import { createContext, use, useContext } from 'react';

import { design3Api, loadDesign3 } from './card-design3-slot';

const Design3Ctx = createContext(false);

/** `load` (the flag, by default): wait here for the face renderer (card-design3-slot.ts), once, so no card below ever waits. Off: nothing is fetched. */
export function Design3Provider({ value, load = value, children }: { value: boolean; load?: boolean; children: React.ReactNode }): React.ReactElement {
  if (load && !design3Api()) use(loadDesign3());
  return <Design3Ctx.Provider value={value}>{children}</Design3Ctx.Provider>;
}

export function useDesign3(): boolean {
  return useContext(Design3Ctx);
}
