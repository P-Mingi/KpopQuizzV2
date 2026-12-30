// The 90 Day Korean card of the Korean course (docs/chantier/BRIEF-WORKER-HANGUL.md, prototype `.k90`; rules of AF-1). Paid link,
// in the course only: end of an album, of a words lesson, of a number series, of an article, and the end of the course page.
// OFF until Mingi gives the link: with an empty address no card is drawn anywhere.

import { ALBUMS } from './lessons';
import { NUMBER_ALBUMS } from './numbers';
import { indexOf, partOf, type LessonId } from './part-steps';

/** Mingi's affiliate address, https. Empty: the card is off. */
export const COURSE_AD_URL: string = '';

export type CourseAdPlace = 'num' | 'home' | 'alb' | 'word' | 'art';

/** Heading and line of each place, word for word from the prototype. */
export const COURSE_AD_COPY: Readonly<Record<CourseAdPlace, readonly [string, string]>> = {
  num: ['You can count. Now say what you count.', '90 Day Korean shows you how to use numbers in real sentences.'],
  home: ['You can read it. Now understand it.', 'Hangul gives you the sounds. 90 Day Korean gives you the meaning.'],
  alb: ['Your next step: real sentences', 'You can read more names every day. Learn the words around them too.'],
  word: ['Six words today. What about a whole sentence?', '90 Day Korean shows you how to put words together.'],
  art: ['Want to go further than one article?', '90 Day Korean takes you from your first word to real conversations.'],
};

/** "30-day money-back guarantee": section 10.1 of their terms, to check again on the day the link goes live. */
export const COURSE_AD_POINTS: readonly string[] = ['Lessons in order, from zero', 'Words, grammar and real sentences', '30-day money-back guarantee'];
export const COURSE_AD_BUTTON = 'See the Korean course';
export const COURSE_AD_NOTE = 'Paid course, paid link: we get a commission if you buy. Under 18? Ask a parent first.';

/** The card after a finished lesson: a finished album, a words lesson or a finished number series. Nothing after the others. */
export function courseAdAfter(id: LessonId): CourseAdPlace | null {
  const i = indexOf(id);
  if (partOf(id) === 'words') return 'word';
  const albums = partOf(id) === 'numbers' ? NUMBER_ALBUMS : ALBUMS;
  if (!albums.some((a) => a.lessons.at(-1) === i)) return null;
  return partOf(id) === 'numbers' ? 'num' : 'alb';
}

/** AF-1: after a click or a close, no card for 30 days in this browser. */
export const COURSE_AD_HIDE_KEY = 'kq_korean_ad_hidden';
export const COURSE_AD_HIDE_MS = 30 * 24 * 60 * 60 * 1000;

type Store = Pick<Storage, 'getItem' | 'setItem'>;
const browserStore = (): Store => window.localStorage;

/** Closed or full storage (private windows): the card shows, the course goes on. */
export function isCourseAdHidden(now: number = Date.now(), store: () => Store = browserStore): boolean {
  try {
    const at = Number(store().getItem(COURSE_AD_HIDE_KEY) ?? '');
    return at > 0 && now - at < COURSE_AD_HIDE_MS;
  } catch {
    return false;
  }
}

export function hideCourseAd(now: number = Date.now(), store: () => Store = browserStore): void {
  try {
    store().setItem(COURSE_AD_HIDE_KEY, String(now));
  } catch {
    // Nothing kept: the card still closes for this visit.
  }
}

export const isCourseAdUrl = (url: string): boolean => /^https:\/\/[^\s]+$/.test(url);
