import { describe, expect, it } from 'vitest';

import {
  CATEGORIES, QUIET_RULE_TEXT, SITE_NAME, canMakeSpaceAdmin, capacityText, checklistMissing, checklistReady, formatAge, formatCount, formatLeft, formatWhen, gateCards, groupTerms,
  hubLoungeCard, initials, isLegalMove, legalMoves, liftAction, maskTerm, nothingReadyText, outcomesFor, parseTab, probationDue, quietLabel, quietWindowsText, restProposals,
  reversalCounts, reversalSummaryText, reversalTotals, reversalView, slaText, slugFromName, slugProblem, sortEscalations, sortUnlockRows, spaceActions, staffCell, moderatorFailText, spaceConfirm, spaceForTarget,
  threatToLife, unlockRow, unlockSummary, visibleTabs, wizardChecklist, fillMember, removeTermBody, testHead, answerRows, applicantEligible,
} from './console-view';

import type { CmAdminSpace, CmFilterTermRow, CmQueueItem, CmStaffRowView } from './contract.types';
import type { UnlockGateRow } from './mod-client';

const sp = (o: Partial<CmAdminSpace> = {}): CmAdminSpace => ({ id: 1, site_id: 'kpop', slug: 'bts', name: 'BTS', kind: 'fandom', status: 'open', access: 'open', members: 260, wap: 5, quiet_windows: 0, staff: 2, ...o });
const NOW = Date.parse('2026-11-24T10:00:00Z');

describe('tabs', () => {
  it('lists 8 tabs, 9 with the GIFs flag', () => {
    expect(visibleTabs(false).map((t) => t.label)).toEqual(['Spaces', 'Roles', 'Unlock queue', 'Filters', 'Escalations', 'Appeals', 'Sanctions', 'Stats']);
    expect(visibleTabs(true).at(-1)?.label).toBe('GIFs');
  });
  it('parseTab defaults to spaces and refuses gifs when the flag is off', () => {
    expect(parseTab(undefined, false)).toBe('spaces');
    expect(parseTab('roles', false)).toBe('roles');
    expect(parseTab(['unlock', 'x'], false)).toBe('unlock');
    expect(parseTab('gifs', false)).toBe('spaces');
    expect(parseTab('gifs', true)).toBe('gifs');
    expect(parseTab('nope', true)).toBe('spaces');
  });
});

describe('formats', () => {
  it('counts', () => {
    expect(formatCount(1240)).toBe('1,240');
    expect(formatCount(0)).toBe('0');
    expect(formatCount(4920)).toBe('4,920');
    expect(formatCount(1234567)).toBe('1,234,567');
  });
  it('times (UTC)', () => {
    expect(formatWhen('2026-11-24T18:40:00Z', true)).toBe('24 Nov, 18:40');
  });
  it('ages and left', () => {
    expect(formatAge('2026-11-24T09:42:00Z', NOW)).toBe('18 min ago');
    expect(formatAge('2026-11-24T08:00:00Z', NOW)).toBe('2 h ago');
    expect(formatAge('2026-11-23T10:00:00Z', NOW)).toBe('1 day ago');
    expect(formatAge('2026-11-15T10:00:00Z', NOW)).toBe('9 days ago');
    expect(formatLeft('2026-11-24T10:42:00Z', NOW)).toBe('42 min left');
    expect(formatLeft('2026-11-24T20:00:00Z', NOW)).toBe('10 h left');
    expect(formatLeft('2026-11-29T10:00:00Z', NOW)).toBe('5 days left');
    expect(formatLeft('2026-11-24T07:00:00Z', NOW)).toBe('overdue by 3 h');
  });
  it('initials', () => {
    expect(initials('Stray Kids')).toBe('SK');
    expect(initials('BTS space')).toBe('BTS');
    expect(initials('Bunnyverse Lounge')).toBe('BL');
  });
});

