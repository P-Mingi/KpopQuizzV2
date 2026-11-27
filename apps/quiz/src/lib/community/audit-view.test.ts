import { describe, expect, it } from 'vitest';

import {
  ACTION_FILTER_OPTIONS, applyLocalFilters, auditCsv, auditLine, auditScope, canExportCsv, DEFAULT_FILTERS, isDefaultFilters, rangeFrom, scopeNote, stamp, staffOptions,
} from './audit-view';
import { ACTIONS } from './types';

import type { CmAuditRow } from './contract.types';

const row = (o: Partial<CmAuditRow> = {}): CmAuditRow => ({
  id: 1, at: '2026-11-23T18:41:00Z', bundle_id: 1, actor: { id: 'u1', handle: 'lucie_stay' }, actor_role: 'moderator', action: 'mute', target_type: 'member', target_id: 'u2',
  target_user: { id: 'u2', handle: 'yuna_dive' }, rule: 'R2', reason: 'Your message spread a dating rumour about a member.', automated: false, duration_s: 86400, report_id: 5531, appeal_id: null, ...o,
});

describe('read scope of plan 6.2', () => {
  it('per role', () => {
    expect(auditScope('owner')).toBe('all');
    expect(auditScope('global_admin')).toBe('all');
    expect(auditScope('space_admin')).toBe('space');
    expect(auditScope('moderator')).toBe('space_30d');
    expect(auditScope('probation')).toBe('own');
  });
  it('notes for moderator and probation only; export for the owner only', () => {
    expect(scopeNote('moderator')!.title).toBe('You see the last 30 days of this space.');
    expect(scopeNote('probation')!.title).toBe('You see your own actions.');
    expect(scopeNote('owner')).toBeNull();
    expect(scopeNote('space_admin')).toBeNull();
    expect(['owner', 'global_admin', 'space_admin', 'moderator', 'probation'].filter((r) => canExportCsv(r as 'owner'))).toEqual(['owner']);
  });
});

describe('filters', () => {
  it('action options start with the 11 of the board and cover the whole closed list once', () => {
    expect(ACTION_FILTER_OPTIONS.slice(0, 11)).toEqual(['hide', 'restore', 'warn', 'mute', 'ban', 'mark_spoiler', 'slow_mode', 'pin', 'escalate', 'appeal_decide', 'space_open']);
    expect([...ACTION_FILTER_OPTIONS].sort()).toEqual([...ACTIONS].sort());
  });
  it('range to a from date', () => {
    expect(rangeFrom('30d', new Date('2026-11-30T00:00:00Z'))).toBe('2026-10-31T00:00:00.000Z');
    expect(isDefaultFilters(DEFAULT_FILTERS)).toBe(true);
    expect(isDefaultFilters({ ...DEFAULT_FILTERS, action: 'hide' })).toBe(false);
  });
  it('staff options and the System filter done here', () => {
    expect(staffOptions([{ id: 'u1', handle: 'lucie_stay' }]).map((o) => o.label)).toEqual(['All staff', '@lucie_stay', 'System']);
    const rows = [row(), row({ id: 2, actor: null, actor_role: 'system', automated: true, action: 'hide' })];
    expect(applyLocalFilters(rows, { ...DEFAULT_FILTERS, staff: 'system' }).map((r) => r.id)).toEqual([2]);
    expect(applyLocalFilters(rows, { ...DEFAULT_FILTERS, action: 'hide' }).map((r) => r.id)).toEqual([2]);
  });
});

describe('rows', () => {
  it('a mute row reads like the board', () => {
    expect(auditLine(row(), 'UTC')).toMatchObject({
      at: '23 Nov 18:41', who: '@lucie_stay', role: 'Moderator', action: 'mute', target: '@yuna_dive', rule: 'R2', automated: false, duration: '24 h', linked: 'Report 5531', tone: 'restrict',
    });
    expect(stamp('2026-11-23T18:41:00Z', 'UTC')).toBe('23 Nov 18:41');
  });
  it('system rows, empty cells and linked appeals', () => {
    const l = auditLine(row({ actor: null, actor_role: 'system', automated: true, action: 'hide', target_type: 'message', target_id: '88', duration_s: null, rule: null, reason: null, report_id: null, appeal_id: 41 }), 'UTC');
    expect(l).toMatchObject({ who: 'System', role: 'Automated', target: 'Message 88', targetUser: '@yuna_dive', rule: '·', reason: '·', duration: '·', linked: 'Appeal 41' });
  });
});

describe('target links (board S28: a target opens the content or the fan\'s sanctions)', () => {
  it('a fan opens the Members tab, a post opens the post, a message has no page', () => {
    expect(auditLine(row(), 'UTC').targetPath).toBe('members?q=yuna_dive');
    expect(auditLine(row({ target_type: 'post', target_id: '9' }), 'UTC').targetPath).toBe('p/9');
    expect(auditLine(row({ target_type: 'message', target_id: '88' }), 'UTC').targetPath).toBeNull();
  });
});

describe('CSV', () => {
  it('header, quoting and formula guard', () => {
    const csv = auditCsv([row({ reason: 'He said "no", then left' }), row({ id: 2, reason: '=SUM(A1)' })]);
    const lines = csv.split('\n');
    expect(lines[0]).toBe('time_utc,staff,role,action,target,rule,reason,automated,duration_s,report,appeal');
    expect(lines[1]).toContain('"He said ""no"", then left"');
    expect(lines[2]).toContain("'=SUM(A1)");
    expect(lines).toHaveLength(3);
  });
});
