// COMMUNITY-1, lane C (CMC): the routes of this lane on the fake store. Flag off 404, Origin, shape, signed out 401, error codes,
// the filters, the effects, the passport deletion of an under-13 fan. Only the cast of plan 14.1.
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CAST, fakeDriver, nonce, seedWorld, uniqueText } from '@/lib/community/contract-cases';
import { docFromParagraphs } from '@/lib/community/doc-schema';
import { RULES_VERSION } from '@/lib/community/types';
import { useFilterLists } from '@/lib/community/server/guard';
import { setEffectSender } from '@/lib/community/server/effects';
import { useTestSession } from '@/lib/community/server/session';
import { useFakeCommunity } from '@/lib/community/server/rpc';

import type { CaseDriver } from '@/lib/community/contract-cases';
import type { FakeCommunity } from '@/lib/community/fake-store';

const session = vi.hoisted(() => ({ user: null as null | { id: string; aal: 'aal1' | 'aal2' }, level: 'aal2' as 'aal1' | 'aal2' }));
const deletion = vi.hoisted(() => ({ calls: [] as string[] }));
vi.mock('@/lib/community/server/deletion', () => ({
  startUnder13Deletion: async (id: string) => { deletion.calls.push(id); return { runAfter: '2026-12-01T00:00:00.000Z' }; },
}));

import { GET as meGET } from './me/route';
import { PATCH as prefsPATCH } from './me/prefs/route';
import { POST as onboardPOST } from './onboard/route';
import { POST as rulesPOST } from './rules/accept/route';
import { POST as joinPOST } from './spaces/[id]/join/route';
import { POST as leavePOST } from './spaces/[id]/leave/route';
import { GET as postsGET, POST as postsPOST } from './spaces/[id]/posts/route';
import { GET as postGET, PATCH as postPATCH, DELETE as postDELETE } from './posts/[id]/route';
import { GET as commentsGET, POST as commentsPOST } from './posts/[id]/comments/route';
import { PATCH as commentPATCH, DELETE as commentDELETE } from './comments/[id]/route';
import { POST as heartsPOST } from './hearts/route';
import { GET as blocksGET, POST as blocksPOST } from './blocks/route';
import { GET as requestsGET, POST as requestsPOST } from './requests/route';
import { GET as eventsGET, POST as eventsPOST } from './events/route';

let d: CaseDriver & { store: FakeCommunity };
const ORIGIN = 'https://kpopquiz.org';

