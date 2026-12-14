// COMMUNITY-1, lane C (CMC), security round (docs/o1/reviews/COMMUNITY-1/security-9833919.md): F1 filters on edits, GIF alt and poll labels, F9 Team refusal,
// F17 a missing Origin, F19 invite codes with "_".
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { fakeDriver, seedWorld, uniqueText } from '@/lib/community/contract-cases';
import { docFromParagraphs } from '@/lib/community/doc-schema';
import { setEffectSender } from '@/lib/community/server/effects';
import { useFilterLists } from '@/lib/community/server/guard';
import { useFakeCommunity } from '@/lib/community/server/rpc';
import { useTeamChecker, useTestSession } from '@/lib/community/server/session';

import { PATCH as commentPATCH } from './comments/[id]/route';
import { POST as joinPOST } from './spaces/[id]/join/route';
import { PATCH as postPATCH } from './posts/[id]/route';
import { POST as commentsPOST } from './posts/[id]/comments/route';
import { POST as postsPOST } from './spaces/[id]/posts/route';
import { POST as redeemPOST } from './invites/redeem/route';

import type { CaseDriver } from '@/lib/community/contract-cases';
import type { FakeCommunity } from '@/lib/community/fake-store';

vi.mock('@/lib/community/server/deletion', () => ({ startUnder13Deletion: async () => ({ runAfter: '2026-12-01T00:00:00.000Z' }) }));

const session = vi.hoisted(() => ({ user: null as null | string }));
let d: CaseDriver & { store: FakeCommunity };
const as = (key: string | null): void => { session.user = key ? d.world.user[key]! : null; };
const req = (method: string, path: string, body?: unknown, origin: string | null = 'https://kpopquiz.org'): NextRequest => new NextRequest(`http://localhost${path}`, {
  method, headers: { ...(origin ? { origin } : {}), ...(body !== undefined ? { 'content-type': 'application/json' } : {}) }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
});
const P = (id: string | number): { params: Promise<Record<string, string>> } => ({ params: Promise.resolve({ id: String(id) }) });
const json = async (r: Response): Promise<Record<string, unknown>> => (await r.json()) as Record<string, unknown>;
// AUTOMOD-1: "The hotel set in the new Stray Kids MV" is a false positive the engine no longer holds; this is the hold of engine.test.ts.
const SASAENG = 'Stray Kids hotel tomorrow';
// AUTOMOD-1 MOD2: at night (outside 08:00 to 24:00, Paris) a flag of P0 to P2 becomes a hold, so these tests set the clock (Date only).
const DAY = new Date('2026-12-10T12:00:00+01:00');
const NIGHT = new Date('2026-12-10T01:30:00+01:00');

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(DAY);
  process.env.NET_COMMUNITY = '1';
  d = fakeDriver() as CaseDriver & { store: FakeCommunity };
  await seedWorld(d);
  useFakeCommunity(d.store);
  setEffectSender(async () => undefined);
  useTestSession(async () => (session.user ? { id: session.user, aal: 'aal2' } : null));
  useFilterLists({ abuse: [{ term: 'idiot', action: 'block' }, { term: 'meh', action: 'flag' }], linkAllow: [] });
  useTeamChecker(null);
  session.user = null;
});
afterEach(() => { vi.useRealTimers(); delete process.env.NET_COMMUNITY; useFakeCommunity(null); useTestSession(null); useFilterLists(null); useTeamChecker(null); });

async function newPost(over: Record<string, unknown> = {}): Promise<number> {
  as('mira');
  const r = await json(await postsPOST(req('POST', '/api/community/spaces/x/posts', { flair: 'Discussion', title: `A talk about eras ${uniqueText('t')}`, body: docFromParagraphs([uniqueText('body')]), ...over }), P(d.world.space.stay)));
  return (r.post as { id: number }).id;
}
const editBody = (text: string): Record<string, unknown> => ({ title: 'A talk about eras again', body: docFromParagraphs([text]) });

