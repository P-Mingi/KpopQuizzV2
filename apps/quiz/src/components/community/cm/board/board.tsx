// COMMUNITY-1, lane C (CMC). Board (S05): sort New, Hot, Top (with This week, This month, All time), flair chips, full text search,
// Write a post. The state lives in the URL, so every view is a link: ?sort=&window=&flair=&q=&cursor=. Pinned Meta posts stay on top.
// A failed read says so (never "No posts"); an empty board and an empty search are two different screens.

import Link from 'next/link';

import { UxButton } from '@/components/ux-v1/button';
import { SORTS, TOP_WINDOWS } from '@/lib/community/types';

import { EmptyState, LoadError } from '../ui';

import { PostCardView } from './post-card';
import { WriteButton } from './write-button';

import type { CmBoardPage } from '@/lib/community/contract.types';
import type { PostSort, TopWindow } from '@/lib/community/types';
import type { Series, SeriesMap } from '../post/series-of';

export const FLAIRS_BY_KIND: Readonly<Record<'kpop_fandom' | 'anime_series' | 'lounge' | 'hub_lounge', readonly string[]>> = {
  kpop_fandom: ['Discussion', 'Blog', 'Analysis', 'Question', 'Quiz talk', 'Comeback', 'Fan project'],
  anime_series: ['Discussion', 'Blog', 'Theory', 'Question', 'Quiz talk', 'Episode', 'Manga'],
  lounge: ['Discussion', 'Blog', 'Recommendation', 'Question', 'Quiz talk', 'Daily thread'],
  hub_lounge: ['Discussion', 'Recommendation', 'Crossover', 'Question'],
};

export interface BoardQuery { sort: PostSort; window: TopWindow; flair: string | null; q: string | null; cursor: string | null }

export function parseBoardQuery(sp: Record<string, string | string[] | undefined>): BoardQuery {
  const one = (k: string): string | null => { const v = sp[k]; const s = Array.isArray(v) ? v[0] : v; return typeof s === 'string' && s.length > 0 ? s : null; };
  const sort = one('sort');
  const win = one('window');
  const q = one('q');
  const flair = one('flair');
  const cursor = one('cursor');
  return {
    sort: (SORTS as readonly string[]).includes(sort ?? '') ? (sort as PostSort) : 'new',
    window: (TOP_WINDOWS as readonly string[]).includes(win ?? '') ? (win as TopWindow) : 'week',
    flair: flair && flair.length <= 32 ? flair : null,
    q: q && q.length <= 100 ? q.trim() : null,
    cursor: cursor && cursor.length <= 200 ? cursor : null,
  };
}

const href = (base: string, q: Partial<BoardQuery>): string => {
  const p = new URLSearchParams();
  if (q.sort && q.sort !== 'new') p.set('sort', q.sort);
  if (q.sort === 'top' && q.window && q.window !== 'week') p.set('window', q.window);
  if (q.flair) p.set('flair', q.flair);
  if (q.q) p.set('q', q.q);
  if (q.cursor) p.set('cursor', q.cursor);
  const s = p.toString();
  return s ? `${base}?${s}` : base;
};

const WINDOW_LABEL: Record<TopWindow, string> = { week: 'This week', month: 'This month', all: 'All time' };

interface Props {
  base: string;
  query: BoardQuery;
  page: CmBoardPage | null;
  flairs: readonly string[];
  spaceSlug: string;
  /** The label fans read ("STAY space"). */
  spaceName?: string;
  nowMs: number;
  series: Series | null;
  seriesMap?: SeriesMap;
  /** The space is resting: the board is read only. */
  readOnly: boolean;
}

