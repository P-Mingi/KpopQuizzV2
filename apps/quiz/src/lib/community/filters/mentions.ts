// AM1-13: the one client-safe piece of the spam rule. The composer counts @mentions as the user types, and it must not import the filter engine (which carries
// the rule patterns and, through defaults.ts, every list). No list, no import: a regex only. `spam.ts` re-exports it, `filters/index.ts` too.

/** Number of @mentions in a text (the same pattern the spam check counts). */
export function countMentions(text: string): number {
  return [...text.matchAll(/(?<![\p{L}\p{N}_@])@[\p{L}\p{N}_]{2,}/gu)].length;
}
