// One render test per numbered state of S27 (space settings) and S28 (audit log), the Members tab, the staff menu, and the pure helpers of
// staff-view.ts. Static markup in node; clicks are covered by the Playwright specs mod-*.spec.ts.

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { AUDIT, CHANNELS, LOUNGE, MEMBER, NOW, SPACE, STAFF } from '../mod/fixtures';
import { siteLabel } from '@/lib/community/site-names';
import { DEFAULT_FILTERS, staffOptions } from '@/lib/community/audit-view';
import { AuditLog, AuditLogView } from './audit-log';
import { MembersTab } from './members-tab';
import { SpaceSettings } from './space-settings';
import { StaffMenu } from './staff-menu';
import {
  ROOM_THRESHOLD_LINE, belowThreshold, canAppoint, canRemove, dayText, eligibleForStaff, eventLimit, reorder, roomRows, ruleRows, sanctionText, slowLabel, slugify, staffNote, thresholdToday, validateEvent,
} from './staff-view';

import type { ReactElement } from 'react';

const html = (e: ReactElement): string => renderToStaticMarkup(e);
const text = (e: ReactElement): string => html(e).replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const NO_DASH = new RegExp(`[${String.fromCharCode(0x2013, 0x2014, 0x2026)}]|[\\ud800-\\udbff][\\udc00-\\udfff]`);
const admin = { id: 'u-dawoon', handle: 'dawoon', role: 'space_admin' as const };
const settings = (o: Partial<Parameters<typeof SpaceSettings>[0]> = {}): ReactElement => createElement(SpaceSettings, { space: { ...LOUNGE, open_event_room: null }, channels: CHANNELS, viewer: admin, timeZone: 'UTC', initialNow: NOW.getTime(), ...o });

