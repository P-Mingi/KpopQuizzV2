// CARDS-DESIGN-2, lane ART: the faces of the six editions, rewritten from the F design module in the product's React. Server-safe: no hook, no state, and nothing
// here needs a canvas (the Holo dot films and the Era two-ink picture are made on the client by card-bake.ts and era-ink.ts, after the markup is on the page).
//
// One card is `.card > .kb-tilt > .kb-face > layers`. Every size inside it is in `--q`, which is 1cqi on a card and one part's worth of cqi on a panorama, so the
// same CSS (styles/cards/cards-face.css) draws a card, a half of a group photo and a panorama. The light is three numbers written by card-light.ts on the
// layers marked `kb-mv` only. A layer that moves reads them in transform or opacity only.
import { RARITY_LABEL } from '@/lib/cards/rules';
import { LONG_NAME, eventShort, monogram, nameSize } from '@/lib/cards/ui-palette';
import { SOLOIST } from '@/lib/cards/ui-model';

import { HOLO, MODEL, ellipseIn, fullArtMasks, maskStyle, roundRectSvg, safeWash } from './face-masks';

import type { Rarity } from '@/lib/cards/types';
import type { SlimCard } from '@/lib/cards/ui-types';

export type Vars = React.CSSProperties & Record<`--${string}`, string | number>;

/** The edition word and the edition code the CSS keys on. */
const EDITION: Record<Rarity, string> = { C: 'std', U: 'stage', R: 'holo', SR: 'era', UR: 'gold', L: 'full' };
export const editionOf = (r: Rarity): string => EDITION[r];

/** The year of the card's meta line. */
const GEM_PATH: Record<Rarity, string> = { C: 'C', U: 'U', R: 'R', SR: 'SR', UR: 'UR', L: 'L' };

/** The Era poster year: the year the photo was taken, else the group's debut year, else none (no year is drawn). */
export function eraYear(card: Pick<SlimCard, 'photoYear' | 'debutYear'>): number | null {
  const y = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) && v >= 1900 && v <= 2100 ? v : null);
  return y(card.photoYear) ?? y(card.debutYear);
}

/** What a face draws inside its photo window: the picture (or the drawn placeholder) and the chip of its kind. */
export interface FaceArt {
  /** The photo's `img` nodes, given the zoom of the edition and a class (the Era draws three). */
  photo: (z: number, cls?: string) => React.ReactNode;
  /** The art of a card with no photo (the drawn figure, the crowd, the stage), or the note of a new type: shown in place of the photo. */
  drawn?: React.ReactNode;
  /** Said once for the Era baker: the file the two-ink picture is made from. */
  inkSrc?: string | null;
}

export interface FaceMeta {
  name: string;
  /** "Group · 2018". */
  meta: string;
  /** The long number ("BV1-0042") and the short one ("0042"). */
  numLong: string;
  numShort: string;
  /** Full Art only: its rate, "0.3%". */
  rate?: string | undefined;
}

export interface EditionFaceProps {
  rarity: Rarity;
  fx: number;
  fy: number;
  art: FaceArt;
  text: FaceMeta;
  /** The kind chip ("Group 1/2", "Event") that sits in the photo window. */
  chip?: React.ReactNode;
  /** The Era poster's year, null draws none. */
  year?: number | null;
  /** The one rule for a card the player does not own: "Missing" in the plate (the root carries the class that dims the rest). */
  missing?: boolean;
  /** A panorama has no single face: the lights that follow a focal point (the Holo film, the Full Art rings, beam and flares) are left out. */
  pano?: boolean;
}

const gemUse = (r: Rarity): React.ReactElement => <svg className="kb-gem" viewBox="0 0 24 24" aria-hidden="true"><use href={`#bvc-g-${GEM_PATH[r]}`} /></svg>;

