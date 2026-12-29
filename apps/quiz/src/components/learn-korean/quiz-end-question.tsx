'use client';

import { useEffect, useState } from 'react';

import { getRail, getRailMeta } from '@/lib/ads/quiz-side-ad-store';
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
              <a className={css.button} href="/learn-hangul#lesson-l0">Start lesson 1</a>
            </>
          ) : null}
        </div>
      </div>
    </section>
  );
}

/** After Keep playing, under the result: one question, then the way to lesson 1. No XP, and never beside the ad banner of this end screen. */
export function QuizEndQuestion({ groupSlug, quizId }: { groupSlug: string; quizId: string }): React.ReactElement | null {
  const [shown, setShown] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  useEffect(() => {
    if (getRail()?.quizId === quizId && getRailMeta().format === '320x100') return;
    if (takeTodaysTurn(new Date().toDateString())) setShown(true);
  }, [quizId]);
  return shown ? <EndQuestionCard q={endQuestion(groupSlug)} picked={picked} onPick={setPicked} /> : null;
}
