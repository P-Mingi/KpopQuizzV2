'use client';

// KpopCards CARDS-UPGRADE-1, lane C (NET_CARDS_RHYTHM): the welcome week (decision D-12, O1 #1c). Seven one-time gifts, one per day played, never consecutive days
// required, never reset. The card says where the player is ("Day 3 of 7. Come back any day for gift 4.") and has one button when a gift is ready. It leaves once all 7 are claimed.
import { useState } from 'react';

import { giftText, welcomeDots, welcomeLine } from '@/lib/cards/rhythm-view';
import { isApiError } from '@/lib/kpopcards/contract';
import { newKey } from '@/lib/kpopcards/registry';

import { Ico } from './card-art';
import { useCards } from './cards-provider';
import { useUpgradeApi } from './use-upgrade';

import type { LobbyUpgrade } from '@/lib/kpopcards/upgrade-contract';

import '@/styles/cards/cards-rhythm.css';

const WORDS: Record<string, string> = {
  welcome_done: 'You have all 7 gifts.',
  welcome_today: 'You already took today\'s gift. Come back any day for the next one.',
  rate_limited: 'Too many tries. Wait a little and try again.',
};

export function RhythmWelcome({ up }: { up: LobbyUpgrade | undefined }): React.ReactElement | null {
  const kcu = useUpgradeApi();
  const { refresh, toast } = useCards();
  const [busy, setBusy] = useState(false);
  const w = up?.welcome ?? null;
  if (!w || !kcu || w.done) return null;
  const line = welcomeLine(w);
  const take = async (): Promise<void> => {
    if (busy) return;
    setBusy(true);
    const r = await kcu.welcomeClaim({ key: newKey() });
    setBusy(false);
    if (isApiError(r)) { toast(WORDS[r.error] ?? 'Could not take the gift. Try again.'); void refresh(); return; }
    toast(`Gift ${r.gift.day} of 7: ${giftText(r.gift)}.`);
    void refresh();
  };
  return (
    <section className="kcu-welcome" aria-labelledby="kcu-welcome-h" data-testid="kcu-welcome">
      <div className="mx-head"><span className="mx-ico"><Ico name="pack" /></span><h2 className="h2" id="kcu-welcome-h">Welcome week</h2></div>
      <ol className="kcu-dots" aria-label={`${w.claimed} of 7 gifts taken`}>
        {welcomeDots(w).map((d, i) => <li key={i} className={d} aria-label={`Gift ${i + 1}, ${d === 'done' ? 'taken' : d === 'now' ? 'ready' : 'to come'}`} />)}
      </ol>
      {line ? <p className="kcu-welcome-line" id="kcu-welcome-line">{line}</p> : null}
      {w.readyNow ? <button type="button" className="btn-primary" id="kcu-welcome-claim" disabled={busy} onClick={() => void take()}>Take gift {w.claimed + 1}</button> : null}
    </section>
  );
}
