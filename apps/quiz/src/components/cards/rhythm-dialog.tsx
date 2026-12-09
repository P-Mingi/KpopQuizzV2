'use client';

// KpopCards CARDS-UPGRADE-1, lane C: the small modal of the rhythm screens (the group picker and the wait game). The look is the friends panel's (.dt, .adbox):
// the focus goes into the dialog, Tab and Shift+Tab stay inside it, Escape closes it, and the focus goes back to the button that opened it.
import { useEffect, useRef } from 'react';

import { Ico } from './card-art';

import '@/styles/cards/cards-rhythm.css';

export function RhythmDialog({ title, onClose, children, id }: { title: string; onClose: () => void; children: React.ReactNode; id?: string }): React.ReactElement {
  const box = useRef<HTMLDivElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    close.current?.focus();
    const key = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') { onCloseRef.current(); return; }
      if (e.key !== 'Tab' || !box.current) return;
      const items = [...box.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])')];
      if (items.length === 0) return;
      const first = items[0]!;
      const last = items[items.length - 1]!;
      const at = document.activeElement;
      if (e.shiftKey && (at === first || !box.current.contains(at))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (at === last || !box.current.contains(at))) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('keydown', key); opener?.focus?.(); };
  }, []);
  return (
    <div className="dt kcu-dt" id={id} ref={box} role="dialog" aria-modal="true" aria-label={title} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="adbox fr-box">
        <div className="ad-top"><span>{title}</span><button type="button" className="close in" aria-label="Close" ref={close} onClick={onClose}><Ico name="x" /></button></div>
        <div className="fr-body">{children}</div>
      </div>
    </div>
  );
}
