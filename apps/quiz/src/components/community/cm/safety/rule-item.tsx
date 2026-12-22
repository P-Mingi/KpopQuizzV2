'use client';

import { useEffect, useRef } from 'react';

/**
 * One rule of /community/rules. Every rule is open in the HTML (search engines and screen readers read all the text). On a phone the rules
 * fold after hydration, except R2 (the board) and the one the link points at (`#r5`).
 */
export function RuleItem({ code, title, body, ok, no, defaultOpen }: { code: string; title: string; body: string; ok: string; no: string; defaultOpen?: boolean | undefined }): React.ReactElement {
  const ref = useRef<HTMLDetailsElement>(null);
  const anchor = code.toLowerCase();

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof window.matchMedia !== 'function' || !window.matchMedia('(max-width: 767px)').matches) return;
    const target = window.location.hash.replace('#', '');
    el.open = target ? target === anchor : defaultOpen === true;
    const onHash = (): void => { if (window.location.hash === `#${anchor}`) el.open = true; };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [anchor, defaultOpen]);

  return (
    <details ref={ref} open id={anchor} className="scroll-mt-24 border-t border-[var(--ux-line)] first:border-t-0" data-rule={code}>
      <summary className="flex min-h-[44px] cursor-pointer items-center gap-3 py-3 text-[16px] font-semibold">
        <span className="inline-grid h-7 min-w-9 place-items-center rounded-full bg-[var(--ux-pink-soft)] px-2 text-[13px] text-[var(--ux-pink-soft-ink)]">{code}</span>
        <span>{title}</span>
      </summary>
      <div className="pb-4 pl-0 md:pl-12">
        <p className="text-[15px]">{body}</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <p className="rounded-xl bg-[var(--ux-surface)] p-3 text-[14px]"><b className="mb-1 block text-[12px] uppercase tracking-wide">OK</b>{ok}</p>
          <p className="rounded-xl bg-[var(--ux-surface)] p-3 text-[14px]"><b className="mb-1 block text-[12px] uppercase tracking-wide">Not OK</b>{no}</p>
        </div>
      </div>
    </details>
  );
}
