import { groupInKorean } from '@/lib/learn/korean/placements';

import css from './placements.module.css';

const list = (n: readonly number[]): string => (n.length > 1 ? `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}` : String(n[0]));

/** "{Group} in Korean", server HTML under the quizzes of a group page. Null for a group the course does not teach. */
export function GroupKoreanBlock({ slug }: { slug: string }): React.ReactElement | null {
  const g = groupInKorean(slug);
  if (!g) return null;
  return (
    <section className="ux-sec" aria-labelledby="kc-group-h">
      <h2 id="kc-group-h" className="ux-h2">{g.name} in Korean</h2>
      <div className={css.card}>
        <b className={css.big} lang="ko">{g.ko}</b>
        {g.roman ? <p>{g.roman}</p> : null}
        {g.members.length ? (
          // Not a roster: only the members whose name a lesson teaches, and the label says so.
          <>
            <p className={css.label}>Names you can read in the lessons:</p>
            <ul>{g.members.map((m) => <li key={m.ko}><b lang="ko">{m.ko}</b> {m.name}</li>)}</ul>
          </>
        ) : null}
        <a className={css.button} href={g.href}>Learn to read {g.name} in Hangul</a>
        <p className={css.lessons}>{g.lessons.length > 1 ? 'Lessons' : 'Lesson'} {list(g.lessons)}.</p>
      </div>
    </section>
  );
}
