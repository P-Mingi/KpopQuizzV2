// COMMUNITY-1, lane C (CMC), round 4: the routes that wire lane A's answers (R-C-3 card, R-C-6 pin, R-C-7 export) and the Lounge series (R-C-1).
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { fakeDriver, seedWorld, uniqueText } from '@/lib/community/contract-cases';
import { docFromParagraphs } from '@/lib/community/doc-schema';
import { setEffectSender } from '@/lib/community/server/effects';
import { useFilterLists } from '@/lib/community/server/guard';
import { useFakeCommunity } from '@/lib/community/server/rpc';
import { useTestSession } from '@/lib/community/server/session';

import { GET as exportGET } from './me/export/route';
import { GET as cardGET } from './people/[id]/card/route';
import { POST as pinPOST } from './posts/[id]/pin/route';
import { POST as postsPOST } from './spaces/[id]/posts/route';

import type { CaseDriver } from '@/lib/community/contract-cases';
import type { FakeCommunity } from '@/lib/community/fake-store';

const session = vi.hoisted(() => ({ user: null as null | string, level: 'aal2' as 'aal1' | 'aal2' }));
let d: CaseDriver & { store: FakeCommunity };
const as = (key: string | null): void => { session.user = key ? d.world.user[key]! : null; };
const req = (method: string, path: string, body?: unknown): NextRequest => new NextRequest(`http://localhost${path}`, {
  method, headers: { origin: 'https://kpopquiz.org', ...(body !== undefined ? { 'content-type': 'application/json' } : {}) }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
});
const P = (id: string | number): { params: Promise<Record<string, string>> } => ({ params: Promise.resolve({ id: String(id) }) });
const json = async (r: Response): Promise<Record<string, unknown>> => (await r.json()) as Record<string, unknown>;

beforeEach(async () => {
  process.env.NET_COMMUNITY = '1';
  d = fakeDriver() as CaseDriver & { store: FakeCommunity };
  await seedWorld(d);
  useFakeCommunity(d.store);
  setEffectSender(async () => undefined);
  useTestSession(async () => (session.user ? { id: session.user, aal: session.level } : null));
  useFilterLists({ abuse: [], linkAllow: [] });
  session.user = null;
  session.level = 'aal2';
});
afterEach(() => { delete process.env.NET_COMMUNITY; useFakeCommunity(null); useTestSession(null); useFilterLists(null); });

async function newPost(): Promise<number> {
  as('mira');
  const r = await json(await postsPOST(req('POST', '/api/community/spaces/x/posts', { flair: 'Discussion', title: `A talk about eras ${uniqueText('t')}`, body: docFromParagraphs([uniqueText('body')]) }), P(d.world.space.stay)));
  return (r.post as { id: number }).id;
}

describe('POST /api/community/posts/[id]/pin', () => {
  it('a member is refused, staff at aal1 need the second step, staff at aal2 pin and unpin', async () => {
    const id = await newPost();
    as('mira');
    expect((await pinPOST(req('POST', `/api/community/posts/${id}/pin`, { on: true }), P(id))).status).toBe(403);
    as('mingi'); session.level = 'aal1';
    const a1 = await pinPOST(req('POST', `/api/community/posts/${id}/pin`, { on: true }), P(id));
    expect(a1.status).toBe(403);
    expect(await json(a1)).toEqual({ error: 'aal2_required' });
    session.level = 'aal2';
    const on = await json(await pinPOST(req('POST', `/api/community/posts/${id}/pin`, { on: true }), P(id)));
    expect(on.pinned).toContain(id);
    const off = await json(await pinPOST(req('POST', `/api/community/posts/${id}/pin`, { on: false }), P(id)));
    expect(off.pinned).not.toContain(id);
  });
  it('signed out 401, a bad body 400', async () => {
    expect((await pinPOST(req('POST', '/api/community/posts/1/pin', { on: true }), P(1))).status).toBe(401);
    as('mingi');
    expect((await pinPOST(req('POST', '/api/community/posts/1/pin', { on: 'yes' }), P(1))).status).toBe(400);
  });
});

