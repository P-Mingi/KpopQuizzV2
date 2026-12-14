// The contract items of round D that reach the screens: status page of the application, reporters' tier, author plays, the radius and the
// logged reveal, probation, groups, global admin by handle, the floors of lane C.

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { statusView } from '@/components/community/cm/safety/apply-model';
import { StatsTab } from '@/components/community/cm/mod/stats-tab';

import { OWNER_FLOORS } from './floors';
import { KPI_FLOORS } from './kpis';
import { adminApi, fanApi, modApi } from './mod-client';
import { authorPanelRows, reporterLine } from './mod-view';

import type { CmApplyStatus } from './contract.types';

const calls: Array<{ method: string; url: string; body: unknown }> = [];
vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
  calls.push({ method: init.method ?? 'GET', url, body: init.body ? JSON.parse(String(init.body)) : undefined });
  return new Response(JSON.stringify({ ok: true }), { status: 200 });
});
afterEach(() => { calls.length = 0; });

const app = (status: 'submitted' | 'declined', extra: object = {}): CmApplyStatus => ({
  application: { id: 7, target: 'stray-kids', space_label: 'STAY space', status, created_at: '2026-11-20T10:00:00.000Z', answer_by: status === 'submitted' ? '2026-11-27T10:00:00.000Z' : null, reapply_from: status === 'declined' ? '2027-02-20T00:00:00.000Z' : null, ...extra },
  eligibility: { ok: false, reason: 'age' },
});

describe('U1: the application status page', () => {
  it('an open application, with the withdraw action and the answer date', () => {
    const v = statusView(app('submitted'), 'UTC')!;
    expect(v.applicationId).toBe(7);
    expect(v.view.title).toContain('You applied for STAY space on 20 Nov');
    expect(v.view.body).toBe('We answer by 27 Nov.');
    expect(v.view.action).toMatchObject({ withdraw: true });
  });
  it('a declined one says when to apply again', () => {
    expect(statusView(app('declined'), 'UTC')!.view.body).toContain('You can apply again from 20 Feb');
  });
  it('a fan who cannot apply gets the one reason; one who can gets the form', () => {
    expect(statusView({ application: null, eligibility: { ok: false, reason: 'account_age', from: '2026-12-10T00:00:00.000Z' } }, 'UTC')!.view.body).toContain('You can apply from 10 Dec');
    expect(statusView({ application: null, eligibility: { ok: false, reason: 'plays', played: 7 } })!.view.body).toBe('You have played 7 so far.');
    expect(statusView({ application: null, eligibility: { ok: true } })).toBeNull();
  });
});

describe('U2: the queue detail shows tier and plays', () => {
  it('a trusted reporter counts twice, the author has quiz plays', () => {
    expect(reporterLine({ id: 'u', handle: 'sol_moa', tier: 'trusted', reliability: 'reliable', led_to_action: 9, of: 10, reason: 'spam', at: '2026-11-24T00:00:00.000Z' })).toBe('@sol_moa · reliable: 9 of 10 upheld · trusted, counts twice');
    expect(reporterLine({ id: 'u', handle: 'kai_lee', tier: 'member', reliability: 'new', led_to_action: 0, of: 0, reason: 'spam', at: '2026-11-24T00:00:00.000Z' })).toBe('@kai_lee · first report');
    expect(authorPanelRows({ id: 'a', handle: 'x', account_age_days: 40, is_new_member: false, sanctions_here: 0, prior_upheld_reports: 1, plays: 23 }).at(-1)).toEqual({ k: 'Quiz plays', v: '23' });
  });
});

describe('the clients call the new routes', () => {
  it('radius, reveal, probation, groups, by handle, application status', async () => {
    await modApi.queueItem('t:message:5', 30);
    await modApi.reveal('t:message:5');
    await adminApi.probation(3, 'u-1', 'extend');
    await adminApi.groups('kpop');
    await adminApi.setGlobalAdminByHandle('@lucie_stay', true);
    await fanApi.applyStatus();
    expect(calls).toEqual([
      { method: 'GET', url: '/api/community/mod/queue?key=t%3Amessage%3A5&radius=30', body: undefined },
      { method: 'POST', url: '/api/community/mod/queue', body: { reveal: 't:message:5' } },
      { method: 'POST', url: '/api/admin/community/staff/probation', body: { space: 3, user: 'u-1', action: 'extend' } },
      { method: 'GET', url: '/api/admin/community/groups?site=kpop', body: undefined },
      { method: 'POST', url: '/api/admin/community/staff', body: { handle: '@lucie_stay', role: 'global_admin' } },
      { method: 'GET', url: '/api/community/apply', body: undefined },
    ]);
  });
});

describe('floors come from lane C', () => {
  it('the console floors are the owner floors', () => {
    expect(KPI_FLOORS).toBe(OWNER_FLOORS);
  });
  it('the Stats tab shows the plan sentence under the floor and the numbers above it', () => {
    const under = renderToStaticMarkup(createElement(StatsTab, { spaceId: 1, memberCount: 3, initial: [] }));
    expect(under).toContain('Numbers will show here when there is enough activity.');
    const rows = [1, 2, 3].map((n) => ({ day: `2026-11-2${n}`, messages: 40, posts: 2, comments: 5, posters: 8, new_members: 1, reports: 0 }));
    const over = renderToStaticMarkup(createElement(StatsTab, { spaceId: 1, memberCount: 120, postedToday: 4, initial: rows, nowMs: Date.parse('2026-11-24T12:00:00Z') }));
    expect(over).toContain('Messages');
    expect(over).not.toContain('enough activity');
  });
});
