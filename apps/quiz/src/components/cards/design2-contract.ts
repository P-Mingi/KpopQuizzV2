// CARDS-DESIGN-2: the seams between the three lanes of the redesign (ART: the card and the back; PACK: the booster and the lobby hand; OPEN: the
// opening). Types only: each lane implements its own part in the file named beside it, and the others import from that file. Nothing here runs.
import type { Rarity } from '@/lib/cards/types';

/** ART, components/cards/card-light.ts. One light per card: x and y from -1 to 1 (0, 0 is the resting light), `on` from 0 (still) to 1 (live). */
export type SetLight = (el: HTMLElement, x?: number, y?: number, on?: number) => void;
/** ART, components/cards/card-light.ts. Pointer and gyroscope tilt on one live card; does nothing in reduced motion. Returns the clean-up. */
export type AttachTilt = (el: HTMLElement | null) => () => void;
/** ART, components/cards/card-light.ts. Resolves when every photo under `root` is decoded and every Era two-ink picture is made (or has fallen back).
 *  Never rejects, and never waits longer than `timeoutMs` (default 2500): a slow photo must not hold a reveal. */
export type CardsReady = (root: ParentNode, timeoutMs?: number) => Promise<void>;

/** ART, components/cards/edition-ladder.tsx. Six gems, lit or hollow, and "3 of 6 editions" (the number of editions the idol really has). */
export interface EditionLadderProps {
  /** The editions the player owns. */
  readonly owned: readonly Rarity[];
  /** The editions that exist for this subject; a gem of an edition that does not exist is not drawn. Default: all six. */
  readonly exists?: readonly Rarity[];
  /** The edition just pulled: its gem lights up once (opening only). */
  readonly fresh?: Rarity | null;
  readonly size?: 'sm' | 'md';
  /** false: the gems only (the count is said by the caller). Default true. */
  readonly label?: boolean;
  readonly className?: string;
}

export type PackKind = 'regular' | 'golden';
/** The inks of one pack theme (lib/cards/kc-themes.ts gives the theme; PACK owns the mapping). */
export interface PackInks { readonly id: string; readonly title: string; readonly inks: readonly [string, string, string] }

/** PACK, components/cards/pack-3d.tsx: what the opening drives, one call per frame at most. All values 0 to 1 unless said. */
export interface Pack3DHandle {
  readonly el: HTMLDivElement;
  /** Width and height in CSS px (ratio 0.6). */
  readonly w: number;
  readonly h: number;
  /** Tilt in degrees, `t` the time in seconds, `calm` damps the sway, `still` true for reduced motion. */
  pose: (tiltX: number, tiltY: number, t: number, calm?: number, still?: boolean) => void;
  /** The light, -1 to 1. */
  light: (x: number, y: number) => void;
  /** The tear: progress, and the side it started from. */
  setTear: (p: number, dir?: 1 | -1) => void;
  /** The torn strip leaving. */
  flap: (t: number, dir: 1 | -1, v: number) => void;
  /** The mouth opening, the light inside it, the light leaking along the crimp. */
  mouth: (v: number) => void;
  bloom: (v: number) => void;
  leak: (v: number) => void;
  /** The colour of the inside light (a truthful tell: never above the best card). */
  setLightColor: (rgb: string) => void;
  /** The cards coming up out of the mouth. */
  emerge: (p: number) => void;
  reset: () => void;
}

export interface Pack3DProps {
  readonly kind: PackKind;
  /** CSS width in px. */
  readonly w: number;
  readonly theme?: PackInks | null;
  /** Printed on the back seam with the odds. */
  readonly lot?: string;
  /** Draw the floor shadow. Default true. */
  readonly floor?: boolean;
  readonly className?: string;
  readonly ref?: React.Ref<Pack3DHandle>;
}
