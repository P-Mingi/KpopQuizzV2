'use client';

import { useEffect, useRef, useState } from 'react';

import { UxButton, UxIconButton } from '@/components/ux-v1/button';
import { Icon } from '@/components/ux-v1/icon';
import { useShellMode } from '@/components/ux-v1/use-shell-mode';
import { advanceRun, judgeBuild, preview, startRun } from '@/lib/learn/korean/lesson-steps';
import { ALBUMS } from '@/lib/learn/korean/lessons';
import { LETTERS } from '@/lib/learn/korean/letters';
import { courseAdAfter } from '@/lib/learn/korean/course-ad';
import { indexOf, nextId, partOf, stepsFor, won, type LessonId } from '@/lib/learn/korean/part-steps';

import { CourseAd } from './course-ad';
import css from './course.module.css';
import { KoreanText } from './korean-text';
import { ListenButton } from './listen-button';
import { NumberPad } from './number-pad';

interface Answer { ok: boolean; message: string; say: string; picked: string }

/** One lesson, on the course page itself (no lesson address). Mistakes come back at the end; no lives, no timer. */
export function LessonPlayer({ id, onDone, onNext, onLeave }: {
  id: LessonId;
  /** Called once, when the last step is right. */
  onDone: () => void;
  onNext: (id: LessonId) => void;
  onLeave: () => void;
}): React.ReactElement {
  const part = partOf(id);
  const [run, setRun] = useState(() => startRun(stepsFor(id)));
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
    const end = won(id);
    const album = part === 'letters' ? ALBUMS.find((a) => a.lessons.at(-1) === indexOf(id)) : undefined;
    const next = nextId(id);
    // The paid card belongs to this end screen only, never inside a lesson.
    const ad = courseAdAfter(id);
    return (
      <div className={css.player}>
        <h2 ref={heading} tabIndex={-1} className={css.ask}>{album ? `Album finished: ${album.title}` : end.title}</h2>
        <ul className={css.won}>
          {end.items.map((x) => <li key={x.ko}><b lang="ko">{x.ko}</b>{x.en}</li>)}
        </ul>
        <p className={css.center}>{run.misses ? `${run.misses} ${run.misses > 1 ? 'mistakes' : 'mistake'}, all fixed.` : 'No mistakes.'}</p>
        <div className={css.actions}>
          {next ? <UxButton size="lg" block onClick={() => onNext(next)}>Next lesson</UxButton> : null}
          <UxButton size="lg" block variant="ghost" onClick={onLeave}>Back to the course</UxButton>
        </div>
        {ad ? <CourseAd place={ad} /> : null}
      </div>
    );
  }

  const tiles = step.kind === 'build' ? picked.map((i) => step.tiles[i]!) : [];
  const pickTile = (i: number): void => {
    if (step.kind !== 'build') return;
    const next = [...picked, i];
    setPicked(next);
    if (next.length === step.parts.length) setAnswer({ ...judgeBuild(step, next.map((n) => step.tiles[n]!)), say: step.say, picked: '' });
  };
  const gotIt = <UxButton size="lg" block onClick={() => advance(true)}>Got it</UxButton>;

  return (
    <div className={css.player}>
      <div className={css.bar}>
        <UxIconButton icon="x" label="Leave the lesson" onClick={onLeave} />
        <div className={css.progress} role="progressbar" aria-label="Lesson progress" aria-valuemin={0} aria-valuemax={run.total} aria-valuenow={run.right}>
          <i style={{ width: `${(run.right / run.total) * 100}%` }} />
        </div>
      </div>

      <h2 ref={heading} tabIndex={-1} className={css.ask}>
        {step.kind === 'rule' ? step.rule.title : step.kind === 'teach' ? 'New letter' : step.kind === 'word' ? 'New word' : step.kind === 'number' ? 'New number' : <KoreanText text={step.ask} />}
      </h2>

      {step.kind === 'rule' ? (
        <>
          <p className={css.rule}><KoreanText text={step.rule.example} /></p>
          <p className={css.tip}><KoreanText text={step.rule.text} /></p>
          <div className={css.actions}>{gotIt}</div>
        </>
      ) : null}

      {step.kind === 'teach' ? (
        <>
          <p className={css.glyph} lang="ko">{step.letter}</p>
          <p className={css.sound}>{LETTERS[step.letter]!.sound}</p>
          <p className={css.tip}><KoreanText text={LETTERS[step.letter]!.tip} /></p>
          <div className={css.actions}>
            <ListenButton key={run.turn} text={step.letter} part={part} />
            {gotIt}
          </div>
        </>
      ) : null}

      {step.kind === 'word' ? (
        <>
          <p className={css.glyph} lang="ko">{step.ko}</p>
          <p className={css.sound}>{step.en}</p>
          <p className={css.tip}>Say it: {step.roman}</p>
          <div className={css.actions}>
            <ListenButton key={run.turn} text={step.ko} part={part} />
            {gotIt}
          </div>
        </>
      ) : null}

      {step.kind === 'number' ? (
        <>
          <p className={css.glyph}>{step.n}</p>
          <p className={css.spoken} lang="ko">{step.ko}</p>
          {step.roman ? <p className={css.tip}>Say it: {step.roman}</p> : null}
          {step.why ? <p className={css.tip}><KoreanText text={step.why} /></p> : null}
          <div className={css.actions}>{gotIt}</div>
        </>
      ) : null}

      {step.kind === 'choice' ? (
        <>
          {step.big ? <p className={css.glyph}><KoreanText text={step.big} /></p> : null}
          <div className={css.options}>
            {step.options.map((o, i) => {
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
                  <span>
                    <span lang={step.korean ? 'ko' : undefined}>{o}</span>
                    {step.hints ? <small lang="ko">{step.hints[i]}</small> : null}
                  </span>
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
            {step.parts.map((_, i) => <span key={i} className={css.slot} lang="ko">{tiles[i] ?? ''}</span>)}
            {step.compose ? (
              <>
                <span aria-hidden="true">=</span>
                <span className={`${css.slot} ${css.result}`} lang="ko">{preview(tiles) ?? ''}</span>
              </>
            ) : null}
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

      {step.kind === 'pad' ? (
        <>
          <p className={css.glyph} lang="ko">{step.big}</p>
          <NumberPad key={run.turn} disabled={answer !== null} onSubmit={(v) => setAnswer({ ok: v === step.n, message: step.message, say: '', picked: '' })} />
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
          <ListenButton key={run.turn} text={answer.say} part={part} />
        </div>
      ) : null}
    </div>
  );
}
