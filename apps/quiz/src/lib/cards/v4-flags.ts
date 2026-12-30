// CARDS-V4, Mingi 2026-12-26: NET_CARDS_DESIGN3 and NET_CARDS_OPENING4 always switch on together. This is the one place the Cards layout reads them:
// both on, the new cards and the v4 opening; any other mix, both behave as off (today's cards, today's opening), and the server says so once in its
// log (the build log too, when a page is prerendered). The two raw readers (design3-flag.ts, opening4-flag.ts) stay the parsers of one variable each.
import { design3On as rawDesign3On, type Design3Env } from './design3-flag';
import { opening4On as rawOpening4On, type Opening4Env } from './opening4-flag';

export type CardsV4Env = Design3Env & Opening4Env;

/** The line the server logs when only one of the two flags is on. */
export function halfOnLine(onName: string, offName: string): string {
  return `[kpopcards] ${onName} is on but ${offName} is off. The two flags switch on together, so both are treated as off (today's cards and opening).`;
}

let warned = false;
/** True only when both flags are on. Exactly one on: false, and one warning per server process. */
export function cardsV4On(env: CardsV4Env = process.env as CardsV4Env, warn: (line: string) => void = console.warn): boolean {
  const d3 = rawDesign3On(env);
  const o4 = rawOpening4On(env);
  if (d3 !== o4 && !warned) {
    warned = true;
    warn(d3 ? halfOnLine('NET_CARDS_DESIGN3', 'NET_CARDS_OPENING4') : halfOnLine('NET_CARDS_OPENING4', 'NET_CARDS_DESIGN3'));
  }
  return d3 && o4;
}
/** For the tests: the warning is said again. */
export function resetHalfOnWarning(): void {
  warned = false;
}
/** The two answers the layout hands down: the new cards and the v4 opening, each only when both flags are on. */
export const design3On = (env?: CardsV4Env): boolean => cardsV4On(env);
export const opening4On = (env?: CardsV4Env): boolean => cardsV4On(env);
