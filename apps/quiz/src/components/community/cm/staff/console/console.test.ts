// Render tests of the owner console (boards S29 to S32): one test per numbered state, exact board texts, aria roles, and no dash,
// ellipsis or emoji in any rendered text. Components render from seeded data (no fetch, no effect runs in static markup).
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import type { CmAdminSpace, CmApplicationView, CmFilterTermRow, CmLinkAllowRow, CmQueueItem, CmStaffRowView } from '@/lib/community/contract.types';
import type { StatsData } from './stats-tab';
import type { UnlockGateRow } from '@/lib/community/mod-client';

import { AddModerator } from './add-moderator';
import { AppealsTab } from './appeals-tab';
import { ConsoleShell } from './shell';
import { CreateSpaceWizard, WIZARD_START } from './create-wizard';
import { EscalationsTab } from './escalations-tab';
import { FiltersTab } from './filters-tab';
import { GifsTab } from './gifs-tab';
import { InviteBox } from './invite-box';
import { RolesTab } from './roles-tab';
import { SanctionsTab } from './sanctions-tab';
import { SpacesTab } from './spaces-tab';
import { StatsTab } from './stats-tab';
import { UnlockTab } from './unlock-tab';

process.env.TZ = 'UTC';
const NOW = Date.parse('2026-11-24T10:00:00Z');
const R = (e: React.ReactElement): string => renderToStaticMarkup(e);
const text = (html: string): string => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const clean = (html: string): void => {
  expect(html).not.toMatch(/[\u2013\u2014\u2026]/);
  expect(html).not.toMatch(/\p{Extended_Pictographic}/u);
};
const noop = (): void => {};

const sp = (o: Partial<CmAdminSpace>): CmAdminSpace => ({ id: 1, site_id: 'kpop', slug: 'bts', name: 'BTS', kind: 'fandom', status: 'open', access: 'open', members: 260, wap: 5, quiet_windows: 0, staff: 2, ...o });
const SPACES: CmAdminSpace[] = [
  sp({ id: 1, slug: 'lounge', name: 'K-pop Lounge', kind: 'lounge', members: 412, wap: 14, staff: 3 }),
  sp({ id: 2, slug: 'bts', name: 'BTS', quiet_windows: 2 }),
  sp({ id: 3, slug: 'stray-kids', name: 'Stray Kids', members: 1240, wap: 11 }),
  sp({ id: 4, slug: 'blackpink', name: 'BLACKPINK', status: 'planned', access: 'invite', members: 0, wap: 0, staff: 1 }),
  sp({ id: 5, site_id: 'anime', slug: 'lounge', name: 'Anime Lounge', kind: 'lounge', members: 86, wap: 4 }),
  sp({ id: 6, site_id: 'hub', slug: 'lounge', name: 'Bunnyverse Lounge', kind: 'lounge', status: 'planned', access: 'invite', members: 0, wap: 0, staff: 0 }),
];

