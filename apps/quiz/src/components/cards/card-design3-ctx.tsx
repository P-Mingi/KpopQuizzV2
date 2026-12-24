'use client';

// CARDS-DESIGN-3: whether the cards are drawn in the new design. The Cards layout reads NET_CARDS_DESIGN3 on the server (lib/cards/design3-flag.ts) and the
// provider puts it here; a card drawn outside the provider (a test, a static render) reads false, which is today's card. No other state.
import { createContext, useContext } from 'react';

const Design3Ctx = createContext(false);

export function Design3Provider({ value, children }: { value: boolean; children: React.ReactNode }): React.ReactElement {
  return <Design3Ctx.Provider value={value}>{children}</Design3Ctx.Provider>;
}

export function useDesign3(): boolean {
  return useContext(Design3Ctx);
}
