'use client';

// CM-2 (D5): the "I'm on duty" control of the staff screens (the space console and the owner console). While it is on, the page tells the database again
// every 5 minutes (the database counts a moderator as present for 15 minutes), so the filters know somebody is reading the queue. It never turns itself off:
// leaving the page lets the 15 minutes run out. Opening the queue also counts, so this button is for the moderator who waits for the queue to fill.

import { useCallback, useEffect, useRef, useState } from 'react';

import { DUTY_REFRESH_MS, startDutyLoop } from '@/lib/community/duty-loop';

import { cx, FOCUS, MUTED, TOUCH } from './mod-ui';

import type { ApiResult, DutyState } from '@/lib/community/mod-client';

const KEY = 'cm-on-duty';

export interface DutyApi {
  duty: () => Promise<ApiResult<DutyState>>;
  setDuty: (on: boolean) => Promise<ApiResult<DutyState>>;
}

export function DutyToggle({ api, refreshMs = DUTY_REFRESH_MS }: { api: DutyApi; refreshMs?: number }): React.ReactElement {
  const [on, setOn] = useState(false);
  const [staffed, setStaffed] = useState<boolean | null>(null);
  const [failed, setFailed] = useState(false);
  const busy = useRef(false);

  const send = useCallback(async (value: boolean): Promise<void> => {
    if (busy.current) return;
    busy.current = true;
    const r = await api.setDuty(value);
    busy.current = false;
    if (r.ok) { setFailed(false); setStaffed(r.data.staffed); } else setFailed(true);
  }, [api]);

  // Read the state once, and pick up where this tab left off (a reload keeps "on" for the tab).
  useEffect(() => {
    let alive = true;
    void api.duty().then((r) => { if (alive && r.ok) setStaffed(r.data.staffed); });
    try {
      if (window.sessionStorage.getItem(KEY) === '1') { setOn(true); void send(true); }
    } catch { /* storage can be blocked: the button still works */ }
    return () => { alive = false; };
  }, [api, send]);

  // While on, once at the start (the click) and then every 5 minutes for as long as the page is open.
  useEffect(() => {
    if (!on) return undefined;
    return startDutyLoop(() => { void send(true); }, refreshMs);
  }, [on, refreshMs, send]);

  const toggle = (): void => {
    const next = !on;
    setOn(next);
    try { if (next) window.sessionStorage.setItem(KEY, '1'); else window.sessionStorage.removeItem(KEY); } catch { /* ignore */ }
    void send(next);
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
        {failed ? 'Could not update your duty state. Try again.' : staffed === null ? '' : staffed ? 'A moderator is on duty.' : 'Nobody is on duty. Some held messages wait for the next moderator.'}
      </p>
    </div>
  );
}
