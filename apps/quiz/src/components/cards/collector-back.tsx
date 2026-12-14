// KpopCards CARDS-UPGRADE-1, lane D (NET_CARDS_COLLECTOR, C2#3): the back of a card on its page, one print per edition. Every back carries the name, the group,
// the card number with its series total, the edition gem, the photo credit and, for a card the player owns, the copy stamp ("Pulled 3 Dec 2026 · pack 41").
// Standard: the mascot in the group colour on a white border. Stage: spotlight lines on dark navy. Holo: the holo film. Era: a ticket stub (event, date,
// perforation). Gold: gold foil with the mascot embossed. Full Art: the front photo goes on, blurred and darkened, under the text. Server-safe.
import { RARITY_LABEL } from '@/lib/cards/rules';
import { MASCOT_PATH } from '@/lib/cards/ui-logo';
import { paletteFor } from '@/lib/cards/ui-palette';
import { withBasePath } from '@/lib/site/base-path';

import { CardBack, Gem } from './card-art';

import type { SlimCard } from '@/lib/cards/ui-types';

type Vars = React.CSSProperties & Record<`--${string}`, string | number>;

export interface CollectorBackProps {
  card: SlimCard;
  entityName: string;
  /** The facts of the card (ui-detail.ts); the "Edition" and "Number" rows are left out, the back prints both in its own lines. */
  facts: readonly [string, string][];
  /** The credit line of the photo (creditLine), null for a card with no photo. */
  credit: string | null;
  /** "S1 · 042/1050", null when the series total is not known. */
  numberLine: string | null;
  /** "Pulled 3 Dec 2026 · pack 41", null for a card the player does not own. */
  stamp: string | null;
  /** The photo's event, for the Era ticket stub. */
  event: { name: string; when: string | null } | null;
}

export function CollectorBack({ card, entityName, facts, credit, numberLine, stamp, event }: CollectorBackProps): React.ReactElement {
  const p = paletteFor(card.entity);
  const rows = facts.filter(([k]) => k !== 'Edition' && k !== 'Number');
  return (
    <div className={`d-back kb kb-${card.edition}`} data-edition={card.edition} style={{ '--a': p.a, '--b': p.b, '--c': p.c } as Vars}>
      {card.edition === 'full' && card.img && !card.soon ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="kb-bleed" src={card.img.src} alt="" loading="lazy" decoding="async" draggable={false} style={{ objectPosition: `${card.fx}% ${card.fy}%` }} />
      ) : null}
      {card.edition === 'full' && card.img && !card.soon ? null : <span className="kb-backart" aria-hidden="true"><CardBack tell={card.rarity} /></span>}
      <div className="bh">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={withBasePath(MASCOT_PATH)} alt="" width={64} height={64} />{entityName}</div>
      <div className="kb-ed"><Gem r={card.rarity} className={`gem gc-${card.rarity}`} /><span>{RARITY_LABEL[card.rarity]}</span>{numberLine ? <b className="kb-no">{numberLine}</b> : null}</div>
      {card.edition === 'era' && event ? (
        <div className="kb-stub"><span className="kb-stub-l">ERA</span><span className="kb-stub-t"><b>{event.name}</b>{event.when ? <small>{event.when}</small> : null}</span></div>
      ) : null}
      <dl>{rows.map(([k, v]) => <div key={k} className="kb-row"><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      {credit ? <div className="lic"><b>Photo credit</b>{credit}</div> : null}
      {stamp ? <div className="kb-stamp">{stamp}</div> : null}
    </div>
  );
}
