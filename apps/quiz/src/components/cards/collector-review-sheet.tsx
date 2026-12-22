'use client';

// KpopCards CARDS-UPGRADE-1, lane D (NET_CARDS_COLLECTOR and NET_CARDS_AUTO_SHARDS, C2#8 and decision 7): the review sheet of the duplicates. The button of the
// binder says "Review 34 duplicates" and opens this sheet: what would go, grouped by edition, with two toggles ("Keep 1 duplicate of Holo and up", on by
// default, and "Keep duplicates of my wishlist groups") and a tick on every card. The confirm says exactly what it does: "Recycle 21 cards for 38 shards".
// Mode 'convert' is the one-time conversion of the copies already held (POST /api/cards/convert, once per player, the listed cards only, each left at one copy);
// mode 'recycle' is today's recycle, one extra at a time, or the bulk call when nothing was changed from "everything".
import { useEffect, useMemo, useRef, useState } from 'react';

import { RARITY_LABEL } from '@/lib/cards/rules';
import { duplicates } from '@/lib/cards/glossary';
import { REVIEW_DEFAULTS, recycleConfirm, reviewByEdition, reviewPlan, wishGroups } from '@/lib/cards/ui-model-collector';
import { isApiError } from '@/lib/kpopcards/contract';
import { newKey } from '@/lib/kpopcards/registry';

import { Gem, Ico } from './card-art';
import { useCards } from './cards-provider';
import { useUpgradeApi } from './use-upgrade';

import '@/styles/cards/cards-collector.css';

import type { ReviewLine, ReviewOptions } from '@/lib/cards/ui-model-collector';

export interface ReviewSheetProps {
  mode: 'recycle' | 'convert';
  lines: readonly ReviewLine[];
  onClose: () => void;
  /** Called after a confirm that changed something (the binder reads the wallet and the preview again). */
  onDone: () => void;
}

export function ReviewSheet({ mode, lines, onClose, onDone }: ReviewSheetProps): React.ReactElement {
  const { kc, state, byN, toast, refresh, recycle } = useCards();
  const api = useUpgradeApi();
  const [opts, setOpts] = useState<ReviewOptions>(REVIEW_DEFAULTS);
  const [off, setOff] = useState<ReadonlySet<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const groups = useMemo(() => wishGroups(state?.wishlist ?? [], byN), [state?.wishlist, byN]);
  const plan = useMemo(() => reviewPlan(lines, opts, mode, groups, off), [lines, opts, mode, groups, off]);
  const total = lines.reduce((a, l) => a + l.extras, 0);
  const planned = useMemo(() => new Map(plan.items.map((x) => [x.n, x])), [plan]);

  useEffect(() => {
    closeRef.current?.focus();
    const key = (e: KeyboardEvent): void => { if (e.key === 'Escape' && !busy) onClose(); };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [onClose, busy]);

  const flip = (n: number): void => setOff((prev) => { const s = new Set(prev); if (s.has(n)) s.delete(n); else s.add(n); return s; });

  const confirm = async (): Promise<void> => {
    if (busy || plan.cards === 0) return;
    setBusy(true);
    try {
      if (mode === 'convert') {
        if (!api) { toast('Something went wrong. Try again.'); return; }
        const r = await api.convert({ key: newKey(), cards: plan.items.map((x) => x.n) });
        if (isApiError(r)) { toast(r.error === 'nothing_to_convert' ? 'Nothing is left to convert.' : 'Something went wrong. Try again.'); return; }
        toast(`${duplicates(r.converted)} became ${r.shards} shards.`);
      } else if (!opts.keepSpare && !opts.keepWishGroups && off.size === 0) {
        // Everything on the list goes: the one bulk call of today.
        const r = await recycle();
        if ('error' in r) { toast('Could not recycle. Try again.'); return; }
        toast(`Recycled ${duplicates(r.recycled)} for ${r.shards} shards.`);
      } else {
        if (!kc) { toast('Something went wrong. Try again.'); return; }
        let cards = 0;
        let shards = 0;
        for (const it of plan.items) {
          for (let k = 0; k < it.give; k++) {
            const r = await kc.recycle({ key: newKey(), confirm: true, n: it.n });
            if (isApiError(r)) { toast(`Recycled ${cards} cards for ${shards} shards, then it stopped. Try again.`); await refresh(); onDone(); return; }
            cards += r.recycled;
            shards += r.shards;
          }
        }
        toast(`Recycled ${cards} cards for ${shards} shards.`);
      }
      await refresh();
      onDone();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="dt kcu-col" role="dialog" aria-modal="true" aria-label="Review your duplicates" onClick={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div className="sheet kcu-review" id="review-sheet">
        <button type="button" className="close" aria-label="Close" ref={closeRef} onClick={onClose} disabled={busy}><Ico name="x" /></button>
        <h2 className="rv-h">{/* UX-1 GLOSS (prototype B, W6) */}{mode === 'convert' ? `Turn ${duplicates(total)} into shards` : `Review ${duplicates(total)}`}</h2>
        <p className="d-sub">
          {mode === 'convert'
            ? 'One time only. Each card keeps one copy and the duplicates become shards. Tick what you want to convert. Anything you leave out stays in your binder.'
            : 'One copy of each card always stays. Locked, Gold and Full Art cards are never recycled here.'}
        </p>
        <div className="rv-opts">
          <label className="privacy-row"><span><b>Keep 1 duplicate of Holo and up</b>{mode === 'convert' ? <small className="why">Holo, Era, Gold and Full Art duplicates stay as they are.</small> : null}</span><input type="checkbox" className="switch" checked={opts.keepSpare} onChange={(e) => setOpts({ ...opts, keepSpare: e.target.checked })} /></label>
          <label className="privacy-row"><span><b>Keep duplicates of my wishlist groups</b></span><input type="checkbox" className="switch" checked={opts.keepWishGroups} onChange={(e) => setOpts({ ...opts, keepWishGroups: e.target.checked })} /></label>
        </div>
        <div className="rv-groups">
          {reviewByEdition(lines).map((g) => (
            <section key={g.rarity} className="rv-ed" aria-label={RARITY_LABEL[g.rarity]}>
              <h3><Gem r={g.rarity} className={`gem gc-${g.rarity}`} />{RARITY_LABEL[g.rarity]}</h3>
              <ul>
                {g.lines.map((l) => {
                  const it = planned.get(l.n);
                  return (
                    <li key={l.n} className={it ? 'on' : 'off'}>
                      <label>
                        <input type="checkbox" checked={!off.has(l.n)} onChange={() => flip(l.n)} aria-label={`${l.name}, ${RARITY_LABEL[l.rarity]}`} />
                        <span className="rv-name">{l.name}{l.group ? <small>{l.group}</small> : null}</span>
                        <span className="rv-n">{it ? `×${it.give}` : 'Kept'}</span>
                        <span className="rv-s num">{it ? `+${it.shards}` : ''}</span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
        <div className="rv-foot">
          <button type="button" className="btn-quiet" onClick={onClose} disabled={busy}>Not now</button>
          <button type="button" className="btn-primary" id="rv-go" onClick={() => void confirm()} disabled={busy || plan.cards === 0} aria-busy={busy}>{plan.cards === 0 ? 'Nothing to recycle' : mode === 'convert' ? recycleConfirm(plan.cards, plan.shards).replace('Recycle', 'Convert') : recycleConfirm(plan.cards, plan.shards)}</button>
        </div>
      </div>
    </div>
  );
}
