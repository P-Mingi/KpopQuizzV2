// SEO-2 A7-02 (audit A7): the anchor of a link to a /q/ page. The raw creator title ("KATSEYE quiz", "BABYMONSTER quiz") told Google that the
// /q/ page is the "{group} quiz" page, on every card of every page of the group; only the hub /{group}-quiz owns those words (rulebook 8.2).
// A link whose creator title is a generic "{group} quiz" says the qualified title instead ("KATSEYE guess from clues quiz"). The creator's
// own title stays on the quiz page as its subtitle, and on every other site (anime series have their own titles) the title is untouched.
//
// The qualifier is read from what a card knows (its format, then its difficulty). The page itself may read more (the topic of its questions,
// lib/seo/quiz-meta.ts qualifiedQuizTitle): a card never loads the questions of a quiz, so the two wordings may differ, and both avoid the
// hub's phrase. Pure and light: a client list (the hub quiz list) uses it too.

import { SITE_ID } from '@/lib/site/registry';

import { TYPE_QUALIFIER, genericTitleNumber, isGenericGroupTitle } from './generic-title';

export interface CardTitleInput {
  title: string;
  groupName: string;
  groupSlug?: string | null | undefined;
  fandomName?: string | null | undefined;
  quizType: string;
  difficulty?: string | undefined;
}

const clean = (s: string): string => s.replace(/\s+/g, ' ').trim();

/** The text a card or a list shows as the anchor of its link to /q/{slug}. */
export function cardAnchorTitle(q: CardTitleInput): string {
  if (SITE_ID !== 'kpop') return q.title;
  const own = clean(q.title);
  if (!isGenericGroupTitle(own, q.groupName, q.groupSlug, q.fandomName)) return q.title;
  const qualifier = TYPE_QUALIFIER[q.quizType] ?? (q.difficulty === 'easy' || q.difficulty === 'hard' ? `${q.difficulty} trivia` : 'fan trivia');
  return `${clean(q.groupName)} ${qualifier} quiz${genericTitleNumber(own, q.groupName, q.groupSlug, q.fandomName)}`;
}

/** The same for a row that carries the whole card (QuizCardData: home rows, related lists, the weekly table). */
export function cardAnchorOf(q: { title: string; group_name: string; group_slug?: string | null | undefined; fandom_name?: string | null | undefined; quiz_type: string; difficulty?: string | undefined }): string {
  return cardAnchorTitle({ title: q.title, groupName: q.group_name, groupSlug: q.group_slug, fandomName: q.fandom_name, quizType: q.quiz_type, difficulty: q.difficulty });
}
