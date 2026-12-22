import { describe, expect, it } from 'vitest';

import {
  accountAge, appealListTitle, appealTitle, actionLabel, blurByDefault, bulkState, claimLine, clock, contextRows, excerpt, filterQueue, groupByAuthor, itemTitle, p0Banner,
  priorityChips, priorityName, priorityTarget, reasonLabel, reliabilityLabel, selectable, slaCountdown, sortQueue, authorPanelRows, formatSpan, BULK_MIXED,
} from './mod-view';

import type { CmQueueItem } from './contract.types';

const NOW = Date.parse('2026-11-23T18:00:00Z');
const at = (min: number): string => new Date(NOW + min * 60000).toISOString();
const item = (o: Partial<CmQueueItem> = {}): CmQueueItem => ({
  key: 'k', source: 'reports', priority: 1, created_at: at(-60), sla_due_at: at(660), space_id: 7, channel_id: 3, target: { type: 'message', id: '1' }, title: 'raw', reasons: ['insult'],
  report_ids: [1, 2, 3], report_count: 3, appeal_id: null, hidden: false, assigned_to: null, author: { id: 'u1', handle: 'pablo_atiny' }, excerpt: null, ...o,
});

describe('priorities', () => {
  it('names and targets', () => {
    expect([0, 1, 2, 3].map((p) => priorityName(p as 0))).toEqual(['P0', 'P1', 'P2', 'P3']);
    expect([0, 1, 2, 3].map((p) => priorityTarget(p as 0))).toEqual(['1 h', '12 h', '24 h', '72 h']);
  });
  it('chips count the waiting items', () => {
    const c = priorityChips([item({ priority: 0 }), item({ priority: 3 }), item({ priority: 3 })]);
    expect(c.map((x) => `${x.key} ${x.target} ${x.count}`)).toEqual(['P0 1 h 1', 'P1 12 h 0', 'P2 24 h 0', 'P3 72 h 2']);
  });
});

describe('SLA countdown', () => {
  it('formats minutes, hours, days', () => {
    expect(formatSpan(22 * 60)).toBe('22 min');
    expect(formatSpan(9 * 3600)).toBe('9 h');
    expect(formatSpan(11 * 3600 + 39 * 60)).toBe('11 h 39 min');
    expect(formatSpan(2 * 86400 + 3600)).toBe('2 days');
    expect(formatSpan(86400 + 7200)).toBe('1 day');
  });
  it('labels like the board', () => {
    expect(slaCountdown(item({ priority: 0, sla_due_at: at(22) }), NOW).label).toBe('P0 · 22 min left');
    expect(slaCountdown(item({ priority: 1, sla_due_at: at(11 * 60 + 39) }), NOW).label).toBe('P1 · 11 h 39 min left');
    expect(slaCountdown(item({ priority: 3, sla_due_at: at(2 * 1440 + 30) }), NOW).label).toBe('P3 · 2 days left');
    expect(slaCountdown(item({ source: 'appeals', priority: 2, sla_due_at: at(6 * 1440 + 30) }), NOW).label).toBe('Appeal · 6 days left');
  });
  it('tones: ok, urgent under a quarter, P0 always urgent, overdue', () => {
    expect(slaCountdown(item({ priority: 1, sla_due_at: at(600) }), NOW).tone).toBe('ok');
    expect(slaCountdown(item({ priority: 1, sla_due_at: at(100) }), NOW).tone).toBe('urgent');
    expect(slaCountdown(item({ priority: 0, sla_due_at: at(50) }), new Date(NOW)).tone).toBe('urgent');
    const o = slaCountdown(item({ priority: 2, sla_due_at: at(-30) }), NOW);
    expect(o).toMatchObject({ tone: 'overdue', overdue: true, text: 'Overdue by 30 min' });
  });
  it('the P0 banner uses the most urgent P0', () => {
    expect(p0Banner([item({ priority: 1 })], NOW)).toBeNull();
    expect(p0Banner([item({ priority: 0, sla_due_at: at(40) }), item({ priority: 0, sla_due_at: at(22) })], NOW)).toBe('P0 waiting: 22 min left.');
  });
});