export function Board({ base, query, page, flairs, spaceSlug, spaceName = 'this space', nowMs, series, seriesMap, readOnly }: Props): React.ReactElement {
  const here = href(base, query);
  const filtered = Boolean(query.q || query.flair);
  return (
    <div className={readOnly ? undefined : "cm-cols"} data-testid="board">
      <div>
      <div className="cm-sorts">
        {readOnly ? null : <div className="cm-sorts-write"><WriteButton spaceSlug={spaceSlug} spaceName={spaceName} size="md" /></div>}
        <div className="cm-row-wrap" role="group" aria-label="Sort posts">
          {(["hot", "new", "top"] as const).filter((s) => (SORTS as readonly string[]).includes(s)).map((s) => <Link key={s} className="ux-chip" aria-current={query.sort === s ? 'true' : undefined} href={href(base, { ...query, sort: s, cursor: null })}>{s === 'new' ? 'New' : s === 'hot' ? 'Hot' : 'Top'}</Link>)}
        </div>
      </div>
      <details className="cm-filters" {...(filtered || query.sort === 'top' ? { open: true } : {})}>
        <summary>Search and filter</summary>
      <div className="cm-controls">
        {query.sort === 'top' ? (
          <div className="cm-row-wrap" role="group" aria-label="Top period">
            {TOP_WINDOWS.map((w) => <Link key={w} className="ux-chip" aria-current={query.window === w ? 'true' : undefined} href={href(base, { ...query, window: w, cursor: null })}>{WINDOW_LABEL[w]}</Link>)}
          </div>
        ) : null}
        <form className="cm-search" method="get" action={base} role="search">
          <label className="cm-sr" htmlFor="cm-search-q">Search the board</label>
          <input id="cm-search-q" className="cm-input" type="search" name="q" defaultValue={query.q ?? ''} placeholder="Search the board" maxLength={100} />
          {query.sort !== 'new' ? <input type="hidden" name="sort" value={query.sort} /> : null}
          {query.flair ? <input type="hidden" name="flair" value={query.flair} /> : null}
          <UxButton type="submit" variant="ghost" size="sm" icon="search">Search</UxButton>
        </form>
      </div>
      <div className="cm-row-wrap" role="group" aria-label="Flair">
        <Link className="ux-chip" aria-current={!query.flair ? 'true' : undefined} href={href(base, { ...query, flair: null, cursor: null })}>All</Link>
        {flairs.map((f) => <Link key={f} className="ux-chip" aria-current={query.flair === f ? 'true' : undefined} href={href(base, { ...query, flair: f, cursor: null })}>{f}</Link>)}
      </div>
      </details>
      {page === null ? (
        <LoadError message="We could not load this. Try again." href={here} />
      ) : page.posts.length === 0 ? (
        query.q ? (
          <div className="cm-empty"><b>No posts match this search.</b><p>Try fewer words, or ask it as a new post.</p><div className="cm-row-wrap" style={{ justifyContent: 'center' }}><Link className="ux-btn ux-btn-ghost ux-btn-sm" href={base}>Clear search</Link>{readOnly ? null : <WriteButton spaceSlug={spaceSlug} spaceName={spaceName} />}</div></div>
        ) : filtered ? (
          <EmptyState title="No posts with this flair yet." />
        ) : (
          <EmptyState title="No posts yet. Ask the first question.">
            {readOnly ? null : <div className="cm-row-wrap" style={{ justifyContent: 'center', marginTop: 12 }}>
              {['Which era got you into this space?', 'What is your best score on a quiz here?', 'Which one should a new fan start with?'].map((p) => (
                <WriteButton key={p} chip spaceSlug={spaceSlug} spaceName={spaceName} label={p} prompt={p} />
              ))}
            </div>}
          </EmptyState>
        )
      ) : (
        <>
          <ul className="cm-list cm-plist" aria-label="Posts">
            {page.posts.map((p) => <PostCardView key={p.id} post={p} spaceSlug={spaceSlug} nowMs={nowMs} series={series} spaceName={spaceName} {...(seriesMap ? { seriesMap } : {})} />)}
          </ul>
          {page.next_cursor ? <div style={{ textAlign: 'center', marginTop: 24 }}><Link className="ux-btn ux-btn-ghost" href={href(base, { ...query, cursor: page.next_cursor })}>Show more posts</Link></div> : null}
        </>
      )}
      </div>
      {readOnly ? null : (
        <aside className="cm-card" aria-labelledby="cm-posting" data-testid="posting-panel">
          <h2 id="cm-posting" className="cm-h3">Posting in {spaceName}</h2>
          <p className="cm-muted">Pick one flair. Blog posts need 150 words. Talk about the work, not the private life.</p>
          <p><Link href="/community/rules">Read the rules</Link></p>
          <p className="cm-small cm-muted"><b>Your first post may wait for a moderator.</b> New accounts and accounts with no quiz played yet.</p>
        </aside>
      )}
    </div>
  );
}