describe('S29 spaces', () => {
  it('state 1: the table of three sites with actions that follow the status', () => {
    const html = R(h(SpacesTab, { initial: { spaces: SPACES, pending: [], hubReady: false }, nowMs: NOW }));
    clean(html);
    const t = text(html);
    expect(t).toContain('Create, open, rest, reopen and close spaces on the three sites. Only you can. Every change goes to the audit log.');
    for (const c of ['Site', 'Space', 'Status', 'Access', 'Members', 'WAP', 'Quiet', 'Staff', 'Actions']) expect(html).toContain(`>${c}</th>`);
    expect(t).toContain('kpopquiz.org');
    expect(t).toContain('OtakuQuiz');
    expect(t).toContain('bunnyverse.org');
    expect(t).toContain('1,240');
    expect(t).toContain('Never rests');
    expect(t).toContain('Quiet twice');
    expect(html).toContain('aria-label="Rest BTS space"');
    // CM-9 (LC03-open-gate): the owner opens every space by hand, so Open is no longer disabled by the moderator count (this line asserted the old disabled state).
    expect(html).toContain('aria-label="Open BLACKPINK space"');
    expect(html).not.toMatch(/aria-label="Open BLACKPINK space: Needs/);
    expect(t).toContain('Unlock rule not met');
    expect(html).toContain('>Create space</button>');
    expect(html).toContain('<caption class="sr-only">Spaces on every site</caption>');
  });
  it('rest proposal strip after two quiet windows', () => {
    const html = R(h(SpacesTab, { initial: { spaces: SPACES, pending: [] }, nowMs: NOW }));
    expect(text(html)).toContain('Rest this space? BTS space was quiet twice in a row. Rest?');
  });
  it('pending space rules wait for approval', () => {
    const html = R(h(SpacesTab, { initial: { spaces: SPACES, pending: [{ space: SPACES[1]!, lines: ['Be kind to every ARMY'] }] } }));
    expect(text(html)).toContain('Rules waiting for BTS space');
    expect(html).toContain('Be kind to every ARMY');
    expect(html).toContain('>Approve</button>');
  });
  it('state 2: wizard step 1 picks a group, plays never typed', () => {
    const groups = [{ target: 'blackpink', group_id: 7, name: 'BLACKPINK', status: 'none' as const }, { target: 'bts', group_id: 1, name: 'BTS', status: 'open' as const }];
    const html = R(h(SpacesTab, { initial: { spaces: SPACES, pending: [] }, wizard: { groups, init: { step: 1 } } }));
    clean(html);
    const t = text(html);
    expect(t).toContain('Create space');
    expect(t).toContain('Step 1 of 5 · Pick');
    expect(t).toContain('Already has a space');
    expect(t).toContain("Plays of the last 90 days come from the site's plays query, never a typed number.");
    expect(html).toMatch(/<input[^>]*disabled=""[^>]*name="group"/);
    expect(t).toContain('Cancel');
    expect(html).toMatch(/Next<\/button>/);
  });
  it('state 3: step 2 names, the slug pattern error is shown', () => {
    const html = R(h(CreateSpaceWizard, { init: { step: 2, name: 'Lounge', slug: 'Bad Slug' }, onClose: noop, onChanged: noop }));
    const t = text(html);
    expect(t).toContain('Step 2 of 5 · Names');
    expect(t).toContain('Name (60)');
    expect(t).toContain('Fandom label (40)');
    expect(t).toContain('The full label fans read, for example STAY space.');
    expect(t).toContain('Use 2 to 60 letters, digits or hyphens.');
    expect(html).toContain('aria-invalid="true"');
  });
  it('state 3: a reserved slug comes back from the server as an error code', () => {
    const html = R(h(CreateSpaceWizard, { init: { step: 2, name: 'Lounge', slug: 'lounge' }, slugError: 'That address is reserved.', onClose: noop, onChanged: noop }));
    expect(text(html)).toContain('That address is reserved.');
  });
  it('state 4: step 3 rooms, board and #general preset', () => {
    const t = text(R(h(CreateSpaceWizard, { init: { step: 3 }, onClose: noop, onChanged: noop })));
    expect(t).toContain('Step 3 of 5 · Rooms');
    expect(t).toContain('Board, public read, preset');
    expect(t).toContain('Live chat, members only, preset');
    expect(t).toContain('Flairs: Discussion, Blog, Analysis, Question, Quiz talk, Comeback, Fan project, Meta. #comebacks and #quiz-talk open later by threshold; the space admin can add 1 event room.');
  });
  it('state 5: step 4 staff from accepted applications only', () => {
    const apps = [{ id: 1, user_id: 'u1', site_id: 'kpop', target: 'blackpink', status: 'accepted', applicant: { id: 'u1', handle: 'noor_once', name: 'Noor', avatar: null, flair: null }, account_age_days: 400 }] as unknown as CmApplicationView[];
    const t = text(R(h(CreateSpaceWizard, { init: { step: 4 }, applicants: apps, onClose: noop, onChanged: noop })));
    expect(t).toContain('Step 4 of 5 · Staff');
    expect(t).toContain('2 moderators needed besides you. Only accepted applicants are listed.');
    expect(t).toContain('@noor_once');
  });
  it('state 6: step 5 checklist incomplete, Open disabled with the reasons', () => {
    const html = R(h(CreateSpaceWizard, { init: { step: 5, staff: ['u1'], welcome: '' }, onClose: noop, onChanged: noop }));
    const t = text(html);
    expect(t).toContain('Step 5 of 5 · Check');
    expect(t).toContain('Open needs: 2 moderators (1 of 2), a welcome line.');
    expect(t).toContain('2 moderators besides the owner');
    expect(t).toContain('Rules R1 to R10 and space rules');
    expect(t).toContain('10 + 0');
    expect(t).toContain('Welcome line');
    expect(html).toMatch(/aria-disabled="true"[^>]*>Open<\/button>|>Open<\/button>/);
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Open<\/button>/);
    expect(html).toContain('>Create as planned</button>');
    expect(html).toContain('>Back</button>');
  });
  it('state 6: Open is enabled once the checklist is green', () => {
    const html = R(h(CreateSpaceWizard, { init: { step: 5, staff: ['u1', 'u2'], welcome: 'Welcome home' }, onClose: noop, onChanged: noop }));
    expect(html).not.toMatch(/<button[^>]*disabled=""[^>]*>Open<\/button>/);
  });
  it('state 7: success', () => {
    const html = R(h(CreateSpaceWizard, { init: { result: { kind: 'ok', spaceId: 4, name: 'BLACKPINK', opened: false, access: 'open', notes: [] } }, onClose: noop, onChanged: noop }));
    const t = text(html);
    expect(t).toContain('BLACKPINK space created as planned.');
    expect(t).toContain('It shows on the request board as Planned. Open it from this table when the checklist is green.');
    expect(html).toContain('role="status"');
  });
  it('state 7: success with an invite space shows the invite box once', () => {
    const t = text(R(h(CreateSpaceWizard, { init: { result: { kind: 'ok', spaceId: 4, name: 'BLACKPINK', opened: false, access: 'invite', notes: [] } }, onClose: noop, onChanged: noop })));
    expect(t).toContain('Invite code');
    expect(t).toContain('The code is shown once.');
  });
  it('state 8: error, group already has a space', () => {
    const html = R(h(CreateSpaceWizard, { init: { result: { kind: 'err', code: 'group_taken', text: 'We could not create the space. That group already has one.' } }, onClose: noop, onChanged: noop }));
    const t = text(html);
    expect(t).toContain('We could not create the space. That group already has one.');
    expect(t).toContain('Nothing was saved. Pick another group, or open the existing space.');
    expect(html).toContain('role="alert"');
  });
  it('state 9: confirm rest', () => {
    const html = R(h(SpacesTab, { initial: { spaces: SPACES, pending: [] }, ask: { kind: 'rest', id: 2 } }));
    clean(html);
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(text(html)).toContain('Rest BTS space? Chat closes, the board turns read-only, members and staff keep their place. Nothing is deleted. Reopen goal: 18 votes.');
    expect(html).toContain('>Cancel</button>');
    expect(html).toContain('>Rest</button>');
  });
  it('invite code shown once with a Copy button', () => {
    const html = R(h(InviteBox, { spaceId: 4, spaceName: 'BLACKPINK space', initialCode: 'abc123XYZ' }));
    expect(html).toContain('abc123XYZ');
    expect(text(html)).toContain('Copy this code now. It is shown once and cannot be read again.');
    expect(html).toContain('>Copy</button>');
  });
});

const A = (id: number, handle: string, target: string, status: CmApplicationView['status'], site: 'kpop' | 'anime' = 'kpop', created = '2026-11-23T08:00:00Z'): CmApplicationView =>
  ({ id, user_id: `u${id}`, site_id: site, target, answers: { why_help: 'I like calm rooms.' }, adult_confirmed: true, code_accepted_at: created, status, reviewed_by: null, reviewed_at: null, note: null, created_at: created, applicant: { id: `u${id}`, handle, name: handle, avatar: null, flair: null }, account_age_days: 430 }) as CmApplicationView;
const S = (handle: string, role: CmStaffRowView['role'], space: number | null, o: Partial<CmStaffRowView> = {}): CmStaffRowView =>
  ({ user: { id: handle, handle, name: handle, avatar: null, flair: 'Mod' }, role, space_id: space, probation_until: null, actions_30d: 40, reversal_rate: null, appeals_decided: 0, last_staff_action_at: null, away: false, ...o });
