// Otakudle in two steps (L42, owner request of 2026-11-26): what the page reads in the play state and the words it adds. Pure, no I/O. A play state without the step fields (the SQL of
// L42 not applied, or a game other than Otakudle) is the old one board game: stepView says so and nothing else of this file is used.
import { OTAKUDLE_COLUMNS, valueLabel } from './copy';
import { stepValueFr } from './step-value-fr';
import { dleGame } from './games';

import type { DleColumnCopy } from './copy';
import type { DleGameId } from './games';
import type { DleGuess, DleLocale, DlePlayState, DlePoolEntity, DleStepCell, DleStepColumn, DleStepValue } from './types';

export interface StepView {
  /** The play state carries the step fields: two boards. */
  readonly two: boolean;
  /** A guess is a character of the right anime. */
  readonly found: boolean;
  readonly series: string | null;
  /** The title of the anime as the pool stores it. */
  readonly seriesLabel: string | null;
  /** The guess (1-based) that found the anime; the tries of step 1. */
  readonly anime: number;
  /** The guesses that are characters of the anime: the rows of the board of step 2. */
  readonly character: number;
  /** The characters of the anime in the pool. */
  readonly total: number | null;
  readonly columns: readonly DleStepColumn[];
}

const NONE: StepView = { two: false, found: false, series: null, seriesLabel: null, anime: 0, character: 0, total: null, columns: [] };

/**
 * ready: the page knows before any play that Otakudle is in two steps (stepsReady below), so a first visit, with no play yet, already shows step 1. A play that comes back without the step fields
 * is still the one board game, ready or not.
 */
export function stepView(play: DlePlayState | null | undefined, ready = false): StepView {
  if (!play) return ready ? { ...NONE, two: true } : NONE;
  if (play.step !== 1 && play.step !== 2) return NONE;
  if (play.step === 1) return { ...NONE, two: true };
  return {
    two: true,
    found: true,
    series: play.series ?? null,
    seriesLabel: play.series_label ?? null,
    anime: play.step1_guesses ?? 0,
    character: play.step2_guesses ?? 0,
    total: typeof play.step2_total === 'number' ? play.step2_total : null,
    columns: play.step2_columns ?? [],
  };
}

/** The rows of the board of step 1: every guess but the ones of the right anime after the one that found it (those are rows of step 2 only). */
export function board1(guesses: readonly DleGuess[], v: StepView): readonly DleGuess[] {
  if (!v.found) return guesses;
  return guesses.filter((g, i) => !g.step2 || i + 1 === v.anime);
}

/** The rows of the board of step 2: the guesses that are characters of the right anime. */
export function board2(guesses: readonly DleGuess[]): readonly DleGuess[] {
  return guesses.filter((g) => g.step2 !== undefined);
}

/** The game that holds the columns of a series that existed before L42 (One Piece, Dragon Ball): their words and their values are the app's own; null for the other series. */
export function legacyGame(series: string | null): DleGameId | null {
  return series === 'one-piece' ? 'otakudle-one-piece' : series === 'dragon-ball' ? 'otakudle-dragon-ball' : null;
}

/** The words of a column of step 2: gender is the app's; the columns of L42a carry their own in both languages; the columns of One Piece and Dragon Ball are in their game's copy. */
export function columnWords(col: DleStepColumn, series: string | null, locale: DleLocale, own: (game: DleGameId) => Readonly<Record<string, DleColumnCopy>>): { label: string; help: string } {
  if (col.key === 'gender') return { label: OTAKUDLE_COLUMNS[locale].gender!.label, help: OTAKUDLE_COLUMNS[locale].gender!.help };
  if (col.label) return { label: col.label[locale] ?? col.label.en, help: col.help?.[locale] ?? col.help?.en ?? '' };
  const g = legacyGame(series);
  const c = g ? own(g)[col.key] : undefined;
  return { label: c?.label ?? col.key, help: c?.help ?? '' };
}

