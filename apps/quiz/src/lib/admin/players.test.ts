// AD-4: a suspension removes only what was online and remembers it; an older ban is never taken over or lifted; the export names its gaps.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const changed = vi.fn();
vi.mock('@/lib/seo/quiz-freshness', () => ({ onQuizzesChanged: (...a: unknown[]) => changed(...a) }));

import { exportAccount, EXPORT_TABLES } from './players';
import { memoryDb } from './queue-test-db';
import { liftAccount, suspendAccount } from './suspensions';

const U = '11111111-1111-4111-8111-111111111111';
const A = '99999999-9999-4999-8999-999999999999';
const NOW = new Date('2026-12-26T10:00:00.000Z');

const seed = (bannedAt: string | null = null) => ({
  profiles: [{ id: U, banned_at: bannedAt }],
  quizzes: [
    { id: 'q1', creator_id: U, status: 'published', slug: 'a', site_id: 'kpop' },
    { id: 'q2', creator_id: U, status: 'removed', slug: 'b', site_id: 'kpop' },
    { id: 'q3', creator_id: U, status: 'draft', slug: 'c', site_id: 'kpop' },
  ],
  account_suspensions: [] as Record<string, unknown>[],
});
const statuses = (rows: readonly Record<string, unknown>[]) => rows.map((r) => r['status']);
const input = { userId: U, days: 7, reason: ' images interdites ', adminId: A, now: NOW };

beforeEach(() => changed.mockReset());

describe('suspendAccount and liftAccount', () => {
  it('bans at the start instant, removes the online quizzes only, and the lift puts back those only', async () => {
    const { db, tables } = memoryDb(seed());
    expect(await suspendAccount(db, input)).toBe('ok');
    const t = tables;
    expect(t['profiles']![0]!['banned_at']).toBe(NOW.toISOString());
    expect(statuses(t['quizzes']!)).toEqual(['removed', 'removed', 'draft']);
    expect(t['account_suspensions']![0]).toMatchObject({ reason: 'images interdites', ends_at: '2027-01-02T10:00:00.000Z', removed_quiz_ids: ['q1'] });
    t['account_suspensions']![0]!['lifted_at'] = null;
    expect(await liftAccount(db, U, A, NOW)).toBe('ok');
    expect(tables['profiles']![0]!['banned_at']).toBeNull();
    expect(statuses(tables['quizzes']!)).toEqual(['published', 'removed', 'draft']);
  });

  it('refuses an account already banned, and changes nothing', async () => {
    const { db, tables } = memoryDb(seed('2025-01-01T00:00:00Z'));
    expect(await suspendAccount(db, input)).toBe('already_blocked');
    expect(tables['account_suspensions']).toHaveLength(0);
    expect(statuses(tables['quizzes']!)).toEqual(['published', 'removed', 'draft']);
  });

  it('never lifts a ban that is not this suspension', async () => {
    const data = seed('2025-01-01T00:00:00Z');
    data.account_suspensions.push({ id: 1, user_id: U, starts_at: NOW.toISOString(), removed_quiz_ids: ['q2'], lifted_at: null });
    const { db, tables } = memoryDb(data);
    expect(await liftAccount(db, U, A, NOW)).toBe('ok');
    expect(tables['profiles']![0]!['banned_at']).toBe('2025-01-01T00:00:00Z');
    expect(tables['quizzes']![1]!['status']).toBe('removed');
  });

  it('refuses bad input and your own account', async () => {
    const { db } = memoryDb(seed());
    expect(await suspendAccount(db, { ...input, reason: '  ' })).toBe('bad_input');
    expect(await suspendAccount(db, { ...input, days: 3 })).toBe('bad_input');
    expect(await suspendAccount(db, { ...input, userId: A })).toBe('admin');
    expect(await liftAccount(db, U, A, NOW)).toBe('none');
  });
});

describe('exportAccount', () => {
  it('names what it could not read and reads each table by its own column', async () => {
    const { db } = memoryDb(seed());
    const out = await exportAccount(db, U);
    expect(Object.keys(out!['tables'] as object).length).toBeGreaterThan(2);
    expect(out!['not_exported']).toContain('messages privés');
    expect((out!['tables'] as Record<string, unknown[]>)['quizzes']).toHaveLength(3);
    expect(EXPORT_TABLES.find(([t]) => t === 'quizzes')).toEqual(['quizzes', 'creator_id']);
    expect(await exportAccount(db, 'nope')).toBeNull();
  });
});