describe('order, filter, titles', () => {
  it('priority first, then age', () => {
    const l = sortQueue([item({ key: 'c', priority: 3, created_at: at(-500) }), item({ key: 'b', priority: 1, created_at: at(-10) }), item({ key: 'a', priority: 1, created_at: at(-90) }), item({ key: 'z', priority: 0, created_at: at(-1) })]);
    expect(l.map((x) => x.key)).toEqual(['z', 'a', 'b', 'c']);
  });
  it('filters by source', () => {
    const l = [item({ key: 'r' }), item({ key: 'h', source: 'held' })];
    expect(filterQueue(l, 'held').map((x) => x.key)).toEqual(['h']);
    expect(filterQueue(l, 'all')).toHaveLength(2);
  });
  it('builds titles from data, not from the raw server title', () => {
    const t = { channelSlug: (): string => 'general' };
    expect(itemTitle(item(), t)).toBe('3 reports · Insult · @pablo_atiny in #general');
    expect(itemTitle(item({ report_count: 1, reasons: ['private_life'] }), t)).toBe('1 report · Private life or rumours about an idol · @pablo_atiny in #general');
    expect(itemTitle(item({ source: 'held', reasons: ['sasaeng'] }), t)).toContain('Held by the filter · Location, schedule or private info (sasaeng)');
    expect(reasonLabel('insult')).toBe('Insult');
  });
  it('appeal titles', () => {
    expect(appealListTitle({ title: 'Appeal by @yuna_dive · hide + mute', author: null })).toBe('@yuna_dive appeals a hide and a mute');
    expect(appealTitle('yuna_dive', [{ action: 'hide', duration_s: null, rule: 'R2' }, { action: 'mute', duration_s: 86400, rule: 'R2' }])).toBe('@yuna_dive appeals a hide and a 24 h mute (R2)');
  });
  it('excerpts cut at a word with three dots', () => {
    expect(excerpt('Do you know which hotel they stay at tonight', 28)).toBe('Do you know which hotel...');
    expect(excerpt('short')).toBe('short');
    expect(excerpt(null)).toBe('');
    expect(excerpt('a  b\n c')).toBe('a b c');
  });
  it('blurs P0 and sexual content by default', () => {
    expect(blurByDefault({ priority: 0, reasons: [] })).toBe(true);
    expect(blurByDefault({ priority: 2, reasons: ['sexual'] })).toBe(true);
    expect(blurByDefault({ priority: 2, reasons: ['spam'] })).toBe(false);
  });
});

describe('claims and bulk', () => {
  it('shows who is looking, never for the viewer', () => {
    expect(claimLine({ id: 'u2', handle: 'lucie_stay', name: 'Lucie' }, 'me')).toBe('Lucie is looking at this');
    expect(claimLine({ id: 'u2', handle: 'lucie_stay' }, 'me')).toBe('@lucie_stay is looking at this');
    expect(claimLine({ id: 'me', handle: 'x' }, 'me')).toBeNull();
    expect(claimLine(null, 'me')).toBeNull();
  });
  it('bulk of one author, then mixed authors', () => {
    const l = [item({ key: 'a', author: { id: 'n', handle: 'noor_once' } }), item({ key: 'b', author: { id: 'n', handle: 'noor_once' } }), item({ key: 'c' })];
    expect(bulkState(l, ['a', 'b'])).toMatchObject({ ok: true, label: '2 selected · @noor_once', actLabel: 'Act on both', warning: null });
    expect(bulkState(l, ['a', 'c'])).toMatchObject({ ok: false, warning: BULK_MIXED });
    expect(bulkState(l, [])).toMatchObject({ count: 0, label: null });
    expect(bulkState(l, ['a', 'b', 'c']).actLabel).toBe('Act on all 3');
    expect(groupByAuthor(l).map((g) => g.items.length)).toEqual([2, 1]);
    expect(selectable(item({ source: 'appeals' }))).toBe(false);
    expect(selectable(item())).toBe(true);
  });
});

