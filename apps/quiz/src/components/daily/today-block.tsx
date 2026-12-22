'use client';

// UX-1 T7 (prototype C, "Un seul bloc Today"): the Today block of /daily. One family of labels (Today's quiz, Today's song test, Today's idol
// (Kpopdle)), three 64 px rows, the countdown to the next UTC midnight on the player's own clock, and "Done" with a check on what this browser
// already played (lib/daily-played.ts, the same marks as the home's played state). The server sends the rows as they are for everyone; the
// countdown and the Done states are drawn after the mount, so the server HTML and the first client render are the same. The rows come from
// the page (strings only), so this island carries no data module. Built to be served by the home too (the prototype's plan), which is lot UX-2.
import Link from 'next/link';
import { useEffect, useState } from 'react';

import { CIcon } from '@/components/ux-v1/c-icon';
import { hasPlayedDaily } from '@/lib/daily-played';
import { nextDailyClock, todayCountdown } from '@/lib/daily-ui';

import type { CIconName } from '@/components/ux-v1/c-icon';

export type TodayKind = 'quiz' | 'blindtest' | 'kpopdle';

export interface TodayRow {
  readonly kind: TodayKind;
  readonly title: string;
  /** The second line: the quiz title, "Ten songs, same for everyone". Kpopdle draws "on Bunnyverse" with the outbound mark instead. */
  readonly sub: string;
  /** "1 min", "10 songs", "8 clues"; null draws no status. */
  readonly status: string | null;
  readonly href: string;
  /** A link to another site (Kpopdle on bunnyverse.org): a plain anchor, followed. */
  readonly external?: boolean;
}

const ICON: Record<TodayKind, CIconName> = { quiz: 'bolt', blindtest: 'music', kpopdle: 'user' };

function Row({ row, done }: { row: TodayRow; done: boolean }): React.ReactElement {
  const inner = (
    <>
      <span className="kqc-tic"><CIcon name={ICON[row.kind]} size={18} /></span>
      <span className="kqc-grow">
        <span className="kqc-tt">{row.title}</span>
        {row.external
          ? <span className="kqc-ts"><span className="kqc-bv">{row.sub}<CIcon name="ext" size={12} /></span></span>
          : <span className="kqc-ts">{row.sub}</span>}
      </span>
      {done
        ? <span className="kqc-tst kqc-done"><CIcon name="check" size={15} />Done</span>
        : row.status ? <span className="kqc-tst">{row.status}</span> : null}
      <CIcon name="chev" size={18} className="kqc-chev" />
    </>
  );
  const cls = done ? 'kqc-trow is-done' : 'kqc-trow';
  return <li>{row.external ? <a className={cls} href={row.href}>{inner}</a> : <Link className={cls} href={row.href}>{inner}</Link>}</li>;
}

export function TodayBlock({ rows, id = 'kqc-today-h' }: { rows: readonly TodayRow[]; id?: string }): React.ReactElement | null {
  const [state, setState] = useState<{ quiz: boolean; blindtest: boolean; left: string } | null>(null);
  useEffect(() => {
    const read = (): void => setState({ quiz: hasPlayedDaily('quiz'), blindtest: hasPlayedDaily('blindtest'), left: todayCountdown() });
    read();
    const t = window.setInterval(read, 30_000);
    return () => window.clearInterval(t);
  }, []);
  if (rows.length === 0) return null;
  return (
    <section className="kqc-today" aria-labelledby={id}>
      <div className="kqc-today-h">
        <h2 id={id}>Today</h2>
        <span className="kqc-cd">{state ? <><CIcon name="clock" size={15} />New in {state.left}</> : null}</span>
      </div>
      <ul>
        {rows.map((r) => <Row key={r.kind} row={r} done={r.kind === 'kpopdle' ? false : Boolean(state?.[r.kind])} />)}
      </ul>
    </section>
  );
}

/** "Changes at midnight UTC, 01:00 your time.": the server says the first half; the player's clock is added after the mount. */
export function TodayChangeNote(): React.ReactElement {
  const [clock, setClock] = useState<string | null>(null);
  useEffect(() => {
    try { setClock(nextDailyClock()); } catch { setClock(null); }
  }, []);
  return <p className="kqc-utc">{clock ? `Changes at midnight UTC, ${clock} your time.` : 'Changes at midnight UTC.'}</p>;
}