/** The type block, in one place on all six editions: the name, then the gem and the edition word, then the meta line. */
function TextBlock({ r, text, missing, extra = '' }: { r: Rarity; text: FaceMeta; missing: boolean; extra?: string }): React.ReactElement {
  return (
    <div className={`kb-txt${extra}`}>
      <b className="kb-name">{text.name}</b>
      {r === 'UR' ? <span className="kb-name kb-gl kb-mv" aria-hidden="true"><span className="kb-gln kb-mv">{text.name}</span></span> : null}
      <div className="kb-edl">{gemUse(r)}<span className="kb-edw">{RARITY_LABEL[r]}</span>{r === 'L' && text.rate ? <em>{text.rate}</em> : null}</div>
      <div className="kb-meta">
        <span>{text.meta}</span>
        <span className="kb-num kb-num-l">{text.numLong}</span>
        <span className="kb-num kb-num-s">{text.numShort}</span>
      </div>
      {missing ? <i className="kb-miss">Missing</i> : null}
    </div>
  );
}

const glare = <i className="kb-l kb-glare kb-mv" />;

/** The window with the photo (or the drawn art) in it. */
function Win({ cls, art, z, chip, extra }: { cls: string; art: FaceArt; z: number; chip?: React.ReactNode; extra?: React.ReactNode }): React.ReactElement {
  return <div className={`kb-win ${cls}`}>{art.drawn ?? art.photo(z)}{extra}{chip}</div>;
}

const num2 = (v: number): string => v.toFixed(2);

export function EditionFace({ rarity: r, fx, fy, art, text, chip, year = null, missing = false, pano = false }: EditionFaceProps): React.ReactElement {
  const txt = <TextBlock r={r} text={text} missing={missing} extra={r === 'L' ? ' kb-mv' : ''} />;
  let body: React.ReactElement;
  switch (r) {
    case 'C':
      body = (
        <>
          <i className="kb-l std-paper" /><i className="kb-l std-print" />
          <Win cls="std-win" art={art} z={1} chip={chip} />
          {txt}<i className="kb-l std-sheen kb-mv" />{glare}
        </>
      );
      break;
    case 'U':
      body = (
        <>
          <i className="kb-l stg-steel" /><i className="kb-l stg-rim" />
          <div className="kb-win stg-win">{art.drawn ?? art.photo(1.13)}<i className="kb-l stg-plate" />{chip}</div>
          {txt}
          <div className="kb-l kb-ring ring-u"><i className="kb-l stg-rays kb-mv" /><i className="kb-l stg-streak kb-mv" /></div>
          {glare}
        </>
      );
      break;
    case 'R': {
      // The window is 4.6 units in from every edge; the photo at x1.26 (1.26 x 1.035 across, as the window is taller). The wash is cut to the rounded window and
      // kept off the face; the dot films (one on the window, one on the frame ring) are made by card-bake.ts and put on [data-bake] nodes.
      const w = HOLO.win;
      const wash = `url('${roundRectSvg(w.w, w.h, w.r)}') 0 0/100% 100% no-repeat,${safeWash(fx, fy, HOLO.kx, HOLO.ky)}`;
      body = (
        <>
          <i className="kb-l ho-brush" /><i className="ho-streak kb-mv" />
          <div className="kb-win ho-win">{art.drawn ?? art.photo(pano ? 1 : 1.26)}{chip}</div>
          {pano || art.drawn ? null : (
            <div className="kb-l ho-in">
              <div className="kb-l ho-wash" style={maskStyle(wash)}><i className="ho-rb kb-mv" /></div>
              <div className="kb-l ho-film" data-bake="film"><i className="kb-l ho-filmbase" /><i className="ho-rb kb-mv" /><i className="ho-hot kb-mv" /></div>
            </div>
          )}
          {pano || art.drawn ? null : <div className="kb-l ho-fdots" data-bake="board"><i className="kb-l ho-fdbase" /><i className="ho-hot kb-mv" /></div>}
          <i className="kb-l ho-navy" />{txt}{glare}
        </>
      );
      break;
    }
    case 'SR':
      body = (
        <>
          <div className="kb-win er-win">
            {art.drawn ?? (
              <>
                {art.photo(1.092, 'er-duo er-css')}
                <div className="kb-l er-alt er-alt1 kb-mv">{art.photo(1.05)}</div>
                <div className="kb-l er-alt er-alt2 kb-mv">{art.photo(1.05)}</div>
              </>
            )}
            {chip}
          </div>
          <i className="kb-l er-ridge" /><div className="kb-l er-lcol"><i className="er-lc kb-mv" /></div><i className="kb-l er-vio" />
          {year ? <span className="er-year kb-mv" aria-hidden="true">{year}</span> : null}
          <i className="kb-l er-pearl" />{txt}{glare}
        </>
      );
      break;
    case 'UR':
      body = (
        <>
          <i className="kb-l gld-metal" /><i className="kb-l gld-grain" /><i className="kb-l gld-guil" /><i className="kb-l gld-bevel" />
          <div className="kb-win gld-win">{art.drawn ?? art.photo(1.12, 'gld-ph')}<i className="kb-l gld-plate" />{chip}</div>
          {txt}
          <div className="kb-l kb-ring ring-ur"><i className="kb-l gld-guil-l kb-mv" /><i className="kb-l gld-glit kb-mv" /><i className="kb-l gld-sweep kb-mv" /></div>
          {glare}
        </>
      );
      break;
    case 'L':
    default: {
      const m = fullArtMasks(fx, fy);
      const lights = pano || art.drawn ? null : (
        <>
          <div className="kb-l fa-aura" style={maskStyle(m.aura)}>
            <i className="fa-cone kb-mv" style={{ left: `calc(${num2(m.rx)}% - calc(122 * var(--q)))`, top: `calc(${num2(m.ry)}% - calc(122 * var(--q)))` }} />
            <i className="kb-sw kb-mv fa-band" />
          </div>
          <div className="kb-l fa-beam" style={maskStyle(m.beam)}><span className="fa-spot kb-mv" style={{ left: `${num2(m.rx)}%`, top: '-40%' }}><i /></span></div>
        </>
      );
      body = (
        <>
          <div className="kb-l fa-rimw"><i className="kb-l fa-rim" /></div>
          <div className="kb-l fa-in">
            <div className="kb-l fa-ph kb-mv">
              <div className="kb-l fa-push kb-win-photo">{art.drawn ?? art.photo(1.05)}<i className="kb-l fa-dim" /></div>
              {lights}
            </div>
            <span className="kb-l fa-bevel" />
            <i className="kb-l fa-frame kb-mv" style={pano ? undefined : { WebkitMaskImage: m.head, maskImage: m.head }} />
            {pano || art.drawn ? null : <div className="kb-l fa-flarew" style={maskStyle(m.flares)}><div className="kb-l fa-flares kb-mv"><i className="fa-flare f1" /><i className="fa-flare f2" /><i className="fa-flare f3" /></div></div>}
            <i className="kb-l fa-scrim" /><i className="kb-l fa-glass kb-mv" />{chip ? <div className="kb-chipwrap">{chip}</div> : null}{txt}{glare}<i className="kb-l fa-edge" />
          </div>
        </>
      );
      break;
    }
  }
  return <div className="kb-tilt"><div className="kb-face">{body}</div></div>;
}

