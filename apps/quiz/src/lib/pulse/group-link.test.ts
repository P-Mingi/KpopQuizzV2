import { describe, expect, it } from 'vitest';

import { getPulseGroupLink } from './group-link';

const latest = async () => ({ month: '2026-12', monthLabel: 'December 2026', groups: ['bts'] });

describe('getPulseGroupLink', () => {
  it('links a group of the latest report, with its month', async () => {
    expect(await getPulseGroupLink('bts', 'BTS', latest)).toEqual({ href: '/data/pulse/2026-12', label: 'BTS in the K-pop Pulse, December 2026' });
  });

  it('gives no link for another group, no report, or a failed read', async () => {
    expect(await getPulseGroupLink('txt', 'TXT', latest)).toBeNull();
    expect(await getPulseGroupLink('bts', 'BTS', async () => null)).toBeNull();
    expect(await getPulseGroupLink('bts', 'BTS', async () => { throw new Error('down'); })).toBeNull();
    expect(await getPulseGroupLink('bts', 'BTS')).toBeNull(); // no database here: the default read fails soft
  });
});
