'use client';

// COMMUNITY-1, lane C (CMC). The passport jump of the hub (board S01 state 7, flow step 2, correction 9): a tap on a K-pop card opens kpopquiz.org. A short screen says
// "Opening kpopquiz.org" and "Same passport. You stay signed in." (a guest reads "Same passport on every Bunnyverse site.") and names where the fan lands.
// It is a real link first (middle click, no script, a crawler): the screen is only drawn on a plain click, then the browser goes on.

import { useEffect, useState } from 'react';

import { REGISTRY } from '@/lib/site/registry';

import { useCmViewer } from '../viewer';

export function JumpLink({ href, children, className, style }: { href: string; children: React.ReactNode; className?: string; style?: React.CSSProperties }): React.ReactElement {
  const v = useCmViewer();
  const [going, setGoing] = useState(false);
  const host = REGISTRY.kpop.domain;
  const path = (() => { try { return new URL(href).pathname; } catch { return ''; } })();

  useEffect(() => {
    if (!going) return;
    const t = window.setTimeout(() => window.location.assign(href), 900);
    return () => window.clearTimeout(t);
  }, [going, href]);

  return (
    <>
      <a
        href={href} className={className} style={style}
        onClick={(e) => { if (e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) { e.preventDefault(); setGoing(true); } }}
      >
        {children}
      </a>
      {going ? (
        <div role="status" aria-live="polite" data-testid="passport-jump" style={{ position: 'fixed', inset: 0, zIndex: 80, display: 'grid', placeItems: 'center', background: 'var(--ux-page)', textAlign: 'center', padding: 24 }}>
          <div>
            <p className="cm-h2" style={{ margin: 0 }}>Opening {host}</p>
            <p className="cm-lead">{v.status === 'in' ? 'Same passport. You stay signed in.' : 'Same passport on every Bunnyverse site.'}</p>
            <p className="cm-small cm-muted">Then {host}{path}</p>
          </div>
        </div>
      ) : null}
    </>
  );
}
