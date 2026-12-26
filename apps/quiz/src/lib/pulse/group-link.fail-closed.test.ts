// COUTS-1: a hub lives 3 hours, so a failed read of the latest Pulse must not leave the hub without its link for 3 hours: the render is
// served with the 60 s revalidate of failClosed (lib/ux-v1/p3/reads.ts). A good read, with or without the group, does not shorten it.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const failClosed = vi.fn(async () => undefined);
vi.mock('@/lib/ux-v1/p3/reads', () => ({ failClosed: (...a: unknown[]) => failClosed(...(a as [])) }));

import { getPulseGroupLink } from './group-link';

const latest = async () => ({ month: '2026-12', monthLabel: 'December 2026', groups: ['bts'] });

beforeEach(() => { failClosed.mockClear(); });

describe('getPulseGroupLink, fail-closed', () => {
  it('shortens the page on a failed read, and gives no link', async () => {
    expect(await getPulseGroupLink('bts', 'BTS', async () => { throw new Error('down'); })).toBeNull();
    expect(failClosed).toHaveBeenCalledWith('pulse group link', ['pulse:latest']);
  });

  it('does not shorten the page on a good read', async () => {
    await getPulseGroupLink('bts', 'BTS', latest);
    await getPulseGroupLink('txt', 'TXT', latest);
    await getPulseGroupLink('bts', 'BTS', async () => null);
    expect(failClosed).not.toHaveBeenCalled();
  });

  it('stays a page without a link when failClosed itself fails', async () => {
    failClosed.mockRejectedValueOnce(new Error('no cache'));
    expect(await getPulseGroupLink('bts', 'BTS', async () => { throw new Error('down'); })).toBeNull();
  });
});
