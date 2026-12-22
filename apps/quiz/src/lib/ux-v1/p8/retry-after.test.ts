// UX-1 W15 (prototype D): error messages with an action and a delay.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import { reportLimitText, retryAfterMinutes, tryAgainIn } from './retry-after';

const SRC = join(__dirname, '..', '..', '..');
const read = (p: string): string => readFileSync(join(SRC, p), 'utf8');

const q = vi.hoisted(() => ({ rows: [] as { created_at: string }[], calls: [] as unknown[][] }));
vi.mock('@/lib/supabase/server', () => ({
  createServiceRoleClient: () => {
    const chain: Record<string, (...a: unknown[]) => unknown> = {};
    for (const m of ['from', 'select', 'eq', 'gte', 'order']) chain[m] = (...a: unknown[]) => { q.calls.push([m, ...a]); return chain; };
    chain.range = (...a: unknown[]) => { q.calls.push(['range', ...a]); return Promise.resolve({ data: q.rows }); };
    return chain;
  },
}));

describe('the delay of a refused write', () => {
  it('reads Retry-After in seconds or as a date, in whole minutes rounded up', () => {
    expect(retryAfterMinutes('600')).toBe(10);
    expect(retryAfterMinutes('601')).toBe(11);
    expect(retryAfterMinutes('5')).toBe(1);
    expect(retryAfterMinutes('0')).toBe(1);
    const now = Date.parse('2026-12-14T12:00:00Z');
    expect(retryAfterMinutes('Mon, 14 Dec 2026 12:10:00 GMT', now)).toBe(10);
    expect(retryAfterMinutes(null)).toBeNull();
    expect(retryAfterMinutes('soon')).toBeNull();
  });

  it('says it the prototype way', () => {
    expect(reportLimitText('600')).toBe('You sent many reports. Try again in 10 minutes.');
    expect(tryAgainIn(1)).toBe('Try again in 1 minute.');
    // no header: the route's whole window (20 reports an hour)
    expect(reportLimitText(null)).toBe('You sent many reports. Try again in 60 minutes.');
  });

  it('the reports route sends Retry-After from the reporter\'s own rows: the 20th newest leaves the hour then', async () => {
    const { rateCapRetryAfter } = await import('@/lib/verse/moderation');
    const now = Date.parse('2026-12-14T12:00:00Z');
    q.rows = [{ created_at: '2026-12-14T11:10:00Z' }];
    q.calls = [];
    expect(await rateCapRetryAfter('verse_flags', 'reporter', 'u1', 3600, 20, now)).toBe(600);
    expect(q.calls).toContainEqual(['order', 'created_at', { ascending: false }]);
    expect(q.calls).toContainEqual(['range', 19, 19]);
    q.rows = [{ created_at: '2026-12-14T11:00:30Z' }];
    expect(await rateCapRetryAfter('verse_flags', 'reporter', 'u1', 3600, 20, now)).toBe(60);
    q.rows = [];
    expect(await rateCapRetryAfter('verse_flags', 'reporter', 'u1', 3600, 20, now)).toBe(3600);
    const route = read('app/api/verse/flags/route.ts');
    expect(route.match(/return rateLimited\(user\.id\);/g)).toHaveLength(2);
    expect(route).toContain("{ status: 429, headers: { 'Retry-After': String(sec) } }");
  });

  it('the community toasts: likes, reports; the comments of a quiz; the pack opening', () => {
    const actions = read('components/community/ux-v1/actions.tsx');
    expect(actions).toContain("toast(res.status === 503 ? 'Likes are coming soon.' : 'That did not work. Try again.');");
    expect(actions).toContain('toast(res.status === 429 ? reportLimitText(res.retryAfter) :');
    expect(actions).toContain("retryAfter: r.headers.get('Retry-After')");
    expect(actions).not.toContain('Hearts open soon.');
    expect(actions).not.toContain('Try later.');
    expect(read('components/cards/opening-mount.tsx')).toContain("forbidden: 'This account cannot open packs. Contact us from the Help page.'");
  });
});
