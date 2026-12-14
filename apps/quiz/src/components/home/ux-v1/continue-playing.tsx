'use client';

import { useMemo, useSyncExternalStore } from 'react';
import Image from 'next/image';
import Link from 'next/link';

import { SectionHeader } from '@/components/ux-v1/section-header';
import { groupPhotoUrl } from '@/lib/ux-v1/a0/group-photos';
import { readContinueRuns, resumeHref } from '@/lib/ux-v1/p4/continue';
import { IS_KPOP } from '@/lib/site/genre';
import { groupInitials } from '@/lib/ux-v1/p1/format';

// The runs the quiz game (P4) saved on this device, read through P4's own module
// (lib/ux-v1/p4/continue.ts, read only) so the home and the quiz page agree on the
// stored format. The snapshot is a string of the fields this row shows, so
// useSyncExternalStore sees a stable value (null on the server, as the first
// client render) and re-reads when another tab changes the storage.
interface Row { slug: string; title: string; groupSlug: string; answered: number; total: number; score: number }

function snapshot(): string {
  return JSON.stringify(readContinueRuns().map((e): Row => ({
    slug: e.slug, title: e.title, groupSlug: e.groupSlug, answered: e.answered, total: e.total, score: e.run.score,
  })));
}

function subscribe(cb: () => void): () => void {
  window.addEventListener('storage', cb);
  return () => window.removeEventListener('storage', cb);
}

/**
 * Continue playing (16.7). UX-1 Q5 (prototype A): also for guests, the run is kept on this device (a back during the
 * game or Leave puts it here); each row reads "Question 7 of 7 · 3 correct" with a "Resume" button. Up to 3 unfinished runs, newest
 * first, each a real link that resumes at the saved question (P4's resumeHref). A saved
 * run always shows (C2-004), also when its quiz is listed elsewhere on the home: the
 * lists are the same for everyone (static), the run is this fan's own progress.
 * Renders NOTHING when there is no saved run (min-gate).
 */
export function ContinuePlaying(): React.ReactElement | null {
  const raw = useSyncExternalStore(subscribe, snapshot, () => null);
  const runs = useMemo(() => {
    if (!raw) return [];
    try {
      return (JSON.parse(raw) as Row[]).filter((r) => r.slug && r.total > 0 && r.answered > 0 && r.answered < r.total);
    } catch {
      return [];
    }
  }, [raw]);

  // UX-2 C (kpopquiz.org): one row in a slot that is on the page from the server, so the head script's data-kq-cont can reserve its room before the first paint.
  if (IS_KPOP) return <div className="kqh-cont-slot">{runs.length > 0 ? <ContinueOne run={runs[0]!} /> : null}</div>;
  if (runs.length === 0) return null;
  return (
    <section className="ux-sec ux-sec-lg" aria-labelledby="p1-cont-h">
      <SectionHeader id="p1-cont-h" icon="redo" title="Continue playing" />
      <div className="p1-cont">
        {runs.slice(0, 3).map((r) => {
          const photo = groupPhotoUrl(r.groupSlug);
          return (
            <Link key={r.slug} href={resumeHref(r.slug)} className="p1-citem">
              <span className={`p1-cthumb${photo ? '' : ' is-ini'}`} aria-hidden="true">
                {photo
                  ? <Image src={photo} alt="" fill sizes="44px" className="p1-img" />
                  : groupInitials(r.title)}
              </span>
              <span className="p1-grow">
                <span className="ux-rt">{r.title}</span>
                <span className="ux-rs ux-num">Question {Math.min(r.answered + 1, r.total)} of {r.total} · {r.score} correct</span>
              </span>
              {/* the whole row is the link; this is its visible button (prototype A: 44 px, filled) */}
              <span className="ux-btn ux-btn-primary p1-cgo" aria-hidden="true">Resume</span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

/**
 * UX-2 C (kpopquiz.org): the newest unfinished run as one row: a thumbnail, the title, a progress bar (answered over total) and "Resume". On a phone it is a row
 * of a list, from 1100 px a card of at most 560 px (CSS, styles/kpop/home-ux2.css). No skeleton: it mounts after the first paint, below the fold on a phone.
 */
export function ContinueOne({ run }: { run: Row }): React.ReactElement {
  const photo = groupPhotoUrl(run.groupSlug);
  const pct = Math.max(0, Math.min(100, Math.round((run.answered / run.total) * 100)));
  return (
    <section className="kqh-cont" aria-labelledby="p1-cont-h">
      <h2 id="p1-cont-h" className="kqh-cont-h">Continue playing</h2>
      <Link href={resumeHref(run.slug)} className="kqh-cont-row">
        <span className={`kqh-cont-th${photo ? '' : ' is-ini'}`} aria-hidden="true">
          {photo ? <Image src={photo} alt="" fill sizes="56px" className="p1-img" /> : groupInitials(run.title)}
        </span>
        <span className="kqh-cont-tx">
          <b>{run.title}</b>
          <span className="kqh-cont-bar" aria-hidden="true"><i style={{ width: `${pct}%` }} /></span>
          <small>Question {Math.min(run.answered + 1, run.total)} of {run.total}</small>
        </span>
        <span className="kqh-cont-go" aria-hidden="true">Resume</span>
      </Link>
    </section>
  );
}
