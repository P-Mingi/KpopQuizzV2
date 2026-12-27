// COUTS-1 (F3 of the 2026-12-27 SEO review): a Kpopdle pool that cannot be read hides the card for this render only, with the short revalidate
// of failClosed; a pool read that works, with or without the group, and a game that is off, do not shorten the hub.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ pool: null as unknown, fail: null as Error | null }));
const failClosed = vi.fn(async () => undefined);
vi.mock('next/cache', () => ({ unstable_cache: (fn: (...a: unknown[]) => unknown) => fn }));
vi.mock('@/lib/ux-v1/p3/reads', () => ({ failClosed: (...a: unknown[]) => failClosed(...(a as [])) }));
vi.mock('@/lib/passerelles/open', () => ({ hubGameOpen: () => true }));
vi.mock('@/lib/dle/read', () => ({ readDlePoolForCard: async () => { if (state.fail) throw state.fail; return state.pool; } }));
vi.mock('@/components/hub/dle/dle-avatar', () => ({ parentName: (_g: unknown, _k: unknown, attrs: { group?: string }) => attrs.group ?? null }));

import { kpopdleGroup } from './kpopdle-group';

beforeEach(() => { failClosed.mockClear(); state.pool = null; state.fail = null; });

describe('kpopdleGroup, fail-closed', () => {
  it('an unread pool: no card, and the page is shortened', async () => {
    state.fail = new Error('dle_pool: unreadable answer');
    expect(await kpopdleGroup('BTS', 7)).toBeNull();
    expect(failClosed).toHaveBeenCalledWith('kpopdle group card', ['kpopdle:pool']);
  });

  it('a read pool: the card when the group is in it, nothing shortened either way', async () => {
    state.pool = { entities: [{ attrs: { group: 'BTS' } }, { attrs: { group: 'TWICE' } }] };
    expect(await kpopdleGroup('BTS', 7)).not.toBeNull();
    expect(await kpopdleGroup('ITZY', 5)).toBeNull();
    expect(failClosed).not.toHaveBeenCalled();
  });

  it('a game that is off: no card, nothing shortened', async () => {
    expect(await kpopdleGroup('BTS', 7)).toBeNull();
    expect(failClosed).not.toHaveBeenCalled();
  });

  it('stays without a card when failClosed itself fails', async () => {
    state.fail = new Error('timeout');
    failClosed.mockRejectedValueOnce(new Error('no cache'));
    expect(await kpopdleGroup('BTS', 7)).toBeNull();
  });
});