const STAFF = [
  S('dawoon', 'space_admin', 1, { actions_30d: 63, reversal_rate: 1 / 9, appeals_decided: 9, appeals_against: 9, appeals_reversed: 1 }),
  S('lucie_stay', 'moderator', 3, { actions_30d: 52, reversal_rate: 0, appeals_decided: 5, appeals_against: 5, appeals_reversed: 0 }),
  S('teo_army', 'probation', 2, { actions_30d: 12, probation_until: '2026-11-28T00:00:00Z', appeals_decided: 2, reversal_rate: 0, appeals_against: 2, appeals_reversed: 0 }),
  S('kenji_op', 'moderator', 5, { actions_30d: 18, appeals_decided: 1, away: true }),
];

describe('S30 roles', () => {
  const data = { staff: STAFF, applications: [A(1, 'hanbyul_skz', 'stray-kids', 'submitted'), A(2, 'sol_moa', 'lounge', 'interview'), A(3, 'emi_frieren', 'lounge', 'submitted', 'anime')], spaces: SPACES };
  it('state 1: applications and staff', () => {
    const html = R(h(RolesTab, { initial: data, nowMs: NOW }));
    clean(html);
    const t = text(html);
    expect(t).toContain('Applications');
    expect(t).toContain('@hanbyul_skz');
    expect(t).toContain('Eligible for staff: yes');
    expect(t).toContain('Your notes (private, 500)');
    for (const b of ['Invite to interview', 'Accept and appoint', 'Decline']) expect(html).toContain(`>${b}</button>`);
    for (const c of ['Staff', 'Role', 'Spaces', 'Probation end', 'Actions 30 d', 'Reversal rate']) expect(html).toContain(`>${c}</th>`);
    expect(t).toContain('Moderator, probation');
    expect(t).toContain('1 of 9 reversed (11%)');
    expect(t).toContain('Shown from 5 appeals (2 so far)');
    expect(t).toContain('Away');
    expect(t).toContain('Make space admin');
    expect(t).toContain('Global admins');
    expect(t).toContain('None yet. A global admin is a trusted volunteer who acts in every space of every site.');
    expect(t).toContain('Appoint a global admin');
    expect(t).not.toMatch(/age band/i.test(t) ? /^$/ : /\bband\b\s*:/);
  });
  it('coaching shows next to a rate above 20%', () => {
    const t = text(R(h(RolesTab, { initial: { ...data, staff: [S('x_mod', 'moderator', 3, { reversal_rate: 3 / 10, appeals_decided: 10, appeals_against: 10, appeals_reversed: 3 })] }, nowMs: NOW })));
    expect(t).toContain('3 of 10 reversed (30%)');
    expect(t).toContain('Coaching');
  });
  it('state 2: none pending', () => {
    const t = text(R(h(RolesTab, { initial: { ...data, applications: [] }, nowMs: NOW })));
    expect(t).toContain('None pending');
    expect(t).toContain('No applications waiting. New ones arrive from /community/apply and from "I would help moderate".');
  });
  it('state 3: probation review due', () => {
    const t = text(R(h(RolesTab, { initial: data, nowMs: NOW })));
    expect(t).toContain('Probation review due: @teo_army, day 30 on 28 Nov.');
    expect(t).toContain('12 actions in 30 days, 2 appeals decided');
    expect(t).toContain('Review');
  });
  it('one probation banner per staff member, even in several spaces (fidelity review S30)', () => {
    const rows = [
      S('teo_army', 'probation', 2, { actions_30d: 12, probation_until: '2026-11-28T00:00:00Z', appeals_decided: 2, reversal_rate: 0, appeals_against: 2, appeals_reversed: 0 }),
      S('teo_army', 'probation', 3, { actions_30d: 12, probation_until: '2026-11-27T00:00:00Z', appeals_decided: 2, reversal_rate: 0, appeals_against: 2, appeals_reversed: 0 }),
      S('teo_army', 'probation', 4, { actions_30d: 12, probation_until: '2026-11-29T00:00:00Z', appeals_decided: 2, reversal_rate: 0, appeals_against: 2, appeals_reversed: 0 }),
    ];
    const t = text(R(h(RolesTab, { initial: { ...data, staff: rows }, nowMs: NOW })));
    expect(t.split('Probation review due:').length - 1).toBe(1);
    expect(t).toContain('Probation review due: @teo_army, day 30 on 27 Nov. In 3 spaces.');
    // cm_staff_list counts per user, so the three rows carry the same numbers and the panel shows them once (not 36 and 6).
    expect(t).toContain('12 actions in 30 days, 2 appeals decided');
  });
  it('state 3 reads like the board: the banner line, the panel line, End, and the extend note', () => {
    const t = text(R(h(RolesTab, { initial: data, nowMs: NOW })));
    expect(t).toContain('Probation review due: @teo_army, day 30 on 28 Nov. Confirm, extend 30 days once, or end.');
    expect(t).toContain('12 actions in 30 days, 2 appeals decided, 0 reversed.');
    expect(t).toContain('Extend is possible once.');
    expect(R(h(RolesTab, { initial: data, nowMs: NOW }))).toMatch(/<button[^>]*>End<\/button>/);
  });
  it('the counts of a fan on probation in two spaces are read once, not added (cm_staff_list counts per user)', () => {
    const per = { actions_30d: 12, appeals_decided: 4, reversal_rate: 0.5, appeals_against: 4, appeals_reversed: 2 };
    const rows = [
      S('teo_army', 'probation', 2, { ...per, probation_until: '2026-11-27T00:00:00Z' }),
      S('teo_army', 'probation', 3, { ...per, probation_until: '2026-11-28T00:00:00Z' }),
    ];
    const t = text(R(h(RolesTab, { initial: { ...data, staff: rows }, nowMs: NOW })));
    expect(t).toContain('12 actions in 30 days, 4 appeals decided, 2 reversed.');
  });
  it('R-D-31: the panel prints the appeals decided against the fan and the reversed ones from the row, not from the rate', () => {
    // a moderator on probation judges no appeal (appeals_decided 0); 3 appeals against their decisions were decided, 1 reversed. The old formula printed "0 appeals decided, 0 reversed".
    const rows = [S('teo_army', 'probation', 2, { actions_30d: 12, probation_until: '2026-11-28T00:00:00Z', appeals_decided: 0, reversal_rate: 1 / 3, appeals_against: 3, appeals_reversed: 1 })];
    const t = text(R(h(RolesTab, { initial: { ...data, staff: rows }, nowMs: NOW })));
    expect(t).toContain('12 actions in 30 days, 3 appeals decided, 1 reversed.');
    expect(t).toContain('Shown from 5 appeals (3 so far)');
  });
  it('R-D-31: the Roles table prints "N of M reversed" from the two counts, apart from the appeals the fan judged', () => {
    // judged 2 appeals, 9 decided against their own decisions, 1 reversed: the old formula printed "Shown from 5 appeals (2 so far)"
    const t = text(R(h(RolesTab, { initial: { ...data, staff: [S('dawoon', 'space_admin', 1, { actions_30d: 63, appeals_decided: 2, reversal_rate: 1 / 9, appeals_against: 9, appeals_reversed: 1 })] }, nowMs: NOW })));
    expect(t).toContain('1 of 9 reversed (11%)');
    expect(t).not.toContain('Shown from 5 appeals (2 so far)');
    // 2 of 8 reversed (25%) is shown with Coaching and no Make space admin, even with no appeal judged
    const mHtml = R(h(RolesTab, { initial: { ...data, staff: [S('x_mod', 'moderator', 3, { actions_30d: 60, appeals_decided: 0, reversal_rate: 0.25, appeals_against: 8, appeals_reversed: 2 })] }, nowMs: NOW }));
    const m = text(mHtml);
    expect(m).toContain('2 of 8 reversed (25%)');
    expect(m).toContain('Coaching');
    expect(mHtml).not.toContain('>Make space admin</button>');
    // the same moderator under the floor (4 decided against them) keeps the button
    expect(R(h(RolesTab, { initial: { ...data, staff: [S('x_mod', 'moderator', 3, { actions_30d: 60, appeals_decided: 9, reversal_rate: 0.25, appeals_against: 4, appeals_reversed: 1 })] }, nowMs: NOW }))).toContain('>Make space admin</button>');
  });
  it('state 4: decline with a message', () => {
    const html = R(h(RolesTab, { initial: data, ask: { kind: 'decline', application: 3 }, nowMs: NOW }));
    expect(text(html)).toContain('Decline @emi_frieren?');
    expect(text(html)).toContain('Message to the applicant');
    expect(html).toContain('role="dialog"');
  });
  it('state 5: accept and appoint, confirm', () => {
    const t = text(R(h(RolesTab, { initial: data, ask: { kind: 'accept', application: 1 }, nowMs: NOW })));
    expect(t).toContain('Appoint @hanbyul_skz as moderator of Stray Kids space?');
    expect(t).toContain('30 days of probation start now. Training and two-step sign-in come first. They get: "You are now a moderator of Stray Kids space (30-day probation)."');
  });
  it('revoke confirm', () => {
    const t = text(R(h(RolesTab, { initial: data, ask: { kind: 'revoke', user: 'lucie_stay', space: 3 }, nowMs: NOW })));
    expect(t).toContain('Revoke @lucie_stay in Stray Kids space?');
  });
});

