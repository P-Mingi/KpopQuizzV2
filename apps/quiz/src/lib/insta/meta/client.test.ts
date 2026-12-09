// INSTA-1 lane D: the Meta client over a stub fetch. No network. The token is an invented literal.
import { describe, expect, it } from 'vitest';

import { FAKE_TOKEN, FAKE_USER } from '../publish/testkit';

import { MetaError, MetaWriteBlocked, createMetaClient } from './client';

import type { FetchLike } from './client';

interface Req { url: string; method: string; headers: Record<string, string>; body: string | undefined }

function stub(answers: Array<{ status?: number; json?: unknown; text?: string } | Error>): { fetch: FetchLike; reqs: Req[] } {
  const reqs: Req[] = [];
  let i = 0;
  const fetch: FetchLike = async (url, init) => {
    reqs.push({ url, method: init?.method ?? 'GET', headers: init?.headers ?? {}, body: init?.body });
    const a = answers[Math.min(i, answers.length - 1)]!;
    i += 1;
    if (a instanceof Error) throw a;
    const status = a.status ?? 200;
    return { ok: status >= 200 && status < 300, status, text: async () => a.text ?? JSON.stringify(a.json ?? {}) };
  };
  return { fetch, reqs };
}

const mk = (s: ReturnType<typeof stub>, allowWrites = true) =>
  createMetaClient({ fetch: s.fetch, userId: FAKE_USER, auth: () => `Bearer ${FAKE_TOKEN}`, secrets: () => [FAKE_TOKEN, FAKE_USER], version: 'v23.0', allowWrites });

describe('meta client: requests', () => {
  it('creates a single image container with a form body, the token only in the header', async () => {
    const s = stub([{ json: { id: '111' } }]);
    expect(await mk(s).createImageContainer('https://x.invalid/a.jpg', 'Hello #kpop')).toBe('111');
    const r = s.reqs[0]!;
    expect(r.method).toBe('POST');
    expect(r.url).toBe(`https://graph.instagram.com/v23.0/${FAKE_USER}/media`);
    expect(r.headers.authorization).toBe(`Bearer ${FAKE_TOKEN}`);
    expect(r.url).not.toContain(FAKE_TOKEN);
    expect(r.body).not.toContain(FAKE_TOKEN);
    expect(new URLSearchParams(r.body).get('image_url')).toBe('https://x.invalid/a.jpg');
    expect(new URLSearchParams(r.body).get('caption')).toBe('Hello #kpop');
  });

  it('builds a carousel: items with is_carousel_item, then the parent with the children list', async () => {
    const s = stub([{ json: { id: 'a' } }, { json: { id: 'b' } }, { json: { id: 'p' } }]);
    const c = mk(s);
    const a = await c.createCarouselItem('https://x.invalid/1.jpg');
    const b = await c.createCarouselItem('https://x.invalid/2.jpg');
    expect(await c.createCarouselParent([a, b], 'cap')).toBe('p');
    expect(new URLSearchParams(s.reqs[0]!.body).get('is_carousel_item')).toBe('true');
    const parent = new URLSearchParams(s.reqs[2]!.body);
    expect(parent.get('media_type')).toBe('CAROUSEL');
    expect(parent.get('children')).toBe('a,b');
  });

  it('a Story is media_type STORIES with no caption', async () => {
    const s = stub([{ json: { id: 's1' } }]);
    await mk(s).createStoryContainer('https://x.invalid/s.jpg');
    const p = new URLSearchParams(s.reqs[0]!.body);
    expect(p.get('media_type')).toBe('STORIES');
    expect(p.has('caption')).toBe(false);
  });

  it('reads the status of a container, the quota, the recent media and the account (all GET, no body)', async () => {
    const s = stub([
      { json: { status_code: 'FINISHED' } },
      { json: { data: [{ quota_usage: 3, config: { quota_total: 50 } }] } },
      { json: { data: [{ id: 'm1', caption: 'c', timestamp: '2026-12-14T10:00:00+0000', permalink: 'https://www.instagram.com/p/x/' }] } },
      { json: { user_id: '1', username: 'invented', account_type: 'BUSINESS', followers_count: 12, media_count: 4 } },
    ]);
    const c = mk(s);
    expect(await c.containerStatus('c1')).toEqual({ status: 'FINISHED', raw: 'FINISHED' });
    expect(await c.publishingLimit()).toEqual({ quotaUsage: 3, quotaTotal: 50 });
    expect((await c.recentMedia(10))[0]!.id).toBe('m1');
    expect((await c.account()).followersCount).toBe(12);
    for (const r of s.reqs) { expect(r.method).toBe('GET'); expect(r.body).toBeUndefined(); expect(r.url).not.toContain(FAKE_TOKEN); }
    expect(s.reqs[0]!.url).toContain('/c1?fields=status_code');
  });

  it('an unknown status code reads as UNKNOWN, never as FINISHED', async () => {
    expect((await mk(stub([{ json: { status_code: 'WEIRD' } }])).containerStatus('c')).status).toBe('UNKNOWN');
    expect((await mk(stub([{ json: {} }])).containerStatus('c')).status).toBe('UNKNOWN');
  });

  it('insights: an empty answer is null, never 0', async () => {
    const s = stub([{ json: { data: [{ name: 'reach', values: [{ value: 7 }] }, { name: 'saved', values: [] }, { name: 'views', total_value: { value: 9 } }] } }]);
    const v = await mk(s).mediaInsights('m1', ['reach', 'saved', 'views']);
    expect(v).toEqual([{ name: 'reach', value: 7 }, { name: 'saved', value: null }, { name: 'views', value: 9 }]);
  });
});

