'use client';

// COMMUNITY-1 lane B (plan 8.1, D-17, S07): the chips of a message (a tap toggles yours; a long press or a hover lists the first 20
// reactors) and the picker of the six drawn icons. Counts are exact.

import { useRef } from 'react';

import { REACTIONS } from '@/lib/community/types';
import { REACTION_LABEL, ReactionIcon } from './icons';

import type { CmMessageView } from '@/lib/community/contract.types';
import type { Reaction } from '@/lib/community/types';

export interface ReactionBarProps {
  m: Pick<CmMessageView, 'reaction_counts' | 'mine_reactions'>;
  onToggle: (r: Reaction, on: boolean) => void;
  onReactors: (r: Reaction) => void;
  disabled?: boolean;
}

export function ReactionBar({ m, onToggle, onReactors, disabled }: ReactionBarProps): React.ReactElement | null {
  const chips = REACTIONS.filter((r) => (m.reaction_counts[r] ?? 0) > 0);
  const timer = useRef<number | null>(null);
  if (chips.length === 0) return null;
  return (
    <div className="cmc-rx" role="group" aria-label="Reactions">
      {chips.map((r) => {
        const mine = m.mine_reactions.includes(r);
        const n = m.reaction_counts[r] ?? 0;
        return (
          <button
            key={r} type="button" className={`cmc-rxc${mine ? ' is-mine' : ''}`} aria-pressed={mine} disabled={disabled}
            aria-label={`${REACTION_LABEL[r]}, ${n}${mine ? ', you reacted' : ''}`}
            onClick={() => onToggle(r, !mine)}
            onContextMenu={(e) => { e.preventDefault(); onReactors(r); }}
            onPointerDown={(e) => { if (e.pointerType === 'touch') timer.current = window.setTimeout(() => { timer.current = null; onReactors(r); }, 450); }}
            onPointerUp={() => { if (timer.current) { window.clearTimeout(timer.current); timer.current = null; } }}
            onPointerLeave={() => { if (timer.current) { window.clearTimeout(timer.current); timer.current = null; } }}
          >
            <span className="cmc-rxi"><ReactionIcon name={r} size={14} />{n}</span>
          </button>
        );
      })}
    </div>
  );
}

export function ReactionPicker({ mine, onPick, size = 'sm' }: { mine: readonly Reaction[]; onPick: (r: Reaction, on: boolean) => void; size?: 'sm' | 'lg' }): React.ReactElement {
  return (
    <div className={`cmc-rp cmc-rp-${size}`} role="group" aria-label="React">
      {REACTIONS.map((r) => {
        const on = mine.includes(r);
        return (
          <button key={r} type="button" className={`cmc-rpb${on ? ' is-on' : ''}`} aria-pressed={on} aria-label={REACTION_LABEL[r]} onClick={() => onPick(r, !on)}>
            <ReactionIcon name={r} size={size === 'lg' ? 26 : 20} />
            {size === 'lg' ? <span>{REACTION_LABEL[r]}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