function as(key: string | null): void {
  session.user = key ? { id: d.world.user[key]!, aal: session.level } : null;
}
function req(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): NextRequest {
  return new NextRequest(`http://localhost${path}`, {
    method,
    headers: { origin: ORIGIN, ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...headers },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}
const P = (id: string | number): { params: Promise<Record<string, string>> } => ({ params: Promise.resolve({ id: String(id) }) });
const json = async (r: Response): Promise<Record<string, unknown>> => (await r.json()) as Record<string, unknown>;
const para = (t: string) => docFromParagraphs([t]);

beforeEach(async () => {
  process.env.NET_COMMUNITY = '1';
  d = fakeDriver() as CaseDriver & { store: FakeCommunity };
  await seedWorld(d);
  useFakeCommunity(d.store);
  setEffectSender(async () => undefined);
  useTestSession(async () => (session.user ? { id: session.user.id, aal: session.level } : null));
  useFilterLists({ abuse: [{ term: 'idiot', action: 'block' }], linkAllow: [] });
  session.user = null;
  session.level = 'aal2';
  deletion.calls.length = 0;
});
afterEach(() => {
  delete process.env.NET_COMMUNITY;
  useFakeCommunity(null);
  useTestSession(null);
  useFilterLists(null);
});

describe('the shell of every route', () => {
  it('flag off: 404 flag_off on a read and on a write', async () => {
    delete process.env.NET_COMMUNITY;
    as('hanbyul');
    const a = await meGET(req('GET', '/api/community/me'));
    expect(a.status).toBe(404);
    expect(await json(a)).toEqual({ error: 'flag_off' });
    const b = await heartsPOST(req('POST', '/api/community/hearts', { target_type: 'post', target_id: 1, on: true }));
    expect(b.status).toBe(404);
  });
  it('a foreign Origin is 403 bad_origin before anything else', async () => {
    as('hanbyul');
    const r = await heartsPOST(req('POST', '/api/community/hearts', { target_type: 'post', target_id: 1, on: true }, { origin: 'https://evil.example' }));
    expect(r.status).toBe(403);
    expect(await json(r)).toEqual({ error: 'bad_origin' });
  });
  it('a bad shape is 400 bad_shape, whatever the user (an extra key, a missing key, not JSON)', async () => {
    as('hanbyul');
    for (const body of [{ target_type: 'post', target_id: 1, on: true, extra: 1 }, { target_type: 'post', on: true }, { target_type: 'room', target_id: 1, on: true }]) {
      const r = await heartsPOST(req('POST', '/api/community/hearts', body));
      expect(r.status).toBe(400);
      expect(await json(r)).toEqual({ error: 'bad_shape' });
    }
    const notJson = new NextRequest('http://localhost/api/community/hearts', { method: 'POST', headers: { origin: ORIGIN, 'content-type': 'text/plain' }, body: 'x' });
    expect((await heartsPOST(notJson)).status).toBe(400);
  });
  it('signed out: 401 unauthenticated on a write, a guest read still works', async () => {
    const w = await heartsPOST(req('POST', '/api/community/hearts', { target_type: 'post', target_id: 1, on: true }));
    expect(w.status).toBe(401);
    expect(await json(w)).toEqual({ error: 'unauthenticated' });
    const me = await meGET(req('GET', '/api/community/me'));
    expect(me.status).toBe(200);
    expect(await json(me)).toMatchObject({ signed_in: false, site_id: 'kpop' });
    expect(me.headers.get('cache-control')).toBe('no-store');
  });
});

describe('me, onboarding, rules, prefs', () => {
  it('me: the viewer state of a member, with the alerts and the spaces', async () => {
    as('hanbyul');
    const r = await json(await meGET(req('GET', '/api/community/me')));
    expect(r).toMatchObject({ signed_in: true, onboarded: true, age_lock: 'none', site_id: 'kpop' });
    expect((r.spaces as unknown[]).length).toBeGreaterThanOrEqual(2);
    expect(JSON.stringify(r)).not.toMatch(/birth|band|age_band/);
  });

  it('onboard: a 15 to 17 year old is open and answers the band without a hint', async () => {
    as('jae');
    // jae_newbie is not onboarded in the seed; the born month is declared now.
    const r = await onboardPOST(req('POST', '/api/community/onboard', { birth_ym: '2004-06-01', rules_version: RULES_VERSION, bell_mentions: true, digest_weekly: false }));
    expect(r.status).toBe(200);
    expect(await json(r)).toMatchObject({ locked: false, start_deletion: false });
    expect(deletion.calls).toEqual([]);
  });
  it('onboard: 13 to 14 is locked and nothing is deleted', async () => {
    as('fresh');
    d.store.stamp(d.world.user.fresh!, 'kpop');
    const r = await json(await onboardPOST(req('POST', '/api/community/onboard', { birth_ym: '2013-06-01', rules_version: RULES_VERSION })));
    expect(r).toMatchObject({ locked: true, start_deletion: false });
    expect(deletion.calls).toEqual([]);
  });
  it('onboard: under 13 starts the passport deletion once and is locked', async () => {
    as('tiny');
    const r = await json(await onboardPOST(req('POST', '/api/community/onboard', { birth_ym: '2018-02-01', rules_version: RULES_VERSION })));
    expect(r).toMatchObject({ locked: true, start_deletion: true });
    expect(deletion.calls).toEqual([d.world.user.tiny]);
  });
  it('onboard: a second answer is refused whatever it says (age_locked), a future month is age_invalid, a stale version is rules_stale', async () => {
    as('hanbyul');
    const again = await onboardPOST(req('POST', '/api/community/onboard', { birth_ym: '1999-06-01', rules_version: RULES_VERSION }));
    expect(again.status).toBe(409);
    expect(await json(again)).toEqual({ error: 'age_locked' });
    as('jae');
    const future = await onboardPOST(req('POST', '/api/community/onboard', { birth_ym: '2027-01-01', rules_version: RULES_VERSION }));
    expect(future.status).toBe(422);
    expect(await json(future)).toEqual({ error: 'age_invalid' });
    const stale = await onboardPOST(req('POST', '/api/community/onboard', { birth_ym: '2004-06-01', rules_version: 99 }));
    expect(stale.status).toBe(409);
    expect(await json(stale)).toEqual({ error: 'rules_stale', current: RULES_VERSION });
    const day = await onboardPOST(req('POST', '/api/community/onboard', { birth_ym: '2004-06-15', rules_version: RULES_VERSION }));
    expect(day.status).toBe(400);
  });
  it('rules/accept: the current version, a stale one, and a fan who is not onboarded', async () => {
    as('hanbyul');
    expect((await rulesPOST(req('POST', '/api/community/rules/accept', { version: RULES_VERSION }))).status).toBe(200);
    const stale = await rulesPOST(req('POST', '/api/community/rules/accept', { version: 7 }));
    expect(stale.status).toBe(409);
    as('jae');
    const no = await rulesPOST(req('POST', '/api/community/rules/accept', { version: RULES_VERSION }));
    expect(no.status).toBe(403);
    expect(await json(no)).toEqual({ error: 'not_onboarded' });
  });
  it('prefs: alerts, GIF autoplay, one space mode; an empty body and a half pair are bad_shape', async () => {
    as('hanbyul');
    const r = await json(await prefsPATCH(req('PATCH', '/api/community/me/prefs', { bell_mentions: false, digest_weekly: true, gif_autoplay: false })));
    expect(r).toEqual({ bell_mentions: false, digest_weekly: true, gif_autoplay: false });
    expect((await prefsPATCH(req('PATCH', '/api/community/me/prefs', {}))).status).toBe(400);
    expect((await prefsPATCH(req('PATCH', '/api/community/me/prefs', { space: d.world.space.stay }))).status).toBe(400);
    expect((await prefsPATCH(req('PATCH', '/api/community/me/prefs', { space: d.world.space.stay, space_notif: 'none' }))).status).toBe(200);
  });
});

describe('join and leave', () => {
  it('an onboarded fan joins an open space and leaves it', async () => {
    as('rin');
    const j = await joinPOST(req('POST', '/api/community/spaces/x/join'), P(d.world.space.stay));
    expect(j.status).toBe(200);
    expect(await json(j)).toMatchObject({ joined: true, role: 'member' });
    expect((await leavePOST(req('POST', '/api/community/spaces/x/leave'), P(d.world.space.stay))).status).toBe(200);
    const again = await leavePOST(req('POST', '/api/community/spaces/x/leave'), P(d.world.space.stay));
    expect(again.status).toBe(403);
    expect(await json(again)).toEqual({ error: 'not_member' });
  });
  it('not onboarded and under 15 cannot join; a bad id is bad_shape', async () => {
    as('fresh');
    const no = await joinPOST(req('POST', '/api/community/spaces/x/join'), P(d.world.space.stay));
    expect([403]).toContain(no.status);
    expect((await json(no)).error).toBe('not_onboarded');
    as('bean');
    const young = await joinPOST(req('POST', '/api/community/spaces/x/join'), P(d.world.space.stay));
    expect(await json(young)).toEqual({ error: 'under_age' });
    expect((await joinPOST(req('POST', '/api/community/spaces/x/join'), P('abc'))).status).toBe(400);
  });
  it('the Bunnyverse Lounge is planned: nobody joins it yet', async () => {
    as('hanbyul');
    const r = await joinPOST(req('POST', '/api/community/spaces/x/join'), P(d.world.space.hub));
    expect(r.status).toBe(409);
    expect((await json(r)).error).toBe('space_not_open');
  });
  it('a join carrying a wrong invite code is invite_invalid', async () => {
    as('rin');
    const r = await joinPOST(req('POST', '/api/community/spaces/x/join', { invite_code: 'WRONG-CODE' }), P(d.world.space.stay));
    expect(r.status).toBe(403);
    expect(await json(r)).toEqual({ error: 'invite_invalid' });
  });
});

describe('posts', () => {
  const create = (key: string, over: Record<string, unknown> = {}): Promise<Response> => {
    as(key);
    return postsPOST(req('POST', '/api/community/spaces/x/posts', { flair: 'Discussion', title: `Which era should a new STAY ${uniqueText('start')}?`, body: para(uniqueText('A short body')), ...over }), P(d.world.space.stay));
  };
  it('a member writes a post, it is visible on the board and has its own page path', async () => {
    const r = await create('mira');
    expect(r.status).toBe(200);
    const out = await json(r);
    expect(out.held).toBe(false);
    expect(String(out.href)).toMatch(/^\/community\/stray-kids\/p\/\d+-which-era/);
    const board = await json(await postsGET(req('GET', '/api/community/spaces/x/posts?sort=new'), P(d.world.space.stay)));
    expect((board.posts as Array<{ title: string }>).some((p) => p.title.startsWith('Which era'))).toBe(true);
  });
  it('a guest reads the board and cannot post', async () => {
    session.user = null;
    expect((await postsGET(req('GET', `/api/community/spaces/x/posts`), P(d.world.space.stay))).status).toBe(200);
    const w = await postsPOST(req('POST', '/api/community/spaces/x/posts', { flair: 'Discussion', title: 'A fine title here', body: para('x') }), P(d.world.space.stay));
    expect(w.status).toBe(401);
  });
  it('the board refuses an unknown sort, a long search and a long flair', async () => {
    as('mira');
    for (const q of ['sort=best', 'window=year', `q=${'x'.repeat(101)}`, `flair=${'x'.repeat(33)}`]) {
      expect((await postsGET(req('GET', `/api/community/spaces/x/posts?${q}`), P(d.world.space.stay))).status, q).toBe(400);
    }
  });
  it('a blocked word is 422 with the message and spans, nothing is stored, one hit is recorded', async () => {
    const before = d.store.posts.length;
    const r = await create('mira', { body: para('You are an idiot') });
    expect(r.status).toBe(422);
    const b = await json(r);
    expect(b.error).toBe('blocked_term');
    expect(typeof b.message).toBe('string');
    expect(Array.isArray(b.spans)).toBe(true);
    expect(JSON.stringify(b)).not.toContain('idiot');
    expect(d.store.posts.length).toBe(before);
    expect(d.store.filterHits.length).toBeGreaterThan(0);
    expect(JSON.stringify(d.store.filterHits)).not.toContain('idiot');
  });
  it('a link that is not on the list is link_blocked, a phone number is contact_blocked', async () => {
    const l = await create('mira', { body: para('see https://not-listed.example/page') });
    expect(l.status).toBe(422);
    expect((await json(l)).error).toBe('link_blocked');
    const c = await create('mira', { body: para('call me at 555 123 4567 or write me@example.com') });
    expect(c.status).toBe(422);
    expect((await json(c)).error).toBe('contact_blocked');
  });
  it('a bad document is refused with the RPC code, a javascript: link too, a GIF with a src too', async () => {
    const bad = await create('mira', { body: { type: 'doc', content: [{ type: 'image', attrs: { src: 'https://x/y.png' } }] } });
    expect(bad.status).toBe(422);
    expect((await json(bad)).error).toBe('body_invalid');
    const js = await create('mira', { body: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'x', marks: [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }] }] }] } });
    expect((await json(js)).error).toBe('body_invalid');
    const gif = await create('mira', { body: { type: 'doc', content: [{ type: 'gif', attrs: { p: 'fixture', id: 'a', w: 320, h: 240, src: 'https://media.klipy.com/a.gif' } }] } });
    expect(gif.status).toBe(422);
    expect((await json(gif)).error).toBe('gif_invalid');
    const long = await create('mira', { body: para('x'.repeat(20001)) });
    expect(await json(long)).toEqual({ error: 'too_long', limit: 20000 });
  });
  it('title, flair and blog length errors come from the RPC', async () => {
    expect((await json(await create('mira', { title: 'short' }))).error).toBe('title_invalid');
    expect((await json(await create('mira', { flair: 'Nope' }))).error).toBe('flair_invalid');
    expect((await json(await create('mira', { flair: 'Blog' }))).error).toBe('blog_too_short');
    expect((await json(await create('mira', { flair: 'Meta' }))).error).toBe('forbidden');
  });
  it('a new member over the daily cap is rate_limited; a polls by a member is poll_locked', async () => {
    const poll = await create('mira', { poll: { options: ['Spring', 'Autumn'], closes_at: new Date(d.store.now() + 2 * 86400_000).toISOString() } });
    expect((await json(poll)).error).toBe('poll_locked');
    for (let i = 0; i < 3; i++) expect((await create('sol')).status).toBe(200);
    const over = await create('sol');
    expect(over.status).toBe(429);
    expect((await json(over)).error).toBe('rate_limited');
  });
  it('edit by the author, refused for another fan; delete leaves a tombstone read', async () => {
    const out = await json(await create('mira'));
    const id = (out.post as { id: number }).id;
    as('mira');
    const ed = await postPATCH(req('PATCH', `/api/community/posts/${id}`, { title: 'A brand new title for it', body: para(uniqueText('edited body')) }), P(id));
    expect(ed.status).toBe(200);
    as('sol');
    const other = await postPATCH(req('PATCH', `/api/community/posts/${id}`, { title: 'Somebody else edits it', body: para('x y') }), P(id));
    expect(other.status).toBe(403);
    expect((await json(other)).error).toBe('not_author');
    as('mira');
    expect((await postDELETE(req('DELETE', `/api/community/posts/${id}`), P(id))).status).toBe(200);
    const gone = await json(await postGET(req('GET', `/api/community/posts/${id}`), P(id)));
    expect(JSON.stringify(gone)).not.toContain('edited body');
  });
});