describe('GET /api/community/me/export', () => {
  it('signed out 401; a fan gets their own posts as an attachment; the fourth call in an hour is 429', async () => {
    expect((await exportGET(req('GET', '/api/community/me/export'))).status).toBe(401);
    const id = await newPost();
    const r = await exportGET(req('GET', '/api/community/me/export'));
    expect(r.status).toBe(200);
    expect(r.headers.get('content-disposition')).toContain('attachment');
    const out = await json(r);
    expect((out.posts as Array<{ id: number }>).some((p) => p.id === id)).toBe(true);
    await exportGET(req('GET', '/api/community/me/export'));
    await exportGET(req('GET', '/api/community/me/export'));
    const limited = await exportGET(req('GET', '/api/community/me/export'));
    expect(limited.status).toBe(429);
  });

  it('kq-security L-1: chat flag off, the export is the old body and never calls the DM SQL; chat flag on, it adds the direct messages', async () => {
    as('mira');
    const spy = vi.spyOn(d.store.dm, 'rpc_cm_dm_export');
    const offRes = await exportGET(req('GET', '/api/community/me/export'));
    expect(offRes.status).toBe(200);
    const off = await json(offRes);
    expect(Object.keys(off)).toContain('posts');
    expect(spy).not.toHaveBeenCalled();
    expect(Object.keys(off)).not.toContain('direct_messages');
    expect(Object.keys(off)).not.toContain('friend_requests');
    process.env.NET_COMMUNITY_CHAT = '1';
    try {
      const onRes = await exportGET(req('GET', '/api/community/me/export'));
      expect(onRes.status).toBe(200);
      const on = await json(onRes);
      expect(spy).toHaveBeenCalledTimes(1);
      expect(Object.keys(on)).toEqual(expect.arrayContaining(['direct_messages', 'friend_requests', 'message_preferences']));
    } finally { delete process.env.NET_COMMUNITY_CHAT; }
  });
});

describe('GET /api/community/people/[id]/card', () => {
  it('answers the card of a member, 404 for an unknown account, 400 for a bad id', async () => {
    const ok = await cardGET(req('GET', `/api/community/people/${d.world.user.mira}/card?space=${d.world.space.stay}`), P(d.world.user.mira!));
    expect(ok.status).toBe(200);
    expect(((await json(ok)).card as { author: { handle: string } }).author.handle).toBe('mira_reads');
    expect((await cardGET(req('GET', '/api/community/people/00000000-0000-4000-8000-000000000000/card'), P('00000000-0000-4000-8000-000000000000'))).status).toBe(404);
    expect((await cardGET(req('GET', '/api/community/people/nope/card'), P('nope'))).status).toBe(400);
  });
});

describe('the link of a new post', () => {
  const create = async (title: string, text = 'a short body'): Promise<Record<string, unknown>> => {
    as('mira');
    return json(await postsPOST(req('POST', '/api/community/spaces/x/posts', { flair: 'Discussion', title, body: docFromParagraphs([text]) }), P(d.world.space.stay)));
  };
  it('a post that the filters hold links with ?held=1', async () => {
    // R3 (sasaeng: a hotel near the name of the space): the engine holds it, the author still sees the text. AUTOMOD-1: the S08 example "The
    // hotel set in the new Stray Kids MV" is a false positive the engine no longer holds; this is the hold of engine.test.ts.
    const out = await create(`When is the next fan sign ${uniqueText('a')}`, 'Stray Kids hotel tomorrow');
    expect(out.held).toBe(true);
    expect(String(out.href)).toMatch(/^\/community\/stray-kids\/p\/\d+-[a-z0-9-]+\?held=1$/);
  });
  it('a post that passes links without it', async () => {
    const out = await create(`A calm talk about eras ${uniqueText('b')}`);
    expect(out.held).toBe(false);
    expect(String(out.href)).toMatch(/^\/community\/stray-kids\/p\/\d+-[a-z0-9-]+$/);
  });
});
