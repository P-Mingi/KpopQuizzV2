// SEO-2 A7-10 (audit A7): the alt text of a quiz page's cover and of its share image (og:image:alt). It was the raw title twice over
// ("BABYMONSTER quiz - BABYMONSTER quiz" on /q/babymonster-quiz, and the creator's title alone in og:image:alt). It is now the title the page
// shows (its H1: the qualified title of A7-01 for a generic one, quiz-title-overrides.ts quizShownTitle) followed by what the picture is
// about: "{shown title}, a {Group} fan quiz". The General K-pop category is not a group, so it reads "a K-pop fan quiz" (knowSubject, the
// owner's wording of 2026-10-06); a quiz with no group keeps the shown title alone. A Team quiz is not a fan quiz (a Team account never
// passes for a fan): it reads "a {Group} quiz". Pure.

import { knowSubject } from '@/lib/ux-v1/p3/model';

// Names read letter by letter whose first letter is said with a vowel sound ("an NCT", "an f(x)", "an XG"). Every other name goes by its
// first letter: a, e, i, o and & take "an" ("an aespa", "an ILLIT", "an &TEAM"), u and the rest take "a" ("a U-KISS", "a SEVENTEEN").
const LETTER_READ = /^(?:NCT\b|NMIXX\b|f\(x\)|FT ?ISLAND\b|SS501\b|S\.E\.S\b|MCND\b|H1-KEY\b|X1\b|XG\b|8TURN\b)/i;

/** "a" or "an" before a name, by how the name is said. */
export function indefiniteArticle(name: string): 'a' | 'an' {
  const n = name.trim();
  if (LETTER_READ.test(n)) return 'an';
  return /^[aeio&]/i.test(n) ? 'an' : 'a';
}

/** The alt of the cover of /q/{slug} and of its og:image: "{shown title}, a {Group} fan quiz" ("a {Group} quiz" for a Team quiz), or the shown title when the quiz has no group. */
export function quizCoverAlt(shownTitle: string, groupName: string | null | undefined, groupSlug?: string | null, team = false): string {
  const title = shownTitle.replace(/\s+/g, ' ').trim();
  const name = (groupName ?? '').replace(/\s+/g, ' ').trim();
  if (name === '') return title;
  const subject = knowSubject(groupSlug, name);
  return `${title}, ${indefiniteArticle(subject)} ${subject} ${team ? 'quiz' : 'fan quiz'}`;
}