describe('legal status moves (cm_space_set_status)', () => {
  it('planned to open or closed, open to resting or closed, resting to open or closed, closed to nothing', () => {
    expect(legalMoves('planned')).toEqual(['open', 'closed']);
    expect(legalMoves('open')).toEqual(['resting', 'closed']);
    expect(legalMoves('resting')).toEqual(['open', 'closed']);
    expect(legalMoves('closed')).toEqual([]);
    expect(isLegalMove('planned', 'resting')).toBe(false);
    expect(isLegalMove('resting', 'open')).toBe(true);
  });
  it('row actions follow the status (callout b)', () => {
    const ids = (s: CmAdminSpace): string[] => spaceActions(s).map((a) => a.id);
    expect(ids(sp({ status: 'planned', staff: 2 }))).toEqual(['open', 'access']);
    expect(ids(sp({ status: 'open' }))).toEqual(['rest', 'close', 'access']);
    expect(ids(sp({ status: 'resting', access: 'open' }))).toEqual(['reopen', 'close']);
    expect(ids(sp({ status: 'closed' }))).toEqual([]);
  });
  it('every move an action offers is legal', () => {
    for (const status of ['planned', 'open', 'resting'] as const) for (const k of ['fandom', 'lounge'] as const) for (const a of spaceActions(sp({ status, kind: k, staff: 3 }))) if (a.move) expect(isLegalMove(status, a.move)).toBe(true);
  });
  it('a Lounge never rests', () => {
    expect(spaceActions(sp({ kind: 'lounge', status: 'open', slug: 'lounge' })).map((a) => a.id)).toEqual(['close', 'access']);
  });
  it('Open is disabled with the reason as a tooltip: 1 moderator on a fandom space, hub Lounge before its rule', () => {
    const open = (s: CmAdminSpace, hub = false) => spaceActions(s, hub).find((a) => a.id === 'open')!;
    expect(open(sp({ status: 'planned', staff: 1 }))).toMatchObject({ disabled: true, why: 'Needs 2 moderators and a welcome line' });
    expect(open(sp({ status: 'planned', staff: 2 })).disabled).toBe(false);
    expect(open(sp({ status: 'planned', site_id: 'hub', kind: 'lounge', staff: 2 }))).toMatchObject({ disabled: true, why: 'Unlock rule not met' });
    expect(open(sp({ status: 'planned', site_id: 'hub', kind: 'lounge', staff: 2 }), true).disabled).toBe(false);
    expect(open(sp({ status: 'planned', kind: 'lounge', site_id: 'kpop', staff: 1 })).disabled).toBe(false);
  });
  it('CM-9: with ownerOpensFree the moderator count never holds Open back, the hub Lounge rule still does, the default is unchanged', () => {
    const open = (s: CmAdminSpace, hub = false, free = true) => spaceActions(s, hub, free).find((a) => a.id === 'open')!;
    expect(open(sp({ status: 'planned', staff: 0 }))).toMatchObject({ disabled: false, why: null });
    expect(open(sp({ status: 'planned', staff: 1 }))).toMatchObject({ disabled: false, why: null });
    expect(open(sp({ status: 'planned', kind: 'lounge', site_id: 'kpop', staff: 0 })).disabled).toBe(false);
    expect(open(sp({ status: 'planned', site_id: 'hub', kind: 'lounge', staff: 0 }))).toMatchObject({ disabled: true, why: 'Unlock rule not met' });
    expect(open(sp({ status: 'planned', site_id: 'hub', kind: 'lounge', staff: 0 }), true).disabled).toBe(false);
    expect(open(sp({ status: 'planned', staff: 1 }), false, false)).toMatchObject({ disabled: true, why: 'Needs 2 moderators and a welcome line' });
  });
  it('CM-9: the Staff cell reads No moderator yet for 0, the count otherwise; a closed space takes no new moderator', () => {
    expect(staffCell({ staff: 0, status: 'planned' })).toEqual({ text: 'No moderator yet', none: true, canAdd: true });
    expect(staffCell({ staff: 3, status: 'open' })).toEqual({ text: '3', none: false, canAdd: true });
    expect(staffCell({ staff: 0, status: 'closed' })).toEqual({ text: 'No moderator yet', none: true, canAdd: false });
  });
  it('CM-9: the moderator failures are plain sentences, with no age, no dash, and an unknown code falls back', () => {
    for (const c of ['not_found', 'not_onboarded', 'no_stamp', 'team_account', 'not_eligible', 'forbidden']) {
      const s = moderatorFailText(c)!;
      expect(s).toMatch(/^[A-Z].*\.$/);
      expect(s).not.toMatch(/\b(age|aged|years|adult|minor)\b/i);
      expect(s).not.toMatch(/[\u2013\u2014\u2026]/);
    }
    expect(moderatorFailText('internal')).toBeNull();
  });
  it('an invite-only live space offers the invite code', () => {
    expect(spaceActions(sp({ status: 'open', access: 'invite' })).map((a) => a.id)).toContain('invite');
  });
  it('confirm texts of the board', () => {
    expect(spaceConfirm('close', sp()).body).toContain('Closing is final. A closed space cannot reopen.'); // the database never reopens a closed space
    expect(spaceConfirm('close', sp()).body).not.toContain('from this screen');
    expect(spaceConfirm('rest', sp())).toMatchObject({ title: 'Rest BTS space?', body: 'Chat closes, the board turns read-only, members and staff keep their place. Nothing is deleted. Reopen goal: 18 votes.', confirm: 'Rest' });
    expect(spaceConfirm('rest', sp({ site_id: 'anime' })).body).toContain('Reopen goal: 12 votes.');
  });
  it('quiet column', () => {
    expect(quietLabel(sp({ kind: 'lounge' }))).toBe('Never rests');
    expect(quietLabel(sp({ quiet_windows: 2 }))).toBe('Quiet twice');
    expect(quietLabel(sp({ quiet_windows: 1 }))).toBe('Quiet once');
    expect(quietLabel(sp())).toBe('No');
    expect(quietLabel(sp({ status: 'planned' }))).toBe('·');
  });
  it('rest proposals: open fandom spaces quiet twice, never a Lounge', () => {
    const l = [sp({ id: 1, quiet_windows: 2 }), sp({ id: 2, quiet_windows: 1 }), sp({ id: 3, kind: 'lounge', quiet_windows: 2 }), sp({ id: 4, status: 'resting', quiet_windows: 2 })];
    expect(restProposals(l).map((s) => s.id)).toEqual([1]);
  });
  it('the two quiet windows of the proposal text', () => {
    expect(quietWindowsText(Date.parse('2026-11-23T12:00:00Z'))).toBe('28 Sep to 25 Oct and 26 Oct to 22 Nov');
    expect(QUIET_RULE_TEXT).toBe('Quiet means under 40 messages, posts and comments, or under 6 distinct posters.');
  });
});

