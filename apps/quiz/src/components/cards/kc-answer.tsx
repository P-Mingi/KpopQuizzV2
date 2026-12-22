'use client';

// KpopCards: the answer block under the H1 of /kpopcards (rulebook 3.1: 40 to 60 words, in the server HTML). Googlebot, AI engines and every visitor get the
// same words in the same place. UX-1 Q4 (prototype B, P3): it folds under "What is KpopCards?" for everyone, signed in or not (it was removed for a signed-in
// player since 2026-11-25), so the top of the lobby is the same short block for all.
//
// It still keeps the hint of the signed-in state on <html> (data-kc-in): a tiny script in front of the KpopCards bar (KcStateHint, written by the layout since
// UX-1 T4) sets it before the first paint when the browser holds a session cookie, and the bar and the lobby draw the placeholders of that case while the wallet loads. Once the wallet answers, this component confirms
// the hint ('ready') or removes it ('guest').
import { useEffect } from 'react';

import { useCards } from './cards-provider';

export function KcAnswer({ children }: { children: React.ReactNode }): React.ReactElement {
  const { status } = useCards();
  useEffect(() => {
    const root = document.documentElement;
    if (status === 'ready') root.setAttribute('data-kc-in', '1');
    else if (status === 'guest') root.removeAttribute('data-kc-in');
  }, [status]);
  return <p className="lede" id="kc-answer">{children}</p>;
}
