// A read of the Name them all set that runs out of time is tried once more, with a signal of its own.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  fail: {} as Record<string, string[]>,
  calls: [] as { table: string; signal: boolean }[],
}));

vi.mock('next/cache', () => ({ unstable_cache: <T,>(fn: T) => fn }));
vi.mock('@/lib/supabase/server', () => ({
  PUBLIC_READ_TIMEOUT_MS: 8_000,
  createServiceRoleClient: () => null,
  createPublicReadClient: () => ({
    from(table: string) {
      const call = { table, signal: false };
      const answer = (): { data: unknown; error: { message: string } | null } => {
        state.calls.push(call);
        const message = state.fail[table]?.shift();
        if (message) return { data: null, error: { message } };
        return table === 'groups'
          ? { data: { id: 1, slug: 'bts', name: 'BTS', fandom_name: 'ARMY' }, error: null }
          : { data: ['RM', 'Jin', 'Suga', 'J-Hope', 'Jimin', 'V', 'Jungkook'].map((name, ord) => ({ name, name_romanized: null, name_hangul: null, ord, birth_date: '1995-01-01' })), error: null };
      };
      const q: Record<string, unknown> = {};
      for (const m of ['select', 'eq', 'is', 'order']) q[m] = () => q;
      q.abortSignal = () => { call.signal = true; return q; };
      q.maybeSingle = () => Promise.resolve(answer());
      q.then = (done: (v: unknown) => unknown) => Promise.resolve(answer()).then(done);
      return q;
    },
  }),
}));

import { getNameAllSet } from './server';

const TIMEOUT = 'TimeoutError: The operation was aborted due to timeout';

beforeEach(() => { state.fail = {}; state.calls = []; });

describe('Name them all set: a slow read', () => {
  it('reads once when the database answers', async () => {
    expect((await getNameAllSet('bts'))?.members).toHaveLength(7);
    expect(state.calls).toEqual([{ table: 'groups', signal: false }, { table: 'idols', signal: false }]);
  });

  it('tries each read once more after a timeout, with its own signal', async () => {
    state.fail = { groups: [TIMEOUT], idols: [TIMEOUT] };
    expect((await getNameAllSet('bts'))?.members).toHaveLength(7);
    expect(state.calls.map((c) => [c.table, c.signal])).toEqual([['groups', false], ['groups', true], ['idols', false], ['idols', true]]);
  });

  it('still fails closed after a second timeout', async () => {
    state.fail = { groups: [TIMEOUT, TIMEOUT] };
    await expect(getNameAllSet('bts')).rejects.toThrow('group read');
    expect(state.calls).toHaveLength(2);
  });

  it('does not try again after another error', async () => {
    state.fail = { idols: ['permission denied for table idols'] };
    await expect(getNameAllSet('bts')).rejects.toThrow('idols read');
    expect(state.calls).toHaveLength(2);
  });
});
