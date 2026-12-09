// INSTA-1 lane D: what the weekly scheduler reads, as plain shapes. The planner (plan.ts) is pure over these; sources.ts fills them from the repo
// and the database. No birth date appears anywhere: a birthday is a month and a day, and a Kpopdle day carries the five allowed hints and nothing else.
import type { KpopdleHints } from '../contract';
import type { InstaIdeaRow } from '../rows';

/** One question a quiz carousel can use: the text, the options (the answer is one of them) and the source printed on the answer slide. */
export interface QuizCandidate {
  text: string;
  /** 2 to 4 options, the right one included, in a fixed order (the planner places the answer). */
  options: readonly string[];
  answer: string;
  /** "Wikipedia, Billboard": the publishers of a verified trivia fact, or the Team quiz it comes from. Never empty. */
  source: string;
}

/** A group's pool of usable questions: a verified sourced trivia file, or one Team quiz. */
export interface QuizPool {
  origin: { kind: 'trivia' | 'team_quiz'; id: string };
  groupSlug: string;
  groupName: string;
  candidates: readonly QuizCandidate[];
}

/** The Kpopdle day: the game number, the allowed hints, and whether the idol of the day is an adult (null: unknown, so no post). */
export interface KpopdleDay {
  date: string;
  gameNo: number;
  hints: KpopdleHints;
  adult: boolean | null;
}

export interface BirthdayEntry {
  idolId: number;
  idolName: string;
  groupSlug: string;
  groupName: string;
  month: number;
  day: number;
  /** The day it is celebrated (YYYY-MM-DD, this year). */
  onDate: string;
}

export interface DebateQuestion {
  id: string;
  question: string;
  a: string;
  b: string;
}

/** Everything the scheduler reads. Each method is a read; none writes. */
export interface PlanSources {
  quizPools(): Promise<QuizPool[]>;
  kpopdleDay(date: string): Promise<KpopdleDay | null>;
  /** Usable birthdays from `from` for `days` days (idol_birthdays_upcoming). */
  birthdays(from: string, days: number): Promise<BirthdayEntry[]>;
  /** Slugs of the `n` most played groups, most played first (a read of quiz play counts). */
  topGroupSlugs(n: number): Promise<string[]>;
  debateQuestions(): Promise<DebateQuestion[]>;
  /** Ideas the owner accepted that have no draft yet. */
  acceptedIdeas(): Promise<InstaIdeaRow[]>;
}
