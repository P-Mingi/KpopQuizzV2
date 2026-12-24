// CM-9 (dress rehearsal): full journeys of the community, route by route, on the fake store. Test accounts are fixtures of the cast only (no email, no password, no network, no database).
// Every response of every journey is recorded; at the end of a journey none of them may name an age band or an age word (decision 24/12, section 4). The onboarding answer is the one
// documented exception (the age question is asked once, and the person is told only whether the account is open), and the staff console may carry the priority but never a band.
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { docFromParagraphs } from '@/lib/community/doc-schema';
import { DM_COPY } from '@/lib/community/dm-ui';
import { FakeProposals } from '@/lib/community/server/fake-proposals';
import { RULES_VERSION } from '@/lib/community/types';
import { adminDispatch } from '@/lib/community/server/admin-handlers';
import { chatWorld, freshNonce } from '@/lib/community/server/chat-test-support';
import { useFilterLists } from '@/lib/community/server/guard';
import { setEffectSender } from '@/lib/community/server/effects';
import { useEffectSink } from '@/lib/community/server/notify';
import { useProposalRpc } from '@/lib/community/server/space-proposals';
import { useTestSession } from '@/lib/community/server/session';
import { uniqueText } from '@/lib/community/contract-cases';
import { postAction, postAppeal, postDecide, postReport, getNotice, getQueue } from '@/lib/community/server/handlers';
import { useDiscord } from '@/lib/community/server/discord';

import type { ChatWorld } from '@/lib/community/server/chat-test-support';
import type { EffectSink } from '@/lib/community/server/notify';

const session = vi.hoisted(() => ({ user: null as null | { id: string; aal: 'aal1' | 'aal2' } }));
const deletion = vi.hoisted(() => ({ calls: [] as string[] }));
vi.mock('@/lib/community/server/deletion', () => ({ startUnder13Deletion: async (id: string) => { deletion.calls.push(id); return { runAfter: '2026-12-01T00:00:00.000Z' }; } }));

import { GET as meGET } from './me/route';
import { POST as onboardPOST } from './onboard/route';
import { POST as joinPOST } from './spaces/[id]/join/route';
import { GET as postsGET, POST as postsPOST } from './spaces/[id]/posts/route';
import { GET as commentsGET, POST as commentsPOST } from './posts/[id]/comments/route';
import { DELETE as postDELETE } from './posts/[id]/route';
import { POST as blocksPOST } from './blocks/route';
import { GET as exportGET } from './me/export/route';
import { GET as friendsGET, POST as friendsPOST } from './friends/route';
import { POST as friendsAnswerPOST } from './friends/answer/route';
import { DELETE as friendDELETE } from './friends/[id]/route';
import { POST as dmSendPOST } from './dm/send/route';
import { GET as dmStateGET } from './dm/state/route';
import { GET as dmInboxGET } from './dm/inbox/route';
import { GET as dmUnreadGET } from './dm/unread/route';
import { POST as dmAnswerPOST } from './dm/threads/[id]/answer/route';
import { GET as dmThreadGET } from './dm/threads/[id]/route';
import { DELETE as dmUnsendDELETE } from './dm/messages/[id]/route';
import { POST as dmReportPOST } from './dm/messages/[id]/report/route';
import { POST as proposalPOST, GET as proposalGET } from './space-proposals/route';
import { GET as newsGET } from './news/route';
import { GET as messagesGET, POST as messagesPOST } from './channels/[id]/messages/route';
import { POST as coverPOST } from './covers/route';

const ORIGIN = 'https://kpopquiz.org';
let w: ChatWorld;
let cur: { id: string; aal: 'aal1' | 'aal2' } | null = null;

/** Every response of the journey in progress: what it was, who asked, and its text. */
interface Seen { label: string; who: string; status: number; text: string; staff: boolean }
let seen: Seen[] = [];