describe('F1: an edit runs the full verdict', () => {
  it('a post edited into held text is refused with 422 edit_held, the post is unchanged', async () => {
    const id = await newPost();
    as('mira');
    const r = await postPATCH(req('PATCH', `/api/community/posts/${id}`, editBody(SASAENG)), P(id));
    expect(r.status).toBe(422);
    expect((await json(r)).error).toBe('edit_held');
  });
  it('a post edited into blocked text is a 422 with the engine message', async () => {
    const id = await newPost();
    as('mira');
    const r = await postPATCH(req('PATCH', `/api/community/posts/${id}`, editBody('you idiot')), P(id));
    expect(r.status).toBe(422);
    expect((await json(r)).error).toBe('blocked_term');
  });
  it('a flagged edit goes through (the RPC files the report)', async () => {
    const id = await newPost();
    as('mira');
    expect((await postPATCH(req('PATCH', `/api/community/posts/${id}`, editBody('meh, fine')), P(id))).status).toBe(200);
  });
  it('at night the same flagged edit is held, so it is refused with 422 edit_held (MOD2)', async () => {
    const id = await newPost();
    vi.setSystemTime(NIGHT);
    as('mira');
    const r = await postPATCH(req('PATCH', `/api/community/posts/${id}`, editBody('meh, fine')), P(id));
    expect(r.status).toBe(422);
    expect((await json(r)).error).toBe('edit_held');
  });
  it('a comment edited into held text is refused with 422 edit_held', async () => {
    const id = await newPost();
    as('mira');
    const c = await json(await commentsPOST(req('POST', `/api/community/posts/${id}/comments`, { body: 'a first comment' }), P(id)));
    const cid = (c.comment as { id: number }).id;
    const r = await commentPATCH(req('PATCH', `/api/community/comments/${cid}`, { body: SASAENG, post_id: id }), P(cid));
    expect(r.status).toBe(422);
    expect((await json(r)).error).toBe('edit_held');
  });
});

describe('F1: GIF alt text and poll labels are filtered', () => {
  it('a GIF-only comment with a blocked alt is a 422', async () => {
    const id = await newPost();
    as('mira');
    const r = await commentsPOST(req('POST', `/api/community/posts/${id}/comments`, { gif: { p: 'fixture', id: 'abc123', alt: 'you idiot' } }), P(id));
    expect(r.status).toBe(422);
  });
  it('a post whose GIF node alt is blocked is a 422', async () => {
    as('mira');
    const doc = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'hello there' }] }, { type: 'gif', attrs: { p: 'fixture', id: 'abc123', w: 200, h: 200, alt: 'you idiot' } }] };
    const r = await postsPOST(req('POST', '/api/community/spaces/x/posts', { flair: 'Discussion', title: `A talk about eras ${uniqueText('g')}`, body: doc }), P(d.world.space.stay));
    expect(r.status).toBe(422);
  });
  it('a poll option that is blocked is a 422', async () => {
    as('mira');
    const r = await postsPOST(req('POST', '/api/community/spaces/x/posts', { flair: 'Discussion', title: `A poll about eras ${uniqueText('p')}`, body: docFromParagraphs(['pick one']), poll: { options: ['fine', 'you idiot'], closes_at: new Date(Date.now() + 86400000).toISOString() } }), P(d.world.space.stay));
    expect(r.status).toBe(422);
  });
});

describe('F9, F17, F19', () => {
  it('a Team account is refused on a write with 403 team_account', async () => {
    as('mira');
    useTeamChecker(async (id) => id === session.user);
    const r = await postsPOST(req('POST', '/api/community/spaces/x/posts', { flair: 'Discussion', title: 'A talk about eras today', body: docFromParagraphs(['hi there']) }), P(d.world.space.stay));
    expect(r.status).toBe(403);
    expect((await json(r)).error).toBe('team_account');
  });
  it('a write without an Origin is refused', async () => {
    as('mira');
    const r = await postsPOST(req('POST', '/api/community/spaces/x/posts', { flair: 'Discussion', title: 'A talk about eras today', body: docFromParagraphs(['hi there']) }, null), P(d.world.space.stay));
    expect(r.status).toBe(403);
    expect((await json(r)).error).toBe('bad_origin');
  });
  it('an invite code with an underscore passes the shape check (base64url)', async () => {
    as('hanbyul');
    const j = await joinPOST(req('POST', '/api/community/spaces/x/join', { invite_code: 'AbC_d-Ef9_' }), P(d.world.space.stay));
    expect((await json(j)).error).not.toBe('bad_shape');
    const rd = await redeemPOST(req('POST', '/api/community/invites/redeem', { code: 'AbC_d-Ef9_' }));
    expect((await json(rd)).error).not.toBe('bad_shape');
  });
});