/** One value of step 2 in the words of a locale. */
export function stepText(col: DleStepColumn, series: string | null, value: DleStepValue | null | undefined, locale: DleLocale): string {
  if (!value || value.v === null || value.v === undefined) return '';
  if (col.key === 'gender') return valueLabel('gender', value.v, locale);
  const g = legacyGame(series);
  if (g && !col.label) return valueLabel(col.key, value.v, locale, { series: true, ...(value.l ? { label: value.l } : {}) });
  if (col.kind === 'ordinal') return (locale === 'fr' ? value.lf ?? value.l : value.l) ?? String(value.v);
  // The words of a value are the data's English; on the French page a common word reads in French (step-value-fr.ts), a proper noun stays as stored.
  const word = (x: string | number): string => (locale === 'fr' && typeof x === 'string' ? stepValueFr(x) : String(x));
  return Array.isArray(value.v) ? value.v.map(word).join(', ') : word(value.v as string | number);
}

/** The right cells of each guess of step 2, for the share. */
export function step2Counts(guesses: readonly DleGuess[]): number[] {
  return board2(guesses).map((g) => (g.step2 as readonly DleStepCell[]).filter((c) => c.status === 'correct').length);
}

/** The characters the input offers: before the anime is found all of them, after it only the ones of that anime (the title the pool stores in its series column). */
export function offered(entities: readonly DlePoolEntity[], v: StepView): readonly DlePoolEntity[] {
  if (!v.found || !v.seriesLabel) return entities;
  return entities.filter((e) => e.attrs.series?.v === v.seriesLabel);
}

/** Where a play stands on the page (owner design of 2026-11-27): A first visit, B step 1 with guesses, C anime just found (no step 2 guess beyond the founding row), D step 2 with guesses, E won, F1 gave up in step 1, F2 gave up in step 2. G (a return visit) is C or D with no motion. */
export type StepStage = 'A' | 'B' | 'C' | 'D' | 'E' | 'F1' | 'F2';
export type PillState = 'current' | 'done' | 'stopped' | 'next';

export function stepStage(v: StepView, status: DlePlayState['status'] | undefined, guesses: number): StepStage | null {
  if (!v.two) return null;
  const over = status !== undefined && status !== 'playing';
  if (!v.found) return over ? 'F1' : guesses === 0 ? 'A' : 'B';
  if (over) return status === 'won' ? 'E' : 'F2';
  return v.character <= 1 ? 'C' : 'D';
}

/** The state of the two pills of the stepper at each stage. */
export function pills(stage: StepStage): readonly [PillState, PillState] {
  switch (stage) {
    case 'A': case 'B': return ['current', 'next'];
    case 'C': case 'D': return ['done', 'current'];
    case 'E': return ['done', 'done'];
    case 'F1': return ['stopped', 'next'];
    default: return ['done', 'stopped'];
  }
}

/** A character of another anime than the one found: the client never sends it (the server would count it as a wrong row of step 1). */
export function wrongAnime(entity: Pick<DlePoolEntity, 'attrs'>, v: StepView): boolean {
  return v.found && !!v.seriesLabel && entity.attrs.series?.v !== v.seriesLabel;
}

export interface StepCopy {
  readonly board1Title: string;
  readonly board2Title: string;
  readonly board1Caption: string;
  readonly board2Caption: string;
  readonly placeholder: (series: string) => string;
  readonly proposeLabel: (series: string) => string;
  readonly wonLine: (total: number, anime: number, character: number) => string;
  /** The start of the sentence the answer finishes, in the result card of a give up: before the anime was found, and after it. */
  readonly gaveUpStart1: string;
  readonly gaveUpStart2: (anime: number) => string;
  readonly shareOutcome: (total: number, anime: number, character: number) => string;
  readonly shareLine1: string;
  readonly shareLine2: string;
  readonly step1Label: string;
  readonly step2Label: string;
  readonly emptyStep2: string;
  readonly rowHead2: string;
  readonly announceFound: (n: number, series: string) => string;
  readonly stepSr: (n: 1 | 2) => string;
  // The two pill stepper, the helper line, the badge and the placeholder of step 1, the count line, the found card, the chip, the wrong anime and the wide board hint (OTK3, owner design of 2026-11-27).
  readonly stepper1: string;
  readonly stepper2: string;
  readonly stepperDone: string;
  readonly stepperStopped: string;
  readonly stepperNext: string;
  readonly stepperLabel: string;
  readonly helper1Zero: string;
  readonly helper1Miss: string;
  readonly badge1: string;
  readonly badge2: string;
  readonly placeholder1: string;
  readonly count2: (k: number) => string;
  readonly foundTitle: (series: string) => string;
  readonly foundBody: (n: number, k: number | null) => string;
  readonly foundTitleFirst: (series: string) => string;
  readonly foundBodyFirst: string;
  readonly chip: (series: string, n: number) => string;
  readonly chipFirst: (series: string) => string;
  readonly chipOpen: string;
  readonly chipClose: string;
  readonly wrongAnime: (series: string) => string;
  readonly wideHint: (columns: number) => string;
  /** The lines of the share: "1 Anime : 3 essais", "2 Personnage : 4 essais"; the words that follow the label. */
  readonly shareTries: (n: number) => string;
  readonly shareFirst: string;
  readonly shareGaveUp: string;
  readonly shareGaveUpFound: (anime: number) => string;
}