describe('meta client: errors and safety', () => {
  it('parses Meta errors (code, subcode, transient) and removes the token and the account id from the message', async () => {
    const s = stub([{ status: 400, json: { error: { message: `bad token ${FAKE_TOKEN} for ${FAKE_USER}`, type: 'OAuthException', code: 190, error_subcode: 463 } } }]);
    const err = await mk(s).publish('c1').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(MetaError);
    const e = err as MetaError;
    expect(e.info).toMatchObject({ httpStatus: 400, code: 190, subcode: 463, transient: false, type: 'OAuthException' });
    expect(e.message).not.toContain(FAKE_TOKEN);
    expect(e.message).not.toContain(FAKE_USER);
  });

  it('a 500, a 429 and a network failure are transient', async () => {
    for (const a of [{ status: 500, json: { error: { message: 'x' } } }, { status: 429, json: {} }, new Error(`socket closed ${FAKE_TOKEN}`)]) {
      const err = (await mk(stub([a])).containerStatus('c').catch((e: unknown) => e)) as MetaError;
      expect(err.info.transient).toBe(true);
      expect(err.message).not.toContain(FAKE_TOKEN);
    }
  });

  it('a read only client never sends a write: the fetch is not called', async () => {
    const s = stub([{ json: { id: '1' } }]);
    const c = mk(s, false);
    await expect(c.createImageContainer('u', 'c')).rejects.toBeInstanceOf(MetaWriteBlocked);
    await expect(c.createStoryContainer('u')).rejects.toBeInstanceOf(MetaWriteBlocked);
    await expect(c.createCarouselItem('u')).rejects.toBeInstanceOf(MetaWriteBlocked);
    await expect(c.createCarouselParent(['a'], 'c')).rejects.toBeInstanceOf(MetaWriteBlocked);
    await expect(c.publish('c')).rejects.toBeInstanceOf(MetaWriteBlocked);
    expect(s.reqs).toHaveLength(0);
  });

  it('no token means no request', async () => {
    const s = stub([{ json: {} }]);
    const c = createMetaClient({ fetch: s.fetch, userId: FAKE_USER, auth: () => null, version: 'v23.0', allowWrites: true });
    await expect(c.account()).rejects.toBeInstanceOf(MetaError);
    expect(s.reqs).toHaveLength(0);
  });

  it('an answer without an id is an error, not a silent empty id', async () => {
    await expect(mk(stub([{ json: {} }])).createImageContainer('u', 'c')).rejects.toBeInstanceOf(MetaError);
  });
});
