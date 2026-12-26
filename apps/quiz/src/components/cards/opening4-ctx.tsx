'use client';

// CARDS-V4 (lot V4-B): whether the pack opening of the v4 prototype runs. The Cards layout reads NET_CARDS_OPENING4 on the server (lib/cards/opening4-flag.ts)
// and the provider puts it here; outside the provider it reads false, which is today's opening. No other state.
import { createContext, useContext } from 'react';

const Opening4Ctx = createContext(false);

export function Opening4Provider({ value, children }: { value: boolean; children: React.ReactNode }): React.ReactElement {
  return <Opening4Ctx.Provider value={value}>{children}</Opening4Ctx.Provider>;
}

export function useOpening4(): boolean {
  return useContext(Opening4Ctx);
}
