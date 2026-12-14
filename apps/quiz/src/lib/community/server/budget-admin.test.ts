// AUTOMOD-1b R5: the owner console replay passes the live cap of its channel (spied; no wall time is read).
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useFilterReader } from '../filters/load';
import { fakeDriver, seedWorld } from '../contract-cases';

import { adminDispatch, useGroupsReader } from './admin-handlers';
import { useFakeCommunity } from './rpc';

const seen: Array<{ channel: string; budgetMs: number | undefined }> = [];
vi.mock('../filters', async (importActual) => {
  const real = await importActual<typeof import('../filters')>();
  return { ...real, filterText: (text: string, ctx: { channel: string; budgetMs?: number }) => { seen.push({ channel: ctx.channel, budgetMs: ctx.budgetMs }); return real.filterText(text, ctx as never); } };
});

let d: ReturnType<typeof fakeDriver>;
beforeEach(async () => {
  vi.stubEnv('NET_COMMUNITY', '1');
  d = fakeDriver();
  await seedWorld(d);
  useFakeCommunity(d.store);
  useFilterReader({ data: async () => ({ terms: { abuse: [{ term: 'bitch', action: 'block' }], rows: [{ term: 'dating', lang: 'EN', category: 'private_life', action: 'hold', nearName: true }, { term: 'hotel', lang: 'EN', category: 'sasaeng', action: 'hold', nearName: true }] }, linkAllow: [{ domain: 'kpopquiz.org', site: 'all' }] }), space: async () => ({ names: ['Felix', 'Stray Kids'], titles: ['Hotel Del Luna'] }) });
  seen.length = 0;
});
afterEach(() => { useFakeCommunity(null); useFilterReader(null); useGroupsReader(null); vi.unstubAllEnvs(); });

describe('the filters tester', () => {
  it('passes the cap of the channel (10 ms up to 1000 characters, the most a sentence has)', async () => {
    const go = async (body: unknown): Promise<number> => {
      const req = new NextRequest('http://localhost/api/admin/community/filters/test', { method: 'POST', headers: { host: 'localhost', origin: 'http://localhost', 'content-type': 'application/json' }, body: JSON.stringify(body) });
      return (await adminDispatch('POST', req, ['filters', 'test'], d.world.user.mingi!)).status;
    };
    expect(await go({ sentence: 'hello there', space: d.world.space.stay })).toBe(200);
    expect(await go({ sentence: 'hello there '.repeat(83), channel: 'board', space: d.world.space.stay })).toBe(200);
    expect(seen.map((s) => [s.channel, s.budgetMs])).toEqual([['chat', 10], ['board', 10]]);
  });
});
