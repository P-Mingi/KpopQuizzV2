// Lot INSTA-1, lane B: the inputs of every template. ORCH reconciles these with lane A's contract.ts.
// Rules baked into the types:
//  - a number is never typed in a template: it arrives as a `Printed` (a string a helper printed, or null, and null drops the line);
//  - no template takes a URL for a picture: a photo is a PhotoInput whose `dataUri` the caller built after the rights gate (rights/rights.ts);
//  - nothing about birth: the renderer refuses any key matching FORBIDDEN_INPUT_KEYS at any depth (guards.ts).
import type { Colourway } from './brand';

export type { Colourway };

/** A number as a helper printed it ("1,200+", "63"), or null when the helper had no value. Null drops the line that would carry it. */
export type Printed = string | null;

export type TemplateId =
  | 'quiz-cover'
  | 'quiz-question'
  | 'quiz-answers'
  | 'dle-hints'
  | 'dle-story'
  | 'news-cover'
  | 'explainer-cover'
  | 'explainer-slide'
  | 'birthday'
  | 'debate-story';

export interface Size { readonly width: number; readonly height: number }
export const FEED: Size = { width: 1080, height: 1350 };
export const STORY: Size = { width: 1080, height: 1920 };

/** A photo for an image slot. `dataUri` is built from a file that passed the rights gate; `credit` is the line printed on the card ("Photo: Author, CC BY-SA 4.0"). */
export interface PhotoInput {
  readonly dataUri: string;
  readonly credit: string | null;
}

/**
 * The image slot of article and birthday cards.
 *  - placeholder: the board's dashed "Your image" frame (preview in the panel)
 *  - photo: a rights-passed photo with its credit
 *  - transparent: the slot is a hole in the PNG (Canva export: the owner puts the photo underneath and adds the credit)
 *  - none: the text version of the template (birthday without an approved photo)
 */
export type SlotInput =
  | { readonly mode: 'placeholder' }
  | { readonly mode: 'photo'; readonly photo: PhotoInput }
  | { readonly mode: 'transparent' }
  | { readonly mode: 'none' };

interface Common {
  /** The "SAMPLE" stamp of the boards, only for the visual comparison. Never set in production. */
  readonly sample?: boolean;
}

export interface QuizCoverInput extends Common {
  readonly group: string; // "ILLIT"
  readonly questionCount: number; // from the quiz row (question_count helper)
  readonly path: string; // "kpopquiz.org/illit-quiz" (the group hub path)
  readonly colourway: Colourway;
}

export interface QuizQuestionInput extends Common {
  readonly group: string;
  readonly index: number; // 1-based
  readonly total: number;
  readonly question: string;
  readonly options: readonly [string, string, string, string];
  readonly sources: string; // "Wikipedia, Billboard"
  readonly path: string;
  readonly colourway: Colourway;
}

export interface QuizAnswerRow { readonly prompt: string; readonly answer: string; readonly source: string }

export interface QuizAnswersInput extends Common {
  readonly group: string;
  readonly rows: readonly QuizAnswerRow[]; // 1 to 5, each with its source
  /** "63%" style value from the player-percentage helper, with the question it is about; null drops the whole line. */
  readonly playerPct: { readonly printed: string; readonly questionNo: number } | null;
  readonly path: string;
  readonly colourway: Colourway;
}

/** The only hints a Kpopdle card may carry (decision 2). */
export interface DleHints {
  readonly generation: number;
  readonly debutYear: number;
  readonly agency: string;
  readonly position: string; // "Main dancer"
  readonly groupSize: number;
}

export interface DleInput extends Common {
  readonly gameNo: Printed; // "#214"-style number from the day row; null drops the tag
  readonly hints: DleHints;
  /** false only. true or null (age unknown) makes the renderer refuse: no Kpopdle post the day the idol of the day is under 18. */
  readonly tries: Printed; // "in N tries": the game rule from its helper; null drops the line
  readonly idolIsMinor: boolean | null;
  readonly playUrl?: string; // default "bunnyverse.org/kpopdle"
  readonly accent?: string;
}

