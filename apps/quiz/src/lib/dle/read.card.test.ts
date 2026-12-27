// COUTS-1 (F3): readDlePoolForCard tells a game that is off (null) from a read that failed (thrown, the build included), so the hub card can fail closed.
import { afterEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ answer: { data: null as unknown, error: null as { message: string } | null } }));
vi.mock('next/cache', () => ({ unstable_cache: (fn: (...a: unknown[]) => unknown) => fn }));
vi.mock('@/lib/supabase/server', () => ({ createPublicReadClient: () => ({ rpc: async () => state.answer }) }));

import { readDlePoolForCard } from './read';

afterEach(() => { vi.unstubAllEnvs(); });

describe('readDlePoolForCard', () => {
  it('a pool is returned', async () => {
    state.answer = { data: { entities: [], attributes: [] }, error: null };
    expect(await readDlePoolForCard('kpopdle-idol')).toMatchObject({ entities: [], attributes: [] });
  });

  it('a game that is off answers null', async () => {
    state.answer = { data: null, error: { message: 'dle_pool_too_small: 3' } };
    expect(await readDlePoolForCard('kpopdle-idol')).toBeNull();
  });

  it('a failed read or an unreadable answer throws, during the build too', async () => {
    vi.stubEnv('NEXT_PHASE', 'phase-production-build');
    state.answer = { data: null, error: { message: 'timeout' } };
    await expect(readDlePoolForCard('kpopdle-idol')).rejects.toThrow('timeout');
    state.answer = { data: [{ id: 1 }], error: null };
    await expect(readDlePoolForCard('kpopdle-idol')).rejects.toThrow('unreadable');
  });
});
