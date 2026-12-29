'use client';

import { useEffect, useState } from 'react';

import { UxButton } from '@/components/ux-v1/button';
import { IntentLink } from '@/components/ux-v1/intent-link';
import { UxPage } from '@/components/ux-v1/page';
import { COURSE_ANSWER, COURSE_H1, COURSE_NAME } from '@/lib/learn/korean/course-text';
import { ALBUMS, LESSONS } from '@/lib/learn/korean/lessons';
import { LESSON_TOTAL, knownDone, lessonFromHash, type LessonId } from '@/lib/learn/korean/part-steps';
import { loadDone, saveDone } from '@/lib/learn/korean/progress';
import { WORD_LESSONS } from '@/lib/learn/korean/words';

import { CourseAd } from './course-ad';
import { AlbumCard, NumbersPart, Track, WordsPart } from './course-parts';
import css from './course.module.css';
import { LessonPlayer } from './lesson-player';

/** Names of the finished lessons a reader can show off (the made-up combinations in brackets are left out). */
const namesOf = (done: readonly string[]): { k: string; name: string }[] =>
  LESSONS.flatMap((l, i) => (done.includes(`l${i}`) ? [l, ...l.extras].filter((x) => !x.name.includes('(')) : []));

const chip = (x: { k: string; name: string }): React.ReactElement => <li key={x.k} className="ux-chip"><b lang="ko">{x.k}</b> {x.name}</li>;

type HashWindow = Pick<Window, 'location' | 'history' | 'addEventListener' | 'removeEventListener'>;

/**
 * Opens the lesson the address names ("Practise it now" of an article, a footer link), now and on every later fragment
 * change of the same page, then drops the fragment so a reload shows the course. Returns the way to stop listening.
 */
export function listenLessonHash(win: HashWindow, open: (id: LessonId) => void): () => void {
  const read = (): void => {
    const id = lessonFromHash(win.location.hash);
    if (!id) return;
    open(id);
    win.history.replaceState(win.history.state, '', win.location.pathname);
  };
  read();
  win.addEventListener('hashchange', read);
  return () => win.removeEventListener('hashchange', read);
}

/** The course page and its lessons. Rendered by the server without progress; the browser adds it after. */
export function CourseApp({ readList }: { readList?: React.ReactNode }): React.ReactElement {
  const [done, setDone] = useState<string[]>([]);
  const [playing, setPlaying] = useState<{ id: LessonId; n: number } | null>(null);
  useEffect(() => {
    setDone(loadDone());
    return listenLessonHash(window, (id) => setPlaying((p) => ({ id, n: (p?.n ?? 0) + 1 })));
  }, []);

  const play = (id: LessonId): void => setPlaying((p) => ({ id, n: (p?.n ?? 0) + 1 }));
  const finish = (id: LessonId): void => setDone((d) => {
    const next = d.includes(id) ? d : [...d, id];
    saveDone(next);
    return next;
  });

  if (playing) {
    return (
      <UxPage width="stage">
        <LessonPlayer key={playing.n} id={playing.id} onDone={() => finish(playing.id)} onNext={play} onLeave={() => setPlaying(null)} />
      </UxPage>
    );
  }

  const finished = knownDone(done);
  const next = LESSONS.findIndex((_, i) => !done.includes(`l${i}`));
  const read = done.filter((d) => d.startsWith('l')).length;
  const words = WORD_LESSONS.reduce((n, w, i) => (done.includes(`w${i}`) ? n + w.words.length : n), 0);
  const names = namesOf(done);
  return (
    <UxPage width="wide">
      <nav className="ux-crumb" aria-label="Breadcrumb">
        <IntentLink href="/">Home</IntentLink>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{COURSE_NAME}</span>
      </nav>

      <div className={css.hero}>
        <h1 className="ux-h1">{COURSE_H1}</h1>
        <p className={css.answer}>{COURSE_ANSWER}</p>
        <UxButton size="lg" onClick={() => play(`l${Math.max(next, 0)}`)}>
          {next < 0 ? 'Play lesson 1 again' : read ? `Continue: lesson ${next + 1}` : 'Start lesson 1'}
        </UxButton>
      </div>

      {finished.length ? (
        <section className="ux-sec" aria-labelledby="kc-progress">
          <h2 id="kc-progress" className="ux-h2">Your progress</h2>
          <ul className={css.stats}>
            <li><b>{names.length}</b> names you can read</li>
            <li><b>{words}</b> words you know</li>
            <li><b>{finished.length}/{LESSON_TOTAL}</b> lessons done</li>
          </ul>
          <ul className={css.chips}>{names.slice(-6).map(chip)}</ul>
          {names.length > 6 ? (
            <details className={css.fold}>
              <summary>See all {names.length}</summary>
              <ul className={css.chips}>{names.slice(0, -6).map(chip)}</ul>
            </details>
          ) : null}
        </section>
      ) : null}

      <section className="ux-sec" aria-labelledby="kc-part1">
        <h2 id="kc-part1" className="ux-h2">Part 1: read Hangul</h2>
        <p className="ux-muted">{LESSONS.length} short lessons. Start at the top, or jump to a name you like.</p>
        <div className={css.albums}>
          {ALBUMS.map((album, a) => (
            <AlbumCard key={album.title} label={`Album ${a + 1}`} title={album.title} color={album.color} icon={album.icon} first={album.lessons[0]! + 1}>
              {album.lessons.map((i) => {
                const l = LESSONS[i]!;
                return (
                  <Track
                    key={l.k}
                    title={`Read "${l.name}"`}
                    detail={l.newLetters.length ? <span lang="ko">{l.newLetters.join(' ')}</span> : 'New rule'}
                    korean={l.k}
                    done={done.includes(`l${i}`)}
                    upNext={i === next}
                    onPlay={() => play(`l${i}`)}
                  />
                );
              })}
            </AlbumCard>
          ))}
        </div>
      </section>

      <WordsPart done={done} onPlay={play} />
      <NumbersPart done={done} onPlay={play} />

      {readList}

      <section className="ux-sec" aria-labelledby="kc-how">
        <h2 id="kc-how" className="ux-h2">How it works</h2>
        <ul className={css.how}>
          <li>You meet a few letters, then you build blocks with them.</li>
          <li>Each lesson ends with names you can read.</li>
          <li>Mistakes come back at the end. You never lose a life.</li>
          <li>There&apos;s no timer and no account.</li>
        </ul>
      </section>

      <CourseAd place="home" />
    </UxPage>
  );
}
