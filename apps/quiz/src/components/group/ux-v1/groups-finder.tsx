'use client';

import { IntentLink } from '@/components/ux-v1/intent-link';
import { useId, useMemo, useState } from 'react';

import { CIcon } from '@/components/ux-v1/c-icon';
import { SectionHeader } from '@/components/ux-v1/section-header';
import { useIsClient } from '@/components/ux-v1/use-is-client';
import { finderView } from '@/lib/search/groups-finder';
import { azBlocks, quizzesLabel } from '@/lib/ux-v1/p3/model';

import { AzBlocks } from './az-blocks';
import { GroupAvatar } from './group-avatar';

import type { FinderGroup, GenChip } from '@/lib/search/groups-finder';
import type { IndexGroup } from '@/lib/ux-v1/p3/model';

interface GroupsFinderProps {
  /** Every visible group, with its recorded generation and its aliases. */
  groups: FinderGroup[];
  /** The "Most played" rail (10). */
  top: IndexGroup[];
  /** The generation chips after All, with the directory's counters. */
  chips: GenChip[];
}

/**
 * kpopquiz.org /groups body (UX-1 T5, prototype C "/groups"): the "Find a group" field, which reads the aliases like /search
 * ("svt" finds SEVENTEEN), the chips All and 2nd gen to 5th gen (they replace the directory's generation line and keep its
 * counters), "Most played" and the full A to Z. Typing or a chip narrows the page to one list of rows ("1 group"); the chips and
 * the field are client state, with no new URL (rulebook 9.2), and the full A to Z stays in the served HTML (3.4), only hidden
 * while the list is narrowed. The other sites keep GroupsBrowser.
 */
export function GroupsFinder({ groups, top, chips }: GroupsFinderProps): React.ReactElement {
  const [query, setQuery] = useState('');
  const [gen, setGen] = useState<string | null>(null);
  const uid = useId().replace(/:/g, '');
  const view = useMemo(() => finderView(groups, query, gen), [groups, query, gen]);
  const blocks = useMemo(() => azBlocks(groups), [groups]);
  const typed = query.trim();
  // Hydrated: the field is live (e2e waits on it).
  const live = useIsClient();

  return (
    <>
      <div className="p3-filter kqc-field" data-live={live || undefined}>
        <CIcon name="search" className="kqc-field-ico" />
        <input
          type="search"
          className="p3-filter-in"
          aria-label="Find a group"
          aria-controls={`${uid}-found`}
          placeholder="Find a group"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          autoComplete="off"
          spellCheck={false}
        />
        {query ? (
          <button type="button" className="kqc-field-x" aria-label="Clear the field" onClick={() => setQuery('')}>
            <CIcon name="x" />
          </button>
        ) : null}
      </div>

      {chips.length > 0 ? (
        <div className="kqc-chips kqc-scroll kqc-h36 kqc-genchips" role="group" aria-label="Filter by generation">
          <button type="button" className={gen === null ? 'kqc-chip on' : 'kqc-chip'} aria-pressed={gen === null} onClick={() => setGen(null)}>All</button>
          {chips.map((c) => (
            <button key={c.gen} type="button" className={gen === c.gen ? 'kqc-chip on' : 'kqc-chip'} aria-pressed={gen === c.gen} onClick={() => setGen(c.gen)}>
              {c.label} <small className="ux-num">{c.n}</small>
            </button>
          ))}
        </div>
      ) : null}

      <div id={`${uid}-found`} aria-live="polite">
        {view.narrowed ? (
          <section className="kqc-found" aria-label="Matching groups">
            <p className="kqc-sub kqc-found-n ux-num">{view.count}</p>
            {view.rows.length > 0 ? (
              <div>
                {view.rows.map(({ group: g, line }) => (
                  <IntentLink key={g.slug} href={`/${g.slug}-quiz`} className="kqc-row">
                    <GroupAvatar name={g.name} photo={g.photo} size={44} className="kqc-av" />
                    <span className="kqc-grow">
                      <span className="kqc-t1">{g.name}</span>
                      <span className="kqc-sub ux-num">{line}</span>
                    </span>
                    <CIcon name="chev" className="kqc-chev" />
                  </IntentLink>
                ))}
              </div>
            ) : (
              <div className="ux-empty">
                <b>No group matches &quot;{typed}&quot;</b>
                Check the spelling, or search quizzes and songs with /.
              </div>
            )}
            {typed ? <p className="kqc-sub kqc-found-clear">Clear the field to see the full A to Z list again.</p> : null}
          </section>
        ) : null}
      </div>

      {top.length > 0 ? (
        <section className="kqc-top" hidden={view.narrowed} aria-labelledby={`${uid}-top`}>
          <div className="kqc-sech">
            <h2 id={`${uid}-top`}><CIcon name="bolt" />Most played</h2>
          </div>
          <div className="kqc-circles">
            {top.map((g, i) => (
              <IntentLink key={g.slug} href={`/${g.slug}-quiz`} className="kqc-circ">
                <GroupAvatar name={g.name} photo={g.photo} size={84} priority={i < 4} />
                <span className="kqc-circ-n">{g.name}</span>
                <small className="ux-num">{quizzesLabel(g.quizzes)}</small>
              </IntentLink>
            ))}
          </div>
        </section>
      ) : null}

      {/* One counter on the page (rulebook 4.2): the title and the intro give the groups with a quiz; this list also holds the
          groups without one, so it prints no number of its own. */}
      <section className="ux-sec" hidden={view.narrowed} aria-labelledby={`${uid}-az-h`}>
        <SectionHeader id={`${uid}-az-h`} icon="layers" title="A to Z" />
        <div className="p3-az kpop-az" id={`${uid}-az`}>
          <AzBlocks blocks={blocks} />
        </div>
      </section>
    </>
  );
}
