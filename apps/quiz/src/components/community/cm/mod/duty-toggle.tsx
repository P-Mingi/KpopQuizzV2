'use client';

// CM-2 (D5): the "I'm on duty" control of the staff screens (the space console and the owner console). While it is on, the page tells the database again
// every 5 minutes while the tab is visible (the database counts a moderator as present for 15 minutes), so the filters know somebody is reading the queue.
// It ends by itself 2 hours after the last click, or when the tab stays hidden for more than 10 minutes (CM-2b): leaving the page lets the 15 minutes run out. Opening the queue also counts, so this button is for the moderator who waits for the queue to fill.

import { useEffect, useMemo, useRef, useState } from 'react';

import { createDutySender, DUTY_REFRESH_MS, dutyStartExpired, restoreDutyStart, startDutyLoop } from '@/lib/community/duty-loop';

import { cx, FOCUS, MUTED, TOUCH } from './mod-ui';

import type { DutyEndReason } from '@/lib/community/duty-loop';
import type { ApiResult, DutyState } from '@/lib/community/mod-client';

// The tab keeps the time of the last click "on". A reload restores "on" only while that click is under 2 hours old.
const KEY = 'cm-on-duty';

const ENDED: Record<DutyEndReason, string> = {
  session: 'Your duty ended after 2 hours. Tap to stay on duty.',
  hidden: 'Your duty ended because this tab was hidden for more than 10 minutes. Tap to stay on duty.',
};

export interface DutyApi {
  duty: () => Promise<ApiResult<DutyState>>;
  setDuty: (on: boolean) => Promise<ApiResult<DutyState>>;
}

export function DutyToggle({ api, refreshMs = DUTY_REFRESH_MS }: { api: DutyApi; refreshMs?: number }): React.ReactElement {
  const [on, setOn] = useState(false);
  const [staffed, setStaffed] = useState<boolean | null>(null);
  const [failed, setFailed] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const startedAt = useRef<number | null>(null);

  const sender = useMemo(() => createDutySender(
    (value: boolean) => api.setDuty(value),
    (r) => { if (r.ok) { setFailed(false); setStaffed(r.data.staffed); } else setFailed(true); },
  ), [api]);

  const store = (value: string | null): void => {
    try { if (value === null) window.sessionStorage.removeItem(KEY); else window.sessionStorage.setItem(KEY, value); } catch { /* ignore */ }
  };

  // Read the state once, and pick up where this tab left off (a reload keeps "on" for the tab, for at most 2 hours after the last click).
  useEffect(() => {
    let alive = true;
    void api.duty().then((r) => { if (alive && r.ok) setStaffed(r.data.staffed); });
    try {
      const stored = window.sessionStorage.getItem(KEY);
      const at = restoreDutyStart(stored, Date.now());
      if (at !== null) {
        startedAt.current = at;
        setOn(true);
        if (document.visibilityState !== 'hidden') sender.refresh();
      } else if (dutyStartExpired(stored, Date.now())) {
        window.sessionStorage.removeItem(KEY);
        if (stored !== '1') setNotice(ENDED.session);
      }
    } catch { /* storage can be blocked: the button still works */ }
    return () => { alive = false; };
  }, [api, sender]);

  // While on: every 5 minutes while the tab is visible, for at most 2 hours after the last click, and not once the tab was hidden for more than 10 minutes.
  useEffect(() => {
    if (!on) return undefined;
    const handle = startDutyLoop(() => { sender.refresh(); }, refreshMs, {
      isHidden: () => document.visibilityState === 'hidden',
      ...(startedAt.current !== null ? { startedAt: startedAt.current } : {}),
      onEnd: (reason) => { setOn(false); setNotice(ENDED[reason]); store(null); sender.intent(false); },
    });
    const onVisibility = (): void => { handle.visibilityChanged(); };
    document.addEventListener('visibilitychange', onVisibility);
    return () => { document.removeEventListener('visibilitychange', onVisibility); handle(); };
  }, [on, refreshMs, sender]);

  const toggle = (): void => {
    const next = !on;
    setNotice(null);
    if (next) { const now = Date.now(); startedAt.current = now; store(String(now)); } else { startedAt.current = null; store(null); }
    setOn(next);
    sender.intent(next);
  };

  return (
    <div className="flex flex-wrap items-center gap-3" data-testid="duty-toggle">
      <button
        type="button"
        aria-pressed={on}
        onClick={toggle}
        className={cx('inline-flex items-center rounded-full border px-4 text-[14px] font-semibold', TOUCH, FOCUS, on ? 'border-[var(--ux-pink-fill)] bg-[var(--ux-surface)]' : 'border-[var(--ux-line)]')}
      >
        {on ? 'On duty' : "I'm on duty"}
      </button>
      <p role="status" className={cx('text-[13px]', MUTED)}>
        {failed ? 'Could not update your duty state. Try again.' : notice !== null ? notice : staffed === null ? '' : staffed ? 'A moderator is on duty.' : 'Nobody is on duty. Some held messages wait for the next moderator.'}
      </p>
    </div>
  );
}