export interface NewsInput extends Common {
  readonly tag: string; // "AWARD WIN"
  readonly headline: string; // our words
  readonly summary: string; // our words, never the source text
  readonly source: string; // "Seoul Beat, 6 Dec 2026"
  readonly quizLabel: string; // "HER QUIZ"
  readonly quizPlays: Printed; // "N plays this week" line; null drops the box
  readonly path: string;
  readonly slot: SlotInput;
  readonly accent?: string;
  /** internal: which layer of the card to draw (the Canva export composites the overlay above the cut base) */
  readonly layer?: 'full' | 'base' | 'overlay';
}

export interface ExplainerCoverInput extends Common {
  readonly lines: readonly [string, string, string]; // "What is" / "a K-pop" / "comeback?"
  readonly slideCount: Printed; // "4": "Explained in 4 slides"
  readonly items: readonly [string, string, string, string];
  readonly caption: string; // "comeback season"
  readonly path: string;
  readonly slot: SlotInput;
  readonly accent?: string;
}

export interface ExplainerCell { readonly day: string; readonly note?: string; readonly kind?: 'beat' | 'final' }

export interface ExplainerSlideInput extends Common {
  readonly index: number;
  readonly total: number;
  readonly topic: string; // "Comebacks"
  readonly titleBefore: string; // "It starts with"
  readonly titleHighlight: string; // "schedule" (the word under the yellow marker)
  readonly titleLead: string; // "a"
  readonly body: string;
  readonly exampleTitle: string;
  readonly exampleSource: string;
  readonly cells: readonly ExplainerCell[]; // up to 14, 7 per row
  readonly cellsNote: string;
  readonly tip: string;
  readonly nextLabel: string | null; // null on the last slide
  readonly path: string;
  readonly accent?: string;
}

export interface BirthdayInput extends Common {
  readonly name: string; // stage name
  readonly dayMonth: string; // "7 December": day and month only, built by formatDayMonth()
  readonly group: string;
  readonly wishLine: string; // "Leave your wishes below"
  readonly path: string;
  readonly slot: SlotInput;
  readonly accent?: string;
}

export interface DebateStoryInput extends Common {
  readonly dateLabel: string; // "7 December"
  readonly optionA: string; // two lines, "\n" separates them
  readonly optionB: string;
  readonly pollA: string;
  readonly pollB: string;
  readonly resultsLine: string; // "Results in tomorrow's Story"
  readonly path: string;
  readonly accent?: string;
}

export type TemplateInput =
  | { readonly template: 'quiz-cover'; readonly input: QuizCoverInput }
  | { readonly template: 'quiz-question'; readonly input: QuizQuestionInput }
  | { readonly template: 'quiz-answers'; readonly input: QuizAnswersInput }
  | { readonly template: 'dle-hints'; readonly input: DleInput }
  | { readonly template: 'dle-story'; readonly input: DleInput }
  | { readonly template: 'news-cover'; readonly input: NewsInput }
  | { readonly template: 'explainer-cover'; readonly input: ExplainerCoverInput }
  | { readonly template: 'explainer-slide'; readonly input: ExplainerSlideInput }
  | { readonly template: 'birthday'; readonly input: BirthdayInput }
  | { readonly template: 'debate-story'; readonly input: DebateStoryInput };

export const TEMPLATE_SIZE: Readonly<Record<TemplateId, Size>> = {
  'quiz-cover': FEED,
  'quiz-question': FEED,
  'quiz-answers': FEED,
  'dle-hints': FEED,
  'dle-story': STORY,
  'news-cover': FEED,
  'explainer-cover': FEED,
  'explainer-slide': FEED,
  birthday: FEED,
  'debate-story': STORY,
};
