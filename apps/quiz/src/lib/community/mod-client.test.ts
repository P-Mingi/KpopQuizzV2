// COMMUNITY-1, lane D: the browser calls of lib/community/mod-client.ts go to the routes of THIS build. On the anime build the routes live under
// /anime, so a bare '/api/community/...' reaches the root of bunnyverse.org (the hub) and gets its 404 page (found by gifs.spec on the anime build:
// "Block this GIF everywhere" never reached the route). __NEXT_ROUTER_BASEPATH is the constant Next inlines ('' on kpop and the hub).
import { afterEach, describe, expect, it, vi } from 'vitest';

type Api = typeof import('./mod-client');

async function load(base: string | undefined): Promise<{ api: Api; urls: string[] }> {
  vi.resetModules();
  if (base !== undefined) vi.stubEnv('__NEXT_ROUTER_BASEPATH', base);
  const urls: string[] = [];
  vi.stubGlobal('fetch', async (u: string) => { urls.push(u); return new Response(JSON.stringify({ ok: true }), { status: 200 }); });
  return { api: await import('./mod-client'), urls };
}

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.resetModules(); });

const calls = async (api: Api): Promise<void> => {
  await api.fanApi.report({ target_type: 'message', target_id: '88412', reason: 'spam' } as never);
  await api.modApi.blockGif({ provider: 'fixture', id: 'fx-happy-dance', rule: 'R5', reason: 'Used to mock other fandoms.' } as never);
  await api.modApi.act({ space: 1, target_type: 'message', target_id: '88412', actions: [{ action: 'hide' }], rule: 'R5', reason: 'Fan wars.' } as never);
  await api.fanApi.getNotice(684);
};

describe('mod-client addresses', () => {
  it('the anime build: every call is under /anime', async () => {
    const { api, urls } = await load('/anime');
    await calls(api);
    expect(urls).toEqual(['/anime/api/community/reports', '/anime/api/community/mod/gifs/block', '/anime/api/community/mod/actions', '/anime/api/community/notices/684']);
  });
  it('kpop and the hub: the addresses are the same as before (no base path)', async () => {
    const { api, urls } = await load(undefined);
    await calls(api);
    expect(urls).toEqual(['/api/community/reports', '/api/community/mod/gifs/block', '/api/community/mod/actions', '/api/community/notices/684']);
  });
});