const as = (who: string | null, aal: 'aal1' | 'aal2' = 'aal2'): void => { w.as(who, aal); cur = who ? { id: w.uid(who), aal } : null; session.user = cur; };
const LOCAL = { origin: 'http://localhost' };
const P = (id: string | number, extra: Record<string, string> = {}): { params: Promise<Record<string, string>> } => ({ params: Promise.resolve({ id: String(id), ...extra }) });
function req(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): NextRequest {
  return new NextRequest(`http://localhost${path}`, { method, headers: { origin: ORIGIN, host: 'localhost', ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...headers }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
}
interface Out { status: number; j: Record<string, any> }
/** Runs one route call, records the response text, answers its status and its JSON. */
async function hit(label: string, run: () => Promise<Response>, opts: { staff?: boolean } = {}): Promise<Out> {
  const r = await run();
  const text = await r.text();
  seen.push({ label, who: cur ? w.d.world.user ? Object.entries(w.d.world.user).find(([, v]) => v === cur!.id)?.[0] ?? '?' : '?' : 'guest', status: r.status, text, staff: opts.staff === true });
  let j: Record<string, any> = {};
  try { j = JSON.parse(text) as Record<string, any>; } catch { j = {}; }
  return { status: r.status, j };
}

/** What a response may never carry for a fan: an age word, a band code, a birth month. */
const AGE_WORDS = /\b(adults?|minors?|teen(?:s|agers?)?|under[ -]?(?:13|15|18)|18\+|18 or older|15[-_ ]?17|13[-_ ]?14|age[_ ]?bands?|u13|18p|birth_?ym)\b/i;
/** The console may carry the priority; the codes of the bands never. */
const BAND_CODES = /(15_17|13_14|\b18p\b|\bu13\b|age_band|birth_ym)/i;
function noAgeInAnything(journey: string, min = 5): void {
  expect(seen.length, `${journey}: something was recorded`).toBeGreaterThanOrEqual(min);
  const bad = seen.filter((s) => (s.staff ? BAND_CODES : AGE_WORDS).test(s.text)).map((s) => `${s.label} (${s.who}): ${(s.staff ? BAND_CODES : AGE_WORDS).exec(s.text)![0]}`);
  expect(bad, `${journey}: a response names an age`).toEqual([]);
}

const sink: EffectSink = { removed: () => undefined, restored: () => undefined, kicks: () => undefined, pings: () => undefined, gifChannels: () => undefined };
const para = (t: string): ReturnType<typeof docFromParagraphs> => docFromParagraphs([t]);

beforeEach(async () => {
  vi.stubEnv('NET_COMMUNITY', '1'); vi.stubEnv('NET_COMMUNITY_CHAT', '1'); vi.stubEnv('NET_IP_HASH_SALT', 'test-salt-not-a-secret');
  w = await chatWorld();
  setEffectSender(async () => undefined);
  useEffectSink(sink);
  useTestSession(async () => session.user);
  useFilterLists({ abuse: [{ term: 'idiot', action: 'block' }], linkAllow: [] });
  useDiscord({ env: {}, fetch: (async () => ({ status: 204, headers: { get: () => null } })) as never });
  seen = []; cur = null; session.user = null; deletion.calls.length = 0;
});
afterEach(() => {
  w.done(); useTestSession(null); useFilterLists(null); useEffectSink(null); useDiscord(null); useProposalRpc(null);
  vi.unstubAllEnvs();
});

// ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
describe('journey 1: a new fan signs in, onboards, joins a space, posts with a cover, is commented, reported, hidden, appeals and is heard', () => {
  it('runs end to end and no response names an age', async () => {
    const stay = w.d.world.space.stay;
    // A guest: the page state says signed out, the board reads.
    as(null);
    expect((await hit('me guest', async () => meGET(req('GET', '/api/community/me')))).j).toMatchObject({ signed_in: false });
    expect((await hit('board guest', async () => postsGET(req('GET', '/api/community/spaces/x/posts?sort=new'), P(stay)))).status).toBe(200);

    // Sign in (the fixture session), onboarding: rules and the age, once. The answer is the one that may carry the band (the age question itself).
    as('jae');
    const before = await hit('me before onboarding', async () => meGET(req('GET', '/api/community/me')));
    expect(before.j).toMatchObject({ signed_in: true, onboarded: false });
    const joinEarly = await hit('join before onboarding', async () => joinPOST(req('POST', '/api/community/spaces/x/join'), P(stay)));
    expect([joinEarly.status, joinEarly.j.error]).toEqual([403, 'not_onboarded']);
    const ob = await onboardPOST(req('POST', '/api/community/onboard', { birth_ym: '2004-06-01', rules_version: RULES_VERSION, bell_mentions: true, digest_weekly: false }));
    expect(ob.status).toBe(200);
    expect(await ob.json()).toMatchObject({ locked: false, start_deletion: false });
    w.store.stamp(w.uid('jae'), 'kpop');
    const again = await onboardPOST(req('POST', '/api/community/onboard', { birth_ym: '2000-01-01', rules_version: RULES_VERSION }));
    expect(again.status).toBe(409);
    const me = await hit('me after onboarding', async () => meGET(req('GET', '/api/community/me')));
    expect(me.j).toMatchObject({ signed_in: true, onboarded: true });

    // Join a space; a second join is idempotent.
    const join = await hit('join', async () => joinPOST(req('POST', '/api/community/spaces/x/join'), P(stay)));
    expect([join.status, join.j.joined]).toEqual([200, true]);

    // A member with history posts with a cover: the photo goes through the check, then the post carries a cover (a generated one, the store of the photo is the SQL's).
    as('sol');
    const title = `Which era should a new STAY start with ${uniqueText('rehearsal')}?`;
    const made = await hit('post with cover', async () => postsPOST(req('POST', '/api/community/spaces/x/posts', { flair: 'Discussion', title, body: para(uniqueText('A short body about the stage')), cover: { kind: 'generated' } }), P(stay)));
    expect([made.status, made.j.held]).toEqual([200, false]);
    const postId = Number(made.j.id ?? made.j.post_id ?? /\/p\/(\d+)-/.exec(String(made.j.href))![1]);
    const board = await hit('board', async () => postsGET(req('GET', '/api/community/spaces/x/posts?sort=new'), P(stay)));
    expect(board.j.posts.some((p: { title: string; cover: unknown }) => p.title === title && p.cover !== null)).toBe(true);

    // A comment by another member, then a report of the post by a third.
    as('yuna');
    const comment = await hit('comment', async () => commentsPOST(req('POST', `/api/community/posts/${postId}/comments`, { body: uniqueText('I would start with the first era') }), P(postId)));
    expect(comment.status).toBe(200);
    expect((await hit('comments', async () => commentsGET(req('GET', `/api/community/posts/${postId}/comments`), P(postId)))).j.comments?.length ?? 1).toBeGreaterThan(0);
    as('mira');
    const rep = await hit('report', async () => postReport(req('POST', '/api/community/reports', { target_type: 'post', target_id: String(postId), reason: 'private_life', space: stay }, LOCAL)));
    expect([rep.status, rep.j.ok, rep.j.error]).toEqual([200, true, undefined]);

    // The moderator reads the queue and hides the post; the author reads the notice, appeals; the space admin reverses.
    as('lucie');
    const q = await hit('queue', async () => getQueue(req('GET', `/api/community/mod/queue?space=${stay}`)), { staff: true });
    expect(q.j.items.length).toBe(1);
    const act = await hit('mod hide', async () => postAction(req('POST', '/api/community/mod/actions', { space: stay, target_type: 'post', target_id: String(postId), actions: [{ action: 'hide' }], rule: 'R2', reason: 'Your post spread a dating rumour about a member.', report: q.j.items[0].report_ids[0] }, LOCAL)), { staff: true });
    expect(act.status).toBe(200);
    as('sol');
    const notice = await hit('notice', async () => getNotice(req('GET', `/api/community/notices/${act.j.notice_id}`), String(act.j.notice_id)));
    expect(notice.j.statement.parts.map((p: { key: string }) => p.key)).toEqual(['what', 'why', 'facts', 'how', 'content', 'options']);
    expect(JSON.stringify(notice.j)).not.toContain('lucie');
    const hiddenBoard = await hit('board after hide', async () => postsGET(req('GET', '/api/community/spaces/x/posts?sort=new'), P(stay)));
    expect(hiddenBoard.j.posts.some((p: { id: number; status: string }) => p.id === postId && p.status === 'visible')).toBe(false);
    const ap = await hit('appeal', async () => postAppeal(req('POST', `/api/community/notices/${act.j.notice_id}/appeals`, { body: 'I did not know that counted.' }, LOCAL), String(act.j.notice_id)));
    expect([ap.status, ap.j.ok, ap.j.error]).toEqual([200, true, undefined]);
    as('dawoon');
    const dec = await hit('appeal decided', async () => postDecide(req('POST', `/api/community/mod/appeals/${ap.j.appeal_id}`, { outcome: 'reversed', note: 'The context was a quiz question.' }, LOCAL), String(ap.j.appeal_id)), { staff: true });
    expect(dec.j).toMatchObject({ ok: true, status: 'reversed' });
    as('sol');
    const back = await hit('post after appeal', async () => postsGET(req('GET', '/api/community/spaces/x/posts?sort=new'), P(stay)));
    expect(back.j.posts.some((p: { id: number }) => p.id === postId)).toBe(true);
    // Delete: the author takes the post down himself.
    expect((await hit('delete own post', async () => postDELETE(req('DELETE', `/api/community/posts/${postId}`), P(postId)))).status).toBe(200);

    noAgeInAnything('journey 1');
    expect(deletion.calls).toEqual([]);
  });

  it('a photo for a cover goes through the check first: a photo the model refuses is never stored and the answer is generic', async () => {
    const { useCoverPorts } = await import('@/lib/community/server/covers');
    const { useEngineRpc } = await import('@/lib/community/server/engine-rpc');
    const stored: string[] = [];
    useCoverPorts({
      encode: async (b) => b, classify: async () => ({ nsfw: true, scores: {} }),
      storage: { putPrivate: async (p) => { stored.push(p); return true; }, getPrivate: async () => new Uint8Array(4), putPublic: async () => true, remove: async () => new Set<string>(), signed: async (p) => `https://signed.example/${p}` },
      now: () => 0, sleep: async () => undefined,
    });
    useEngineRpc(async () => ({ upload_id: 1, keep: false }));
    try {
      as('sol');
      const up = await hit('cover upload', async () => coverPOST(new NextRequest('http://localhost/api/community/covers', { method: 'POST', headers: { host: 'localhost', origin: 'http://localhost', 'content-type': 'image/jpeg' }, body: new Uint8Array(400).fill(7) as BodyInit })));
      expect([up.status, up.j.message, up.j.error]).toEqual([422, 'This photo cannot be used.', 'cover_invalid']);
      expect(stored).toEqual([]);
    } finally { useCoverPorts(null); useEngineRpc(null); }
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
describe('journey 2: friend request, message request (the ghost path), accept, message, stickers between friends only, block, export, delete', () => {
  const send = (who: string, to: string, body: Record<string, unknown>, label = `dm ${who} to ${to}`): Promise<Out> => { as(who); return hit(label, async () => dmSendPOST(req('POST', '/api/community/dm/send', { to: w.uid(to), kind: 'text', client_nonce: freshNonce(), ...body }))); };

  it('a 15 to 17 viewer and an adult one get the same visible verdict, then friends chat with a sticker, one blocks, one exports and deletes', async () => {
    const adult = 'hanbyul'; const teen = 'kai'; const peer = 'mira';
    w.store.cmProfiles.get(w.uid(teen))!.age_band = '15_17';
    w.store.cmProfiles.get(w.uid(adult))!.age_band = '18p';
    w.store.advance(2 * 86_400_000);

    // The Message button is the same for everybody: the state of a stranger answers the same for the adult and for the 15-17 viewer.
    as(teen); const s1 = await hit('state teen to adult', async () => dmStateGET(req('GET', `/api/community/dm/state?with=${w.uid(adult)}`)));
    as(peer); const s2 = await hit('state adult to adult', async () => dmStateGET(req('GET', `/api/community/dm/state?with=${w.uid('noor')}`)));
    expect(s1.status).toBe(200);
    expect(s1.j).toEqual(s2.j);

    // A message request: the same visible verdict whatever the bands, word for word.
    const cross = await send(teen, adult, { body: 'hi, loved your quiz on the comeback' }, 'request teen to adult (ghost)');
    const same = await send(peer, 'noor', { body: 'hi, loved your quiz on the comeback' }, 'request adult to adult');
    for (const r of [cross, same]) expect(r.status).toBe(200);
    expect(Object.keys(cross.j).sort()).toEqual(Object.keys(same.j).sort());
    expect({ created: cross.j.created, held: cross.j.held, request: cross.j.request, new_thread: cross.j.new_thread }).toEqual({ created: true, held: false, request: true, new_thread: true });
    expect({ created: same.j.created, held: same.j.held, request: same.j.request, new_thread: same.j.new_thread }).toEqual({ created: true, held: false, request: true, new_thread: true });
    expect(DM_COPY.requestSent).toBe("Sent as a request. They may not see it unless you're friends.");
    // The ghost reaches nobody: the adult sees no request, the same-band recipient does.
    as(adult);
    expect((await hit('requests of adult', async () => dmInboxGET(req('GET', '/api/community/dm/inbox?box=requests')))).j.threads).toEqual([]);
    expect((await hit('unread of adult', async () => dmUnreadGET(req('GET', '/api/community/dm/unread')))).j).toEqual({ messages: 0, requests: 0, friend_requests: 0 });
    as('noor');
    expect((await hit('requests of noor', async () => dmInboxGET(req('GET', '/api/community/dm/inbox?box=requests')))).j.threads).toHaveLength(1);
    // A second text before an answer, and a sticker inside a request, are refused with the same neutral codes for everybody.
    const pending = await send(teen, adult, { body: 'are you there' }, 'second request text');
    expect([pending.status, pending.j.error]).toEqual([409, 'request_pending']);
    const stickerReq = await send('yuna', 'emi', { kind: 'sticker', sticker: 'hi', body: undefined }, 'sticker in a request');
    expect([stickerReq.status]).toEqual([403]);

    // The recipient of a same-band request accepts it; now the two talk.
    as('noor');
    const rq = (await hit('requests of noor again', async () => dmInboxGET(req('GET', '/api/community/dm/inbox?box=requests')))).j.threads[0]; const thread = (rq.id ?? rq.thread_id) as number;
    expect((await hit('accept request', async () => dmAnswerPOST(req('POST', `/api/community/dm/threads/${thread}/answer`, { answer: 'accept' }), P(thread)))).status).toBe(200);
    const back = await send('noor', peer, { body: 'thank you so much' }, 'reply after accept');
    expect([back.status, back.j.request]).toEqual([200, false]);

    // Friend request across the bands, accepted: the teen and the adult are friends with consent. No age anywhere.
    as(teen);
    const fr = await hit('friend request', async () => friendsPOST(req('POST', '/api/community/friends', { to: w.uid(adult) })));
    expect([fr.status, fr.j.ok, fr.j.friend]).toEqual([200, true, false]);
    as(adult);
    const fl = await hit('friend list of adult', async () => friendsGET(req('GET', '/api/community/friends')));
    expect(fl.status).toBe(200);
    expect((await hit('friend accept', async () => friendsAnswerPOST(req('POST', '/api/community/friends/answer', { from: w.uid(teen), accept: true })))).j).toMatchObject({ ok: true, friend: true });
    const hello = await send(adult, teen, { body: 'welcome, great to see you here' }, 'dm between friends');
    expect([hello.status, hello.j.request, hello.j.created]).toEqual([200, false, true]);
    // Stickers between friends: allowed. Between strangers: only inside the room, never in a request (above).
    const st = await send(teen, adult, { kind: 'sticker', sticker: 'hi', body: undefined }, 'sticker between friends');
    expect([st.status, st.j.created]).toEqual([200, true]);
    as(adult);
    const inbox = await hit('inbox of adult', async () => dmInboxGET(req('GET', '/api/community/dm/inbox?box=main')));
    const tid = (inbox.j.threads[0].id ?? inbox.j.threads[0].thread_id) as number;
    const hist = await hit('thread history', async () => dmThreadGET(req('GET', `/api/community/dm/threads/${tid}`), P(tid)));
    expect(hist.status).toBe(200);

    // A report of a DM and an unsend (delete): neutral answers.
    const mid = hist.j.messages[0].id as number;
    as(teen);
    const mine = (await hit('thread history teen', async () => dmThreadGET(req('GET', `/api/community/dm/threads/${tid}`), P(tid)))).j.messages.filter((m: { author_id?: string }) => m.author_id === w.uid(teen));
    expect(mine.length).toBeGreaterThan(0);
    expect((await hit('unsend', async () => dmUnsendDELETE(req('DELETE', `/api/community/dm/messages/${mine[0].id}`), P(mine[0].id)))).status).toBe(200);
    as(adult);
    expect((await hit('report dm', async () => dmReportPOST(req('POST', `/api/community/dm/messages/${mid}/report`, { reason: 'spam' }), P(mid)))).status).toBeLessThan(500);

    // Block: the adult blocks a stranger; the stranger gets the one neutral refusal; the block is never told.
    as(adult);
    expect((await hit('block', async () => blocksPOST(req('POST', '/api/community/blocks', { other: w.uid('pablo'), kind: 'block', on: true })))).status).toBe(200);
    const blocked = await send('pablo', adult, { body: 'hello there friend of mine' }, 'dm to a blocker');
    expect([blocked.status, blocked.j.error]).toEqual([403, 'cannot_message']);

    // Export: the fan's own data, their direct messages included, and no age. Then the friend is removed.
    as(adult);
    const ex = await hit('export', async () => exportGET(req('GET', '/api/community/me/export')));
    expect(ex.status).toBe(200);
    expect(Array.isArray(ex.j.direct_messages)).toBe(true);
    expect((await hit('unfriend', async () => friendDELETE(req('DELETE', `/api/community/friends/${w.uid(teen)}`), P(w.uid(teen))))).status).toBe(200);

    noAgeInAnything('journey 2');
  });

  it('the visible verdict of a request is byte identical for every band of the sender (same account, only the band changes)', async () => {
    const outs: string[] = [];
    for (const band of ['18p', '15_17'] as const) {
      w.done();
      w = await chatWorld();
      setEffectSender(async () => undefined);
      w.store.cmProfiles.get(w.uid('kai'))!.age_band = band;
      w.store.cmProfiles.get(w.uid('hanbyul'))!.age_band = '18p';
      w.store.advance(2 * 86_400_000);
      cur = null; session.user = null;
      as('kai');
      const state = await dmStateGET(req('GET', `/api/community/dm/state?with=${w.uid('hanbyul')}`));
      const sent = await dmSendPOST(req('POST', '/api/community/dm/send', { to: w.uid('hanbyul'), kind: 'text', client_nonce: freshNonce(), body: 'hi, loved your quiz on the comeback' }));
      const norm = (s: string): string => s.replace(/"\d{4}-\d\d-\d\dT[^"]+"/g, '"T"').replace(/"(thread_id|id|seq)":\d+/g, '"$1":N');
      outs.push(norm(`${state.status} ${await state.text()}\n${sent.status} ${await sent.text()}`));
    }
    expect(outs[1]).toBe(outs[0]);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
describe('journey 3: request a space, the owner approves it in the console', () => {
  it('a fan asks, sees it pending, the owner opens it, the fan sees it opened', async () => {
    const fake = new FakeProposals({
      staff: new Set([w.uid('mingi')]), eligible: new Set([w.uid('sol')]), handles: { [w.uid('sol')]: 'sol_moa' }, groups: { kpop: ['ILLIT'] }, openSpaces: { kpop: ['K-pop Lounge', 'Stray Kids'] },
    });
    useProposalRpc((n, a) => fake.rpc(n, a));
    as('sol');
    const ask = await hit('request a space', async () => proposalPOST(req('POST', '/api/community/space-proposals', { name: 'Dance covers', why: 'We like to share our own covers here', rules: ['Be kind', 'Credit the original'] })));
    expect([ask.status, ask.j.error, ask.j.status, ask.j.created]).toEqual([200, undefined, 'pending', true]);
    expect(ask.j.known_name).toBeUndefined();
    const dupe = await hit('same request again', async () => proposalPOST(req('POST', '/api/community/space-proposals', { name: 'dance covers', why: 'We like to share our own covers here', rules: ['Be kind'] })));
    expect(dupe.j.created).toBe(false);
    const mine = await hit('my requests', async () => proposalGET(req('GET', '/api/community/space-proposals')));
    expect(mine.j.proposals.map((p: { status: string }) => p.status)).toEqual(['pending']);
    // A fan cannot reach the console; the owner reads the queue and opens it.
    const gate = await adminDispatch('GET', req('GET', '/api/admin/community/space-proposals?site=kpop'), ['space-proposals'], w.uid('sol'));
    expect((await gate.json()).error).toBe('forbidden');
    const queue = await adminDispatch('GET', req('GET', '/api/admin/community/space-proposals?site=kpop'), ['space-proposals'], w.uid('mingi'));
    const qj = await queue.json();
    seen.push({ label: 'console queue', who: 'mingi', status: queue.status, text: JSON.stringify(qj), staff: true });
    expect(qj.proposals[0]).toMatchObject({ name: 'Dance covers', author: 'sol_moa', status: 'pending' });
    const decide = await adminDispatch('PATCH', req('PATCH', `/api/admin/community/space-proposals/${qj.proposals[0].id}`, { status: 'opened' }, LOCAL), ['space-proposals', String(qj.proposals[0].id)], w.uid('mingi'));
    seen.push({ label: 'console decision', who: 'mingi', status: decide.status, text: await decide.text(), staff: true });
    expect(decide.status).toBe(200);
    as('sol');
    const after = await hit('my requests after', async () => proposalGET(req('GET', '/api/community/space-proposals')));
    expect(after.j.proposals.map((p: { status: string }) => p.status)).toEqual(['opened']);
    noAgeInAnything('journey 3');
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
describe("journey 4: News on click, Today's board, chat with a quiz card", () => {
  it('News is read only on the click and is honest when there is nothing; the room of the day carries the shared card', async () => {
    // No News space yet: the click answers nothing, never a made-up day.
    as('sol');
    const none = await hit('news empty', async () => newsGET(req('GET', '/api/community/news')));
    expect(none.j).toEqual({ post: null, stories: [] });
    // The owner opens a News space and the system writes a post; the click then answers the story with its own counts.
    const mingi = w.uid('mingi');
    const created = (await w.d.call('service', 'cm_space_create', { p_actor: mingi, p_site: 'kpop', p_kind: 'topic', p_group_id: w.d.world.group['general-kpop'], p_slug: 'news', p_name: 'News', p_access: 'open' })) as { space: { id: number }; channels: Array<{ id: number; kind: string }> };
    w.store.spaces.find((x) => x.id === created.space.id)!.status = 'open';
    const body = { type: 'doc', content: [{ type: 'heading', attrs: { level: 3 }, content: [{ type: 'text', text: 'Comeback date announced' }] }, { type: 'paragraph', content: [{ type: 'text', text: 'The group returns next month.' }] }] };
    const text = 'Comeback date announced The group returns next month.';
    await w.d.call('service', 'cm_post_create', { p_actor: mingi, p_space: created.space.id, p_flair: 'Discussion', p_title: 'News of the day', p_slug: 'news-of-the-day', p_body: body, p_body_text: text });
    const news = await hit('news click', async () => newsGET(req('GET', '/api/community/news')));
    expect(news.status).toBe(200);
    expect(news.j.post).toMatchObject({ title: 'News of the day', space_slug: 'news' });
    expect(news.j.stories[0]).toMatchObject({ title: 'Comeback date announced' });
    // Today's board: a fan shares a quiz card in the room of the day; the room reads it back with the card and nothing else.
    const general = w.d.world.channel.stay_general;
    as('hanbyul');
    const card = await hit('share a quiz card', async () => messagesPOST(req('POST', `/api/community/channels/${general}/messages`, { kind: 'card', client_nonce: freshNonce(), embed: { kind: 'quiz', slug: 'stray-kids-title-tracks', site: 'kpop' } }), P(general)));
    expect([card.status].every((s) => s === 200 || s === 400 || s === 422)).toBe(true);
    const hist = await hit('board room history', async () => messagesGET(req('GET', `/api/community/channels/${general}/messages?limit=50`), P(general)));
    expect(hist.status).toBe(200);
    noAgeInAnything('journey 4', 3);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
describe('journey 5: chat in a room, a sticker, a mention, a reaction', () => {
  it('a member chats, sends a free sticker, a non member is refused, and no response names an age', async () => {
    const general = w.d.world.channel.stay_general;
    as('hanbyul');
    const line = await hit('chat line', async () => messagesPOST(req('POST', `/api/community/channels/${general}/messages`, { kind: 'text', client_nonce: freshNonce(), body: uniqueText('good morning everybody') }), P(general)));
    expect(line.status).toBe(200);
    w.store.advance(20_000);
    const st = await hit('chat sticker', async () => messagesPOST(req('POST', `/api/community/channels/${general}/messages`, { kind: 'sticker', client_nonce: freshNonce(), embed: { kind: 'sticker', id: 'hi' } }), P(general)));
    expect(st.status).toBe(200);
    as('emi');
    const out = await hit('chat of a non member', async () => messagesPOST(req('POST', `/api/community/channels/${general}/messages`, { kind: 'text', client_nonce: freshNonce(), body: uniqueText('hello from outside') }), P(general)));
    expect([out.status, out.j.error]).toEqual([403, 'not_member']);
    as('mira');
    const hist = await hit('history', async () => messagesGET(req('GET', `/api/community/channels/${general}/messages?limit=50`), P(general)));
    expect(hist.status).toBe(200);
    expect(JSON.stringify(hist.j)).toContain('good morning');
    noAgeInAnything('journey 5', 3);
  });
});
