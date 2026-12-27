// AD-4: a suspension removes only what was online and remembers it; an older ban is never taken over or lifted; the export names its gaps.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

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
    const { db, tables, bans } = memoryDb(seed());
    expect(await suspendAccount(db, input)).toBe('ok');
    const t = tables;
    expect(t['profiles']![0]!['banned_at']).toBe(NOW.toISOString());
    expect(statuses(t['quizzes']!)).toEqual(['removed', 'removed', 'draft']);
    expect(bans).toEqual([[U, '168h']]);
    expect(t['account_suspensions']![0]).toMatchObject({ reason: 'images interdites', ends_at: '2027-01-02T10:00:00.000Z', removed_quiz_ids: ['q1'] });
    t['account_suspensions']![0]!['lifted_at'] = null;
    expect(await liftAccount(db, U, A, NOW)).toBe('ok');
    expect(tables['profiles']![0]!['banned_at']).toBeNull();
    expect(bans).toEqual([[U, '168h'], [U, 'none']]);
    expect(statuses(tables['quizzes']!)).toEqual(['published', 'removed', 'draft']);
  });

  it('refuses an account already banned, and changes nothing', async () => {
    const { db, tables, bans } = memoryDb(seed('2025-01-01T00:00:00Z'));
    expect(await suspendAccount(db, input)).toBe('already_blocked');
    expect(bans).toEqual([]);
    expect(tables['account_suspensions']).toHaveLength(0);
    expect(statuses(tables['quizzes']!)).toEqual(['published', 'removed', 'draft']);
  });

  it('never lifts a ban that is not this suspension', async () => {
    const data = seed('2025-01-01T00:00:00Z');
    data.account_suspensions.push({ id: 1, user_id: U, starts_at: NOW.toISOString(), removed_quiz_ids: ['q2'], lifted_at: null });
    const { db, tables, bans } = memoryDb(data);
    expect(await liftAccount(db, U, A, NOW)).toBe('ok');
    // The older ban stays, on the profile and on the sign-in.
    expect(bans).toEqual([]);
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
    expect(out!['email']).toBe('player@example.test');
    expect(EXPORT_TABLES.find((t) => t.table === 'quizzes')).toMatchObject({ by: 'creator_id', key: 'id' });
    expect(await exportAccount(db, 'nope')).toBeNull();
  });
});

describe('a suspension that fails on the way', () => {
  it('closes the line with no removed quiz when the ban cannot be written', async () => {
    const { db, tables, bans } = memoryDb(seed(), { update: (t, p) => t === 'profiles' && p['banned_at'] === NOW.toISOString() });
    expect(await suspendAccount(db, input)).toBe('failed');
    expect(tables['account_suspensions']![0]).toMatchObject({ lifted_at: NOW.toISOString(), lift_kind: 'manual', removed_quiz_ids: [] });
    expect(statuses(tables['quizzes']!)).toEqual(['published', 'removed', 'draft']);
    expect(bans).toEqual([]);
  });

  it('keeps no quiz on the line when the removal fails', async () => {
    const { db, tables } = memoryDb(seed(), { update: (t, p) => t === 'quizzes' && p['status'] === 'removed' });
    expect(await suspendAccount(db, input)).toBe('failed');
    expect(tables['account_suspensions']![0]!['removed_quiz_ids']).toEqual([]);
  });

  it('puts a removal back when it cannot be written on the line', async () => {
    const { db, tables } = memoryDb(seed(), { update: (t, p) => t === 'account_suspensions' && Array.isArray(p['removed_quiz_ids']) });
    expect(await suspendAccount(db, input)).toBe('failed');
    expect(statuses(tables['quizzes']!)).toEqual(['published', 'removed', 'draft']);
  });

  it('says when the sign-in could not be blocked, and keeps a lift open when it cannot be opened again', async () => {
    const faults = { auth: true };
    const { db, tables } = memoryDb(seed(), faults);
    expect(await suspendAccount(db, input)).toBe('ok_session_kept');
    tables['account_suspensions']![0]!['lifted_at'] = null;
    expect(await liftAccount(db, U, A, NOW)).toBe('failed');
    expect(tables['account_suspensions']![0]!['lifted_at']).toBeNull();
  });

  it('asks Auth for a hundred years when there is no end', async () => {
    const { db, bans } = memoryDb(seed());
    await suspendAccount(db, { ...input, days: null });
    expect(bans).toEqual([[U, '876000h']]);
  });
});

describe('the columns of the export', () => {
  const root = join(__dirname, '../../../../..');
  const sql = ['supabase/migrations', 'docs/pending-migrations'].flatMap((dir) => readdirSync(join(root, dir), { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('.sql') && !f.toLowerCase().includes('rollback'))
    .map((f) => readFileSync(join(root, dir, f), 'utf8').replace(/--[^\n]*/g, ''))).join('\n');

  it.each(EXPORT_TABLES)('$table: each one is in the SQL of the table, and the pages follow a unique key', ({ table, key, columns }) => {
    const created = [...sql.matchAll(new RegExp(`create\\s+table\\s+(?:if\\s+not\\s+exists\\s+)?(?:public\\.)?${table}\\s*\\(([\\s\\S]*?)\\)\\s*;`, 'gi'))].map((m) => m[1]).join('\n');
    const added = [...sql.matchAll(new RegExp(`alter\\s+table\\s+(?:if\\s+exists\\s+)?(?:only\\s+)?(?:public\\.)?${table}\\b([^;]*);`, 'gi'))].map((m) => m[1]).join('\n');
    expect(created.length).toBeGreaterThan(0);
    for (const column of columns.split(', ')) {
      expect(new RegExp(`(^|[,(])\\s*${column}\\s|add\\s+column\\s+(if\\s+not\\s+exists\\s+)?${column}\\b`, 'im').test(`${created}\n${added}`), `${table}.${column}`).toBe(true);
    }
    expect(columns.split(', ')).toContain(key);
    expect(columns).not.toMatch(/reporter_hash|anon_id|created_by|lifted_by|sender_id/);
  });
});
