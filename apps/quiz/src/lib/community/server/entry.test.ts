// CM-1b UX1: an entry point shows only for a space with status open AND access open (an invite-only beta space is not an entry).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const spaces: Record<string, { status: string; access: string } | null> = {};

vi.mock('./rpc', () => ({
  cmAnon: () => ({
    async call(name: string, args: { p_slug?: string }) {
      if (name === 'cm_get_space') {
        const s = spaces[args.p_slug ?? ''];
        return s ? { space: { id: 1, slug: args.p_slug, name: 'Name', kind: 'fandom', member_count: 12, fandom_name: null, ...s } } : null;
      }
      if (name === 'cm_request_board') return { rows: [] };
      throw new Error(`unexpected ${name}`);
    },
  }),
}));

import { communityEntry, entryOpen } from './entry';

describe('entryOpen', () => {
  it('needs status open and access open', () => {
    expect(entryOpen({ status: 'open', access: 'open' })).toBe(true);
    expect(entryOpen({ status: 'open', access: 'invite' })).toBe(false);
    expect(entryOpen({ status: 'resting', access: 'open' })).toBe(false);
    expect(entryOpen({ status: 'closed', access: 'invite' })).toBe(false);
  });
});

describe('communityEntry', () => {
  beforeEach(() => { vi.stubEnv('NET_COMMUNITY', '1'); for (const k of Object.keys(spaces)) delete spaces[k]; });
  afterEach(() => { vi.unstubAllEnvs(); });

  it('is the own space when it is open to everyone', async () => {
    spaces['stray-kids'] = { status: 'open', access: 'open' };
    const e = await communityEntry('kpop', 'stray-kids', 'Stray Kids');
    expect(e?.space.lounge).toBe(false);
  });

  it('falls to the Lounge when the own space is invite-only beta', async () => {
    spaces['stray-kids'] = { status: 'open', access: 'invite' };
    spaces['lounge'] = { status: 'open', access: 'open' };
    const e = await communityEntry('kpop', 'stray-kids', 'Stray Kids');
    expect(e?.space.lounge).toBe(true);
  });

  it('shows nothing when the Lounge is invite-only beta too', async () => {
    spaces['stray-kids'] = { status: 'open', access: 'invite' };
    spaces['lounge'] = { status: 'open', access: 'invite' };
    expect(await communityEntry('kpop', 'stray-kids', 'Stray Kids')).toBeNull();
  });

  it('shows nothing with NET_COMMUNITY off', async () => {
    vi.stubEnv('NET_COMMUNITY', '');
    spaces['stray-kids'] = { status: 'open', access: 'open' };
    expect(await communityEntry('kpop', 'stray-kids', 'Stray Kids')).toBeNull();
  });
});
