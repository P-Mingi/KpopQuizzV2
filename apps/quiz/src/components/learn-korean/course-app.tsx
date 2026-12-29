'use client';

import { useEffect, useState } from 'react';

import { UxButton } from '@/components/ux-v1/button';
import { Icon } from '@/components/ux-v1/icon';
import { IntentLink } from '@/components/ux-v1/intent-link';
import { UxPage } from '@/components/ux-v1/page';
import { ALBUMS, LESSONS } from '@/lib/learn/korean/lessons';
import { loadDone, saveDone } from '@/lib/learn/korean/progress';

import css from './course.module.css';
import { LessonPlayer } from './lesson-player';

export const COURSE_H1 = 'Learn Hangul with K-pop';
export const COURSE_ANSWER = 'This free course teaches you to read Hangul with K-pop names. Start with Momo, build syllable blocks, then read group names, first words and numbers. Lessons are short, mistakes come back at the end, and there is no timer and no account.';

/** Names of the finished lessons a reader can show off (the made-up combinations in brackets are left out). */
const namesOf = (done: readonly string[]): { k: string; name: string }[] =>
  LESSONS.flatMap((l, i) => (done.includes(`l${i}`) ? [l, ...l.extras].filter((x) => !x.name.includes('(')) : []));

/** The course page and its lessons. Rendered by the server without progress; the browser adds it after. */
export function CourseApp(): React.ReactElement {
  const [done, setDone] = useState<string[]>([]);
  const [playing, setPlaying] = useState<{ lesson: number; n: number } | null>(null);
  useEffect(() => setDone(loadDone()), []);

  const play = (lesson: number): void => setPlaying((p) => ({ lesson, n: (p?.n ?? 0) + 1 }));
  const finish = (lesson: number): void => setDone((d) => {
    const next = d.includes(`l${lesson}`) ? d : [...d, `l${lesson}`];
    saveDone(next);
    return next;
  });

  if (playing) {
    return (
      <UxPage width="stage">
        <LessonPlayer key={playing.n} lesson={playing.lesson} onDone={() => finish(playing.lesson)} onNext={play} onLeave={() => setPlaying(null)} />
      </UxPage>
    );
  }

  const next = LESSONS.findIndex((_, i) => !done.includes(`l${i}`));
  const read = done.filter((d) => d.startsWith('l')).length;
  const names = namesOf(done);
  return (
    <UxPage width="wide">
      <nav className="ux-crumb" aria-label="Breadcrumb">
        <IntentLink href="/">Home</IntentLink>
        <span aria-hidden="true">/</span>
        <span aria-current="page">Learn Hangul</span>
      </nav>

      <div className={css.hero}>
        <h1 className="ux-h1">{COURSE_H1}</h1>
        <p className={css.answer}>{COURSE_ANSWER}</p>
        <UxButton size="lg" onClick={() => play(Math.max(next, 0))}>
          {next < 0 ? 'Play lesson 1 again' : read ? `Continue: lesson ${next + 1}` : 'Start lesson 1'}
        </UxButton>
      </div>

      {read ? (
        <section className="ux-sec" aria-labelledby="kc-progress">
          <h2 id="kc-progress" className="ux-h2">Your progress</h2>
          <ul className={css.stats}>
            <li><b>{names.length}</b> names you can read</li>
            <li><b>{read}</b> of {LESSONS.length} lessons done</li>
          </ul>
          <ul className={css.chips}>{names.map((x) => <li key={x.k} className="ux-chip"><b lang="ko">{x.k}</b> {x.name}</li>)}</ul>
        </section>
      ) : null}

      <section className="ux-sec" aria-labelledby="kc-part1">
        <h2 id="kc-part1" className="ux-h2">Part 1: read Hangul</h2>
        <p className="ux-muted">{LESSONS.length} short lessons. Start at the top, or jump to a name you like.</p>
        <div className={css.albums}>
          {ALBUMS.map((album, a) => (
            <div key={album.title} className={css.album}>
              <h3 className={css.albumTitle}><span className={css.cover} style={{ background: album.color }} lang="ko" aria-hidden="true">{album.icon}</span><span><small>Album {a + 1}</small>{album.title}</span></h3>
              <ol className={css.tracks} start={album.lessons[0]! + 1}>
                {album.lessons.map((i) => {
                  const l = LESSONS[i]!;
                  const isDone = done.includes(`l${i}`);
                  return (
                    <li key={l.k}>
                      <button type="button" className={css.track} onClick={() => play(i)}>
                        <span>
                          <span>Read &quot;{l.name}&quot;</span>
                          <small>
                            {l.newLetters.length ? <span lang="ko">{l.newLetters.join(' ')}</span> : 'New rule'}
                            {isDone ? <> · <Icon name="check" size="sm" /> Done</> : i === next && read ? ' · Up next' : ''}
                          </small>
                        </span>
                        <b lang="ko">{l.k}</b>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </div>
          ))}
        </div>
      </section>

      <section className="ux-sec" aria-labelledby="kc-how">
        <h2 id="kc-how" className="ux-h2">How it works</h2>
        <ul className={css.how}>
          <li>You meet a few letters, then you build blocks with them.</li>
          <li>Each lesson ends with names you can read.</li>
          <li>Mistakes come back at the end. You never lose a life.</li>
          <li>There&apos;s no timer and no account.</li>
        </ul>
      </section>
    </UxPage>
  );
}