describe('context panel', () => {
  it('account age and author rows', () => {
    expect([0, 1, 12, 150, 800].map(accountAge)).toEqual(['Under 1 day', '1 day', '12 days', '5 months', '2 years']);
    expect(authorPanelRows({ id: 'u', handle: 'jae', account_age_days: 1, is_new_member: true, sanctions_here: 0, prior_upheld_reports: 0 })).toEqual([
      { k: 'Account age', v: '1 day' }, { k: 'Member status', v: 'New member' }, { k: 'Sanctions in this space', v: 'None' }, { k: 'Prior reports', v: '0' },
    ]);
  });
  it('reliability labels', () => {
    expect(reliabilityLabel({ reliability: 'reliable', led_to_action: 9, of: 10 })).toBe('reliable: 9 of 10 upheld');
    expect(reliabilityLabel({ reliability: 'new', led_to_action: 0, of: 0 })).toBe('first report');
    expect(reliabilityLabel({ reliability: 'new', led_to_action: 1, of: 2 })).toBe('new reporter: fewer than 3 reports so far');
    expect(reliabilityLabel({ reliability: 'unreliable', led_to_action: 1, of: 6 })).toBe('unreliable: 1 of 6 upheld');
  });
  it('context rows carry the time, handle, text and the hidden flag', () => {
    const r = contextRows([{ id: 1, seq: 1, author: { id: 'u', handle: 'sol_moa', name: 'Sol', avatar: null, flair: null }, body: 'Hi', gif: null, status: 'hidden', at: '2026-11-23T18:47:00Z', reported: true }], 'UTC');
    expect(r[0]).toMatchObject({ time: '18:47', handle: '@sol_moa', text: 'Hi', reported: true, hidden: true });
    expect(clock('2026-11-23T18:47:00Z', 'UTC')).toBe('18:47');
  });
  it('action labels', () => {
    expect(actionLabel('mute', 86400)).toBe('Mute 24 h');
    expect(actionLabel('ban', null)).toBe('Ban permanent');
    expect(actionLabel('hide', null)).toBe('Hide');
  });
});

import { ageText, appealRouting, decisionHelp, heaviestKind, itemMeta, itemNote, sheetTargetOf } from './mod-view';

describe('sheet target and appeal routing', () => {
  const space = { id: 7, slug: 'stray-kids', name: 'STAY', site: 'kpop' as const };
  it('a queue item becomes the target of the sheet', () => {
    const t = sheetTargetOf(item({ reasons: ['sexual'], report_ids: [5], excerpt: 'x' }), null, space, () => 'general');
    expect(t).toMatchObject({ type: 'message', id: '1', spaceId: 7, channel: { id: 3, slug: 'general' }, authorHandle: 'pablo_atiny', noun: 'message', reportId: 5, status: 'visible', sensitive: true, excerpt: 'x' });
    expect(sheetTargetOf(item({ source: 'held' }), null, space).status).toBe('held');
    expect(sheetTargetOf(item({ hidden: true }), null, space).status).toBe('hidden');
    expect(sheetTargetOf(item({ target: { type: 'url', id: 'u' }, report_ids: [] }), null, space)).toMatchObject({ type: 'report', reportId: null, noun: 'item' });
  });
  it('age and meta lines', () => {
    expect(ageText(at(-8), NOW)).toBe('8 min ago');
    expect(itemMeta(item({ priority: 0 }), NOW, () => 'general')).toBe('#general · 1 h ago · escalated to the owner automatically');
    expect(itemNote(item({ hidden: true }))).toBe('Hidden automatically after 3 reports.');
    expect(itemNote(item({ excerpt: 'Hello' }))).toBe('Hello');
  });
  const rows = (action: 'mute' | 'ban' | 'hide', d: number | null, actor = 'a', role: 'moderator' | 'space_admin' | 'system' = 'moderator') => [{ action, duration_s: d, actor_id: actor, actor_role: role }];
  it('the heaviest action decides the power needed', () => {
    expect(heaviestKind(rows('ban', null))).toBe('ban_permanent');
    expect(heaviestKind(rows('ban', 604800))).toBe('ban_temp');
    expect(heaviestKind(rows('mute', 86400))).toBe('mute_short');
    expect(heaviestKind(rows('mute', 604800))).toBe('mute_7d');
    expect(heaviestKind(rows('hide', null))).toBe('hide');
  });
  it('who may decide: not the actor, not probation, enough power, an admin chain', () => {
    expect(appealRouting({ id: 'a', role: 'moderator' }, rows('mute', 86400), 'STAY space')).toMatchObject({ canDecide: false, block: 'actor' });
    expect(appealRouting({ id: 'b', role: 'moderator' }, rows('mute', 86400), 'STAY space')).toEqual({ canDecide: true, block: null, message: null });
    expect(appealRouting({ id: 'b', role: 'probation' }, rows('mute', 86400), 'STAY space')).toMatchObject({ block: 'probation' });
    expect(appealRouting({ id: 'b', role: 'moderator' }, rows('ban', null), 'STAY space')).toMatchObject({ block: 'power' });
    expect(appealRouting({ id: 'b', role: 'space_admin' }, rows('ban', null), 'STAY space').canDecide).toBe(true);
    expect(appealRouting({ id: 'b', role: 'space_admin' }, rows('hide', null, 'a', 'space_admin'), 'STAY space')).toMatchObject({ block: 'chain' });
    expect(appealRouting({ id: 'b', role: 'owner' }, rows('hide', null, 'a', 'space_admin'), 'STAY space').canDecide).toBe(true);
    expect(appealRouting({ id: 'b', role: 'moderator' }, rows('hide', null, 'x', 'system'), 'STAY space').canDecide).toBe(true);
  });
  it('the help line under Keep and Reverse', () => {
    expect(decisionHelp([{ action: 'hide' }, { action: 'mute' }])).toBe('Keep: the mute runs to its end. Reverse: the content is restored, the mute is lifted, the notice says so.');
    expect(decisionHelp([{ action: 'hide' }])).toBe('Keep: the content stays removed. Reverse: the content is restored, the notice says so.');
  });
});

