// KpopCards CARDS-UPGRADE-1, lane E (NET_CARDS_NEW_TYPES): the faces of the four new card types, drawn in the language of card-art.tsx (the same card, art, plate and
// frame classes, so the binder, the detail page and the opening treat them as any card). Registered in card-face-ext.tsx. Server-safe: no hook, no state.
// A birthday or debut card shows the licensed photo of the standard card with its own frame; a fact card and a quiz card have no photo: the art area holds the fact
// (with its source) or the question. No birth date, no age, no group logo, no member under 18 is ever printed here.
import '@/styles/cards/cards-new-types.css';

import { RARITY_LABEL } from '@/lib/cards/rules';
import { nameSize, paletteFor } from '@/lib/cards/ui-palette';
import { VARIANT_LABEL, factFor, quizFor } from '@/lib/kpopcards/new-types-data';

import type { CardFaceProps } from './card-face-ext';
import type { SlimCard } from '@/lib/cards/ui-types';

type Vars = React.CSSProperties & Record<`--${string}`, string | number>;

function Photo({ card }: { card: SlimCard }): React.ReactElement | null {
  const img = card.img;
  if (!img) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img className="c-photo" src={img.src} srcSet={img.srcSet ?? undefined} sizes={img.srcSet ? '320px' : undefined} alt="" loading="lazy" decoding="async" draggable={false} style={{ objectPosition: `${card.fx}% ${card.fy}%` }} />
  );
}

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
  return <Photo card={card} />;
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

/** The face of a card of a new type. `card.variant` is set (card-art.tsx only calls a registered face for a card that has one). */
export function TypesFace({ card, className, numberLine, missing }: CardFaceProps): React.ReactElement {
  const v = card.variant ?? 'fact';
  const p = paletteFor(card.entity);
  const label = VARIANT_LABEL[v];
  return (
    <div className={`card r-${card.rarity} ed-${card.edition} k-${card.kind} kcu-types kcu-t-${v}${missing ? ' kc-missing' : ''} ${className}`.trim()} style={{ '--a': p.a, '--b': p.b, '--c': p.c } as Vars} data-variant={v}>
      <div className="c-in">
        <div className="c-art">
          <i className="c-bg" />
          <ArtBody card={card} missing={missing === true} />
          <i className="c-foil" />
          <span className="kcu-t-sticker">{label}</span>
        </div>
        <div className="c-plate">
          <b className="c-name" style={{ '--nf': `${nameSize(card.name)}cqi` } as Vars}>{card.name}</b>
          <div className={`c-rar rc-${card.rarity}`}><span>{RARITY_LABEL[card.rarity]}</span>{missing ? <b className="c-miss">Missing</b> : null}</div>
          <div className="c-meta">
            <span>{metaOf(card)}</span>
            <span className={`c-no${numberLine ? ' c-no-s' : ''}`}>{numberLine ?? card.num.slice(4)}</span>
          </div>
        </div>
        <i className="c-frame" /><i className="c-sheen" /><i className="c-glare" />
      </div>
    </div>
  );
}
