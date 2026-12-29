'use client';

import { useState } from 'react';

import { Icon } from '@/components/ux-v1/icon';
import { NUMBER_ALBUMS, NUMBER_LESSONS, rangeText, say, taught, type NumberLesson, type NumberSet } from '@/lib/learn/korean/numbers';
import { WORD_LESSONS } from '@/lib/learn/korean/words';

import css from './course.module.css';

import type { LessonId } from '@/lib/learn/korean/part-steps';

/** One lesson in a list: what it teaches, whether it is done or next, and the Korean it starts with. */
export function Track({ title, detail, korean, done, upNext, onPlay }: { title: string; detail: React.ReactNode; korean: string; done: boolean; upNext: boolean; onPlay: () => void }): React.ReactElement {
  return (
    <li>
      <button type="button" className={css.track} onClick={onPlay}>
        <span>
          <span>{title}</span>
          <small>
            {detail}
            {done ? <> · <Icon name="check" size="sm" /> Done</> : upNext ? ' · Up next' : ''}
          </small>
        </span>
        {korean ? <b lang="ko">{korean}</b> : null}
      </button>
    </li>
  );
}

export function AlbumCard({ label, title, color, icon, first, children }: { label: string; title: string; color: string; icon: string; first: number; children: React.ReactNode }): React.ReactElement {
  return (
    <div className={css.album}>
      <h3 className={css.albumTitle}><span className={css.cover} style={{ background: color }} lang="ko" aria-hidden="true">{icon}</span><span><small>{label}</small>{title}</span></h3>
      <ol className={css.tracks} start={first}>{children}</ol>
    </div>
  );
}

export const WORD_TOTAL = WORD_LESSONS.reduce((n, w) => n + w.words.length, 0);

export function WordsPart({ done, onPlay }: { done: readonly string[]; onPlay: (id: LessonId) => void }): React.ReactElement {
  return (
    <section className="ux-sec" aria-labelledby="kc-part2">
      <h2 id="kc-part2" className="ux-h2">Part 2: your first {WORD_TOTAL} words</h2>
      <p className="ux-muted">Words you hear in songs, on stage and in fan chats.</p>
      <ol className={`${css.tracks} ${css.album} ${css.words}`}>
        {WORD_LESSONS.map((w, i) => (
          <Track
            key={w.title}
            title={w.title}
            detail={w.words.slice(0, 3).map((x) => x.en.replace(/ \(.*/, '')).join(', ')}
            korean={w.words[0]!.ko.length < 5 ? w.words[0]!.ko : ''}
            done={done.includes(`w${i}`)}
            upNext={false}
            onPlay={() => onPlay(`w${i}`)}
          />
        ))}
      </ol>
      <details className={css.fold}>
        <summary>See all {WORD_TOTAL} words</summary>
        <ul className={css.wordList}>
          {WORD_LESSONS.flatMap((w) => w.words).map((x) => <li key={x.ko}><b lang="ko">{x.ko}</b> {x.roman} · {x.en}</li>)}
        </ul>
      </details>
    </section>
  );
}

const sample = (u: NumberLesson): React.ReactNode => {
  if (u.counting) return <span lang="ko">{u.counting.slice(0, 2).map((c) => c.ko).join(', ')}</span>;
  if (u.which) return 'Prices, age, dates';
  return <span lang="ko">{(u.list?.slice(0, 3) ?? u.examples ?? []).map((n) => say(u.set as NumberSet, n)).join(', ')}</span>;
};

/** Both grids are in the server HTML; the two buttons only choose which one shows. */
function EveryNumber(): React.ReactElement {
  const [shown, setShown] = useState<NumberSet>(1);
  return (
    <details className={css.fold}>
      <summary>See every number</summary>
      <div className={css.sets}>
        {([1, 2] as const).map((s) => (
          <button key={s} type="button" className="ux-chip" aria-pressed={shown === s} onClick={() => setShown(s)}>Set {s}: {rangeText(s)}</button>
        ))}
      </div>
      {([1, 2] as const).map((s) => (
        <ul key={s} className={css.grid} hidden={shown !== s}>
          {taught(s).map((n) => <li key={n}><b>{n}</b><span lang="ko">{say(s, n)}</span></li>)}
        </ul>
      ))}
    </details>
  );
}

export function NumbersPart({ done, onPlay }: { done: readonly string[]; onPlay: (id: LessonId) => void }): React.ReactElement {
  return (
    <section className="ux-sec" aria-labelledby="kc-part3">
      <h2 id="kc-part3" className="ux-h2">Part 3: numbers from {rangeText(1)}</h2>
      <p className="ux-muted">Korean has two sets of numbers. Learn one, then the other.</p>
      <div className={css.albums}>
        {NUMBER_ALBUMS.map((album, a) => (
          <AlbumCard key={album.title} label={`Numbers ${a + 1}`} title={album.title} color={album.color} icon={album.icon} first={album.lessons[0]! + 1}>
            {album.lessons.map((i) => (
              <Track key={i} title={NUMBER_LESSONS[i]!.title} detail={sample(NUMBER_LESSONS[i]!)} korean="" done={done.includes(`n${i}`)} upNext={false} onPlay={() => onPlay(`n${i}`)} />
            ))}
          </AlbumCard>
        ))}
      </div>
      <EveryNumber />
    </section>
  );
}
