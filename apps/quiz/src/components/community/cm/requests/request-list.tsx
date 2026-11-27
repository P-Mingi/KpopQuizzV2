'use client';

// COMMUNITY-1, lane C (CMC). The list of S23: "Search a group" filters the rows by name; "Every K-pop group is listed. Votes started at zero."
// The rows are the real board (every group of the site, from `cm_request_board`); the search only narrows what is shown.

import { useId, useState } from 'react';

import { RequestRow } from './request-row';
import { WouldModerateToggle } from './would-moderate';

import type { CmRequestRow } from '@/lib/community/contract.types';
import type { SiteId } from '@/lib/site/types';

export function RequestList({ rows, site, votesLeft, searchable, listedLine }: { rows: CmRequestRow[]; site: SiteId; votesLeft: number | null; searchable: boolean; listedLine: string }): React.ReactElement {
  const id = useId();
  const [q, setQ] = useState('');
  const needle = q.trim().toLowerCase();
  const shown = needle ? rows.filter((r) => r.name.toLowerCase().includes(needle)) : rows;
  const noMore = votesLeft === 0;
  return (
    <div data-testid="request-list">
      {searchable ? (
        <div className="cm-stack" style={{ gap: 6, marginBottom: 16 }}>
          <label className="cm-small" htmlFor={id}><b>Search a group</b></label>
          <input id={id} className="cm-input" type="search" value={q} maxLength={60} onChange={(e) => setQ(e.target.value)} placeholder="Search a group" autoComplete="off" />
          <p className="cm-small cm-muted" style={{ margin: 0 }}>{listedLine}</p>
        </div>
      ) : null}
      {shown.length === 0 ? <div className="cm-empty"><b>No group matches this search.</b><p>Try another spelling.</p></div> : (
        <div>{shown.map((r) => <div key={r.target}><RequestRow row={r} site={site} full disabled={noMore} /><WouldModerateToggle target={r.target} voted={r.viewer_voted} /></div>)}</div>
      )}
    </div>
  );
}