describe('create wizard rules', () => {
  it('slug pattern', () => {
    expect(slugProblem('blackpink')).toBeNull();
    expect(slugProblem('stray-kids')).toBeNull();
    expect(slugProblem('a')).not.toBeNull();
    expect(slugProblem('Black Pink')).not.toBeNull();
    expect(slugProblem('-x-')).not.toBeNull();
    expect(slugProblem('a'.repeat(61))).not.toBeNull();
  });
  it('slug from a name', () => {
    expect(slugFromName('BLACKPINK')).toBe('blackpink');
    expect(slugFromName('Stray Kids!')).toBe('stray-kids');
    expect(slugFromName('Jujutsu Kaisen')).toBe('jujutsu-kaisen');
  });
  it('checklist: 1 of 2 moderators and an empty welcome line block Open, with the board sentence', () => {
    const c = wizardChecklist({ kind: 'fandom', site: 'kpop', staffChosen: 1, welcome: '', rulesExtra: 0 });
    expect(checklistReady(c)).toBe(false);
    expect(checklistMissing(c)).toBe('Open needs: 2 moderators (1 of 2), a welcome line.');
    expect(c.find((x) => x.id === 'rules')?.value).toBe('10 + 0');
    expect(checklistReady(wizardChecklist({ kind: 'fandom', site: 'kpop', staffChosen: 2, welcome: 'Hi', rulesExtra: 0 }))).toBe(true);
    expect(checklistReady(wizardChecklist({ kind: 'lounge', site: 'anime', staffChosen: 1, welcome: 'Hi', rulesExtra: 0 }))).toBe(true);
    expect(checklistReady(wizardChecklist({ kind: 'lounge', site: 'hub', staffChosen: 1, welcome: 'Hi', rulesExtra: 0 }))).toBe(false);
  });
});

