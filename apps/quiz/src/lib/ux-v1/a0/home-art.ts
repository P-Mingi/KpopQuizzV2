// HOME-ICONS step 1 (owner, 2026-12-26, validated prototype "accueil"): the drawings of public/art/home. Our own flat drawings, one SVG file each, so a
// tile or a cover with no photo is never a grey box. A tiny module on purpose: cards imported by client lists use it.
import { withBasePath } from '@/lib/site/base-path';

const KIND: Record<string, string> = { multiple_choice: 'classic', true_false: 'true-false', guess_from_clues: 'clues', image: 'image', intruder: 'intruder' };

export type HomeArt = 'song-test' | 'todays-idol' | 'debate' | 'community' | `type-${string}` | `cover-${string}`;

export const homeArt = (name: HomeArt): string => withBasePath(`/art/home/${name}.svg`);
/** The square drawing of a quiz type (an unknown type is a classic quiz, as its label says). */
export const typeArt = (quizType: string): string => homeArt(`type-${KIND[quizType] ?? 'classic'}`);
/** The wide drawing of a quiz type, for a cover. */
export const coverArt = (quizType: string): string => homeArt(`cover-${KIND[quizType] ?? 'classic'}`);