describe('S27 space settings', () => {
  it('1: Rooms: the six sub-tabs, rooms with status, slow mode values and lock switch', () => {
    const h = html(settings());
    const t = text(settings());
    for (const s of ['Rooms', 'Welcome', 'Rules', 'Staff', 'Notices', 'Stats']) expect(t).toContain(s);
    expect(h).toContain('aria-current="page"');
    expect(t).toContain('Drag to reorder. The board and #general are always there.');
    expect(t).toContain('Create room');
    expect(t).toContain('Create event room');
    expect(t).toContain(ROOM_THRESHOLD_LINE);
    expect(t).toContain('#new-fans and #quiz-talk open when #general averages 200 messages and 25 posters a day for 14 days.');
    for (const r of ['Posts', 'Board · public read · always first', '#general', 'Chat · members · 1,000 characters, 12 lines', 'Comeback week: 1 to 7 Dec', 'Planned', 'Mod room', 'Not for boards', 'Staff are exempt']) expect(t).toContain(r);
    for (const o of ['Off', '5 s', '10 s', '30 s', '1 min', '5 min', '15 min']) expect(h).toContain(`>${o}</option>`);
    expect(h).toContain('aria-label="Slow mode for #general"');
    expect(h).toContain('aria-label="Lock #general"');
    expect(h).toContain('role="switch"');
    expect(t).toContain('A lock makes the room read-only for members and notifies the owner.');
    expect(h).toContain('draggable="true"');
  });
  it('1: with numbers below the threshold, Create room is off and the 14-day averages show', () => {
    const h = html(settings({ roomThreshold: { messages: 46, posters: 9 } }));
    expect(h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')).toContain('Last 14 days: 46 messages, 9 posters a day on average.');
    expect(h).toMatch(/<button[^>]*disabled=""[^>]*>Create room<\/button>/);
    expect(html(settings({ roomThreshold: { messages: 300, posters: 30 } }))).not.toMatch(/<button[^>]*disabled=""[^>]*>Create room<\/button>/);
  });
  it('1: without numbers the line prints no figure', () => {
    const t = text(settings({ roomThreshold: null }));
    expect(t).toContain(ROOM_THRESHOLD_LINE);
    expect(t).not.toContain('Last 14 days');
    expect(t).not.toContain('Today:');
  });
  it('1: a space with no stats row in the window prints no figure and Create room stays disabled', () => {
    const t = settings({ roomThreshold: { messages: 0, posters: 0, counted: false } });
    expect(text(t)).not.toContain('Last 14 days');
    expect(html(t)).toMatch(/<button[^>]*disabled=""[^>]*>Create room<\/button>/);
    expect(thresholdToday({ messages: 0, posters: 0, counted: false })).toBe('');
    expect(belowThreshold({ messages: 0, posters: 0, counted: false })).toBe(true);
  });
  it('2: the event room editor', () => {
    const t = text(settings({ initialEditor: true }));
    for (const s of ['Title (80)', 'Kind', 'Comeback week', 'Episode night', 'Office hours', 'Quiz night', 'Other', 'Room name (32)', 'Starts', 'Ends (7 days at most)', 'Spoiler room (asks once on entry)', 'Read-only after the end, archived 7 days later.', 'Cancel', 'Create']) expect(t).toContain(s);
    expect(html(settings({ initialEditor: true }))).toContain('data-testid="event-editor"');
  });
  it('3: the limit is the text of the board, with the planned room named', () => {
    const e = eventLimit({ open_event_room: 4 }, CHANNELS);
    expect(e).toEqual({ reached: true, line: '"Comeback week: 1 to 7 Dec" is already planned. Archive it or wait until it closes.' });
    expect(eventLimit({ open_event_room: null }, CHANNELS).reached).toBe(false);
  });
  it('4: validation errors sit under the field', () => {
    const t = text(settings({ initialEditor: true, initialErrors: { ends: 'An event room lasts 7 days at most. Pick 7 Dec or earlier.', name: 'This room name is taken in this space.' } }));
    expect(t).toContain('An event room lasts 7 days at most. Pick 7 Dec or earlier.');
    expect(t).toContain('This room name is taken in this space.');
    expect(html(settings({ initialEditor: true, initialErrors: { name: 'x' } }))).toContain('role="alert"');
  });
  it('4: the form checks themselves', () => {
    const base = { title: 'Comeback week', kind: 'comeback' as const, name: 'Comeback week', starts: '2026-12-01T00:00Z', ends: '2026-12-07T23:00Z', spoiler: false };
    expect(validateEvent(base, [], 'UTC')).toEqual({});
    expect(validateEvent({ ...base, ends: '2026-12-09T00:00Z' }, [], 'UTC').ends).toBe('An event room lasts 7 days at most. Pick 8 Dec or earlier.');
    expect(validateEvent({ ...base, name: 'General' }, CHANNELS, 'UTC').name).toBe('This room name is taken in this space.');
    expect(validateEvent({ ...base, title: '' }, [], 'UTC').title).toBeDefined();
    expect(validateEvent({ ...base, ends: '2026-11-30T00:00Z' }, [], 'UTC').ends).toBe('The end must come after the start.');
    expect(slugify('Comeback Week!')).toBe('comeback-week');
  });
  it('5: Saved is a live status', () => {
    const h = html(settings({ initialSaved: true }));
    expect(h).toMatch(/role="status"[^>]*>Saved</);
    expect(html(settings())).not.toMatch(/>Saved</);
  });
  it('6: Welcome: the line with its count, the tagline, Save', () => {
    const t = text(settings({ initialTab: 'Welcome', space: { ...LOUNGE, welcome: 'Welcome to the K-pop Lounge. Every group is welcome. Say hi and tell us your bias group.', tagline: null } }));
    expect(t).toContain('Welcome line (280)');
    expect(t).toContain('88 / 280');
    expect(t).toContain('Tagline (120)');
    expect(t).toContain('Save');
  });
  it('7: Rules: three space rules, approved or waiting for the owner', () => {
    const t = text(settings({ initialTab: 'Rules', space: SPACE }));
    expect(t).toContain('Space rules');
    expect(t).toContain('Up to 3, on top of R1 to R10. A change waits for the owner.');
    expect(t).toContain('Approved');
    expect(t).toContain("Waiting for the owner's approval");
    expect(t).toContain('Empty');
    expect(html(settings({ initialTab: 'Rules', space: SPACE }))).toContain('placeholder="Add a third rule (optional)"');
    expect(ruleRows(SPACE).map((r) => r.status)).toEqual(['Approved', "Waiting for the owner's approval", 'Empty']);
  });
  it('8: Staff: probation, away marker, remove, and the appoint confirm', () => {
    const t = text(settings({ initialTab: 'Staff', initialStaff: STAFF }));
    expect(t).toContain('@mingi');
    expect(t).toContain('You');
    expect(t).toContain('Probation until 15 Dec');
    expect(t).toContain('Away here: no visit or action for 32 days');
    const h = html(settings({ initialTab: 'Staff', initialStaff: STAFF }));
    expect((h.match(/>Remove</g) ?? []).length).toBe(2);
    expect(t).toContain('Appoint from members');
    const c = text(settings({ initialTab: 'Staff', initialStaff: STAFF, initialAppoint: MEMBER }));
    expect(c).toContain('Appoint @hanbyul_skz as moderator?');
    expect(c).toContain('30-day probation. The owner is notified and can veto within 7 days.');
    expect(html(settings({ initialTab: 'Staff', initialStaff: STAFF, initialAppoint: MEMBER }))).toContain('role="alertdialog"');
  });
  it('9: Notices: join notices switch and the preview', () => {
    const t = text(settings({ initialTab: 'Notices' }));
    expect(t).toContain('Join notices');
    expect(t).toContain('One line a day in #general when fans join');
    expect(t).toContain('Preview: 3 fans joined today: @jae_newbie, @emi_frieren, @kai_lee');
    expect(t).toContain('Real joins only, never padded. At most one line per day.');
    expect(html(settings({ initialTab: 'Notices', space: { ...LOUNGE, settings: { join_notices: false, default_tab: 'chat' } } }))).toContain('aria-checked="false"');
  });
  it('10: Stats: the plan sentence under the floor', () => {
    const t = text(settings({ initialTab: 'Stats' }));
    expect(t).toContain('This week');
    expect(t).toContain('Numbers will show here when there is enough activity.');
  });
  it('a moderator reads the settings but cannot change them', () => {
    const h = html(settings({ viewer: { id: 'u-lucie', handle: 'lucie_stay', role: 'moderator' } }));
    expect(h).toContain('Space admins change these settings.');
    expect(h).toMatch(/<button[^>]*disabled=""[^>]*>Create event room<\/button>/);
  });
});

describe('staff-view helpers', () => {
  it('a renamed chat room shows its current name, not its slug', () => {
    const renamed = CHANNELS.map((c) => (c.id === 2 ? { ...c, name: 'bias talk' } : c));
    expect(roomRows(renamed, NOW, 'UTC').map((r) => r.name)).toContain('#bias talk');
    const h = html(settings({ channels: renamed }));
    expect(h).toContain('aria-label="Rename #bias talk"');
    expect(h).not.toContain('aria-label="Rename #general"');
  });
  it('slow labels follow the closed list', () => expect([0, 5, 10, 30, 60, 300, 900].map(slowLabel)).toEqual(['Off', '5 s', '10 s', '30 s', '1 min', '5 min', '15 min']));
  it('rooms: the board first, the mod room last, fixed rooms do not move', () => {
    const rows = roomRows(CHANNELS, NOW, 'UTC');
    expect(rows.map((r) => r.name)).toEqual(['Posts', '#general', 'Comeback week: 1 to 7 Dec', 'Mod room']);
    expect(rows.map((r) => r.movable)).toEqual([false, true, true, false]);
    expect(rows[2]!.sub).toBe('Event room · opens 1 Dec 00:00, read-only after 7 Dec');
    expect(roomRows(CHANNELS, NOW, 'UTC', 'kpopquiz.org')[3]!.sub).toBe('Staff of every kpopquiz.org space · hidden from members · logged');
    expect(rows[3]!.sub).toBe('Staff of every space · hidden from members · logged');
    expect(roomRows(CHANNELS, NOW, 'UTC', 'bunnyverse.org')[3]!.sub).toContain('every bunnyverse.org space');
    expect(roomRows(CHANNELS, NOW, 'UTC', siteLabel('anime'))[3]!.sub).toBe('Staff of every OtakuQuiz space · hidden from members · logged');
    expect(reorder(rows, 2, 1)).toEqual([4, 2]);
    expect(reorder(rows, 2, -1)).toBeNull();
    expect(reorder(rows, 1, 1)).toBeNull();
  });
  it('threshold', () => {
    expect(belowThreshold({ messages: 46, posters: 9 })).toBe(true);
    expect(belowThreshold({ messages: 200, posters: 25 })).toBe(false);
    expect(thresholdToday({ messages: 46, posters: 9 })).toBe('Last 14 days: 46 messages, 9 posters a day on average.');
  });
  it('staff rows: who can be removed and appointed', () => {
    const [mingi, dawoon, teo, lucie] = STAFF as [typeof STAFF[0], typeof STAFF[0], typeof STAFF[0], typeof STAFF[0]];
    expect([mingi, dawoon, teo, lucie].map((s) => canRemove(admin, s))).toEqual([false, false, true, true]);
    expect(canRemove({ id: 'o', role: 'owner' }, dawoon)).toBe(true);
    expect(canRemove({ id: 'u-lucie_stay', role: 'moderator' }, lucie)).toBe(false);
    expect([canAppoint('owner'), canAppoint('space_admin'), canAppoint('moderator'), canAppoint('probation')]).toEqual([true, true, false, false]);
    expect(staffNote(lucie, 'x', NOW, 'UTC')).toBe('Away here: no visit or action for 32 days');
    expect(staffNote(teo, 'x', NOW, 'UTC')).toBe('Probation until 15 Dec');
    expect(eligibleForStaff(MEMBER)).toBe(true);
    expect(eligibleForStaff({ ...MEMBER, tier: 'new' })).toBe(false);
  });
  it('member sanctions and dates', () => {
    expect(sanctionText({ kind: 'ban', ends_at: null, rule: 'R3' })).toBe('Ban permanent · R3');
    expect(sanctionText(MEMBER.sanctions[0]!, 'UTC')).toBe('Mute until 24 Nov · R5');
    expect(dayText('2026-12-15T00:00:00Z', 'UTC')).toBe('15 Dec');
  });
});

describe('Members tab', () => {
  it('lists tier, sanctions and private notes, with a note field', () => {
    const e = createElement(MembersTab, { space: SPACE, viewer: admin, initialMembers: [MEMBER], timeZone: 'UTC' });
    const t = text(e);
    for (const s of ['Members', '@hanbyul_skz', 'Trusted', 'Sanctions', 'Mute until 24 Nov · R5', 'Private notes', 'Asked for a rule explanation.', 'Add note']) expect(t).toContain(s);
    expect(html(e)).toContain('aria-label="Search members"');
    expect(html(e)).toContain('role="search"');
  });
  it('empty search', () => expect(text(createElement(MembersTab, { space: SPACE, viewer: admin, initialMembers: [] }))).toContain('No member matches.'));
});

describe('S28 audit log', () => {
  const view = (o: Partial<Parameters<typeof AuditLogView>[0]> = {}): ReactElement => createElement(AuditLogView, {
    status: 'ready', rows: AUDIT, role: 'owner', filters: DEFAULT_FILTERS, staff: staffOptions([{ id: 'u-lucie_stay', handle: 'lucie_stay' }]), hasMore: false, timeZone: 'UTC', onExport: () => {}, ...o,
  });
  it('1: owner view: filters, columns, rows, Export CSV on', () => {
    const t = text(view());
    for (const s of ['Log', 'Staff', 'All staff', '@lucie_stay', 'System', 'Action', 'All actions', 'Date', 'Last 30 days', 'Last 90 days', 'Last 24 months', 'Export CSV']) expect(t).toContain(s);
    for (const c of ['Time', 'Target', 'Rule', 'Reason shown to the fan', 'Automated', 'Duration', 'Linked']) expect(t).toContain(c);
    for (const a of ['hide', 'restore', 'warn', 'mute', 'ban', 'mark_spoiler', 'slow_mode', 'pin', 'escalate', 'appeal_decide', 'space_open']) expect(html(view())).toContain(`>${a}</option>`);
    expect(t).toContain('23 Nov 18:41');
    expect(t).toContain('@yuna_dive');
    expect(t).toContain('Report 5531');
    expect(t).toContain('24 h');
    expect(t).toContain('Hidden automatically after 3 reports, waiting for a moderator.');
    expect(html(view())).not.toMatch(/<button[^>]*disabled=""[^>]*>Export CSV<\/button>/);
    expect(html(view())).toContain('<th scope="col"');
  });
  it('2: moderator view: 30 days, Export CSV is off', () => {
    const e = view({ role: 'moderator' });
    expect(text(e)).toContain('You see the last 30 days of this space.');
    expect(text(e)).toContain('Space admins see all of it; the owner can export.');
    expect(html(e)).toMatch(/<button[^>]*disabled=""[^>]*>Export CSV<\/button>/);
  });
  it('3: probation view: own actions', () => {
    const t = text(view({ role: 'probation' }));
    expect(t).toContain('You see your own actions.');
    expect(t).toContain('The owner reads them every week during your 30 days of probation.');
  });
  it('4: empty, with Clear filters only when a filter is set', () => {
    const t = text(view({ rows: [], filters: { ...DEFAULT_FILTERS, action: 'ban' } }));
    expect(t).toContain('No actions match these filters.');
    expect(t).toContain('Try another staff member, action or date range.');
    expect(t).toContain('Clear filters');
    expect(text(view({ rows: [] }))).not.toContain('Clear filters');
  });
  it('5: loading', () => {
    const h = html(view({ status: 'loading', rows: [] }));
    expect(h).toContain('aria-busy="true"');
    expect(h).not.toContain('<table');
  });
  it('6: end of history', () => {
    const t = text(view({ ended: true }));
    expect(t).toContain('This is the start of the log.');
    expect(t).toContain('We keep 24 months of actions. Older rows were deleted by the retention purge.');
    expect(text(view({ ended: true, hasMore: true }))).not.toContain('This is the start of the log.');
    expect(text(view({ hasMore: true }))).toContain('Show older rows');
  });
  it('the forbidden state', () => {
    const h = html(view({ status: 'forbidden', rows: [] }));
    expect(h).toContain('data-testid="audit-forbidden"');
    expect(text(view({ status: 'forbidden', rows: [] }))).toContain('The log is not open to you.');
    expect(h).not.toContain('<select');
  });
});

describe('the inline staff menu', () => {
  it('a moderator sees hide, warn, mute, ban, pin and the GIF block', () => {
    const e = createElement(StaffMenu, { role: 'moderator', itemKind: 'message', gif: { p: 'fixture', id: 'g', w: 1, h: 1, alt: 'Mocking laugh' }, onChoose: () => {}, gifLine: '@pablo_atiny · GIF: Mocking laugh' });
    const t = text(e);
    for (const s of ['Staff', 'Hide', 'Warn', 'Mute', 'Ban', 'Pin', 'Spoiler', 'Block this GIF everywhere', '@pablo_atiny · GIF: Mocking laugh']) expect(t).toContain(s);
    expect(html(e)).toContain('role="menuitem"');
  });
  it('probation: Ban and Pin are off with their words, the GIF block is not offered', () => {
    const e = createElement(StaffMenu, { role: 'probation', itemKind: 'message', gif: { p: 'fixture', id: 'g', w: 1, h: 1 }, onChoose: () => {} });
    const h = html(e);
    expect(h).toMatch(/<button[^>]*disabled=""[^>]*>[\s\S]*?Ban/);
    expect(text(e)).toContain('Probation: ask a space admin');
    expect(text(e)).not.toContain('Block this GIF everywhere');
  });
});

describe('S28 audit log target links', () => {
  const POST = { ...AUDIT[0]!, id: 9, target_type: 'post' as const, target_id: '9', target_user: { id: 'u-yuna_dive', handle: 'yuna_dive' } };
  it('the container passes its basePath: members and posts stay inside the space', () => {
    const h = html(createElement(AuditLog, { space: SPACE, viewer: admin, basePath: '/community/k-pop-lounge/mod', initialRows: [AUDIT[1]!, POST], timeZone: 'UTC' }));
    expect(h).toContain('href="/community/k-pop-lounge/mod/members?q=yuna_dive"');
    expect(h).toContain('href="/community/k-pop-lounge/p/9"');
    expect(h).not.toContain('href="/members?q=');
    expect(h).not.toContain('href="/p/9"');
  });
});

describe('no dash, ellipsis or emoji', () => {
  it('scans the settings tabs, the log and the members tab', () => {
    const es: ReactElement[] = [
      ...(['Rooms', 'Welcome', 'Rules', 'Staff', 'Notices', 'Stats'] as const).map((tab) => settings({ initialTab: tab, initialStaff: STAFF, initialEditor: tab === 'Rooms' })),
      createElement(AuditLogView, { status: 'ready', rows: AUDIT, role: 'moderator', filters: DEFAULT_FILTERS, staff: [], hasMore: false, ended: true, timeZone: 'UTC' }),
      createElement(MembersTab, { space: SPACE, viewer: admin, initialMembers: [MEMBER] }),
    ];
    for (const e of es) expect(html(e)).not.toMatch(NO_DASH);
  });
});
