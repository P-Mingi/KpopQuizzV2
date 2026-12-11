// ADS-READY-1 part B: the strict Team lookup of the side ad route. Not tied to the UX v12 flag, and a read error is "unknown" (it throws), never "no".
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const db = { rows: [] as Array<{ user_id: string; active: boolean }>, error: null as null | { message: string; code?: string }, status: 200, asked: [] as string[] };

vi.mock('@/lib/supabase/server', () => ({
  createServiceRoleClient: () => ({
    from: (table: string) => {
      db.asked.push(table);
      const filters: Record<string, unknown> = {};
      const q = {
        select: () => q,
        eq: (k: string, v: unknown) => { filters[k] = v; return q; },
        limit: async () => ({ data: db.error ? null : db.rows.filter((r) => Object.entries(filters).every(([k, v]) => (r as Record<string, unknown>)[k] === v)), error: db.error, status: db.status }),
      };
      return q;
    },
  }),
}));

beforeEach(() => { vi.resetModules(); db.rows = []; db.error = null; db.status = 200; db.asked = []; });
afterEach(() => vi.unstubAllEnvs());

describe('isTeamAccountStrict', () => {
  it('true for an active Team account, false for a fan and for a retired account, with the UX v12 flag OFF', async () => {
    vi.stubEnv('NEXT_PUBLIC_UX_V12', '');
    db.rows = [{ user_id: 'team-1', active: true }, { user_id: 'old-1', active: false }];
    const { isTeamAccountStrict } = await import('./quiz-side-ad-team');
    expect(await isTeamAccountStrict('team-1')).toBe(true);
    expect(await isTeamAccountStrict('fan-1')).toBe(false);
    expect(await isTeamAccountStrict('old-1')).toBe(false);
    expect(db.asked.every((t) => t === 'editorial_accounts')).toBe(true);
  });
  it('a read error is unknown: it throws (the route then answers not eligible)', async () => {
    db.error = { message: 'boom', code: 'XX000' }; db.status = 500;
    const { isTeamAccountStrict } = await import('./quiz-side-ad-team');
    await expect(isTeamAccountStrict('team-1')).rejects.toThrow('team_lookup_failed');
  });
  it('a table that does not exist yet means there is no Team account', async () => {
    db.error = { message: 'relation "public.editorial_accounts" does not exist', code: '42P01' }; db.status = 404;
    const { isTeamAccountStrict } = await import('./quiz-side-ad-team');
    expect(await isTeamAccountStrict('team-1')).toBe(false);
  });
});
