// KpopCards CARDS-UPGRADE-1, lane E: the sourced content of the fact cards and the quiz cards. Every line is a verified item of
// apps/quiz/src/lib/trivia/sourced/<group>.json (status verified, a checker, a date, at least one source), copied word for word: new-types.test.ts compares each
// entry with the file, so a change of the file that makes a line untrue stops the build. Nothing comes from a fan database. A quiz answer is never here:
// it lives in the table cards_quiz_answers (141), which no browser role reads. Pure data, safe for the browser bundle.
import type { Rarity } from '@/lib/cards/types';

import type { CardVariant } from './upgrade-contract';

/** The names printed on the cards and in the binder. */
export const VARIANT_LABEL: Record<CardVariant, string> = { birthday: 'Birthday', debut: 'Debut anniversary', quiz: 'Quiz card', fact: 'Fact card' };

export interface FactCardData {
  entity: string;
  rarity: Extract<Rarity, 'C' | 'U'>;
  /** The id of the item in the sourced file. */
  factId: string;
  /** The slug of the sourced file (src/lib/trivia/sourced/<file>.json). */
  file: string;
  text: string;
  /** The first source of the item: the publisher and the page. */
  source: { label: string; url: string };
}

export interface QuizCardData {
  entity: string;
  rarity: Extract<Rarity, 'U'>;
  file: string;
  question: string;
  source: { label: string; url: string };
}

export const FACT_CARDS: readonly FactCardData[] = [
  { entity: 'group:aespa', rarity: 'C', factId: 'aespa-agency', file: 'aespa', text: 'aespa is a girl group formed by SM Entertainment.', source: { label: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Aespa' } },
  { entity: 'group:aespa', rarity: 'U', factId: 'aespa-first-win', file: 'aespa', text: "aespa earned their first music show win on SBS's Inkigayo on January 17, 2021.", source: { label: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Aespa' } },
  { entity: 'group:bts', rarity: 'C', factId: 'bts-fandom', file: 'bts', text: 'The BTS fandom is called ARMY, short for Adorable Representative M.C. for Youth.', source: { label: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/BTS' } },
  { entity: 'group:bts', rarity: 'U', factId: 'bts-rec-ly-tear', file: 'bts', text: 'Love Yourself: Tear by BTS became the first K-pop album to reach No. 1 on the Billboard 200, in 2018.', source: { label: 'Billboard', url: 'https://www.billboard.com/pro/bts-love-yourself-tear-first-k-pop-album-no-1-billboard-200/' } },
  { entity: 'group:ive', rarity: 'C', factId: 'ive-name', file: 'ive', text: 'The name IVE is meant to evoke the English phrase I have, showing what the group has with confidence.', source: { label: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Ive_(group)' } },
  { entity: 'group:ive', rarity: 'U', factId: 'ive-rec-love-dive', file: 'ive', text: "Love Dive, released by IVE on April 5, 2022, became the group's first No. 1 song on the Circle Digital Chart.", source: { label: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Ive_(group)' } },
  { entity: 'group:babymonster', rarity: 'C', factId: 'babymonster-agency', file: 'babymonster', text: 'BABYMONSTER is a girl group formed by YG Entertainment.', source: { label: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Babymonster' } },
  { entity: 'group:babymonster', rarity: 'U', factId: 'babymonster-rec-drip-200', file: 'babymonster', text: "Drip by BABYMONSTER entered the Billboard 200 at No. 149 on the chart dated November 16, 2024, the group's first entry on that chart.", source: { label: 'Billboard', url: 'https://www.billboard.com/artist/babymonster/chart-history/tlp/' } },
];

export const QUIZ_CARDS: readonly QuizCardData[] = [
  { entity: 'group:aespa', rarity: 'U', file: 'aespa', question: 'Which aespa song won Song of the Year at the 2024 MAMA Awards?', source: { label: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Aespa' } },
  { entity: 'group:bts', rarity: 'U', file: 'bts', question: 'What was the debut single of BTS?', source: { label: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/BTS' } },
  { entity: 'group:ive', rarity: 'U', file: 'ive', question: 'Which IVE song samples I Will Survive by Gloria Gaynor?', source: { label: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Ive_(group)' } },
  { entity: 'group:babymonster', rarity: 'U', file: 'babymonster', question: 'What is the name of the first BABYMONSTER studio album?', source: { label: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Babymonster' } },
];

export const factFor = (entity: string, rarity: Rarity): FactCardData | null => FACT_CARDS.find((f) => f.entity === entity && f.rarity === rarity) ?? null;
export const quizFor = (entity: string, rarity: Rarity): QuizCardData | null => QUIZ_CARDS.find((q) => q.entity === entity && q.rarity === rarity) ?? null;

/** The paths of lane E's routes (app/api/cards/types). */
export const NEW_TYPES_ROUTES = { quiz: '/api/cards/types/quiz' } as const;

/** The sentence of a card whose day is its own. */
export const DAY_ONLY_LINE = 'In packs on the day only. It comes back next year.';