const gateRow = (o: { votes: number; active: number; plays: number; mods: number; open: number; wap: number; site?: 'kpop' | 'anime' }): UnlockGateRow => {
  const t = o.site === 'anime' ? { v: 20, a: 7, p: 300 } : { v: 30, a: 10, p: 1000 };
  const cap = 2 + Math.floor(o.wap / 25);
  return {
    target: 'twice', name: 'TWICE', ready: false,
    gates: [
      { id: 'D', label: 'Demand', text: `Votes: ${o.votes} of ${t.v}, ${o.active} of ${t.a} active in 14 days`, value: o.votes, needed: t.v, ok: o.votes >= t.v && o.active >= t.a },
      { id: 'T', label: 'Traffic', text: `Plays in 90 days: ${o.plays} of ${t.p}`, value: o.plays, needed: t.p, ok: o.plays >= t.p },
      { id: 'S', label: 'Supply', text: `Moderators: ${o.mods} of 2`, value: o.mods, needed: 2, ok: o.mods >= 2 },
      { id: 'C', label: 'Capacity', text: `Open spaces: ${o.open}, room for ${cap}`, value: o.open, needed: cap, ok: o.open < cap },
    ],
  };
};

describe('unlock gate cards (S31)', () => {
  const twice = gateRow({ votes: 31, active: 12, plays: 4920, mods: 2, open: 2, wap: 27 });
  it('real numbers on each gate, Demand split in two lines', () => {
    const c = gateCards(twice, true);
    expect(c[0]).toMatchObject({ id: 'D', met: true, value: 'Votes: 31 of 30', sub: 'Active 14 d: 12 of 10' });
    expect(c[1]).toMatchObject({ id: 'T', met: true, value: 'Plays: 4,920', sub: 'of 1,000 in 90 days' });
    expect(c[2]).toMatchObject({ id: 'S', met: true, value: 'Mods: 2 of 2', sub: 'trained, two-step' });
    expect(c[3]).toMatchObject({ id: 'C', met: true, value: 'Room: 2 of 3', sub: 'open fandom spaces' });
    expect(c[0]!.aria).toBe('Demand met: Votes: 31 of 30, Active 14 d: 12 of 10');
  });
  it('plays not connected: Traffic is grey with its own wording, never a zero', () => {
    const c = gateCards(twice, false);
    expect(c[1]).toMatchObject({ met: false, unknown: true, value: 'Plays: not connected yet', sub: 'of 1,000 in 90 days' });
    const r = unlockRow(twice, false);
    expect(r.ready).toBe(false);
    expect(r.playsPending).toBe(true);
  });
  it('Ready needs all four gates and known plays', () => {
    expect(unlockRow(twice, true).ready).toBe(true);
    expect(unlockRow(gateRow({ votes: 21, active: 9, plays: 6680, mods: 1, open: 2, wap: 27 }), true)).toMatchObject({ ready: false, toGo: '2 gates to go' });
    expect(unlockRow(gateRow({ votes: 30, active: 9, plays: 6680, mods: 2, open: 2, wap: 27 }), true).toGo).toBe('1 gate to go');
  });
  it('capacity full: the three others green leaves the row waiting for room', () => {
    const full = unlockRow(gateRow({ votes: 31, active: 12, plays: 4920, mods: 2, open: 2, wap: 18 }), true);
    expect(full).toMatchObject({ ready: false, waitingForRoom: true });
    expect(full.cards[3]).toMatchObject({ met: false, value: 'No room: 2 of 2' });
  });
  it('anime thresholds 20 votes, 7 active, 300 plays', () => {
    const a = unlockRow(gateRow({ site: 'anime', votes: 20, active: 7, plays: 300, mods: 2, open: 0, wap: 6 }), true);
    expect(a.ready).toBe(true);
  });
  it('ready rows sort first, then the closest', () => {
    const rows = [unlockRow(gateRow({ votes: 9, active: 4, plays: 1870, mods: 1, open: 2, wap: 27 }), true), unlockRow(twice, true), unlockRow(gateRow({ votes: 21, active: 9, plays: 6680, mods: 1, open: 2, wap: 27 }), true)];
    const sorted = sortUnlockRows(rows);
    expect(sorted[0]!.ready).toBe(true);
    expect(sorted[1]!.toGo).toBe('2 gates to go');
  });
  it('capacity text of a site: WAP 27 gives room for 3 and the next slot at 50', () => {
    expect(capacityText({ open_fandom_spaces: 2, wap_mean_2w: 27 })).toEqual({ text: 'Open fandom spaces 2 of 3 (WAP 27: next slot at 50)', room: true });
    expect(capacityText({ open_fandom_spaces: 2, wap_mean_2w: 18 })).toEqual({ text: 'Open fandom spaces 2 of 2 (WAP 18: next slot at 25)', room: false });
  });
  it('summary and nothing ready', () => {
    expect(unlockSummary(1, 1)).toBe('1 space ready to open · 1 rest proposal');
    expect(unlockSummary(0, 0)).toBe('Nothing is ready to open · No rest proposals');
    const rows = [unlockRow(gateRow({ votes: 21, active: 9, plays: 6680, mods: 1, open: 2, wap: 27 }), true)];
    expect(nothingReadyText(rows).line).toContain('2 gates to go (Demand, Supply)');
  });
  it('Bunnyverse Lounge: both Lounges at 40+ two weeks, or 50 votes with 2 moderators', () => {
    const f = (w1: number, w2: number) => ({ site_id: 'kpop' as const, open_fandom_spaces: 1, wap_mean_2w: 10, wap_last_week: 10, lounge_wap: [{ space_id: 1, wap_w1: w1, wap_w2: w2 }] });
    expect(hubLoungeCard({ kpop: f(14, 20), anime: f(4, 5), hubVotes: 21, hubMods: 0 })).toMatchObject({ ready: false, by: null });
    expect(hubLoungeCard({ kpop: f(14, 20), anime: f(4, 5), hubVotes: 21, hubMods: 0 }).cards[0]!.value).toBe('WAP 14 and 4');
    expect(hubLoungeCard({ kpop: f(40, 41), anime: f(40, 40), hubVotes: 0, hubMods: 0 })).toMatchObject({ ready: true, by: 'activity' });
    expect(hubLoungeCard({ kpop: f(1, 1), anime: f(1, 1), hubVotes: 50, hubMods: 2 })).toMatchObject({ ready: true, by: 'votes' });
    expect(hubLoungeCard({ kpop: f(1, 1), anime: f(1, 1), hubVotes: 50, hubMods: 1 }).ready).toBe(false);
  });
});