const plural = (n: number, one: string, many: string): string => (n === 1 ? one : many);

const COPY: Readonly<Record<DleLocale, StepCopy>> = {
  en: {
    board1Title: 'Step 1: the anime',
    board2Title: 'Step 2: the character',
    board1Caption: 'Each guess compared with the anime of the day',
    board2Caption: 'Each character of the anime compared with the character of the day',
    placeholder: (s) => `A character of ${s}`,
    proposeLabel: (s) => `Propose a character of ${s}`,
    wonLine: (t, a, c) => `Found in ${t} ${plural(t, 'guess', 'guesses')}: anime in ${a}, character in ${c}.`,
    gaveUpStart1: 'You gave up before finding the anime. The answer was',
    gaveUpStart2: (a) => `You gave up. Anime found in ${a} ${plural(a, 'guess', 'guesses')}. The answer was`,
    shareOutcome: (t, a, c) => `found in ${t} ${plural(t, 'guess', 'guesses')} (anime in ${a}, character in ${c})`,
    shareLine1: 'Anime',
    shareLine2: 'Character',
    step1Label: 'anime',
    step2Label: 'character',
    emptyStep2: 'The clues of the character will show here',
    rowHead2: 'Character',
    announceFound: (n, s) => `Anime found in ${n} ${plural(n, 'guess', 'guesses')}: ${s}. Step 2 is open.`,
    stepSr: (n) => `Step ${n} of 2`,
    stepper1: 'Find the anime',
    stepper2: 'Find the character',
    stepperDone: 'done',
    stepperStopped: 'gave up',
    stepperNext: 'not reached',
    stepperLabel: 'Steps of the game',
    helper1Zero: 'Guess any character. The cells tell you if you have the right anime.',
    helper1Miss: 'As soon as the Series cell turns green, you have the anime.',
    badge1: 'Step 1',
    badge2: 'Step 2',
    placeholder1: 'Any anime character',
    count2: (k) => `${k} ${plural(k, 'character', 'characters')}`,
    foundTitle: (s) => `Nice, it's ${s}!`,
    foundBody: (n, k) => `Anime found in ${n} ${plural(n, 'guess', 'guesses')}. Step 2: find the character${k === null ? '.' : ` among its ${k}.`}`,
    foundTitleFirst: (s) => `First try, it's ${s}!`,
    foundBodyFirst: 'This character already counts as your first guess in step 2.',
    chip: (s, n) => `Anime: ${s} · found in ${n} ${plural(n, 'guess', 'guesses')}`,
    chipFirst: (s) => `Anime: ${s} · found first try`,
    chipOpen: 'Show step 1',
    chipClose: 'Hide step 1',
    wrongAnime: (s) => `That character is not from ${s}. Pick one from the list.`,
    wideHint: (c) => `Swipe to see all ${c} columns`,
    shareTries: (n) => `${n} ${plural(n, 'guess', 'guesses')}`,
    shareFirst: 'first try',
    shareGaveUp: 'gave up',
    shareGaveUpFound: (a) => `gave up, anime found in ${a}`,
  },
  fr: {
    board1Title: 'Étape 1 : l\'anime',
    board2Title: 'Étape 2 : le personnage',
    board1Caption: 'Chaque essai comparé avec l\'anime du jour',
    board2Caption: 'Chaque personnage de l\'anime comparé avec le personnage du jour',
    placeholder: (s) => `Un personnage de ${s}`,
    proposeLabel: (s) => `Proposer un personnage de ${s}`,
    wonLine: (t, a, c) => `Trouvé en ${t} ${plural(t, 'essai', 'essais')} : anime en ${a}, personnage en ${c}.`,
    gaveUpStart1: 'Tu as abandonné avant de trouver l\'anime. La réponse était',
    gaveUpStart2: (a) => `Tu as abandonné. Anime trouvé en ${a} ${plural(a, 'essai', 'essais')}. La réponse était`,
    shareOutcome: (t, a, c) => `trouvé en ${t} ${plural(t, 'essai', 'essais')} (anime en ${a}, personnage en ${c})`,
    shareLine1: 'Anime',
    shareLine2: 'Personnage',
    step1Label: 'anime',
    step2Label: 'personnage',
    emptyStep2: 'Les indices du personnage apparaîtront ici',
    rowHead2: 'Personnage',
    announceFound: (n, s) => `Anime trouvé en ${n} ${plural(n, 'essai', 'essais')} : ${s}. L'étape 2 est ouverte.`,
    stepSr: (n) => `Étape ${n} sur 2`,
    stepper1: 'Trouve l\'anime',
    stepper2: 'Trouve le personnage',
    stepperDone: 'terminée',
    stepperStopped: 'abandon',
    stepperNext: 'pas atteinte',
    stepperLabel: 'Étapes du jeu',
    helper1Zero: 'Propose n\'importe quel personnage. Les cases te disent si tu es dans le bon anime.',
    helper1Miss: 'Dès que la case Série passe au vert, l\'anime est trouvé.',
    badge1: 'Étape 1',
    badge2: 'Étape 2',
    placeholder1: 'Un personnage d\'anime, n\'importe lequel',
    count2: (k) => `${k} ${plural(k, 'personnage', 'personnages')}`,
    foundTitle: (s) => `Bien joué, c'est ${s} !`,
    foundBody: (n, k) => `Anime trouvé en ${n} ${plural(n, 'essai', 'essais')}. Étape 2 : trouve le personnage${k === null ? '.' : k === 1 ? ' parmi son seul personnage.' : ` parmi ses ${k}.`}`,
    foundTitleFirst: (s) => `Du premier coup, c'est ${s} !`,
    foundBodyFirst: 'Ce personnage compte déjà comme ton premier essai de l\'étape 2.',
    chip: (s, n) => `Anime : ${s} · trouvé en ${n} ${plural(n, 'essai', 'essais')}`,
    chipFirst: (s) => `Anime : ${s} · trouvé du premier coup`,
    chipOpen: 'Voir l\'étape 1',
    chipClose: 'Masquer l\'étape 1',
    wrongAnime: (s) => `Ce personnage n'est pas de ${s}. Choisis dans la liste.`,
    wideHint: (c) => `Fais glisser pour voir les ${c} colonnes`,
    shareTries: (n) => `${n} ${plural(n, 'essai', 'essais')}`,
    shareFirst: 'du premier coup',
    shareGaveUp: 'abandon',
    shareGaveUpFound: (a) => `abandon, anime trouvé en ${a}`,
  },
};

export const stepCopy = (locale: DleLocale): StepCopy => COPY[locale];

/** Is this game the one that has two steps (only the Otakudle across all series). */
export const hasSteps = (game: DleGameId): boolean => game === 'otakudle' && !dleGame(game).series;

/** The pool of Otakudle after L42 has only the 4 columns of the work (series, genres, year, studio): the gender, species and role columns moved to step 2. Before L42 the pool has them, and the page is the one board game. */
export const stepsReady = (game: DleGameId, attributes: readonly { readonly key: string }[] | undefined): boolean =>
  hasSteps(game) && !!attributes && attributes.length > 0 && !attributes.some((a) => a.key === 'gender');
