// SEO-2 T-09: a guest (no Supabase sign-in cookie) makes no request to /api/cards-bridge/me; a signed-in browser does.
import { afterEach, describe, expect, it, vi } from 'vitest';

import { hasAuthCookie } from './auth-cookie';

describe('hasAuthCookie', () => {
  it('true only for an sb-<ref>-auth-token cookie; true when the cookie cannot be read', () => {
    expect(hasAuthCookie('')).toBe(false);
    expect(hasAuthCookie('theme=dark; other=1')).toBe(false);
    expect(hasAuthCookie('theme=dark; sb-abcdef-auth-token=x')).toBe(true);
    expect(hasAuthCookie('sb-abcdef-auth-token.0=x')).toBe(true);
    expect(hasAuthCookie(null)).toBe(true);
  });
});

describe('useCardsMe', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); vi.doUnmock('react'); });
  async function run(cookie: string): Promise<number> {
    vi.resetModules();
    vi.doMock('react', () => ({ useState: (v: unknown) => [v, () => undefined], useEffect: (f: () => unknown) => { f(); } }));
    const fetchSpy = vi.fn(async () => new Response('{"signedIn":false}'));
    vi.stubGlobal('fetch', fetchSpy);
    vi.stubGlobal('document', { cookie });
    const { useCardsMe } = await import('@/components/cards-bridge/use-cards-me');
    useCardsMe(true);
    return fetchSpy.mock.calls.length;
  }
  it('a guest browser asks nothing', async () => { expect(await run('theme=dark')).toBe(0); });
  it('a browser with the sign-in cookie asks once', async () => { expect(await run('sb-abcdef-auth-token=x')).toBe(1); });
});
