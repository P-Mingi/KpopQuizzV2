'use client';

// Small shared pieces of the staff screens (S25 to S28): a clock hook, the priority chip, the toggle chip, initials in the space colours
// (SpaceInitials of lane C replaces the local helper when it lands), a status line and the class names. Lane D (CMD), U2.

import { useEffect, useState } from 'react';

import { modApi } from '@/lib/community/mod-client';
import { priorityName } from '@/lib/community/mod-view';

import type { SlaTone } from '@/lib/community/mod-view';

/** The calls the staff screens make; tests and hosts can pass their own. */
export type ModApi = typeof modApi;
export const defaultApi: ModApi = modApi;

export const cx = (...a: Array<string | false | null | undefined>): string => a.filter(Boolean).join(' ');

/** A clock that ticks every `ms` on the client; `initial` is what the server render and the tests use. */
export function useNow(ms = 30000, initial?: number): Date {
  const [t, setT] = useState<number>(initial ?? Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setT(Date.now()), ms);
    return () => window.clearInterval(id);
  }, [ms]);
  return new Date(t);
}

/** True under 768 px (the phone sheet instead of the side panel). False on the server and on the first render. */
export function usePhone(): boolean {
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    const q = window.matchMedia('(max-width: 767px)');
    const f = (): void => setPhone(q.matches);
    f();
    q.addEventListener('change', f);
    return () => q.removeEventListener('change', f);
  }, []);
  return phone;
}

export const CARD = 'rounded-2xl border border-[var(--ux-line)] bg-[var(--ux-raised)]';
export const FIELD = 'w-full rounded-xl border border-[var(--ux-input)] bg-[var(--ux-raised)] px-3 py-2 text-[15px] text-[var(--ux-ink)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ux-pink)]';
export const MUTED = 'text-[var(--ux-muted)]';
export const FOCUS = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ux-pink)]';
export const TOUCH = 'min-h-[44px] md:min-h-[36px]';

const PRIO_STYLE: Record<0 | 1 | 2 | 3, string> = {
  0: 'border-[var(--ux-no)] bg-[var(--ux-no-soft)] text-[var(--ux-no)]',
  1: 'border-[var(--ux-warn)] bg-[var(--ux-surface)] text-[var(--ux-warn)]',
  2: 'border-[var(--ux-acc-blue)] bg-[var(--ux-surface)] text-[var(--ux-acc-blue)]',
  3: 'border-[var(--ux-edge)] bg-[var(--ux-surface)] text-[var(--ux-muted)]',
};

/** "P0" in a pill: the level is always written, colour only adds. */
export function PriorityChip({ priority, children }: { priority: 0 | 1 | 2 | 3; children?: React.ReactNode }): React.ReactElement {
  return (
    <span className={cx('inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[12px] font-semibold', PRIO_STYLE[priority])}>
      {priorityName(priority)}
      {children}
    </span>
  );
}

const TONE: Record<SlaTone, string> = { ok: 'text-[var(--ux-muted)]', urgent: 'font-semibold text-[var(--ux-warn)]', overdue: 'font-semibold text-[var(--ux-no)]' };
export const slaClass = (t: SlaTone): string => TONE[t];

/** A toggle chip (aria-pressed). `why` is the reason it is disabled and goes in the title. */
export function ToggleChip({ on, disabled, why, onClick, children }: { on: boolean; disabled?: boolean | undefined; why?: string | null | undefined; onClick?: (() => void) | undefined; children: React.ReactNode }): React.ReactElement {
  return (
    <button
      type="button"
      aria-pressed={on}
      disabled={disabled}
      title={why ?? undefined}
      onClick={onClick}
      className={cx(
        'inline-flex items-center rounded-full border px-3 text-[14px] font-medium', TOUCH, FOCUS,
        on ? 'border-[var(--ux-pink-fill)] bg-[var(--ux-pink-soft)] text-[var(--ux-pink-soft-ink)]' : 'border-[var(--ux-edge)] bg-transparent text-[var(--ux-ink)]',
        disabled && 'cursor-not-allowed opacity-40',
      )}
    >
      {children}
    </button>
  );
}

/** Initials in the space colours (no group logo). */
export function Initials({ name, color, textColor, size = 36 }: { name: string; color?: string | null; textColor?: string | null; size?: number }): React.ReactElement {
  const words = name.replace(/\bspace\b/i, '').trim().split(/\s+/).filter(Boolean);
  const text = (words.length > 1 ? words.map((w) => w[0]).join('').slice(0, 2) : (words[0] ?? '?').slice(0, 2)).toUpperCase();
  return (
    <span
      aria-hidden="true"
      className="inline-flex shrink-0 items-center justify-center rounded-xl font-bold"
      style={{ width: size, height: size, background: color ?? 'var(--ux-pink-soft)', color: textColor ?? 'var(--ux-pink-soft-ink)', fontSize: Math.round(size * 0.38) }}
    >
      {text}
    </span>
  );
}

/** The round initial of a fan or a staff member. */
export function PersonDot({ handle, size = 28 }: { handle: string; size?: number }): React.ReactElement {
  return (
    <span aria-hidden="true" className="inline-flex shrink-0 items-center justify-center rounded-full bg-[var(--ux-surface-2)] font-semibold text-[var(--ux-ink)]" style={{ width: size, height: size, fontSize: Math.round(size * 0.42) }}>
      {handle.replace(/^@/, '').charAt(0).toUpperCase()}
    </span>
  );
}

/** A line the screen reader hears when it changes (results, countdowns, errors). */
export function Live({ children, role = 'status', className }: { children?: React.ReactNode; role?: 'status' | 'alert'; className?: string }): React.ReactElement {
  return <p role={role} aria-live={role === 'alert' ? 'assertive' : 'polite'} className={cx('text-[14px]', className)}>{children}</p>;
}

export function Skeleton({ rows = 3 }: { rows?: number }): React.ReactElement {
  return (
    <div aria-busy="true" aria-label="Loading" role="status" className="grid gap-2">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="h-16 rounded-2xl bg-[var(--ux-surface)] motion-safe:animate-pulse" style={{ opacity: 1 - i * 0.15 }} />
      ))}
    </div>
  );
}

/** A switch (role=switch), 44 px touch target. */
export function Switch({ on, label, disabled, onChange }: { on: boolean; label: string; disabled?: boolean; onChange: (v: boolean) => void }): React.ReactElement {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={cx('relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border p-0.5 transition-colors motion-reduce:transition-none', FOCUS, on ? 'justify-end border-[var(--ux-ok)] bg-[var(--ux-ok)]' : 'justify-start border-[var(--ux-input)] bg-[var(--ux-surface)]', disabled && 'opacity-40')}
    >
      <span className="h-5 w-5 rounded-full bg-[var(--ux-knob-off)] shadow" />
      <span className="ux-sr">{on ? 'On' : 'Off'}</span>
    </button>
  );
}
