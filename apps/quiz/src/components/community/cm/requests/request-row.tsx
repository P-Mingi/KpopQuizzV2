// COMMUNITY-1, lane C (CMC). RequestRow (S23, S02, S03): a group or series that asks for a space, with the real numbers.
// Under 5 votes the plan's sentence replaces the meters; a resting space shows its reopen goal; "Ready" when the four checks pass
// (the owner opens it from the unlock queue). Never a zero.

import { REQUEST_FLOOR_TEXT, requestShowsMeters } from '@/lib/community/floors';
import { ACTIVE_GOAL, MODS_GOAL, REQUEST_GOAL, reopenGoal } from '@/lib/community/request-goals';

import { SpaceInitials } from '../ui';

import { GoalMeter } from './goal-meter';
import { VoteButton } from './vote-button';

import type { CmRequestRow } from '@/lib/community/contract.types';
import type { SiteId } from '@/lib/site/types';

export function RequestRow({ row, site, disabled, full }: { row: CmRequestRow; site: SiteId; disabled?: boolean; full?: boolean }): React.ReactElement {
  const resting = row.status === 'resting';
  const goal = resting ? (row.reopen_goal ?? reopenGoal(site)) : REQUEST_GOAL[site];
  const ready = !resting && row.votes >= goal && row.moderators_ready >= MODS_GOAL && row.active_voters >= ACTIVE_GOAL[site];
  const showMeters = requestShowsMeters(row.votes);
  return (
    <div className="cm-request" data-testid="request-row" data-target={row.target}>
      <div className="cm-card-head">
        <SpaceInitials space={{ name: row.name, kind: 'fandom', color: null, text_color: null }} size={40} />
        <div style={{ minWidth: 0 }}>
          <div className="cm-h3">{row.name}</div>
          <div className="cm-meta">
            {resting ? <span className="cm-pill">Resting</span> : null}
            {ready ? <span className="cm-pill cm-pill-ok">Ready</span> : null}
          </div>
        </div>
        <span className="cm-spacer" />
        <VoteButton target={row.target} name={row.name} voted={row.viewer_voted} {...(disabled !== undefined ? { disabled } : {})} />
      </div>
      {showMeters ? (
        <>
          <GoalMeter label={resting ? `Reopen goal ${goal}: ${row.votes} of ${goal}` : `Votes ${row.votes} of ${goal}`} n={row.votes} of={goal} done={row.votes >= goal} />
          {full ? (
            <>
              <GoalMeter label={`Moderators ready ${row.moderators_ready} of ${MODS_GOAL}`} n={row.moderators_ready} of={MODS_GOAL} done={row.moderators_ready >= MODS_GOAL} />
              <GoalMeter label={`Fans active this fortnight ${row.active_voters} of ${ACTIVE_GOAL[site]}`} n={row.active_voters} of={ACTIVE_GOAL[site]} done={row.active_voters >= ACTIVE_GOAL[site]} />
            </>
          ) : null}
        </>
      ) : <p className="cm-small cm-muted" style={{ margin: 0 }}>{REQUEST_FLOOR_TEXT}</p>}
    </div>
  );
}
