// CM-1b OPS5: with no Supabase session cookie the nav dot and the viewer island make no request at all (one function invocation less per page view).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const AUTH_COOKIE = 'sb-testproject-auth-token=x; other=1';

let fetchSpy: ReturnType<typeof vi.fn>;
function stubBrowser(cookie: string, me: unknown): void {
  fetchSpy = vi.fn(async () => ({ ok: true, json: async () => me }));
  vi.stubGlobal('fetch', fetchSpy);
  vi.stubGlobal('document', { cookie });
}

beforeEach(() => { vi.resetModules(); });
afterEach(() => { vi.unstubAllGlobals(); });

describe('the nav dot', () => {
  it('makes no request for a guest and shows no dot', async () => {
    stubBrowser('theme=dark', { signed_in: true, spaces: [{ unread_dot: true }] });
    const { read } = await import('./nav-dot');
    expect(await read()).toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
  it('reads /api/community/me once with a session cookie', async () => {
    stubBrowser(AUTH_COOKIE, { signed_in: true, spaces: [{ unread_dot: true }] });
    const { read } = await import('./nav-dot');
    expect(await read()).toBe(true);
    expect(await read()).toBe(true);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(String(fetchSpy.mock.calls[0]![0])).toContain('/api/community/me');
  });
});

describe('the viewer island', () => {
  it('is a guest with no request when there is no session cookie', async () => {
    stubBrowser('', { signed_in: true, spaces: [] });
    const { readViewer } = await import('./viewer');
    expect(await readViewer(false)).toEqual({ status: 'guest', gifsOn: false, chatOn: false });
    expect(await readViewer(true)).toEqual({ status: 'guest', gifsOn: false, chatOn: false });
    expect(fetchSpy).not.toHaveBeenCalled();
  });
  it('asks the server once with a session cookie, and keeps the labels flag', async () => {
    stubBrowser(AUTH_COOKIE, { signed_in: true, spaces: [], gifs: { on: true }, chat_on: true });
    const { readViewer } = await import('./viewer');
    const v = await readViewer(true);
    expect(v.status).toBe('in');
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(String(fetchSpy.mock.calls[0]![0])).toContain('/api/community/me?labels=1');
  });
  it('a signed-out answer from the server is a guest', async () => {
    stubBrowser(AUTH_COOKIE, { signed_in: false, chat_on: true });
    const { readViewer } = await import('./viewer');
    expect(await readViewer(false)).toEqual({ status: 'guest', gifsOn: false, chatOn: true });
  });
});

describe('CM-1b CMB10: one /api/community/me per page for a signed-in member', () => {
  it('the nav dot and the viewer island share one request; a refresh and the labels variant are their own', async () => {
    stubBrowser(AUTH_COOKIE, { signed_in: true, spaces: [{ unread_dot: true }], gifs: { on: false }, chat_on: false });
    const { read } = await import('./nav-dot');
    const { readViewer } = await import('./viewer');
    const [dot, viewer] = await Promise.all([read(), readViewer(false)]);
    expect(dot).toBe(true);
    expect(viewer.status).toBe('in');
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    await readViewer(false, true); // refresh after a join
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    await readViewer(true); // Settings: its own variant
    expect(fetchSpy).toHaveBeenCalledTimes(3);
    expect(String(fetchSpy.mock.calls[2]![0])).toContain('/api/community/me?labels=1');
  });
  it('a later page load (after the sharing window) asks again', async () => {
    stubBrowser(AUTH_COOKIE, { signed_in: true, spaces: [] });
    const { sharedMe } = await import('@/lib/community/me-shared');
    const t = Date.now();
    await sharedMe(t);
    await sharedMe(t + 1000);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    await sharedMe(t + 4000);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });
});
