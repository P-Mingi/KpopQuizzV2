'use client';

// The staff container of a space (plan 6.5): header, tabs Queue, Members, Log, Settings, Stats, Events (lane C's EventEditor, board S33), and for a moderator at aal1 the read-only
// "Turn on two-step sign-in" banner. Lane C's dispatcher mounts it at /community/{space}/mod/[[...tab]] (props in docs/o1/requests/CMD-ui.md,
// U2 request 1); it answers 404 to anyone who is not staff. Lane D (CMD), U2.

import { labelOfSpace } from '@/lib/community/space-name';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';

import { UxButton } from '@/components/ux-v1/button';
import { AuditLog } from '../staff/audit-log';
import { MembersTab } from '../staff/members-tab';
import { SpaceSettings } from '../staff/space-settings';
import type { RoomThreshold } from '../staff/staff-view';
import { CoversPanel } from './covers-panel';
import { ModQueue, READ_ONLY_BANNER } from './mod-queue';
import { EventsTab } from './events-tab';
import { StatsTab } from './stats-tab';
import { MOD_TABS, isModTab } from './mod-tabs';
import { CARD, cx, defaultApi, FOCUS, Initials, MUTED, TOUCH } from './mod-ui';
import { DutyToggle } from './duty-toggle';

import type { ModTab } from './mod-tabs';

import type { CmChannelRow, CmQueueItem, CmSpaceView } from '@/lib/community/contract.types';
import type { StaffRole } from '@/lib/community/permissions';
import type { ModApi } from './mod-ui';

const ROLE_BADGE: Record<StaffRole, string> = { owner: 'Owner', global_admin: 'Admin', space_admin: 'Space admin', moderator: 'Mod', probation: 'Mod' };
export const roleBadge = (r: StaffRole): string => ROLE_BADGE[r];

/** "STAY space" for a fandom space, the name itself for a Lounge. */
export const spaceTitle = (s: Pick<CmSpaceView, 'kind' | 'name' | 'fandom_name'>): string => labelOfSpace(s);

export interface ModSpaceProps {
  space: CmSpaceView;
  channels: readonly CmChannelRow[];
  viewer: { id: string; handle: string; role: StaffRole };
  /** The assurance level of the session. At 1 the routes answer 404: nothing is fetched and every action is off. */
  aal: 1 | 2;
  tab?: ModTab;
  /** "/community/stray-kids/mod": the tabs are links under it. */
  basePath: string;
  /** Where "Turn it on" goes (the two-step sign-in enrolment). */
  mfaHref: string;
  /** The queue the server page read for an aal1 moderator (read-only). */
  initialQueue?: readonly CmQueueItem[];
  /** The numbers behind "Create room" (S27 state 1), when the server page has them. */
  roomThreshold?: RoomThreshold | null;
  timeZone?: string;
  api?: ModApi;
}

export function TwoStepBanner({ href }: { href: string }): React.ReactElement {
  return (
    <section role="region" aria-labelledby="mod-2s-h" className={cx(CARD, 'flex flex-wrap items-center justify-between gap-3 border-[var(--ux-warn)] p-4')} data-testid="two-step-banner">
      <div>
        <h2 id="mod-2s-h" className="text-[16px] font-semibold">{READ_ONLY_BANNER.title}</h2>
        <p className={cx('text-[14px]', MUTED)}>{READ_ONLY_BANNER.body}</p>
      </div>
      <UxButton variant="primary" href={href}>{READ_ONLY_BANNER.button}</UxButton>
    </section>
  );
}

export function ModSpace({ space, channels, viewer, aal, tab: tab0 = 'queue', basePath, mfaHref, initialQueue, roomThreshold = null, timeZone, api }: ModSpaceProps): React.ReactElement {
  // Board S33 gives the editor the address /mod?tab=events; the other tabs are path segments (/mod/events). Both open the tab.
  const asked = useSearchParams()?.get('tab') ?? undefined;
  const tab = tab0 === 'queue' && isModTab(asked) ? asked : tab0;
  const readOnly = aal !== 2;
  const title = spaceTitle(space);
  const facts = { id: space.id, slug: space.slug, name: space.fandom_name ?? space.name, site: space.site_id, label: title };
  const rules = space.rules_extra;
  const slugs = channels.map((c) => ({ id: c.id, slug: c.slug }));
  const common = { ...(api ? { api } : {}), ...(timeZone ? { timeZone } : {}) };

  return (
    <div className="mx-auto grid w-full max-w-[1120px] gap-4 px-4 py-4 md:px-8 [&>*]:min-w-0" data-testid="mod-space">
      <header className="flex flex-wrap items-center gap-3">
        <Initials name={space.name} color={space.color} textColor={space.text_color} />
        <div className="min-w-0">
          <h1 className="text-[20px] font-semibold">{title} · Staff</h1>
          <p className={cx('text-[14px]', MUTED)}>{tab === 'events' && !readOnly ? 'Signed in with two-step sign-in' : `@${viewer.handle} · ${roleBadge(viewer.role)} · ${readOnly ? 'two-step sign-in off' : 'two-step sign-in on'}`}</p>
        </div>
        {readOnly ? null : <div className="ml-auto"><DutyToggle api={{ duty: api?.duty ?? defaultApi.duty, setDuty: api?.setDuty ?? defaultApi.setDuty }} /></div>}
      </header>

      {readOnly ? <TwoStepBanner href={mfaHref} /> : null}

      <nav aria-label="Staff tabs" className="flex gap-1 overflow-x-auto border-b border-[var(--ux-line)]">
        {MOD_TABS.map((t) => (
          <Link
            key={t.id}
            href={t.id === 'queue' ? basePath : `${basePath}/${t.id}`}
            aria-current={t.id === tab ? 'page' : undefined}
            scroll={false}
            className={cx('inline-flex items-center whitespace-nowrap px-4 text-[15px]', TOUCH, FOCUS, t.id === tab ? 'border-b-2 border-[var(--ux-pink-fill)] font-bold' : 'font-medium text-[var(--ux-muted)]')}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      <div>
        {tab === 'queue' ? (
          <ModQueue space={facts} viewer={viewer} spaceRules={rules} channels={slugs} readOnly={readOnly} {...(initialQueue ? { initial: initialQueue } : {})} {...common} />
        ) : null}
        {tab === 'queue' && !readOnly ? <CoversPanel /> : null}
        {tab === 'members' ? <MembersTab space={space} viewer={viewer} readOnly={readOnly} basePath={basePath} {...common} /> : null}
        {tab === 'log' ? <AuditLog space={space} viewer={viewer} readOnly={readOnly} basePath={basePath} {...common} /> : null}
        {tab === 'settings' ? <SpaceSettings space={space} channels={channels} viewer={viewer} readOnly={readOnly} roomThreshold={roomThreshold} {...common} /> : null}
        {tab === 'events' ? <EventsTab space={space} channels={channels} aal={aal} hostHandle={viewer.handle} basePath={basePath} mfaHref={mfaHref} role={viewer.role} /> : null}
        {tab === 'stats' ? <StatsTab spaceId={space.id} memberCount={space.member_count} postedToday={space.posted_today} lastMessageAt={space.last_message_at} /> : null}
      </div>
    </div>
  );
}
