'use client';

// KpopCards UX-1 Q4 (prototype B, "Connecté, page défilée"): when the stage's "Open a pack" (#open-btn) leaves the screen, a bar above the bottom tabs
// takes it up, with "Open all (N)" when the stack allows it. It shows only where the tabs are at the bottom (up to 1000 px, the CSS) and only while the
// main action can be taken. It is fixed, so it never moves the page when it comes or goes.
import { useEffect, useState } from 'react';

/** The header (64 px) and the bottom tabs (61 px) hide what is under them: a button there is off the screen. */
const MARGIN = '-64px 0px -61px 0px';

export function StickyOpen({ label, disabled, onOpen, all }: { label: string; disabled: boolean; onOpen: () => void; all: { label: string; onOpen: () => void } | null }): React.ReactElement {
  const [off, setOff] = useState(false);
  useEffect(() => {
    const btn = document.getElementById('open-btn');
    if (!btn || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver((entries) => { const e = entries[entries.length - 1]; if (e) setOff(!e.isIntersecting); }, { rootMargin: MARGIN });
    io.observe(btn);
    return () => io.disconnect();
  }, []);
  return (
    <div className="kc-sticky" id="open-sticky" hidden={!off || disabled}>
      <button type="button" className="btn-primary" onClick={onOpen}>{label}</button>
      {all ? <button type="button" className="btn-x5" onClick={all.onOpen}>{all.label}</button> : null}
    </div>
  );
}
