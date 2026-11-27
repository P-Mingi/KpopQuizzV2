'use client';

// Small building blocks of the owner console (desktop only, the existing admin look: tokens bg-surface, text-primary, border-default).
// Plain markup, no portal, so every state renders in static markup for the tests. Lane D (CMD).

import { useEffect, useId, useRef, useState } from 'react';

import { initials } from '@/lib/community/console-view';

import type { ReactNode } from 'react';

const FOCUS = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent';

type BtnTone = 'primary' | 'ghost' | 'danger';
interface BtnProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'className'> { tone?: BtnTone; small?: boolean }

/** A real button, 36 px high on the desktop console, visible focus, a disabled one keeps its tooltip (title) and aria-disabled. */
export function Btn({ tone = 'ghost', small, type = 'button', disabled, title, children, ...rest }: BtnProps): React.ReactElement {
  const base = `inline-flex items-center justify-center rounded-full font-semibold whitespace-nowrap ${small ? 'h-8 px-3 text-xs' : 'h-9 px-4 text-sm'} ${FOCUS}`;
  const look =
    tone === 'primary'
      ? 'bg-[var(--ux-pink-fill)] text-[var(--ux-on-accent)] hover:bg-[var(--ux-pink-fill-h)]'
      : tone === 'danger'
        ? 'border border-default text-primary hover:bg-surface underline decoration-dotted'
        : 'border border-default text-primary hover:bg-surface';
  return (
    <button type={type} disabled={disabled} aria-disabled={disabled || undefined} title={title} className={`${base} ${look} ${disabled ? 'opacity-45 cursor-not-allowed' : ''}`} {...rest}>
      {children}
    </button>
  );
}

/** A status chip: text always carries the meaning, the border style only adds to it. */
export function Chip({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'ok' | 'warn' | 'bad' }): React.ReactElement {
  const t = tone === 'ok' ? 'border-solid font-bold' : tone === 'warn' ? 'border-dashed font-bold' : tone === 'bad' ? 'border-double border-4 font-bold' : 'border-solid';
  return <span className={`inline-flex items-center rounded-full border border-default px-2.5 py-0.5 text-xs text-primary ${t}`}>{children}</span>;
}

/** Colour initials in the group colours, never a logo (`SpaceInitials` of lane C replaces it when it lands). */
export function Initials({ name, bg, fg }: { name: string; bg?: string | null; fg?: string | null }): React.ReactElement {
  return (
    <span aria-hidden="true" className="inline-flex h-8 min-w-8 items-center justify-center rounded-lg px-1.5 text-xs font-extrabold bg-surface text-primary border border-default" style={bg || fg ? { background: bg ?? undefined, color: fg ?? undefined } : undefined}>
      {initials(name)}
    </span>
  );
}

export function Panel({ children, label, className = '' }: { children: ReactNode; label?: string; className?: string }): React.ReactElement {
  return (
    <section aria-label={label} className={`rounded-xl border border-default bg-surface p-4 ${className}`}>
      {children}
    </section>
  );
}

export function Heading({ children, sub, right }: { children: ReactNode; sub?: ReactNode; right?: ReactNode }): React.ReactElement {
  return (
    <div className="mb-3 flex items-start justify-between gap-4">
      <div>
        <h2 className="text-lg font-bold text-primary">{children}</h2>
        {sub ? <p className="mt-1 text-sm text-secondary">{sub}</p> : null}
      </div>
      {right}
    </div>
  );
}

export function Field({ label, hint, children, error }: { label: string; hint?: ReactNode; children: (id: string, describedBy: string | undefined) => ReactNode; error?: string | null }): React.ReactElement {
  const id = useId();
  const hid = hint || error ? `${id}-h` : undefined;
  return (
    <div className="flex flex-col gap-1 text-sm">
      <label htmlFor={id} className="font-semibold text-primary">{label}</label>
      {children(id, hid)}
      {error ? <p id={hid} role="alert" className="text-xs font-semibold text-primary">{error}</p> : hint ? <p id={hid} className="text-xs text-secondary">{hint}</p> : null}
    </div>
  );
}

export const inputCls = `h-9 w-full rounded-lg border border-default bg-primary px-3 text-sm text-primary ${FOCUS}`;
export const textareaCls = `w-full rounded-lg border border-default bg-primary p-3 text-sm text-primary ${FOCUS}`;

export function TextInput(props: React.InputHTMLAttributes<HTMLInputElement>): React.ReactElement {
  return <input {...props} className={inputCls} />;
}

