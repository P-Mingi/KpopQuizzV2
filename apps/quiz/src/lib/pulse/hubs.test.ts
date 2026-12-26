import { describe, expect, it } from 'vitest';

import { getPulseHubs } from './hubs';

describe('getPulseHubs', () => {
  it('links the groups with published quizzes only, and nothing when the read fails', async () => {
    const hubs = await getPulseHubs(async () => [{ slug: 'bts', name: 'BTS', quizzes: 4 }, { slug: 'new', name: 'New', quizzes: 0 }]);
    expect([...hubs]).toEqual([['bts', { href: '/bts-quiz', name: 'BTS' }]]);
    expect((await getPulseHubs(async () => { throw new Error('down'); })).size).toBe(0);
  });
});
