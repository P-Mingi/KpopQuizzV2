import Link from 'next/link';

import { UxPage } from '@/components/ux-v1/page';
import { UxBox } from '@/components/ux-v1/panel';
import { normalise } from '@/lib/pulse/dedupe';
import { approved } from '@/lib/pulse/headline';
import { citationText, count, methodCount, methodSentences, pct, seconds } from '@/lib/pulse/text';
import { FOUNDER } from '@/lib/seo/org';

import { PulseActions } from './pulse-actions';
import s from './report-v2.module.css';

import type { PulseChart } from './pulse-actions';
import type { PulsePayload } from '@/lib/pulse/compute';

// PU-1: one monthly report, version 2. Server rendered: the rankings are real HTML tables (the chart is only a download).
// The reports stored before version 2 keep report-view.tsx.

interface Row {
  key: string;
  label: string;
  by: string;
  /** The hub of the group named in `by`, when it is live and indexable. */
  hub?: { href: string; name: string } | undefined;
  note?: string;
  value: string;
  /** 0 to 1, for the bar. */
  width: number;
}

function Ranking({ caption, valueLabel, rows }: { caption: string; valueLabel: string; rows: Row[] }): React.ReactElement {
  return (
    <UxBox as="div" className={s.card ?? ''}>
      <table className={s.table} role="table">
        <caption className="ux-sr">{caption}</caption>
        <thead className="ux-sr" role="rowgroup">
          <tr role="row"><th role="columnheader" scope="col">Rank</th><th role="columnheader" scope="col">Song</th><th role="columnheader" scope="col">{valueLabel}</th></tr>
        </thead>
        <tbody role="rowgroup">
          {rows.map((r, i) => (
            <tr key={r.key} className={s.row} role="row">
              <td className={s.rank} role="cell">{i + 1}</td>
              <td className={s.name} role="cell">
                <b>{r.label}</b> <span>{r.hub ? <Link href={r.hub.href}>{r.by}</Link> : r.by}</span>
                {r.note ? <small>{r.note}</small> : null}
              </td>
              <td className={s.value} role="cell">{r.value}</td>
              <td className={s.bar} role="presentation" aria-hidden="true"><span style={{ width: pct(r.width, 1) }} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </UxBox>
  );
}

/** One link under a table, to the hub of its highest ranked linked group. */
function PlayLink({ rows }: { rows: Row[] }): React.ReactElement | null {
  const hub = rows.find((r) => r.hub)?.hub;
  return hub ? <p className={s.play}><Link href={hub.href}>Play the {hub.name} quiz</Link></p> : null;
}

/** slug to hub link, for the groups whose hub is live and indexable. */
export type PulseHubs = ReadonlyMap<string, { href: string; name: string }>;

export function PulseReportV2({ payload, hubs = new Map() }: { payload: PulsePayload; hubs?: PulseHubs }): React.ReactElement {
  // The anchor is the group's own name: a soloist filed under a group is not linked.
  const hubOf = (slug: string | null, by: string): Row['hub'] => {
    const hub = slug ? hubs.get(slug) : undefined;
    return hub && normalise(hub.name) === normalise(by) ? hub : undefined;
  };
  const { monthLabel, month, hard, method } = payload;
  const speed = payload.speed ?? [];
  const picks = payload.picks ?? [];
  const headline = approved(payload.headline);
  const slowest = Math.max(1, ...speed.map((x) => x.ms));
  const speedRows: Row[] = speed.map((x) => ({ key: `${x.artist}:${x.title}`, label: x.title, by: x.artist, hub: hubOf(x.groupSlug, x.artist), value: `${seconds(x.ms)} s`, width: x.ms / slowest }));
  const pickRows: Row[] = picks.map((x) => ({ key: x.groupSlug, label: x.title, by: x.group, hub: hubOf(x.groupSlug, x.group), note: `Won ${count(x.wins)} of ${count(x.duels)} duels, ${count(x.votes)} votes in the group`, value: pct(x.share), width: x.share }));
  const citation = method ? citationText(monthLabel, method) : `Source: K-pop Pulse, ${monthLabel}, kpopquiz.org.`;
  const measured = method ? methodCount(method) : null;
  const charted = speedRows.length > 0 ? speedRows : pickRows;
  const chart: PulseChart | null = charted.length > 0 ? {
    heading: speedRows.length > 0 ? `Songs players name fastest, ${monthLabel}` : `Most picked in our duels, group by group, ${monthLabel}`,
    source: citation,
    fileName: `kpop-pulse-${month}.png`,
    rows: charted.map((r) => ({ label: `${r.label}, ${r.by}`, value: r.value, width: r.width })),
  } : null;

  return (
    <>
      <nav className="ux-crumb" aria-label="Breadcrumb">
        <Link href="/">Home</Link>
        <span aria-hidden="true">/</span>
        <Link href="/data/pulse">Pulse</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{monthLabel}</span>
      </nav>
      <h1 className={`ux-h1 ${s.title}`}>{headline?.text ?? `K-pop Pulse: ${monthLabel}`}</h1>
      <p className={s.lead}>{headline?.lead ?? `The songs players name fastest in our blind test and the songs most picked in our duels, ${monthLabel}.`}</p>
      {/* SEO Mission 1 (owner, 2026-10-14): a named author who links to /about. */}
      <p className={s.meta}>{measured ? `${measured} ` : ''}By <Link href="/about">{FOUNDER.name}</Link>, founder of kpopquiz.org</p>
      <PulseActions citation={citation} chart={chart} className={s.actions} />

      {speedRows.length > 0 || pickRows.length > 0 ? (
        <div className={s.two}>
          {speedRows.length > 0 ? (
            <section aria-labelledby="pulse-speed-h">
              <h2 id="pulse-speed-h" className="ux-h2">The songs players name fastest</h2>
              <p className={s.sub}>Median time to pick the right title out of four. {count(method?.minListens ?? 200)} listens or more.</p>
              <Ranking caption={`Songs players name fastest in our blind test, ${monthLabel}`} valueLabel="Median time" rows={speedRows} />
              <PlayLink rows={speedRows} />
              {hard ? (
                <p className={s.hard}><b>A hard one:</b> {hard.title} by {hard.artist}, named right by {pct(hard.rate, 1)} of answers over {count(hard.listens)} listens.</p>
              ) : null}
            </section>
          ) : null}
          {pickRows.length > 0 ? (
            <section aria-labelledby="pulse-picks-h">
              <h2 id="pulse-picks-h" className="ux-h2">The song most picked in our duels, group by group</h2>
              <p className={s.sub}>Most picked in our duels in {monthLabel}: share of its This or that duels a song won.</p>
              <Ranking caption={`Song most picked in our duels, group by group, ${monthLabel}`} valueLabel="Share of duels won" rows={pickRows} />
              <PlayLink rows={pickRows} />
            </section>
          ) : null}
        </div>
      ) : null}

      <section className={s.band} aria-labelledby="pulse-method-h">
        <h2 id="pulse-method-h" className="ux-h2">How we count</h2>
        {method ? <p>{methodSentences(method).join(' ')}</p> : null}
        <p className={s.source}>{citation}</p>
      </section>

      {payload.citations.length > 0 ? (
        <section className={s.context} aria-labelledby="pulse-context-h">
          <h2 id="pulse-context-h" className="ux-h2">Context corner</h2>
          <ul>
            {payload.citations.map((c) => (
              <li key={c.url + c.claim}>
                {c.claim}
                <span><a href={c.url} target="_blank" rel="nofollow noopener noreferrer">{c.source}</a> · as of {c.as_of_date}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}

export function PulseReportV2Page({ payload, hubs, children }: { payload: PulsePayload; hubs?: PulseHubs; children?: React.ReactNode }): React.ReactElement {
  return (
    <UxPage width="wide">
      <PulseReportV2 payload={payload} {...(hubs ? { hubs } : {})} />
      <div className={s.licence}>{children}</div>
    </UxPage>
  );
}
