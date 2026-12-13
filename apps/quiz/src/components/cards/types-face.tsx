// KpopCards CARDS-UPGRADE-1, lane E (NET_CARDS_NEW_TYPES): the faces of the four new card types, drawn in the language of card-art.tsx (the same card, art, plate and
// frame classes, so the binder, the detail page and the opening treat them as any card). Registered in card-face-ext.tsx. Server-safe: no hook, no state.
// A birthday or debut card shows the licensed photo of the standard card with its own frame; a fact card and a quiz card have no photo: the art area holds the fact
// (with its source) or the question. No birth date, no age, no group logo, no member under 18 is ever printed here.
import '@/styles/cards/cards-new-types.css';

import { paletteFor } from '@/lib/cards/ui-palette';
import { VARIANT_LABEL, factFor, quizFor } from '@/lib/kpopcards/new-types-data';

import { artOf } from './card-art';
import { EditionFace, eraYear, faceVars, longClass } from './card-face';

import type { FaceArt } from './card-face';
import type { CardFaceProps } from './card-face-ext';
import type { SlimCard } from '@/lib/cards/ui-types';

/** What the art area holds, by type. */
function ArtBody({ card, missing }: { card: SlimCard; missing: boolean }): React.ReactElement {
  if (card.variant === 'fact') {
    const f = factFor(card.entity, card.rarity);
    return (
      <span className="kcu-t-note">
        <span className="kcu-t-kicker">Did you know</span>
        <span className="kcu-t-text">{f?.text ?? card.name}</span>
        {f ? <span className="kcu-t-src">Source: {f.source.label}</span> : null}
      </span>
    );
  }
  if (card.variant === 'quiz') {
    const q = quizFor(card.entity, card.rarity);
    return (
      <span className="kcu-t-note">
        <span className="kcu-t-kicker">{missing ? 'Answer to unlock' : 'Unlocked'}</span>
        <span className="kcu-t-text">{q?.question ?? 'A question about this group.'}</span>
        {!missing && q ? <span className="kcu-t-src">Source: {q.source.label}</span> : null}
      </span>
    );
  }
  return <></>;
}

/** The meta line under the name. */
function metaOf(card: SlimCard): string {
  switch (card.variant) {
    case 'birthday': return 'Birthday edition';
    case 'debut': return card.debutYear ? `Debut ${card.debutYear}` : 'Debut anniversary';
    case 'fact': return 'Group fact';
    default: return 'Quiz card';
  }
}

/** The face of a card of a new type, in the edition's own frame (card-face.tsx). `card.variant` is set (card-art.tsx only calls a registered face for a card that has one). */
export function TypesFace({ card, className, numberLine, missing }: CardFaceProps): React.ReactElement {
  const v = card.variant ?? 'fact';
  const p = paletteFor(card.entity);
  const note = v === 'fact' || v === 'quiz';
  const base = artOf(card);
  const art: FaceArt = note ? { photo: () => null, drawn: <><i className="c-bg" /><ArtBody card={card} missing={missing === true} /></> } : base;
  return (
    <div className={`card kb-card${longClass(card.name)} r-${card.rarity} ed-${card.edition} k-${card.kind} kcu-types kcu-t-${v}${missing ? ' kc-missing' : ''} ${className}`.trim()} style={faceVars(p, card.fx, card.fy, card.name)} data-variant={v} data-fx={card.fx} data-fy={card.fy}>
      <EditionFace
        rarity={card.rarity} fx={card.fx} fy={card.fy} art={art} missing={missing === true} chip={<span className="kcu-t-sticker">{VARIANT_LABEL[v]}</span>}
        year={card.rarity === 'SR' ? eraYear(card) : null}
        text={{ name: card.name, meta: metaOf(card), numLong: numberLine ?? card.num, numShort: numberLine ?? card.num.slice(4), rate: card.rarity === 'L' ? card.rate : undefined }}
      />
      <i className="c-sheen" />
    </div>
  );
}
