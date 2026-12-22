// SOCIAL-1 S1d: the feed route answers a real 404 before any read for an unknown board, a path without .xml, or another site;
// a known board gets RSS, noindex and a short edge cache.
import { afterEach, describe, expect, it, vi } from 'vitest';

const feedXml = vi.fn(async (board: string) => `<rss>${board}</rss>`);
vi.mock('@/lib/social/feed', () => ({ feedXml: (b: string) => feedXml(b), FEED_TTL: 300 }));
const site = vi.hoisted(() => ({ id: 'kpop' }));
vi.mock('@/lib/site/registry', () => ({ get SITE_ID() { return site.id; } }));

const { GET } = await import('./route');
const call = (board: string): Promise<Response> => GET(new Request(`https://kpopquiz.org/feeds/pinterest/${board}`), { params: Promise.resolve({ board }) });

afterEach(() => { feedXml.mockClear(); site.id = 'kpop'; });

describe('GET /feeds/pinterest/<board>.xml', () => {
  it('serves a known board as RSS, noindex, cached five minutes at the edge', async () => {
    const res = await call('bts-quiz.xml');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/rss+xml; charset=utf-8');
    expect(res.headers.get('x-robots-tag')).toBe('noindex');
    expect(res.headers.get('cache-control')).toBe('public, max-age=0, s-maxage=300, stale-while-revalidate=600');
    expect(await res.text()).toBe('<rss>bts-quiz</rss>');
  });
  it.each(['twice-quiz.xml', 'bts-quiz', 'bts-quiz.rss', 'BTS-QUIZ.xml', '..%2Fx.xml'])('404 before any read: %s', async (b) => {
    const res = await call(b);
    expect(res.status).toBe(404);
    expect(res.headers.get('x-robots-tag')).toBe('noindex');
    expect(feedXml).not.toHaveBeenCalled();
  });
  it('404 on the anime and hub builds', async () => {
    site.id = 'anime';
    expect((await call('bts-quiz.xml')).status).toBe(404);
    site.id = 'hub';
    expect((await call('bts-quiz.xml')).status).toBe(404);
    expect(feedXml).not.toHaveBeenCalled();
  });
  it('a database error is a 503 that is never cached, not an empty feed', async () => {
    feedXml.mockRejectedValueOnce(new Error('down'));
    const res = await call('kpop-games.xml');
    expect(res.status).toBe(503);
    expect(res.headers.get('cache-control')).toBe('no-store');
  });
});