const UG = (target: string, name: string, v: number, a: number, plays: number, mods: number, open: number, wap: number): UnlockGateRow => {
  const cap = 2 + Math.floor(wap / 25);
  return { target, name, ready: false, gates: [
    { id: 'D', label: 'Demand', text: `Votes: ${v} of 30, ${a} of 10 active in 14 days`, value: v, needed: 30, ok: v >= 30 && a >= 10 },
    { id: 'T', label: 'Traffic', text: `Plays in 90 days: ${plays} of 1000`, value: plays, needed: 1000, ok: plays >= 1000 },
    { id: 'S', label: 'Supply', text: `Moderators: ${mods} of 2`, value: mods, needed: 2, ok: mods >= 2 },
    { id: 'C', label: 'Capacity', text: `Open spaces: ${open}, room for ${cap}`, value: open, needed: cap, ok: open < cap },
  ] };
};
const facts = (open: number, wap: number) => ({ site_id: 'kpop' as const, open_fandom_spaces: open, wap_mean_2w: wap, wap_last_week: wap, lounge_wap: [{ space_id: 1, wap_w1: 14, wap_w2: 12 }] });
const planned = (id: number, slug: string, name: string): CmAdminSpace => sp({ id, slug, name, status: 'planned', access: 'invite', members: 0, wap: 0, staff: 2 });
const unlockData = (wap: number, rows: UnlockGateRow[], extra: CmAdminSpace[] = []) => ({
  sites: [{ site: 'kpop' as const, facts: facts(2, wap), spaces: [SPACES[1]!, SPACES[2]!, planned(10, 'twice', 'TWICE'), ...extra], gates: rows }],
  hub: { kpop: facts(2, wap), anime: null, votes: 21, mods: 0, target: 'bunnyverse', name: 'Bunnyverse Lounge' },
});

