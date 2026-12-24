'use client';

// CM-6: the small pieces of Messages: the avatar of a member, the glyphs of the prototype (24 px grid, 1.75 stroke) and the bottom sheet.

import '@/styles/community/spaces.css';
import '@/styles/community/dm.css';

import { useEffect, useRef } from 'react';

import { initialsOf } from '../ui';

import type { CmAuthor } from '@/lib/community/contract.types';

const TONES = ['', 'b', 'g', 'y'] as const;
const toneOf = (id: string): string => TONES[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % TONES.length]!;
const safeSrc = (u: string | null | undefined): string | null => (u && /^(https:\/\/|\/)/.test(u) ? u : null);

/** A member's picture, else initials. A member who left gets a plain disc. */
export function Ava({ who, size }: { who: CmAuthor | null; size?: 'sm' | 'lg' | 'xl' }): React.ReactElement {
  const src = safeSrc(who?.avatar);
  const cls = ['cms-avs', size ?? '', who ? toneOf(who.id) : ''].filter(Boolean).join(' ');
  const px = size === 'xl' ? 68 : size === 'lg' ? 40 : size === 'sm' ? 28 : 34;
  return <span className={cls} aria-hidden="true">{src ? <img src={src} alt="" width={px} height={px} loading="lazy" decoding="async" /> : who ? initialsOf(who.name || who.handle) : ''}</span>;
}

const P: Record<string, React.ReactNode> = {
  search: <><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2" /></>,
  pen: <><path d="M5 19l1-4L15.5 5.5a2.1 2.1 0 0 1 3 3L9 18z" /><path d="M13.5 7.5l3 3" /></>,
  back: <path d="M15 6l-6 6 6 6" />,
  more: <path d="M5 12h.01M12 12h.01M19 12h.01" strokeWidth={3} />,
  send: <path d="M4 12l16-8-6 16-3-7-7-1z" />,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></>,
  eye: <><path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6z" /><circle cx="12" cy="12" r="2.5" /></>,
  shield: <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z" />,
  mute: <><path d="M11 5L6 9H3v6h3l5 4V5z" /><path d="M16 9l5 6M21 9l-5 6" /></>,
  flag: <><path d="M5 21V4" /><path d="M5 5h12l-2 4 2 4H5" /></>,
  block: <><circle cx="12" cy="12" r="9" /><path d="M6 6l12 12" /></>,
  x: <path d="M6 6l12 12M18 6 6 18" />,
  me: <><circle cx="12" cy="8" r="4" /><path d="M4 20a8 8 0 0 1 16 0" /></>,
  reply: <><path d="M9 7L4 12l5 5" /><path d="M4 12h9a7 7 0 0 1 7 7" /></>,
  copy: <><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V6a2 2 0 0 1 2-2h8" /></>,
  img: <><rect x="4" y="5" width="16" height="14" rx="2" /><circle cx="9" cy="10" r="1.5" /><path d="m20 16-4.5-4.5L7 19" /></>,
  msg: <path d="M4.5 6.5A2.5 2.5 0 0 1 7 4h10a2.5 2.5 0 0 1 2.5 2.5v7A2.5 2.5 0 0 1 17 16h-6l-4.5 3.5V16H7a2.5 2.5 0 0 1-2.5-2.5z" />,
  useradd: <><circle cx="10" cy="8" r="4" /><path d="M3 20a7 7 0 0 1 14 0M19 8v6M16 11h6" /></>,
  chev: <path d="m9 6 6 6-6 6" />,
};
export type DmGlyph = keyof typeof P;

export function G({ n, s }: { n: DmGlyph; s?: 's' | 'xs' }): React.ReactElement {
  return <svg className={n === 'chev' ? 'chev' : s ? `i ${s}` : 'i'} viewBox="0 0 24 24" aria-hidden="true" focusable="false">{P[n]}</svg>;
}

/** The bottom sheet of the prototype (.sheet): Escape and the scrim close it, focus goes to its close button and comes back after. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }): React.ReactElement {
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    close.current?.focus();
    const key = (e: KeyboardEvent): void => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', key);
    return () => { window.removeEventListener('keydown', key); back?.focus?.(); };
  }, [onClose]);
  return (
    <div className="cms-scrim" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="cms-sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div className="grab" />
        <div className="cms-shh"><h2>{title}</h2><button ref={close} type="button" className="cms-ib" aria-label="Close" onClick={onClose}><G n="x" /></button></div>
        {children}
      </div>
    </div>
  );
}
