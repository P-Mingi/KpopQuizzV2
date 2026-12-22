'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { Icon } from './icon';

/** UX-1 Q16: a toast may lead with a check (a copy that worked). UX-1 HE13: it may carry one action ("Undo"); it then stays
 *  `duration` ms (2400 by default) and a bar drains over that time. The action hides the toast. */
export interface ToastOptions {
  icon?: 'check' | undefined;
  action?: { label: string; onClick: () => void } | undefined;
  duration?: number | undefined;
}

interface UxFeedback {
  /** Show a short toast (2.4s). The toast is itself a polite status region. */
  toast: (message: string, options?: ToastOptions) => void;
  /** Say something to screen readers only (game results, "Your quiz is live"). */
  announce: (message: string) => void;
}

const Ctx = createContext<UxFeedback>({ toast: () => {}, announce: () => {} });

/** Toast + aria-live region for v11 pages (DESIGN-SPEC 16.9). Mounted once by the
 *  shell (UxProviders); use useUxToast() anywhere under it. */
export function UxFeedbackProvider({ children }: { children: React.ReactNode }): React.ReactElement {
  const [msg, setMsg] = useState('');
  const [icon, setIcon] = useState<ToastOptions['icon']>(undefined);
  const [action, setAction] = useState<ToastOptions['action']>(undefined);
  const [duration, setDuration] = useState(2400);
  // A new toast restarts the bar (its key).
  const [seq, setSeq] = useState(0);
  const [shown, setShown] = useState(false);
  const [live, setLive] = useState('');
  const timer = useRef<number | undefined>(undefined);
  const liveTimer = useRef<number | undefined>(undefined);

  const toast = useCallback((m: string, options?: ToastOptions) => {
    setMsg(m);
    setIcon(options?.icon);
    setAction(options?.action);
    const ms = options?.duration ?? 2400;
    setDuration(ms);
    setSeq((n) => n + 1);
    setShown(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setShown(false), ms);
  }, []);

  const act = useCallback(() => {
    window.clearTimeout(timer.current);
    setShown(false);
    action?.onClick();
  }, [action]);

  const announce = useCallback((m: string) => {
    // Clear first so the same sentence twice is still announced.
    setLive('');
    window.clearTimeout(liveTimer.current);
    liveTimer.current = window.setTimeout(() => setLive(m), 30);
  }, []);

  useEffect(() => () => { window.clearTimeout(timer.current); window.clearTimeout(liveTimer.current); }, []);

  const value = useMemo(() => ({ toast, announce }), [toast, announce]);

  return (
    <Ctx value={value}>
      {children}
      <div className="ux-layer">
        <div className={`ux-toast${icon ? ' has-ic' : ''}${action ? ' has-act' : ''}${shown ? ' is-shown' : ''}`} role="status" aria-live="polite" data-testid="ux-toast">
          {icon ? <Icon name={icon} className="ux-toast-ic" /> : null}
          {action ? <span className="ux-toast-t">{msg}</span> : msg}
          {action ? <button type="button" className="ux-toast-act" onClick={act} tabIndex={shown ? undefined : -1}>{action.label}</button> : null}
          {action ? <i key={seq} className="ux-toast-bar" style={{ animationDuration: `${duration}ms` }} aria-hidden="true" /> : null}
        </div>
        <div className="ux-sr" aria-live="polite" aria-atomic="true" data-testid="ux-live">{live}</div>
      </div>
    </Ctx>
  );
}

export function useUxToast(): UxFeedback['toast'] { return useContext(Ctx).toast; }
export function useAnnounce(): UxFeedback['announce'] { return useContext(Ctx).announce; }