describe('S31 unlock queue', () => {
  const rows = [UG('twice', 'TWICE', 31, 12, 4920, 2, 2, 27), UG('blackpink', 'BLACKPINK', 21, 9, 6680, 1, 2, 27)];
  it('state 1: one ready, one rest proposal, real numbers on every gate', () => {
    const html = R(h(UnlockTab, { initial: unlockData(27, rows), playsKnown: true, nowMs: NOW }));
    clean(html);
    const t = text(html);
    expect(t).toContain('Unlock queue');
    expect(t).toContain('A fandom space is Ready when all four gates are green. You click Open. Review it every week, together with the rest proposals.');
    expect(t).toContain('1 space ready to open · 1 rest proposal');
    expect(t).toContain('Votes: 31 of 30');
    expect(t).toContain('Active 14 d: 12 of 10');
    expect(t).toContain('Plays: 4,920');
    expect(t).toContain('of 1,000 in 90 days');
    expect(t).toContain('Mods: 2 of 2');
    expect(t).toContain('Room: 2 of 3');
    expect(t).toContain('Open fandom spaces 2 of 3 (WAP 27: next slot at 50)');
    expect(t).toContain('Votes: 21 of 30');
    expect(t).toContain('2 gates to go');
    expect(html).toContain('aria-label="Demand met: Votes: 31 of 30, Active 14 d: 12 of 10"');
    expect(html).toContain('aria-label="Supply not yet: Mods: 1 of 2, trained, two-step"');
    expect(html).toContain('>Open</button>');
    expect(t).toContain('Rest proposals');
    expect(t).toContain('Two quiet 28-day windows in a row. Lounges never rest.');
    expect(t).toContain('BTS space was quiet twice in a row. Rest?');
    expect(t).toContain('Quiet means under 40 messages, posts and comments, or under 6 distinct posters.');
    expect(t).toContain('This space is resting. Talk about BTS in the K-pop Lounge.');
    expect(html).toContain('>Dismiss</button>');
    expect(t).toContain('Demand 30 voters in 60 days, 10 of them active in 14 days');
    expect(t).toContain('Bunnyverse Lounge');
    expect(t).toContain('Votes: 21 of 50');
    expect(t).toContain('WAP 14 and 0');
  });
  it('plays not connected: no row is Ready, the Traffic gate says so', () => {
    const html = R(h(UnlockTab, { initial: unlockData(27, rows), playsKnown: false, nowMs: NOW }));
    const t = text(html);
    expect(t).toContain('Plays: not connected yet');
    expect(t).toContain('Nothing is ready to open');
    expect(html).not.toContain('>Open</button>');
    expect(t).toContain('Plays are not connected');
  });
  it('state 2: nothing ready', () => {
    const t = text(R(h(UnlockTab, { initial: unlockData(27, [rows[1]!]), playsKnown: true, nowMs: NOW })));
    expect(t).toContain('Nothing is ready to open this week.');
    expect(t).toContain('Every request stays in its site list with its gates. The closest one is BLACKPINK: 2 gates to go (Demand, Supply).');
    expect(t).toContain('Nothing ready');
  });
  it('state 3: capacity full, no Open button', () => {
    const html = R(h(UnlockTab, { initial: unlockData(18, [UG('twice', 'TWICE', 31, 12, 4920, 2, 2, 18)]), playsKnown: true, nowMs: NOW }));
    const t = text(html);
    expect(t).toContain('Open fandom spaces 2 of 2 (WAP 18: next slot at 25)');
    expect(t).toContain('No room: 2 of 2');
    expect(t).toContain('Waiting for room. A slot opens at WAP 25, or when a fandom space rests.');
    expect(html).not.toContain('>Open</button>');
  });
  it('state 4: open confirm runs the checklist and names the fans who asked', () => {
    const html = R(h(UnlockTab, { initial: unlockData(27, rows), playsKnown: true, ask: { kind: 'open', site: 'kpop', target: 'twice' }, nowMs: NOW }));
    const t = text(html);
    expect(t).toContain('Open TWICE space? All four gates are green. Opening runs the space checklist first:');
    expect(t).toContain('2 moderators ready, two-step sign-in on');
    expect(t).toContain('Rules and welcome line set');
    expect(t).toContain('Posts board and #general preset');
    expect(t).toContain('The 31 fans who asked get: "TWICE space is open. You asked for it."');
    expect(html).toContain('>Open TWICE space</button>');
  });
  it('state 5: rest confirm', () => {
    const t = text(R(h(UnlockTab, { initial: unlockData(27, rows), playsKnown: true, ask: { kind: 'rest', spaceId: 2 }, nowMs: NOW })));
    expect(t).toContain('Rest BTS space? This space is resting. Talk about BTS in the K-pop Lounge.');
    expect(t).toContain('Chat closes and the board turns read-only.');
    expect(t).toContain('Members keep their membership. Staff keep their role, inactive.');
    expect(t).toContain('The request board shows a reopen goal of 18 votes (60% of 30).');
    expect(t).toContain('Nothing is deleted.');
  });
  it('a Ready row without a planned space links to the wizard', () => {
    const d = unlockData(27, [UG('ateez', 'ATEEZ', 31, 12, 4920, 2, 2, 27)], []);
    const html = R(h(UnlockTab, { initial: d, playsKnown: true, nowMs: NOW }));
    expect(html).toContain('/admin/community?new=ATEEZ');
  });
});

const item = (key: string, priority: 0 | 1 | 2 | 3, title: string, created: string, due: string, o: Partial<CmQueueItem> = {}): CmQueueItem => ({
  key, source: 'escalations', priority, created_at: created, sla_due_at: due, space_id: 3, channel_id: null, target: { type: 'message', id: '1' }, title, reasons: [], report_ids: [1], report_count: 1, appeal_id: null, hidden: true, assigned_to: null, author: { id: 'u9', handle: 'jae_newbie' }, excerpt: 'Message hidden by @lucie_stay at 18:53.', ...o,
});