/** The inline variables a card carries: its palette, the focal point of its photo and the size of its name. */
export function faceVars(base: { a: string; b: string; c: string }, fx: number, fy: number, name: string): Vars {
  return { '--a': base.a, '--b': base.b, '--c': base.c, '--fx': `${fx}%`, '--fy': `${fy}%`, '--nf': nameSize(name), ...(name.length >= LONG_NAME ? { '--nl': name.length } : {}) };
}
/** The class of a card whose name is long ("Manon Bannerman"): on a small card the whole name must still be there. */
export const longClass = (name: string): string => (name.length >= LONG_NAME ? ' kb-long' : '');

/** The meta line of the plate for an idol, as card-art printed it: "Group · 2018". */
export function plateMeta(card: Pick<SlimCard, 'kind' | 'group' | 'debutYear' | 'endYear' | 'sub'>): string {
  if (card.kind === 'idol') return `${card.group ?? SOLOIST}${card.debutYear ? ` · ${card.debutYear}` : ''}`;
  if (card.kind === 'group' && card.endYear) return `Disbanded ${card.endYear}`;
  if (card.kind === 'group') return card.debutYear ? `Debut ${card.debutYear}` : 'Group';
  return `${card.sub ?? 'Event'}${card.debutYear ? ` · ${card.debutYear}` : ''}`;
}

export { MODEL, ellipseIn, eventShort, monogram };