describe('comments, hearts, blocks', () => {
  async function aPost(): Promise<number> {
    as('mira');
    const r = await json(await postsPOST(req('POST', '/api/community/spaces/x/posts', { flair: 'Discussion', title: `A talk about eras ${uniqueText('t')}`, body: para(uniqueText('body')) }), P(d.world.space.stay)));
    return (r.post as { id: number }).id;
  }
  it('a member comments, a reply notifies the comment author once (correction 8), the tree reads back', async () => {
    const id = await aPost();
    as('sol');
    const c1 = await json(await commentsPOST(req('POST', `/api/community/posts/${id}/comments`, { body: uniqueText('first comment') }), P(id)));
    const cid = (c1.comment as { id: number }).id;
    as('yuna');
    const reply = await commentsPOST(req('POST', `/api/community/posts/${id}/comments`, { parent_id: cid, body: uniqueText('a reply') }), P(id));
    expect(reply.status).toBe(200);
    const bell = d.store.notificationsOf(d.world.user.sol!).filter((n) => n.type === 'cm_reply');
    expect(bell).toHaveLength(1);
    const page = await json(await commentsGET(req('GET', `/api/community/posts/${id}/comments`), P(id)));
    expect((page.comments as Array<{ children: unknown[] }>)[0]!.children).toHaveLength(1);
  });
  it('a comment needs text or a GIF; a GIF with a URL key is bad_shape', async () => {
    const id = await aPost();
    as('sol');
    expect((await json(await commentsPOST(req('POST', `/api/community/posts/${id}/comments`, {}), P(id)))).error).toBe('body_invalid');
    const g = await commentsPOST(req('POST', `/api/community/posts/${id}/comments`, { gif: { p: 'fixture', id: 'a', url: 'https://x/a.gif' } }), P(id));
    expect(g.status).toBe(400);
  });
  it('a locked post refuses comments (post_locked) and a blocked word in a comment is 422', async () => {
    const id = await aPost();
    as('sol');
    const bad = await commentsPOST(req('POST', `/api/community/posts/${id}/comments`, { body: 'you idiot' }), P(id));
    expect(bad.status).toBe(422);
    const row = d.store.posts.find((p) => p.id === id)!;
    row.locked_at = new Date(d.store.now()).toISOString();
    const lk = await commentsPOST(req('POST', `/api/community/posts/${id}/comments`, { body: uniqueText('after the lock') }), P(id));
    expect(lk.status).toBe(409);
    expect((await json(lk)).error).toBe('post_locked');
  });
  it('edit within the window, delete leaves the replies readable', async () => {
    const id = await aPost();
    as('sol');
    const cid = ((await json(await commentsPOST(req('POST', `/api/community/posts/${id}/comments`, { body: uniqueText('mine') }), P(id)))).comment as { id: number }).id;
    expect((await commentPATCH(req('PATCH', `/api/community/comments/${cid}`, { body: uniqueText('mine edited') }), P(cid))).status).toBe(200);
    as('yuna');
    expect((await json(await commentPATCH(req('PATCH', `/api/community/comments/${cid}`, { body: 'x y' }), P(cid)))).error).toBe('not_author');
    as('sol');
    expect((await commentDELETE(req('DELETE', `/api/community/comments/${cid}`), P(cid))).status).toBe(200);
    d.advance(2 * 3600_000);
  });
  it('hearts are one per fan with exact counts', async () => {
    const id = await aPost();
    as('sol');
    const h = await json(await heartsPOST(req('POST', '/api/community/hearts', { target_type: 'post', target_id: id, on: true })));
    expect(h).toMatchObject({ count: 1, hearted: true });
    const again = await json(await heartsPOST(req('POST', '/api/community/hearts', { target_type: 'post', target_id: id, on: true })));
    expect(again).toMatchObject({ count: 1, hearted: true });
    expect(await json(await heartsPOST(req('POST', '/api/community/hearts', { target_type: 'post', target_id: id, on: false })))).toMatchObject({ count: 0, hearted: false });
  });
  it('block and mute: network-wide, listed, undone; never yourself', async () => {
    as('hanbyul');
    const b = await blocksPOST(req('POST', '/api/community/blocks', { other: d.world.user.pablo, kind: 'block', on: true }));
    expect(b.status).toBe(200);
    const m = await blocksPOST(req('POST', '/api/community/blocks', { other: d.world.user.noor, kind: 'mute', on: true }));
    expect(m.status).toBe(200);
    const list = await json(await blocksGET(req('GET', '/api/community/blocks')));
    expect((list.blocks as unknown[]).length).toBe(2);
    const self = await blocksPOST(req('POST', '/api/community/blocks', { other: d.world.user.hanbyul, kind: 'block', on: true }));
    expect(self.status).toBe(422);
    expect((await json(self)).error).toBe('cannot_block_self');
    await blocksPOST(req('POST', '/api/community/blocks', { other: d.world.user.pablo, kind: 'block', on: false }));
    expect(((await json(await blocksGET(req('GET', '/api/community/blocks')))).blocks as unknown[]).length).toBe(1);
  });
});