describe('S32 escalations, appeals, filters, stats', () => {
  const esc = [
    item('e3', 1, 'Reports against a staff member', '2026-11-24T08:00:00Z', '2026-11-24T20:00:00Z', { reasons: ['insult'] }),
    item('e1', 0, 'Held sasaeng', '2026-11-24T09:42:00Z', '2026-11-24T10:42:00Z', { reasons: ['sasaeng'] }),
    item('e2', 0, 'Age concern', '2026-11-24T09:55:00Z', '2026-11-24T10:55:00Z', { reasons: ['minor_risk'] }),
  ];
  it('state 2 of the board: escalations, P0 first then age', () => {
    const html = R(h(EscalationsTab, { initial: { items: esc, spaces: SPACES }, nowMs: NOW }));
    clean(html);
    const t = text(html);
    // CM-1b MOD1: no daily summary exists; P0 items and escalations each raise their own alert mail.
    expect(t).toContain('P0 items and escalations reach you by email within minutes');
    expect(t).not.toContain('daily summary');
    expect(t.indexOf('Held sasaeng')).toBeLessThan(t.indexOf('Age concern'));
    expect(t.indexOf('Age concern')).toBeLessThan(t.indexOf('Reports against a staff member'));
    expect(t).toContain('P0 · 42 min left');
    expect(t).toContain('18 min ago');
    expect(t).toContain('Stray Kids space');
    expect(html).toContain('>Open</button>');
    expect(html).toContain('>Resolve</button>');
  });
  it('state 7: empty escalations', () => {
    expect(text(R(h(EscalationsTab, { initial: { items: [], spaces: [] }, nowMs: NOW })))).toContain('No escalations. P0 items and escalations reach you by email within minutes.');
  });
  it('state 9: resolve sheet with the three outcomes for a P0', () => {
    const html = R(h(EscalationsTab, { initial: { items: esc, spaces: SPACES }, resolve: 'e1', nowMs: NOW }));
    const t = text(html);
    expect(t).toContain('Resolve: Held sasaeng');
    expect(t).toContain('Note for the log (500)');
    expect(t).toContain('Action taken, nothing more to do');
    expect(t).toContain('No action needed');
    expect(t).toContain('Reported to the authorities (PHAROS), legal hold on');
    expect(html).toContain('role="dialog"');
    expect(html).toContain('<fieldset');
  });
  it('state 9: a P1 without a threat does not offer the authorities report', () => {
    expect(text(R(h(EscalationsTab, { initial: { items: esc, spaces: SPACES }, resolve: 'e3', nowMs: NOW })))).not.toContain('PHAROS');
  });
  const ap = [item('a1', 3, 'Hide and warn · R5 fan wars', '2026-11-15T10:00:00Z', '2026-11-22T10:00:00Z', { source: 'appeals', appeal_id: 5, author: { id: 'u8', handle: 'pablo_atiny' }, space_id: 1 })];
  it('state 3: appeals older than 7 days with the reversal rate card', () => {
    const staff = [S('dawoon', 'space_admin', 1, { appeals_decided: 6, reversal_rate: 1 / 6, appeals_against: 6, appeals_reversed: 1 })];
    const html = R(h(AppealsTab, { initial: { items: ap, spaces: SPACES, staff }, nowMs: NOW }));
    clean(html);
    const t = text(html);
    expect(t).toContain('Appeals older than 7 days');
    expect(t).toContain('Decided by someone who did not act');
    expect(t).toContain('@pablo_atiny');
    expect(t).toContain('9 days');
    expect(t).toContain('K-pop Lounge');
    expect(t).toContain('Reversal rate, November: 1 of 6 decided (17%)');
    expect(t).toContain('Reviewed monthly. A moderator above 20% gets coaching. Per moderator it shows from 5 decided appeals.');
    expect(html).toContain('>Decide</button>');
  });
  it('state 3: decide opens a note form, empty state when none', () => {
    const html = R(h(AppealsTab, { initial: { items: ap, spaces: SPACES, staff: [] }, decide: 'a1', nowMs: NOW }));
    expect(text(html)).toContain('Decide the appeal of @pablo_atiny');
    expect(html).toContain('role="dialog"');
    expect(text(R(h(AppealsTab, { initial: { items: [], spaces: [], staff: [] }, nowMs: NOW })))).toContain('No appeal is older than 7 days.');
  });

  const T = (term: string, o: Partial<CmFilterTermRow> = {}): CmFilterTermRow => ({ id: 1, term, lang: 'en', category: 'private_life', action: 'hold', near_name: true, note: null, created_by: null, created_at: '2026-11-01T00:00:00Z', ...o });
  const L = (domain: string, site: 'kpop' | null, note: string | null): CmLinkAllowRow => ({ id: 1, domain, site_id: site, note, added_by: null, added_at: '2026-11-01T00:00:00Z' });
  const fdata = { terms: [T('dating'), T('rumour', { note: 'Also matches rumor' }), T('smut', { category: 'sexual_idol', action: 'block' }), T('badword', { category: 'abuse', action: 'block', near_name: false })], links: [L('youtube.com', null, 'Base list'), L('namu.wiki', 'kpop', 'Korean wiki')], spaces: SPACES.slice(0, 3) };
  it('state 1: filters with the category counts, rule, action and queue chips', () => {
    const html = R(h(FiltersTab, { initial: fdata }));
    clean(html);
    const t = text(html);
    expect(t).toContain('Filters');
    for (const c of ['Abuse', 'Sexual about idols', 'Private life', 'Sasaeng', 'Contact details', 'Self-harm care', 'Lyrics', 'Spam']) expect(t).toContain(c);
    expect(t).toContain('Rule R2');
    expect(t).toContain('Action: hold');
    expect(t).toContain('Queue: P2');
    expect(t).toContain('Fires only within 8 tokens of a member, character or group name of the space.');
    expect(t).toContain('Showing 2 of 2 terms');
    expect(t).toContain('Also matches rumor');
    expect(t).toContain('Only near a name: on');
    expect(html).toContain('role="switch"');
    expect(html).toContain('>Add term</button>');
    expect(html).toContain('aria-label="Remove dating"');
    expect(html).toContain('aria-current="true"');
  });
  it('state 1: abuse terms are hidden until Show terms', () => {
    const hidden = R(h(FiltersTab, { initial: fdata, cat: 'abuse' }));
    expect(text(hidden)).toContain('Hidden term');
    expect(hidden).not.toContain('>badword<');
    expect(hidden).toContain('>Show terms</button>');
    const shown = R(h(FiltersTab, { initial: fdata, cat: 'abuse', reveal: true }));
    expect(shown).toContain('badword');
    expect(shown).toContain('>Hide terms</button>');
  });
  it('state 5: test a sentence, result text from the engine', () => {
    const html = R(h(FiltersTab, { initial: fdata, tested: { sentence: 'Is STAY dating someone?', space: 3, result: { verdict: 'hold', category: 'private_life', rule: 'R2', priority: 'P2', reason: 'private_life term within 8 tokens of a name', message: 'Waiting for a moderator. Only you can see this message.', care: false, hits: [] } } }));
    const t = text(html);
    expect(t).toContain('Test a sentence');
    expect(t).toContain('The same engine as the write route: normalise, contact, links, terms, proximity. Nothing is saved.');
    expect(t).toContain('Names from');
    expect(t).toContain('K-pop Lounge (every group of the site)');
    expect(t).toContain('[member] stands for any stage name of the chosen space. Real names work the same way.');
    expect(t).toContain('Result for "Is STAY dating someone?"');
    expect(t).toContain('hold · private_life · near a member name');
    expect(t).toContain('Rule R2, queue P2.');
    expect(t).toContain('The author sees: "Waiting for a moderator. Only you can see this message."');
    expect(html).toContain('aria-live="polite"');
    expect(t).toContain('add me on insta');
  });
  it('state 5: a pass says nothing matched', () => {
    const t = text(R(h(FiltersTab, { initial: fdata, tested: { sentence: 'The MANIAC stage was incredible.', space: 3, result: { verdict: 'pass', category: null, rule: null, priority: null, reason: null, message: null, care: false, hits: [] } } })));
    expect(t).toContain('pass · no category');
    expect(t).toContain('Nothing matched. Published.');
  });
  it('state 6: saving, then saved', () => {
    expect(text(R(h(FiltersTab, { initial: { ...fdata, terms: [...fdata.terms, T('scandal')] }, saving: 'scandal' })))).toContain('scandal Saving...');
    expect(text(R(h(FiltersTab, { initial: { ...fdata, terms: [...fdata.terms, T('scandal')] }, saved: 'scandal' })))).toContain('scandal Saved');
  });
  it('state 7: empty Lyrics list', () => {
    expect(text(R(h(FiltersTab, { initial: fdata, cat: 'lyrics' })))).toContain('No terms here. Lyrics are found by the heuristic, so this list stays empty.');
    expect(text(R(h(FiltersTab, { initial: fdata, cat: 'spam' })))).toContain('No terms yet. Add the first one above.');
  });
  it('state 8: remove confirm', () => {
    const t = text(R(h(FiltersTab, { initial: fdata, ask: { term: 'rumour' } })));
    expect(t).toContain('Remove "rumour" from Private life?');
    expect(t).toContain('New messages with this word near a name will be published. Items already held stay in the queue. Logged as filter_update.');
  });
  it('the link allowlist with add and remove', () => {
    const html = R(h(FiltersTab, { initial: fdata }));
    const t = text(html);
    expect(t).toContain('Link allowlist');
    expect(t).toContain('Any other domain is blocked: "This link is not on our list. Ask a moderator to add it."');
    expect(t).toContain('youtube.com');
    expect(t).toContain('Every site');
    expect(t).toContain('namu.wiki');
    expect(html).toContain('>Add domain</button>');
    expect(html).toContain('aria-label="Remove namu.wiki"');
  });

  const statsData = (rows7: StatsData['input']['rows7'], appeals = { decided: 6, reversed: 1 }): StatsData => ({
    site: 'kpop', from: '2026-11-17', to: '2026-11-23',
    input: { scale: 'kpop', week: 4, wapLastWeek: 27, rows7, rows30: [{ site_id: 'kpop', space_id: null, day: '2026-11-01', messages: 1780, posts: 0, comments: 0, posters: 0, new_members: 0, reports: 11 }], appeals, spaces: [{ name: 'BTS', kind: 'fandom', status: 'open', quiet_windows: 2 }] } as StatsData['input'],
  });
  const wk = [{ site_id: 'kpop', space_id: null, day: '2026-11-20', messages: 412, posts: 9, comments: 0, posters: 0, new_members: 18, reports: 0 }] as StatsData['input']['rows7'];
  it('state 4: stats with denominators, targets and statuses', () => {
    const html = R(h(StatsTab, { initial: statsData(wk) }));
    clean(html);
    const t = text(html);
    expect(t).toContain('Stats · week of 17 to 23 Nov 2026');
    for (const c of ['KPI', 'Now', 'Denominator and window', 'Week 4 target', 'Week 12 target', 'Status']) expect(html).toContain(`>${c}</th>`);
    for (const k of ['Weekly active posters (WAP)', 'Messages a week', 'Posts a week', 'First-reply time', 'New member D7', 'Quiz loop', 'Report handling', 'Safety rate', 'Appeal reversals', 'Ghost check', 'Realtime headroom']) expect(t).toContain(k);
    expect(html).toContain('data-kpi="wap">27<');
    expect(html).toContain('data-kpi="messages">412<');
    expect(html).toContain('data-kpi="posts">9<');
    expect(t).toContain('On track');
    expect(t).toContain('Below target');
    expect(t).toContain('Shown from 20 joiners');
    expect(t).toContain('Not enough data');
    expect(t).toContain('1 reversed of 6 decided, 30 days');
    expect(t).toContain('Exact numbers, owner only.');
    expect(html).toContain('aria-pressed="true"');
  });
  it('state 4: the reversal rate wording replaces the number under 5 appeals', () => {
    expect(R(h(StatsTab, { initial: statsData(wk, { decided: 4, reversed: 1 }) }))).toContain('data-kpi="reversals">Shown from 5 appeals<');
  });
});

