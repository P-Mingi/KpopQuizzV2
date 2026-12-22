// Daily games (step 1): the text a player shares. No coloured squares (v2 section 1): the number of right columns of each
// guess, "2/8 · 1/8 · 3/8 · 8/8". Pure, no I/O; it never names the answer.
import { board1, board2, stepCopy } from './steps';

import type { DleGameDef } from './games';
import type { StepView } from './steps';
import type { DleGuess, DleLocale } from './types';

/** The right columns of each guess, in order. */
export function correctCounts(guesses: readonly DleGuess[]): number[] {
  return guesses.map((g) => g.result.filter((c) => c.status === 'correct').length);
}

export function shareLine(guesses: readonly DleGuess[]): string {
  const counts = correctCounts(guesses);
  return guesses.map((g, i) => `${counts[i]}/${g.result.length}`).join(' · ');
}

const WORDS: Readonly<Record<DleLocale, { found: (n: number) => string; gaveUp: string }>> = {
  en: { found: (n) => `found in ${n} ${n === 1 ? 'guess' : 'guesses'}`, gaveUp: 'gave up' },
  fr: { found: (n) => `trouvé en ${n} ${n === 1 ? 'essai' : 'essais'}`, gaveUp: 'abandon' },
};

/** "Kpopdle by Bunnyverse #12 · Idol of the day · found in 4 guesses", the line of counts, then the address. The names stay, with "by Bunnyverse" always (owner, 2026-11-23). */
export function shareText(game: DleGameDef, gameNo: number, guesses: readonly DleGuess[], won: boolean, url: string, locale: DleLocale): string {
  const w = WORDS[locale];
  const outcome = won ? w.found(guesses.length) : w.gaveUp;
  return [`${game.brand} by Bunnyverse #${gameNo} · ${game.guess[locale]} · ${outcome}`, shareLine(guesses), url].join('\n');
}

/**
 * The share text of Otakudle in two steps (L42, lines of OTK3): the title line says the outcome, then one block per step, a line "1 Anime : 3 essais" and under it the row fractions of its board,
 * "2 Personnage : 4 essais" likewise. Found on the first guess: "1 Anime : du premier coup". Gave up in step 2: the title says "abandon, anime trouvé en 3" and step 2 says "abandon"; gave up in step 1:
 * only the Anime block, "1 Anime : abandon". Never the answer, never the name of the anime. A play without the step fields is shareText.
 */
export function shareTextSteps(game: DleGameDef, gameNo: number, guesses: readonly DleGuess[], won: boolean, url: string, locale: DleLocale, v: StepView): string {
  if (!v.two) return shareText(game, gameNo, guesses, won, url, locale);
  const w = WORDS[locale];
  const c = stepCopy(locale);
  const outcome = won && v.found ? c.shareOutcome(guesses.length, v.anime, v.character) : won ? w.found(guesses.length) : v.found ? c.shareGaveUpFound(v.anime) : c.shareGaveUp;
  const rows = (list: readonly DleGuess[], pick: (g: DleGuess) => readonly { status: string }[]): string =>
    list.map((g) => { const cells = pick(g); return `${cells.filter((x) => x.status === 'correct').length}/${cells.length}`; }).join(' · ');
  const label = (n: 1 | 2, name: string, tail: string): string => `${n} ${name}${locale === 'fr' ? ' :' : ':'} ${tail}`;
  const anime = v.found ? (v.anime === 1 ? c.shareFirst : c.shareTries(v.anime)) : c.shareGaveUp;
  const lines = [`${game.brand} by Bunnyverse #${gameNo} · ${game.guess[locale]} · ${outcome}`, label(1, c.shareLine1, anime), rows(board1(guesses, v), (g) => g.result)];
  if (v.found) {
    lines.push(label(2, c.shareLine2, won ? c.shareTries(v.character) : c.shareGaveUp), rows(board2(guesses), (g) => g.step2 ?? []));
  }
  lines.push(url);
  return lines.join('\n');
}