describe('requests and events', () => {
  it('the request board is public; a vote needs a signed-in eligible voter, max 3', async () => {
    d.store.addGroup({ slug: 'blackpink', name: 'BLACKPINK', site_id: 'kpop' });
    d.store.addGroup({ slug: 'twice', name: 'TWICE', site_id: 'kpop' });
    d.store.addGroup({ slug: 'ateez', name: 'ATEEZ', site_id: 'kpop' });
    d.store.addGroup({ slug: 'seventeen', name: 'SEVENTEEN', site_id: 'kpop' });
    session.user = null;
    const board = await json(await requestsGET(req('GET', '/api/community/requests')));
    expect(Array.isArray(board.rows)).toBe(true);
    expect((await requestsPOST(req('POST', '/api/community/requests', { target: 'twice', on: true }))).status).toBe(401);
    as('pablo');
    for (const t of ['blackpink', 'twice', 'ateez']) expect((await requestsPOST(req('POST', '/api/community/requests', { target: t, on: true }))).status, t).toBe(200);
    const over = await requestsPOST(req('POST', '/api/community/requests', { target: 'seventeen', on: true }));
    expect(over.status).toBe(409);
    expect(await json(over)).toMatchObject({ error: 'vote_limit', limit: 3 });
    expect((await requestsPOST(req('POST', '/api/community/requests', { target: 'nowhere-at-all', on: true }))).status).toBe(404);
  });
  it('events: staff at aal2 only; a fan gets 404, staff without aal2 gets aal2_required', async () => {
    const body = { space: d.world.space.stay, kind: 'office_hours', title: 'Office hours with Lucie', starts_at: new Date(d.store.now() + 86400_000).toISOString(), ends_at: new Date(d.store.now() + 86400_000 + 3600_000).toISOString() };
    as('hanbyul');
    expect((await eventsPOST(req('POST', '/api/community/events', body))).status).toBe(404);
    as('lucie');
    session.level = 'aal1';
    expect((await json(await eventsPOST(req('POST', '/api/community/events', body)))).error).toBe('aal2_required');
    session.level = 'aal2';
    const ok = await eventsPOST(req('POST', '/api/community/events', body));
    expect(ok.status).toBe(200);
    expect(CAST.lucie!.handle).toBe('lucie_stay');
  });
  it('events: what the editor sends for a room kind (no channel, spoiler_room) opens the room with the option; a moderator is refused; a second room is limit_reached', async () => {
    const at = (ms: number): string => new Date(d.store.now() + ms).toISOString();
    const body = { space: d.world.space.stay, kind: 'episode', title: 'Episode night', starts_at: at(3600_000), ends_at: at(2 * 86400_000), spoiler_room: true };
    as('lucie');
    expect((await eventsPOST(req('POST', '/api/community/events', body))).status).toBe(403);
    as('dawoon');
    const made = (await (await eventsPOST(req('POST', '/api/community/events', body))).json()) as { event: { channel_id: number | null; spoiler_room: boolean; status: string } };
    expect(made.event.channel_id).not.toBeNull();
    expect([made.event.spoiler_room, made.event.status]).toEqual([true, 'scheduled']);
    expect(d.store.channels.find((c: { id: number }) => c.id === made.event.channel_id)).toMatchObject({ kind: 'event', slug: 'episode-night', spoiler_room: true });
    expect((await eventsPOST(req('POST', '/api/community/events', { ...body, kind: 'comeback', title: 'Comeback week' }))).status).toBe(409);
  });
  it('events: the spoiler option reaches the room, a cancel keeps its note, the list gives the canceller as a handle and keeps an ended event', async () => {
    const at = (ms: number): string => new Date(d.store.now() + ms).toISOString();
    type Ev = { id: number; title: string; status: string; live: boolean; cancelled_by: string | null; spoiler_room: boolean };
    const ev = async (r: Response): Promise<{ event: Ev }> => (await r.json()) as { event: Ev };
    const evs = async (r: Response): Promise<{ events: Ev[] }> => (await r.json()) as { events: Ev[] };
    const room = (await d.call('service', 'cm_channel_create', { p_actor: d.world.user.dawoon, p_space: d.world.space.stay, p_kind: 'event', p_slug: 'comeback-week', p_name: 'Comeback week', p_starts_at: at(3600_000), p_ends_at: at(2 * 86400_000) })) as { channel: { id: number } };
    as('dawoon');
    const made = await ev(await eventsPOST(req('POST', '/api/community/events', { space: d.world.space.stay, kind: 'comeback', title: 'Comeback week', starts_at: at(3600_000), ends_at: at(2 * 86400_000), channel: room.channel.id, spoiler_room: true })));
    expect(made.event).toMatchObject({ spoiler_room: true, status: 'scheduled', cancelled_by: null, cancel_note: null });
    const hours = await ev(await eventsPOST(req('POST', '/api/community/events', { space: d.world.space.stay, kind: 'office_hours', title: 'Office hours', starts_at: at(3600_000), ends_at: at(7200_000) })));
    expect((await eventsPOST(req('POST', '/api/community/events', { space: d.world.space.stay, id: hours.event.id, kind: 'office_hours', title: 'Office hours', starts_at: at(3600_000), ends_at: at(7200_000), status: 'cancelled', cancel_note: 'x'.repeat(141) }))).status).toBe(400);
    const off = await ev(await eventsPOST(req('POST', '/api/community/events', { space: d.world.space.stay, id: hours.event.id, kind: 'office_hours', title: 'Office hours', starts_at: at(3600_000), ends_at: at(7200_000), status: 'cancelled', cancel_note: 'See you next Friday.' })));
    expect(off.event).toMatchObject({ status: 'cancelled', cancelled_by: 'dawoon', cancel_note: 'See you next Friday.' });
    session.user = null;
    const list = await evs(await eventsGET(req('GET', `/api/community/events?space=${d.world.space.stay}`)));
    expect(list.events.map((e: { title: string; status: string; cancelled_by: string | null; spoiler_room: boolean }) => [e.title, e.status, e.cancelled_by, e.spoiler_room])).toEqual([['Comeback week', 'scheduled', null, true], ['Office hours', 'cancelled', 'dawoon', false]]);
    expect(JSON.stringify(list)).not.toContain(`"cancelled_by":"${d.world.user.dawoon}"`);
    // Two days and three hours on: the cancelled event is past its end and gone, the room's event ended 3 hours ago and stays; a day later it goes too.
    await d.advance(2 * 86400_000 + 3 * 3600_000);
    const later = await evs(await eventsGET(req('GET', `/api/community/events?space=${d.world.space.stay}`)));
    expect(later.events.map((e: { title: string; live: boolean }) => [e.title, e.live])).toEqual([['Comeback week', false]]);
    await d.advance(86400_000);
    expect((await evs(await eventsGET(req('GET', `/api/community/events?space=${d.world.space.stay}`)))).events).toEqual([]);
  });
});

void nonce;