describe('sanctions, GIFs, shell', () => {
  it('sanctions: community first, Lift needs a rule and a reason', () => {
    const s = [
      { id: 1, site_id: 'kpop', scope: 'community', space_id: null, user_id: 'u1', kind: 'ban', starts_at: '2026-11-01T00:00:00Z', ends_at: null, action_id: 1, lifted_at: null, lifted_by: null, lift_action_id: null, user: { id: 'u1', handle: 'pablo_atiny', name: 'P', avatar: null, flair: null } },
      { id: 2, site_id: 'kpop', scope: 'space', space_id: 3, user_id: 'u2', kind: 'mute', starts_at: '2026-11-01T00:00:00Z', ends_at: '2026-11-30T00:00:00Z', action_id: 2, lifted_at: null, lifted_by: null, lift_action_id: null, user: { id: 'u2', handle: 'rin_jjk', name: 'R', avatar: null, flair: null } },
    ] as never;
    const html = R(h(SanctionsTab, { initial: { sanctions: s, spaces: SPACES } }));
    clean(html);
    const t = text(html);
    expect(t).toContain('@pablo_atiny');
    expect(t).toContain('Permanent');
    expect(t).not.toContain('@rin_jjk');
    expect(R(h(SanctionsTab, { initial: { sanctions: s, spaces: SPACES }, scope: 'all' }))).toContain('@rin_jjk');
    const sheet = text(R(h(SanctionsTab, { initial: { sanctions: s, spaces: SPACES }, lift: 1 })));
    expect(sheet).toContain('Lift the ban of @pablo_atiny?');
    expect(sheet).toContain('Rule');
    expect(sheet).toContain('Reason (500)');
  });
  it('GIFs: blocked GIFs with the still through the owner route, blocked words, the search test', () => {
    const html = R(h(GifsTab, { initial: { gifs: [{ id: 7, provider: 'fixture', gif_id: 'fx-12', alt: 'A cat dancing', rule: 'R4', reason: null, at: '2026-11-20T10:00:00Z', places_removed: 3, blocked_by: 'dawoon', has_still: true }], terms: [{ id: 2, term: 'nsfw', at: '2026-11-20T10:00:00Z', added_by: 'mingi' }] }, tested: { q: 'cats', result: { verdict: 'pass', category: null, rule: null, care: false, message: null } } }));
    clean(html);
    const t = text(html);
    expect(html).toContain('src="/api/admin/community/gifs/7/still"');
    for (const c of ['Still', 'Alt', 'Id', 'Blocked by', 'Rule', 'When', 'Places removed']) expect(html).toContain(`>${c}</th>`);
    expect(t).toContain('A cat dancing');
    expect(t).toContain('@dawoon');
    expect(html).toContain('>Unblock</button>');
    expect(t).toContain('Blocked search words');
    expect(t).toContain('nsfw');
    expect(t).toContain('Block a search word');
    expect(t).toContain('Test a GIF search');
    expect(t).toContain('Nothing matched. The search goes through.');
  });
  it('shell: the GIFs tab exists only with the flag, the tab is a link with aria-current', () => {
    const off = R(h(ConsoleShell, { tab: 'roles', gifsOn: false, children: h('p', null, 'body') }));
    expect(off).not.toContain('>GIFs</a>');
    expect(off).toContain('aria-current="page"');
    expect(off).toContain('href="/admin/community?tab=roles"');
    expect(off).toContain('href="/admin/community"');
    expect(off).toContain('<h1');
    const on = R(h(ConsoleShell, { tab: 'gifs', gifsOn: true, children: h('p', null, 'body') }));
    expect(on).toContain('>GIFs</a>');
    for (const l of ['Spaces', 'Roles', 'Unlock queue', 'Filters', 'Escalations', 'Appeals', 'Sanctions', 'Stats']) expect(on).toContain(`>${l}</a>`);
  });
  it('wizard start state is step 1 on kpopquiz', () => {
    expect(WIZARD_START).toMatchObject({ step: 1, site: 'kpop', kind: 'fandom', access: 'invite' });
  });
});

