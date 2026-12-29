// SEO (owner, 2026-10-13): what happens when a quiz is published, edited or removed, so
// every new quiz is ready to be indexed the moment it exists, with no deploy and no
// manual step.
//
// 1. The cached lists expire now: the 'quizzes' data (/new, the group hub, related
//    quizzes, the home rails) and, when a quiz appears or goes, 'groups' (the hub's
//    published count, and the "Fans also play" rail of the kpop hubs that list its group,
//    groupQuizzesTag). They used to wait up to 6 hours (CACHE_TTL.catalog). The quiz's
//    own row and explanations expire with its own tag (quizTag): the rows of the other
//    quizzes stay cached.
// 2. The pages that list it re-render on their next request: the quiz page itself,
//    its group hub (old and new group on an edit that moves it), /new, the home page
//    and /sitemap.xml.
// 3. IndexNow (Bing, Yandex, Seznam; Bing is the first search referrer) is told about
//    those URLs inside after(): the ping runs once the response is sent and the
//    function stays alive until it ends. A bare `void ping()` could be frozen with the
//    function before its request left.
//
// Never throws: a failed revalidation or ping must not fail a publish.
//
// Every code path that changes the status of a quiz calls this (P1b): the row of a quiz is cached under its own tag, so a
// removal that does not call it leaves the page served until the cache entry is an hour old. An action that changes many
// quizzes at once (an account banned or restored) calls onQuizzesChanged, the same work done once for the batch.

import { revalidatePath, revalidateTag } from 'next/cache';
import { after } from 'next/server';

import { groupQuizzesTag, quizTag } from '@/lib/db/cache-policy';
import { pingIndexNow } from '@/lib/indexnow';

import type { ChangedQuiz } from './changed-quiz';

export type QuizChange = 'published' | 'edited' | 'removed';

const groupsOf = (slugs: ReadonlyArray<string | null | undefined>): string[] => [...new Set(slugs.filter((g): g is string => !!g))];

/** The pages that show this quiz: its own page, its group hubs, /new. */
export function quizChangePaths(slug: string, groupSlugs: ReadonlyArray<string | null | undefined>): string[] {
  const hubs = [...new Set(groupSlugs.filter((g): g is string => !!g))].map((g) => `/${g}-quiz`);
  return [`/q/${slug}`, ...hubs, '/new'];
}

/**
 * onQuizChanged for every quiz one action changed: the lists and the counts expire once, each quiz expires its own tag,
 * each page is refreshed once and IndexNow gets one request for the whole batch. A quiz marked `announce: false` is expired
 * like the others and left out of that request; with nothing to announce no request is scheduled. An empty batch does
 * nothing. Never throws.
 */
export function onQuizzesChanged(change: QuizChange, quizzes: ReadonlyArray<ChangedQuiz>): void {
  if (quizzes.length === 0) return;
  const pathsOf = (list: ReadonlyArray<ChangedQuiz>): string[] => [...new Set(list.flatMap((q) => quizChangePaths(q.slug, [q.groupSlug])))];
  const paths = pathsOf(quizzes);
  const announced = pathsOf(quizzes.filter((q) => q.announce !== false));
  try {
    revalidateTag('quizzes', { expire: 0 });
    for (const slug of new Set(quizzes.map((q) => q.slug))) revalidateTag(quizTag(slug), { expire: 0 });
    if (change !== 'edited') {
      revalidateTag('groups', { expire: 0 });
      for (const g of groupsOf(quizzes.map((q) => q.groupSlug))) revalidateTag(groupQuizzesTag(g), { expire: 0 });
    }
    for (const p of new Set([...paths, '/', '/sitemap.xml'])) revalidatePath(p);
  } catch (err) {
    console.error('[quiz-freshness] revalidate failed:', err);
  }
  if (announced.length === 0) return;
  try {
    after(async () => {
      await pingIndexNow(announced);
    });
  } catch (err) {
    console.error('[quiz-freshness] IndexNow not scheduled:', err);
  }
}

export function onQuizChanged(change: QuizChange, slug: string, groupSlugs: ReadonlyArray<string | null | undefined>): void {
  const paths = quizChangePaths(slug, groupSlugs);
  try {
    revalidateTag('quizzes', { expire: 0 });
    revalidateTag(quizTag(slug), { expire: 0 });
    if (change !== 'edited') {
      revalidateTag('groups', { expire: 0 });
      for (const g of groupsOf(groupSlugs)) revalidateTag(groupQuizzesTag(g), { expire: 0 });
    }
    for (const p of [...paths, '/', '/sitemap.xml']) revalidatePath(p);
  } catch (err) {
    console.error('[quiz-freshness] revalidate failed:', err);
  }
  try {
    after(async () => {
      await pingIndexNow(paths);
    });
  } catch (err) {
    console.error('[quiz-freshness] IndexNow not scheduled:', err);
  }
}