const staff = (o: Partial<CmStaffRowView> = {}): CmStaffRowView => ({ user: { id: 'u1', handle: 'lucie_stay', name: 'Lucie', avatar: null, flair: 'Mod' }, role: 'moderator', space_id: 1, probation_until: null, actions_30d: 52, reversal_rate: 0, appeals_decided: 5, last_staff_action_at: null, away: false, ...o });

describe('roles and reversal rate (S30)', () => {
  it('the rate shows from 5 decided appeals, below that the wording replaces it', () => {
    expect(reversalView(2, 4)).toMatchObject({ shown: false, text: 'Shown from 5 appeals (4 so far)', coaching: false });
    expect(reversalView(0, 0)).toMatchObject({ shown: false, text: 'Shown from 5 appeals (0 so far)' });
    expect(reversalView(1, 9)).toMatchObject({ shown: true, text: '1 of 9 reversed (11%)', coaching: false });
    expect(reversalView(0, 5).text).toBe('0 of 5 reversed (0%)');
  });
  it('coaching is above 20%, not at 20%', () => {
    expect(reversalView(2, 10).coaching).toBe(false);
    expect(reversalView(3, 10).coaching).toBe(true);
    expect(reversalView(2, 9)).toMatchObject({ coaching: true, text: '2 of 9 reversed (22%)' });
  });
  it('totals', () => {
    expect(reversalTotals([staff({ appeals_against: 9, appeals_reversed: 1, reversal_rate: 1 / 9 }), staff({ appeals_against: 5, appeals_reversed: 0, reversal_rate: 0 })])).toEqual({ decided: 14, reversed: 1 });
    expect(reversalSummaryText({ decided: 6, reversed: 1 }, NOW)).toMatchObject({ head: 'Reversal rate, November: 1 of 6 decided (17%)', coaching: false });
    expect(reversalSummaryText({ decided: 4, reversed: 2 }, NOW).head).toContain('shown from 5 decided appeals (4 so far)');
    expect(reversalSummaryText({ decided: 10, reversed: 3 }, NOW).coaching).toBe(true);
  });
  it('Make space admin needs a moderator with 50+ actions and a reversal rate under 20%', () => {
    expect(canMakeSpaceAdmin(staff())).toBe(true);
    expect(canMakeSpaceAdmin(staff({ actions_30d: 49 }))).toBe(false);
    expect(canMakeSpaceAdmin(staff({ reversal_rate: 0.25, appeals_against: 8, appeals_reversed: 2 }))).toBe(false);
    expect(canMakeSpaceAdmin(staff({ reversal_rate: 0.25, appeals_against: 4, appeals_reversed: 1 }))).toBe(true);
    expect(canMakeSpaceAdmin(staff({ role: 'probation' }))).toBe(false);
    expect(canMakeSpaceAdmin(staff({ role: 'space_admin' }))).toBe(false);
  });
  it('R-D-31: the figures are the two counts of the row, not the rate times the appeals the fan decided', () => {
    // a space admin who judged 2 appeals and had 9 decided against their own decisions, 1 reversed: the old formula printed "Shown from 5 appeals (2 so far)"
    const judge = staff({ role: 'space_admin', appeals_decided: 2, reversal_rate: 1 / 9, appeals_against: 9, appeals_reversed: 1 });
    expect(reversalCounts(judge)).toEqual({ against: 9, reversed: 1 });
    const c = reversalCounts(judge);
    expect(reversalView(c.reversed, c.against)).toMatchObject({ shown: true, text: '1 of 9 reversed (11%)' });
    // totals: 3 of 6 reversed, whoever judged them (the old formula gave 0 reversed)
    expect(reversalTotals([staff({ appeals_decided: 0, reversal_rate: 0.5, appeals_against: 6, appeals_reversed: 3 }), staff({ appeals_decided: 6, reversal_rate: null, appeals_against: 0, appeals_reversed: 0 })])).toEqual({ decided: 6, reversed: 3 });
    // Make space admin reads the shown rate: 2 of 8 reversed blocks it even when the fan judged no appeal
    expect(canMakeSpaceAdmin(staff({ appeals_decided: 0, reversal_rate: 0.25, appeals_against: 8, appeals_reversed: 2 }))).toBe(false);
    // a row without the counts counts nothing
    expect(reversalCounts(staff({ appeals_decided: 9, reversal_rate: 1 / 9 }))).toEqual({ against: 0, reversed: 0 });
  });
  it('probation review is due within 7 days', () => {
    const list = [staff({ probation_until: '2026-11-28T00:00:00Z' }), staff({ probation_until: '2026-12-15T00:00:00Z' }), staff({ probation_until: null })];
    expect(probationDue(list, NOW)).toHaveLength(1);
  });
  it('application target maps to a space of the same site', () => {
    const l = [sp({ id: 1, slug: 'bts', name: 'BTS' }), sp({ id: 2, slug: 'stray-kids', name: 'Stray Kids' }), sp({ id: 3, site_id: 'anime', slug: 'bts', name: 'BTS' })];
    expect(spaceForTarget(l, 'kpop', 'stray-kids')?.id).toBe(2);
    expect(spaceForTarget(l, 'kpop', 'Stray Kids space')?.id).toBe(2);
    expect(spaceForTarget(l, 'anime', 'bts')?.id).toBe(3);
    expect(spaceForTarget(l, 'hub', 'bts')).toBeNull();
  });
  it('answers become labelled rows', () => {
    expect(answerRows({ why_help: 'I like calm rooms.', hours: '', n: 3 })).toEqual([{ q: 'Why help', a: 'I like calm rooms.' }, { q: 'N', a: '3' }]);
  });
});