describe('CM-9 naming a moderator in two clicks', () => {
  it('a space nobody moderates reads No moderator yet, a staffed one keeps its count, each live space has Add moderator', () => {
    const html = R(h(SpacesTab, { initial: { spaces: [...SPACES, sp({ id: 7, slug: 'old', name: 'Old', status: 'closed', staff: 0 })], pending: [], hubReady: false }, nowMs: NOW }));
    clean(html);
    const t = text(html);
    expect(t.match(/No moderator yet/g)?.length).toBe(2); // the hub Lounge and the closed space
    expect(html).toContain('aria-label="Add moderator Bunnyverse Lounge"');
    expect(html).toContain('aria-label="Add moderator BTS space"');
    expect(html).not.toContain('aria-label="Add moderator Old space"');
    expect(html.match(/>Add moderator<\/button>/g)?.length).toBe(6);
    expect(t).not.toMatch(/\b(age|aged|years old|18\+|15\+)\b/i);
  });

  it('click 1 opens the dialog: one field, the Appoint button waits for a handle', () => {
    const html = R(h(SpacesTab, { initial: { spaces: SPACES, pending: [] }, ask: { kind: 'moderator', id: 6 }, nowMs: NOW }));
    clean(html);
    expect(html).toContain('role="dialog"');
    const t = text(html);
    expect(t).toContain('Add a moderator to Bunnyverse Lounge');
    expect(t).toContain('Handle of the fan');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Appoint<\/button>/);
  });

  it('click 2 names the fan: the button carries the handle, an error line says one plain sentence, nothing about an age', () => {
    const html = R(h(AddModerator, { space: { id: 6, name: 'Bunnyverse Lounge', kind: 'lounge' }, onClose: noop, onDone: noop, initialHandle: ' @mira ', initialError: 'This fan cannot be a moderator of this space.' }));
    clean(html);
    expect(html).toContain('>Appoint @mira</button>');
    expect(html).not.toMatch(/<button[^>]*disabled=""[^>]*>Appoint @mira/);
    expect(html).toContain('role="alert"');
    expect(text(html)).toContain('This fan cannot be a moderator of this space.');
    expect(text(html)).not.toMatch(/\b(age|aged|years)\b/i);
  });
});

describe('AM08 an admin appoints from the approved applications, the owner also names by handle', () => {
  const apps = [A(1, 'hanbyul_skz', 'stray-kids', 'submitted'), A(2, 'sol_moa', 'lounge', 'interview'), A(3, 'emi_frieren', 'lounge', 'accepted', 'anime')];
  const data = { staff: STAFF, applications: apps, spaces: SPACES };

  it('Roles, not the owner: only the approved applications, one Appoint button, no decision and no notes', () => {
    const html = R(h(RolesTab, { initial: { ...data, owner: false }, nowMs: NOW }));
    clean(html);
    const t = text(html);
    expect(t).toContain('Approved applications');
    expect(t).toContain('@emi_frieren');
    expect(t).not.toContain('@hanbyul_skz');
    expect(t).not.toContain('@sol_moa');
    expect(html).toContain('>Appoint</button>');
    for (const b of ['Invite to interview', 'Accept and appoint', 'Decline']) expect(html).not.toContain(`>${b}</button>`);
    expect(t).not.toContain('Your notes (private, 500)');
  });
  it('Roles, not the owner, with no approved application: the empty state says the owner approves them', () => {
    const t = text(R(h(RolesTab, { initial: { ...data, applications: apps.slice(0, 2), owner: false }, nowMs: NOW })));
    expect(t).toContain('None pending');
    expect(t).toContain('No approved application is waiting. The owner approves them.');
  });
  it('Roles, the owner: every open application and the three decisions, as before', () => {
    const html = R(h(RolesTab, { initial: { ...data, owner: true }, nowMs: NOW }));
    expect(text(html)).toContain('@hanbyul_skz');
    for (const b of ['Invite to interview', 'Accept and appoint', 'Decline']) expect(html).toContain(`>${b}</button>`);
  });
  it('Spaces, not the owner: no Add moderator by name, a line that points to Roles', () => {
    const html = R(h(SpacesTab, { initial: { spaces: SPACES, pending: [], owner: false }, nowMs: NOW }));
    clean(html);
    expect(html).not.toContain('>Add moderator</button>');
    expect(text(html)).not.toMatch(/Add moderator/);
  });
  it('Spaces, not the owner: the dialog that names by handle is never drawn, even when it is asked for', () => {
    const html = R(h(SpacesTab, { initial: { spaces: SPACES, pending: [], owner: false }, ask: { kind: 'moderator', id: 6 }, nowMs: NOW }));
    expect(text(html)).not.toContain('Handle of the fan');
  });
  it('Spaces, the owner: Add moderator on each live space', () => {
    const html = R(h(SpacesTab, { initial: { spaces: SPACES, pending: [], owner: true }, nowMs: NOW }));
    expect(html).toContain('>Add moderator</button>');
  });
});
