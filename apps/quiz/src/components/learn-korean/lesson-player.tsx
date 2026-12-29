'use client';

import { useEffect, useRef, useState } from 'react';

import { UxButton, UxIconButton } from '@/components/ux-v1/button';
import { Icon } from '@/components/ux-v1/icon';
import { useShellMode } from '@/components/ux-v1/use-shell-mode';
import { advanceRun, judgeBuild, preview, startRun } from '@/lib/learn/korean/lesson-steps';
import { ALBUMS, LESSONS } from '@/lib/learn/korean/lessons';
import { LETTERS } from '@/lib/learn/korean/letters';

import css from './course.module.css';
import { KoreanText } from './korean-text';
import { ListenButton } from './listen-button';

interface Answer { ok: boolean; message: string; say: string; picked: string }

/** One lesson, on the course page itself (no lesson address). Mistakes come back at the end; no lives, no timer. */
export function LessonPlayer({ lesson, onDone, onNext, onLeave }: {
  lesson: number;
  /** Called once, when the last step is right. */
  onDone: () => void;
  onNext: (lesson: number) => void;
  onLeave: () => void;
}): React.ReactElement {
  const [run, setRun] = useState(() => startRun(lesson));
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [picked, setPicked] = useState<number[]>([]);
  const heading = useRef<HTMLHeadingElement>(null);
  const goOn = useRef<HTMLDivElement>(null);
  const step = run.queue[0];
  useShellMode('focus');

  useEffect(() => {
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
    if (!step) onDone();
    // One run per step: `turn` changes even when the same step comes back.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run.turn]);
  useEffect(() => {
    if (answer) goOn.current?.querySelector('button')?.focus();
  }, [answer]);

  const advance = (ok: boolean): void => {
    setAnswer(null);
    setPicked([]);
    setRun((r) => advanceRun(r, ok));
  };

  if (!step) {
    const l = LESSONS[lesson]!;
    const album = ALBUMS.find((a) => a.lessons.at(-1) === lesson);
    return (
      <div className={css.player}>
        <h2 ref={heading} tabIndex={-1} className={css.ask}>{album ? `Album finished: ${album.title}` : 'You can read this now'}</h2>
        <ul className={css.won}>
          {[l, ...l.extras].map((x) => <li key={x.k}><b lang="ko">{x.k}</b>{x.name}</li>)}
        </ul>
        <p className={css.center}>{run.misses ? `${run.misses} ${run.misses > 1 ? 'mistakes' : 'mistake'}, all fixed.` : 'No mistakes.'}</p>
        <div className={css.actions}>
          {lesson + 1 < LESSONS.length ? <UxButton size="lg" block onClick={() => onNext(lesson + 1)}>Next lesson</UxButton> : null}
          <UxButton size="lg" block variant="ghost" onClick={onLeave}>Back to the course</UxButton>
        </div>
      </div>
    );
  }

  const parts = step.kind === 'build' ? step.parts.length : 0;
  const tiles = step.kind === 'build' ? picked.map((i) => step.tiles[i]!) : [];
  const pickTile = (i: number): void => {
    if (step.kind !== 'build') return;
    const next = [...picked, i];
    setPicked(next);
    if (next.length === parts) setAnswer({ ...judgeBuild(step, next.map((n) => step.tiles[n]!)), say: step.say, picked: '' });
  };

  return (
    <div className={css.player}>
      <div className={css.bar}>
        <UxIconButton icon="x" label="Leave the lesson" onClick={onLeave} />
        <div className={css.progress} role="progressbar" aria-label="Lesson progress" aria-valuemin={0} aria-valuemax={run.total} aria-valuenow={run.right}>
          <i style={{ width: `${(run.right / run.total) * 100}%` }} />
        </div>
      </div>

      <h2 ref={heading} tabIndex={-1} className={css.ask}>
        {step.kind === 'rule' ? step.rule.title : step.kind === 'teach' ? 'New letter' : <KoreanText text={step.ask} />}
      </h2>

      {step.kind === 'rule' ? (
        <>
          <p className={css.rule}><KoreanText text={step.rule.example} /></p>
          <p className={css.tip}><KoreanText text={step.rule.text} /></p>
          <div className={css.actions}><UxButton size="lg" block onClick={() => advance(true)}>Got it</UxButton></div>
        </>
      ) : null}

      {step.kind === 'teach' ? (
        <>
          <p className={css.glyph} lang="ko">{step.letter}</p>
          <p className={css.sound}>{LETTERS[step.letter]!.sound}</p>
          <p className={css.tip}><KoreanText text={LETTERS[step.letter]!.tip} /></p>
          <div className={css.actions}>
            <ListenButton key={run.turn} text={step.letter} part="letters" />
            <UxButton size="lg" block onClick={() => advance(true)}>Got it</UxButton>
          </div>
        </>
      ) : null}

      {step.kind === 'choice' ? (
        <>
          {step.big ? <p className={css.glyph} lang="ko">{step.big}</p> : null}
          <div className={css.options}>
            {step.options.map((o) => {
              const state = !answer ? '' : o === step.answer ? 'right' : o === answer.picked ? 'wrong' : '';
              return (
                <button
                  key={o}
                  type="button"
                  className={`${css.option} ${step.korean ? css.korean : ''}`}
                  data-state={state || undefined}
                  disabled={answer !== null}
                  onClick={() => setAnswer({ ok: o === step.answer, message: step.message, say: step.say, picked: o })}
                >
                  <span lang={step.korean ? 'ko' : undefined}>{o}</span>
                  {state ? <><Icon name={state === 'right' ? 'check' : 'x'} /><span className="ux-sr">{state === 'right' ? 'Right answer' : 'Your answer, not right'}</span></> : null}
                </button>
              );
            })}
          </div>
        </>
      ) : null}

      {step.kind === 'build' ? (
        <>
          <p className={css.slots} aria-live="polite">
            {Array.from({ length: parts }, (_, i) => <span key={i} className={css.slot} lang="ko">{tiles[i] ?? ''}</span>)}
            <span aria-hidden="true">=</span>
            <span className={`${css.slot} ${css.result}`} lang="ko">{preview(tiles) ?? ''}</span>
          </p>
          <div className={css.options}>
            {step.tiles.map((t, i) => (
              <button key={`${t}${i}`} type="button" className={`${css.option} ${css.korean}`} disabled={answer !== null || picked.includes(i)} onClick={() => pickTile(i)}>
                <span lang="ko">{t}</span>
              </button>
            ))}
          </div>
        </>
      ) : null}

      <div role="status">
        {answer ? (
          <div className={css.feedback} data-state={answer.ok ? 'right' : 'wrong'}>
            <p className={css.verdict}><Icon name={answer.ok ? 'check' : 'x'} /> {answer.ok ? 'Right!' : 'Not quite.'}</p>
            <p><KoreanText text={answer.message} /></p>
          </div>
        ) : null}
      </div>
      {answer ? (
        <div className={css.actions} ref={goOn}>
          <UxButton size="lg" block onClick={() => advance(answer.ok)}>Continue</UxButton>
          <ListenButton key={run.turn} text={answer.say} part="letters" />
        </div>
      ) : null}
    </div>
  );
}