const term = (o: Partial<CmFilterTermRow>): CmFilterTermRow => ({ id: 1, term: 'dating', lang: 'en', category: 'private_life', action: 'hold', near_name: true, note: null, created_by: null, created_at: '2026-11-01T00:00:00Z', ...o });

describe('filters view (S32)', () => {
  it('eight categories with the board rule, action and queue', () => {
    expect(CATEGORIES.map((c) => c.label)).toEqual(['Abuse', 'Sexual about idols', 'Private life', 'Sasaeng', 'Contact details', 'Self-harm care', 'Lyrics', 'Spam']);
    const p = CATEGORIES.find((c) => c.id === 'private_life')!;
    expect([p.rule, p.action, p.near, p.queue]).toEqual(['R2', 'hold', true, 'Queue: P2']);
  });
  it('group terms by category with counts, sorted', () => {
    const g = groupTerms([term({ term: 'rumour' }), term({ term: 'dating' }), term({ term: 'smut', category: 'sexual_idol', action: 'block' })]);
    expect(g.private_life.map((t) => t.term)).toEqual(['dating', 'rumour']);
    expect(g.sexual_idol).toHaveLength(1);
    expect(g.lyrics).toHaveLength(0);
  });
  it('abuse and self-harm terms are hidden until Show terms', () => {
    expect(maskTerm('abuse', 'badword', false)).toBe('Hidden term');
    expect(maskTerm('abuse', 'badword', true)).toBe('badword');
    expect(maskTerm('self_harm', 'x', false)).toBe('Hidden term');
    expect(maskTerm('private_life', 'dating', false)).toBe('dating');
  });
  it('remove confirm text by category', () => {
    expect(removeTermBody({ near: true, action: 'hold' })).toBe('New messages with this word near a name will be published. Items already held stay in the queue. Logged as filter_update.');
    expect(removeTermBody({ near: false, action: 'block' })).toContain('New messages with this word will be published.');
  });
  it('test head and [member] filling', () => {
    expect(testHead({ verdict: 'hold', category: 'private_life', rule: 'R2' }, true)).toBe('hold · private_life · near a member name');
    expect(testHead({ verdict: 'pass', category: null, rule: null }, false)).toBe('pass · no category');
    expect(fillMember('Is [member] dating someone?', 'STAY space')).toBe('Is STAY dating someone?');
  });
});