/** One-of choice as a real radio group inside a fieldset. */
export function Radios<T extends string>({ legend, value, options, onChange }: { legend: string; value: T; options: ReadonlyArray<{ id: T; label: string; disabled?: boolean }>; onChange: (v: T) => void }): React.ReactElement {
  const name = useId();
  return (
    <fieldset className="flex flex-col gap-2 text-sm">
      <legend className="mb-1 font-semibold text-primary">{legend}</legend>
      {options.map((o) => (
        <label key={o.id} className={`flex items-center gap-2 text-primary ${o.disabled ? 'opacity-50' : ''}`}>
          <input type="radio" name={name} value={o.id} checked={value === o.id} disabled={o.disabled} onChange={() => onChange(o.id)} className="h-4 w-4" />
          {o.label}
        </label>
      ))}
    </fieldset>
  );
}

/** A modal over the console. Escape and Cancel close it; the first button of `autoFocusCancel` gets the focus (the safe choice). */
export function Dialog({ title, onClose, children, wide, labelledBy }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean; labelledBy?: string }): React.ReactElement {
  const hid = useId();
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  // Runs once per dialog: focus the safe button, close on Escape, give the focus back on close. The parent re-renders on every key
  // typed in a field of the dialog, so onClose is read through a ref and never re-runs this effect.
  useEffect(() => {
    const prev = typeof document !== 'undefined' ? document.activeElement : null;
    ref.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    const key = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') closeRef.current();
    };
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('keydown', key);
      if (prev instanceof HTMLElement) prev.focus();
    };
  }, []);
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4">
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={labelledBy ?? hid} className={`max-h-[90vh] w-full overflow-auto rounded-2xl border border-default bg-primary p-6 shadow-xl ${wide ? 'max-w-2xl' : 'max-w-md'}`}>
        <h3 id={hid} className="text-lg font-bold text-primary">{title}</h3>
        {children}
      </div>
    </div>
  );
}

/** Cancel and confirm. Cancel holds the focus first; the confirm is disabled while a request runs. */
export function DialogFoot({ onCancel, onConfirm, confirm, cancel = 'Cancel', busy, disabled, tone = 'primary' }: { onCancel: () => void; onConfirm: () => void; confirm: string; cancel?: string; busy?: boolean; disabled?: boolean; tone?: BtnTone }): React.ReactElement {
  return (
    <div className="mt-5 flex justify-end gap-2">
      <Btn onClick={onCancel} data-autofocus>{cancel}</Btn>
      <Btn tone={tone} onClick={onConfirm} disabled={busy || disabled}>{busy ? 'Working' : confirm}</Btn>
    </div>
  );
}

export function ErrorLine({ text }: { text: string | null | undefined }): React.ReactElement | null {
  return text ? <p role="alert" className="mt-3 rounded-lg border border-default px-3 py-2 text-sm font-semibold text-primary">{text}</p> : null;
}

/** A polite live region that says what just happened for 4 seconds. */
export function useToast(ms = 4000): { text: string | null; say: (t: string) => void } {
  const [text, setText] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  return {
    text,
    say: (t: string): void => {
      if (timer.current) clearTimeout(timer.current);
      setText(t);
      timer.current = setTimeout(() => setText(null), ms);
    },
  };
}

export function Toast({ text }: { text: string | null }): React.ReactElement {
  return (
    <div aria-live="polite" role="status" className="pointer-events-none fixed bottom-6 left-1/2 z-[100] -translate-x-1/2">
      {text ? <p className="rounded-full border border-default bg-primary px-5 py-2 text-sm font-semibold text-primary shadow-lg">{text}</p> : null}
    </div>
  );
}

/** Table with a caption for screen readers. */
export function Table({ caption, head, children }: { caption: string; head: readonly string[]; children: ReactNode }): React.ReactElement {
  return (
    <div className="overflow-x-auto rounded-xl border border-default bg-surface">
      <table className="w-full min-w-[720px] border-collapse text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-default">
            {head.map((h, i) => (
              <th key={`${h}${i}`} scope="col" className="px-3 py-2 text-xs font-semibold text-secondary">{h || <span className="sr-only">Actions</span>}</th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
export const tdCls = 'px-3 py-2 align-middle text-primary';
export const trCls = 'border-b border-default last:border-b-0';

/** Loading and error shell shared by every tab. */
export function Loaded({ loading, error, children }: { loading: boolean; error: string | null; children: ReactNode }): React.ReactElement {
  if (error) return <ErrorLine text={error} />;
  if (loading) return <p role="status" className="py-8 text-sm text-secondary">Loading</p>;
  return <>{children}</>;
}
