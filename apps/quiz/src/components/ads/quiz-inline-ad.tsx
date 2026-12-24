'use client';

// ADS-3 (owner, 2026-12-15, prototype option B): the 320 x 100 banner of a quiz's end screen, for windows under 1100 px (phones, tablets, any pointer).
//   - Only on the end screen, under the "Keep playing" block, centred, the label "Advertisement" above it. Never during a question, never at the top, never sticky.
//   - Its height is reserved from the first frame of the end screen (label 14 + 6, unit 100 = 120 px): nothing below it moves (no layout shift), filled or not.
//   - 48 px of space above and below, so it stands at least 48 px from any button or link.
//   - The request waits until the banner nears the screen (IntersectionObserver, 300 px ahead), then goes through the same path as the rail (requestSideAd):
//     once per quiz, non personalised unless Google's consent message allows it, paused in a consent region until the answer.
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';

import { SIDE_AD, sideAdContext, sideAdKnownMinor, sideAdUnitAttrs } from '@/lib/ads/quiz-side-ad';
import { minorStore } from '@/lib/ads/quiz-side-minor';

import { UNIT_CLASS, requestSideAd, unitConfig } from './quiz-side-rail';

import type { Status } from './quiz-side-rail';
import type { SideAdRegion } from '@/lib/analytics';

const LABEL_H = 14;
const LABEL_GAP = 6;
/** The reserved height: equal to InlineReserve in quiz-side-ad-mount.tsx. */
export const INLINE_BOX_HEIGHT = LABEL_H + LABEL_GAP + SIDE_AD.INLINE_HEIGHT;
/** How far ahead of the screen the banner starts its request. */
const NEAR = '300px';

/** Resolves true once the element is within NEAR of the screen; false when the banner is gone first. */
function whenNear(el: () => Element | null, stopped: () => boolean): Promise<boolean> {
  return new Promise((resolve) => {
    const target = el();
    if (!target || typeof IntersectionObserver !== 'function') return resolve(false);
    const io = new IntersectionObserver((entries) => {
      if (stopped()) { io.disconnect(); return resolve(false); }
      if (entries.some((e) => e.isIntersecting)) { io.disconnect(); resolve(true); }
    }, { rootMargin: `${NEAR} 0px ${NEAR} 0px` });
    io.observe(target);
    const poll = setInterval(() => { if (stopped()) { clearInterval(poll); io.disconnect(); resolve(false); } }, 500);
  });
}

export default function QuizInlineAd({ region, preview = false }: { region: SideAdRegion; preview?: boolean }): React.ReactElement {
  const cfg = useMemo(() => unitConfig(preview), [preview]);
  const store = useMemo(() => minorStore(), []);
  const minor = useSyncExternalStore(store.subscribe, store.get, () => 'guest' as const);
  const unit = useMemo(() => sideAdUnitAttrs(cfg, sideAdContext(cfg, region, sideAdKnownMinor(minor)).knownMinor, '320x100'), [cfg, region, minor]);
  const boxRef = useRef<HTMLElement>(null);
  const insRef = useRef<HTMLModElement>(null);
  const [status, setStatus] = useState<Status>('pending');
  const [claimed, setClaimed] = useState(false);

  useEffect(() => requestSideAd({ cfg, region, ready: (stopped) => whenNear(() => boxRef.current, stopped), ins: () => insRef.current, draw: () => setClaimed(true), setStatus }), [cfg, region]);

  // The box is always there with its full height; the label and the unit show only once the request is claimed, and stay hidden when unfilled.
  const shown = claimed && status !== 'unfilled';
  return (
    <aside
      ref={boxRef}
      aria-labelledby={shown ? 'quiz-inline-ad-label' : undefined}
      aria-hidden={shown ? undefined : true}
      data-testid="quiz-inline-ad"
      data-format="320x100"
      data-status={claimed ? status : 'waiting'}
      style={{ width: SIDE_AD.INLINE_WIDTH, maxWidth: '100%', height: INLINE_BOX_HEIGHT, margin: `${SIDE_AD.ANSWER_GAP}px auto`, overflow: 'hidden', position: 'static', visibility: shown ? 'visible' : 'hidden' }}
    >
      <p id="quiz-inline-ad-label" style={{ margin: `0 0 ${LABEL_GAP}px`, fontSize: 11, lineHeight: `${LABEL_H}px`, letterSpacing: '.04em', color: 'var(--ux-muted)', textAlign: 'center' }}>Advertisement</p>
      {claimed ? (
        <ins ref={insRef} className={UNIT_CLASS} style={{ display: 'block', width: SIDE_AD.INLINE_WIDTH, height: SIDE_AD.INLINE_HEIGHT }} {...(unit ?? {})} />
      ) : (
        <div style={{ width: SIDE_AD.INLINE_WIDTH, height: SIDE_AD.INLINE_HEIGHT }} />
      )}
    </aside>
  );
}