const item = (o: Partial<CmQueueItem> = {}): CmQueueItem => ({ key: 'k', source: 'escalations', priority: 0, created_at: '2026-11-24T09:42:00Z', sla_due_at: '2026-11-24T10:42:00Z', space_id: 1, channel_id: null, target: { type: 'message', id: '1' }, title: 'Held', reasons: [], report_ids: [], report_count: 0, appeal_id: null, hidden: true, assigned_to: null, author: null, excerpt: null, ...o });

describe('escalations and appeals', () => {
  it('P0 first, then oldest first', () => {
    const l = [item({ key: 'a', priority: 2, created_at: '2026-11-24T04:00:00Z' }), item({ key: 'b', priority: 0, created_at: '2026-11-24T09:55:00Z' }), item({ key: 'c', priority: 0, created_at: '2026-11-24T09:42:00Z' }), item({ key: 'd', priority: 1, created_at: '2026-11-24T08:00:00Z' })];
    expect(sortEscalations(l).map((i) => i.key)).toEqual(['c', 'b', 'd', 'a']);
    expect(l[0]!.key).toBe('a');
  });
  it('sla text', () => {
    expect(slaText(item(), NOW)).toBe('P0 · 42 min left');
    expect(slaText(item({ source: 'appeals', priority: 3, sla_due_at: '2026-11-29T10:00:00Z' }), NOW)).toBe('Appeal · 5 days left');
  });
  it('the authorities outcome is offered for a threat to life and for P0', () => {
    expect(threatToLife(item({ priority: 2, reasons: ['self_harm'] }))).toBe(true);
    expect(threatToLife(item({ priority: 2, reasons: ['spam'] }))).toBe(false);
    expect(outcomesFor(item({ priority: 3, reasons: ['spam'] })).map((o) => o.id)).toEqual(['action_taken', 'no_action']);
    expect(outcomesFor(item({ priority: 0 })).map((o) => o.id)).toEqual(['action_taken', 'no_action', 'authorities']);
    expect(outcomesFor(item({ priority: 0 })).at(-1)?.label).toBe('Reported to the authorities (PHAROS), legal hold on');
  });
});

describe('sanctions', () => {
  it('lift goes through lift for community and the undo action for a space', () => {
    expect(liftAction({ scope: 'community', kind: 'ban' })).toBe('lift');
    expect(liftAction({ scope: 'space', kind: 'mute' })).toBe('unmute');
    expect(liftAction({ scope: 'space', kind: 'ban' })).toBe('unban');
  });
  it('site names', () => {
    expect(SITE_NAME).toEqual({ kpop: 'kpopquiz.org', anime: 'OtakuQuiz', hub: 'bunnyverse.org' });
  });
});

describe('Eligible for staff on an application', () => {
  it('rests on seniority, plays and a clean record only, and a missing count is not held against the applicant', () => {
    expect(applicantEligible({ account_age_days: 430 })).toBe(true);
    expect(applicantEligible({ account_age_days: 30, plays: 20, clean_90d: true })).toBe(true);
    expect(applicantEligible({ account_age_days: 29, plays: 20, clean_90d: true })).toBe(false);
    expect(applicantEligible({ account_age_days: 430, plays: 19, clean_90d: true })).toBe(false);
    expect(applicantEligible({ account_age_days: 430, plays: 40, clean_90d: false })).toBe(false);
  });
});
