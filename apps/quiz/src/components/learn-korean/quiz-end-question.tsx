'use client';

import Link from 'next/link';
import { useEffect, useState, useSyncExternalStore } from 'react';

import { getRail, getRailMeta, subscribeRail } from '@/lib/ads/quiz-side-ad-store';
import { END_QUESTION_KEY, endQuestion, type EndQuestion } from '@/lib/learn/korean/placements';

import css from './placements.module.css';

/** True once a day per device, and the day is kept at once. A browser with no storage is never asked: the limit could not be kept. */
export function takeTodaysTurn(today: string, store: () => Pick<Storage, 'getItem' | 'setItem'> = () => window.localStorage): boolean {
  try {
    if (store().getItem(END_QUESTION_KEY) === today) return false;
    store().setItem(END_QUESTION_KEY, today);
    return true;
  } catch {
    return false;
  }
}

export function EndQuestionCard({ q, picked, onPick }: { q: EndQuestion; picked: string | null; onPick: (option: string) => void }): React.ReactElement {
  return (
    <section className="ux-sec" aria-labelledby="kc-end-h">
      <div className={css.card}>
        <h2 id="kc-end-h">{q.question}</h2>
        <p>One quick question in Korean</p>
        <div className={css.options}>
          {q.options.map((o) => (
            <button key={o} type="button" lang="ko" disabled={picked !== null} data-state={picked === null ? undefined : o === q.answer ? 'ok' : o === picked ? 'no' : undefined} onClick={() => onPick(o)}>{o}</button>
          ))}
        </div>
        <div className={css.after} role="status">
          {picked !== null ? (
            <>
              <p><b>{picked === q.answer ? 'Right!' : 'Not this time.'}</b> {q.after}</p>
              <Link className={css.button} href="/learn-hangul#lesson-l0" prefetch={false}>Start lesson 1</Link>
            </>
          ) : null}
        </div>
      </div>
    </section>
  );
}

/** True when the 320 x 100 banner of the end screen belongs to this quiz. */
export const bannerFor = (quizId: string): boolean => getRail()?.quizId === quizId && getRailMeta().format === '320x100';

/** After Keep playing, under the result: one question, then the way to lesson 1. No XP, and never beside the ad banner of this end screen. */
export function QuizEndQuestion({ groupSlug, quizId }: { groupSlug: string; quizId: string }): React.ReactElement | null {
  const [shown, setShown] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  // The banner can be decided after the results are on screen: the question then leaves.
  const banner = useSyncExternalStore(subscribeRail, () => bannerFor(quizId), () => false);
  useEffect(() => {
    if (bannerFor(quizId)) return;
    if (takeTodaysTurn(new Date().toDateString())) setShown(true);
  }, [quizId]);
  return shown && !banner ? <EndQuestionCard q={endQuestion(groupSlug)} picked={picked} onPick={setPicked} /> : null;
}
