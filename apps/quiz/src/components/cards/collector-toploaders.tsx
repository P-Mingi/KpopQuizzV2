'use client';

// KpopCards CARDS-UPGRADE-1, lane D (NET_CARDS_COLLECTOR, C2#9): "Choose your 3 toploaders" on the player's own page. Any owned card, in the player's order
// (the showcase of today is picked for them: starred cards, the rarest first). Saved with POST /api/cards/toploaders; the three cards then replace the showcase on
// the player page and in the ranking. A card can be taken out, moved earlier or later, and the choice can be left empty to go back to the starred showcase.
import { useEffect, useMemo, useRef, useState } from 'react';

import { RARITY_LABEL } from '@/lib/cards/rules';
import { toploaderChoices } from '@/lib/cards/ui-model-collector';
import { isApiError } from '@/lib/kpopcards/contract';
import { TOPLOADERS } from '@/lib/kpopcards/upgrade-contract';

import { CardFront, Ico } from './card-art';
import { useCards } from './cards-provider';
import { useUpgradeApi } from './use-upgrade';

import '@/styles/cards/cards-collector.css';

import type { CardRef } from '@/lib/kpopcards/contract';

const SHOWN = 90;

export function ToploaderPicker({ current, onSaved }: { current: readonly CardRef[]; onSaved: () => void }): React.ReactElement | null {
  const { catalog, owned, byN, toast, status } = useCards();
  const api = useUpgradeApi();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<number[]>([]);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const choices = useMemo(() => toploaderChoices(catalog.cards.concat(catalog.retired.filter((c) => owned.has(c.n))), owned), [catalog, owned]);
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (t ? choices.filter((c) => c.name.toLowerCase().includes(t) || (c.group ?? '').toLowerCase().includes(t)) : choices).slice(0, SHOWN);
  }, [choices, q]);

  useEffect(() => {
    if (!open) return undefined;
    closeRef.current?.focus();
    const key = (e: KeyboardEvent): void => { if (e.key === 'Escape' && !busy) setOpen(false); };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [open, busy]);

  if (status !== 'ready' || !api) return null;
  const start = (): void => { setPicked(current.map((x) => x.n)); setQ(''); setOpen(true); };
  const close = (): void => { setOpen(false); triggerRef.current?.focus(); };
  const add = (n: number): void => setPicked((p) => (p.includes(n) || p.length >= TOPLOADERS ? p : [...p, n]));
  const drop = (n: number): void => setPicked((p) => p.filter((x) => x !== n));
  const move = (n: number, d: -1 | 1): void => setPicked((p) => { const i = p.indexOf(n); const j = i + d; if (i < 0 || j < 0 || j >= p.length) return p; const c = [...p]; [c[i], c[j]] = [c[j]!, c[i]!]; return c; });
  const save = async (): Promise<void> => {
    if (busy) return;
    setBusy(true);
    const r = await api.toploaders({ cards: picked });
    setBusy(false);
    if (isApiError(r)) { toast(r.error === 'not_owned' ? 'You can only pick cards you own.' : 'Could not save your toploaders. Try again.'); return; }
    toast(picked.length ? 'Your toploaders are saved.' : 'Your showcase is back to your starred cards.');
    onSaved();
    close();
  };

  return (
    <>
      <button type="button" className="btn-outline sm tl-open" id="tl-open" ref={triggerRef} onClick={start}>Choose your {TOPLOADERS} toploaders</button>
      {open ? (
        <div className="dt kcu-col" role="dialog" aria-modal="true" aria-label={`Choose your ${TOPLOADERS} toploaders`} onClick={(e) => { if (e.target === e.currentTarget && !busy) close(); }}>
          <div className="sheet kcu-tl" id="tl-sheet">
            <button type="button" className="close" aria-label="Close" ref={closeRef} onClick={close} disabled={busy}><Ico name="x" /></button>
            <h2 className="rv-h">Choose your {TOPLOADERS} toploaders</h2>
            <p className="d-sub">Any card you own, in your order. They show on your page and in the ranking.</p>
            <ol className="tl-slots" aria-label="Your toploaders, in order">
              {Array.from({ length: TOPLOADERS }, (_, i) => {
                const n = picked[i];
                const c = n !== undefined ? byN.get(n) : undefined;
                return (
                  <li key={i} className={c ? 'full' : 'free'}>
                    {c ? (
                      <>
                        <span className="tl-card"><CardFront card={c} /></span>
                        <span className="tl-btns">
                          <button type="button" className="btn-quiet sm" onClick={() => move(c.n, -1)} disabled={i === 0} aria-label={`Move ${c.name} earlier`}>{'←'}</button>
                          <button type="button" className="btn-quiet sm" onClick={() => move(c.n, 1)} disabled={i === picked.length - 1} aria-label={`Move ${c.name} later`}>{'→'}</button>
                          <button type="button" className="btn-quiet sm" onClick={() => drop(c.n)} aria-label={`Take ${c.name} out`}><Ico name="x" /></button>
                        </span>
                      </>
                    ) : <span className="tl-empty">Slot {i + 1}</span>}
                  </li>
                );
              })}
            </ol>
            <label className="search tl-search">
              <svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
              <input type="search" placeholder="Search your cards" aria-label="Search your cards" value={q} onChange={(e) => setQ(e.target.value)} />
            </label>
            {choices.length === 0 ? <p className="emptyline">Open a pack first. You pick from the cards you own.</p> : (
              <ul className="tl-grid" aria-label="Your cards">
                {shown.map((c) => {
                  const on = picked.includes(c.n);
                  return (
                    <li key={c.n}>
                      <button type="button" className="tl-pick" aria-pressed={on} aria-label={`${c.name}, ${RARITY_LABEL[c.rarity]}${on ? ', picked' : ''}`} onClick={() => (on ? drop(c.n) : add(c.n))} disabled={!on && picked.length >= TOPLOADERS}>
                        <CardFront card={c} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            <div className="rv-foot">
              <button type="button" className="btn-quiet" onClick={close} disabled={busy}>Cancel</button>
              <button type="button" className="btn-primary" id="tl-save" onClick={() => void save()} disabled={busy} aria-busy={busy}>{picked.length ? `Save ${picked.length} ${picked.length === 1 ? 'toploader' : 'toploaders'}` : 'Use my starred cards'}</button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
