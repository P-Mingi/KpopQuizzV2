'use client';

// COMMUNITY-1, lane C (CMC). A spoiler block of a post and an inline `||spoiler||` of a comment (plan 8.5): the text is in the HTML,
// the cover is CSS only; tap to reveal, tap again to hide.

import { useState } from 'react';

export function SpoilerBlock({ label, children }: { label?: string; children: React.ReactNode }): React.ReactElement {
  const [covered, setCovered] = useState(true);
  return (
    <div className="cm-spoiler" data-covered={covered} data-testid="spoiler-block">
      <span className="cm-spoiler-label">{label ?? 'Spoiler block · tap to reveal'}</span>
      <div className="cm-spoiler-body" aria-hidden={covered}>{children}</div>
      <button type="button" className="cm-link-btn cm-spoiler-btn" aria-expanded={!covered} onClick={() => setCovered((c) => !c)}>{covered ? 'Tap to reveal' : 'Hide'}</button>
    </div>
  );
}

export function InlineSpoiler({ children }: { children: React.ReactNode }): React.ReactElement {
  const [covered, setCovered] = useState(true);
  return (
    <span className="cm-inline-spoiler" data-covered={covered} role="button" tabIndex={0} aria-label={covered ? 'Spoiler, hidden. Tap to reveal' : 'Spoiler, shown. Tap to hide'}
      onClick={() => setCovered((c) => !c)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setCovered((c) => !c); } }}>
      {children}
    </span>
  );
}
