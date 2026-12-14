// CARDS-DESIGN-2, lane ART: the edition ladder, six gems in a pill (the bias rainbow of the F design): owned ones lit in their edition's material,
// the ones the player does not own hollow, then "3 of 6 editions" (the number of editions the subject really has). Server-safe, no state.
// It is one image for a screen reader: the label lists the owned and the missing editions by name. The gems are the sprite's (CardsSprite).
import { RARITY_LABEL } from '@/lib/cards/rules';

import { Gem } from './card-art';

import type { Rarity } from '@/lib/cards/types';
import type { EditionLadderProps } from './design2-contract';

export const LADDER_ORDER: readonly Rarity[] = ['C', 'U', 'R', 'SR', 'UR', 'L'];

/** "3 of 6 editions" (or "1 of 1 edition"): the count of the editions that exist for the subject, never a made-up six. */
export function ladderCount(owned: readonly Rarity[], exists: readonly Rarity[] = LADDER_ORDER): string {
  const have = new Set(owned);
  const there = LADDER_ORDER.filter((r) => exists.includes(r));
  const n = there.filter((r) => have.has(r)).length;
  return `${n} of ${there.length} ${there.length === 1 ? 'edition' : 'editions'}`;
}

/** The sentence a screen reader gets: the count, then the owned and the missing editions by name. */
export function ladderLabel(owned: readonly Rarity[], exists: readonly Rarity[] = LADDER_ORDER): string {
  const have = new Set(owned);
  const there = LADDER_ORDER.filter((r) => exists.includes(r));
  const list = (want: boolean): string => there.filter((r) => have.has(r) === want).map((r) => RARITY_LABEL[r]).join(', ') || 'none';
  return `${ladderCount(owned, exists)}. Owned: ${list(true)}. Missing: ${list(false)}.`;
}

export function EditionLadder({ owned, exists = LADDER_ORDER, fresh = null, size = 'md', label = true, className = '', theme = 'dark' }: EditionLadderProps & { theme?: 'dark' | 'light' }): React.ReactElement {
  const have = new Set(owned);
  const there = LADDER_ORDER.filter((r) => exists.includes(r));
  return (
    <span className={`kb-ladder kb-ladder-${size}${theme === 'light' ? ' kb-ladder-light' : ''}${className ? ` ${className}` : ''}`} role="img" aria-label={ladderLabel(owned, exists)}>
      <span className="kb-lg-gems" aria-hidden="true">
        {there.map((r) => <Gem key={r} r={r} className={`kb-lg-gem lg-${r} ${have.has(r) ? 'on' : 'off'}${fresh === r ? ' fresh' : ''}`} />)}
      </span>
      {label ? <span className="kb-lg-txt" aria-hidden="true">{ladderCount(owned, exists)}</span> : null}
    </span>
  );
}