describe('D8: a public notice that names no space', () => {
  it('its sheet target is the report itself, with no space, so only dismiss and escalate apply', async () => {
    const { sheetTargetOf, isSpacelessNotice } = await import('./mod-view');
    const item = { key: 't:url:https://example.org/x', source: 'reports', priority: 1, created_at: '2026-11-24T00:00:00.000Z', sla_due_at: '2026-11-24T12:00:00.000Z', space_id: null, channel_id: null, target: { type: 'url', id: 'https://example.org/x' }, title: '1 report', reasons: ['illegal'], report_ids: [41], report_count: 1, appeal_id: null, hidden: false, assigned_to: null, author: null, excerpt: null } as never;
    expect(isSpacelessNotice(item)).toBe(true);
    const t = sheetTargetOf(item, null, { id: 2, label: 'STAY', name: 'STAY', slug: 'stray-kids', site: 'kpop' } as never);
    expect(t).toMatchObject({ type: 'report', id: '41', spaceId: null, reportId: 41 });
    const { dismissBody, escalateBody, appliesTo, ACTION_IDS } = await import('./action-sheet');
    expect(dismissBody(t)).toEqual({ target_type: 'report', target_id: '41', actions: [{ action: 'report_dismiss' }], report: 41 });
    expect(escalateBody(t, 'x').space).toBeUndefined();
    for (const id of ACTION_IDS) expect(appliesTo(id, t), id).toBe(false); // the sheet offers nothing else: Dismiss and Escalate are the two direct buttons
  });
});

describe('CM-1b MOD3: appeal routing when the owner took the decision', () => {
  const row = [{ action: 'hide' as const, duration_s: null, actor_id: 'o', actor_role: 'owner' as const }];
  it('the owner decides it, a moderator still waits for a higher role', () => {
    expect(appealRouting({ id: 'o', role: 'owner' }, row, 'STAY space')).toEqual({ canDecide: true, block: null, message: null });
    const mod = [{ action: 'hide' as const, duration_s: null, actor_id: 'a', actor_role: 'moderator' as const }];
    expect(appealRouting({ id: 'a', role: 'moderator' }, mod, 'STAY space')).toMatchObject({ canDecide: false, block: 'actor' });
  });
});
