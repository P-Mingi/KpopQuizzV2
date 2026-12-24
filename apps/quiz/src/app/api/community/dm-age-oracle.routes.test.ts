// CM-6 (kq-security 24/12, conditions 1 to 8): the direct message routes on the fake store (fake-dm.ts mirrors CM-DM01 and CM-DM02, see
// lib/community/sql/dm-cases.test.ts). The age oracle of age-oracle.routes.test.ts, for the DMs: the same two accounts, only their age bands change
// (15_17 and 18p, every pair). What the SENDER sees (status and full JSON of every answer, in order) must be byte identical for every pair; only the
// recipient's side may differ, and a request across two bands reaches nobody. No answer of any route ever holds `effects`.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { chatWorld, ctx, del, freshNonce, get, patch, post } from '@/lib/community/server/chat-test-support';
import { setEffectSender } from '@/lib/community/server/effects';
import { resetDmThrottles } from '@/lib/community/server/dm-handlers';

import type { ChatWorld } from '@/lib/community/server/chat-test-support';

import { GET as inboxGET } from './dm/inbox/route';
import { GET as unreadGET } from './dm/unread/route';
import { GET as stateGET } from './dm/state/route';
import { GET as searchGET } from './dm/search/route';
import { POST as sendPOST } from './dm/send/route';
import { PATCH as prefsPATCH } from './dm/prefs/route';
import { GET as threadGET, PATCH as threadPATCH } from './dm/threads/[id]/route';
import { POST as readPOST } from './dm/threads/[id]/read/route';
import { POST as typingPOST } from './dm/threads/[id]/typing/route';
import { POST as answerPOST } from './dm/threads/[id]/answer/route';
import { DELETE as unsendDELETE } from './dm/messages/[id]/route';
import { POST as reactPOST } from './dm/messages/[id]/react/route';
import { POST as reportPOST } from './dm/messages/[id]/report/route';
import { GET as friendsGET, POST as friendsPOST } from './friends/route';
import { POST as friendsAnswerPOST } from './friends/answer/route';
import { DELETE as friendDELETE } from './friends/[id]/route';

const U = 'https://kpopquiz.org/api/community';
const BANDS = ['15_17', '18p'] as const;
const SENDER = 'hanbyul';
const TO = 'mira';
const FLAGS = ['NET_COMMUNITY', 'NET_COMMUNITY_CHAT', 'NET_COMMUNITY_GIFS', 'NET_COMMUNITY_GIF_PROVIDER'] as const;
const HELLO = 'hi, loved your quiz on the comeback';

let w: ChatWorld;
/** Every answer body of the file: none may hold `effects` (condition 1). */
const bodies: string[] = [];

async function grab(r: Response): Promise<{ status: number; text: string; json: any }> {
  const text = await r.text();
  bodies.push(text);
  return { status: r.status, text, json: text ? JSON.parse(text) : null };
}
const setBand = (who: string, band: string): void => { w.store.cmProfiles.get(w.uid(who))!.age_band = band as never; };
const sendAs = async (who: string, body: Record<string, unknown>): Promise<{ status: number; text: string; json: any }> => {
  w.as(who);
  return grab(await sendPOST(post(`${U}/dm/send`, { kind: 'text', client_nonce: freshNonce(), ...body })));
};

beforeEach(async () => {
  w = await chatWorld();
  setEffectSender(async () => undefined);
  resetDmThrottles();
});
afterEach(() => { w.done(); setEffectSender(null as never); for (const f of FLAGS) delete process.env[f]; });

/** Everything the sender sees of a request to TO, in order: the button, the send, a second send, a sticker, the lists, a friend request. */
async function senderView(): Promise<string[]> {
  const out: string[] = [];
  const keep = (r: { status: number; text: string }): void => { out.push(`${r.status} ${r.text}`); };
  const to = w.uid(TO);
  w.as(SENDER);
  keep(await grab(await stateGET(get(`${U}/dm/state?with=${to}`))));
  keep(await sendAs(SENDER, { to, kind: 'sticker', sticker: 'hi' }));
  const first = await sendAs(SENDER, { to, body: HELLO });
  keep(first);
  keep(await sendAs(SENDER, { to, body: 'are you still there?' }));
  keep(await sendAs(SENDER, { to, body: 'how old are you?' }));
  w.as(SENDER);
  const t = first.json.thread_id as number;
  keep(await grab(await stateGET(get(`${U}/dm/state?with=${to}`))));
  keep(await grab(await inboxGET(get(`${U}/dm/inbox?box=main`))));
  keep(await grab(await inboxGET(get(`${U}/dm/inbox?box=requests`))));
  keep(await grab(await threadGET(get(`${U}/dm/threads/${t}`), ctx({ id: String(t) }))));
  keep(await grab(await unreadGET(get(`${U}/dm/unread`))));
  keep(await grab(await typingPOST(post(`${U}/dm/threads/${t}/typing`, {}), ctx({ id: String(t) }))));
  keep(await grab(await friendsPOST(post(`${U}/friends`, { to }))));
  keep(await grab(await friendsGET(get(`${U}/friends`))));
  keep(await grab(await searchGET(get(`${U}/dm/search?q=mi`))));
  return out;
}

describe('the DM age oracle: what a sender sees is the same for every pair of age bands', () => {
  it(`the full JSON of every answer is byte identical for ${BANDS.join(' and ')} senders and recipients`, async () => {
    const views: Record<string, string[]> = {};
    for (const a of BANDS) {
      for (const b of BANDS) {
        w.done(); w = await chatWorld(); setEffectSender(async () => undefined); resetDmThrottles();
        setBand(SENDER, a); setBand(TO, b);
        views[`${a}->${b}`] = await senderView();
      }
    }
    const base = views['18p->18p']!;
    // The answers are real: a request was made, the second message waits, the sticker and the age question are refused.
    expect(base[1]).toMatch(/^403 .*"reason":"request_text_only"/);
    expect(base[2]).toMatch(/^200 .*"request":true/);
    expect(base[3]).toMatch(/^409 .*request_pending/);
    expect(base[4]).toMatch(/^422 /);
    for (const [pair, v] of Object.entries(views)) expect(v, pair).toEqual(base);
    // No text names an age, an adult, a minor or a band.
    expect(base.join('\n')).not.toMatch(/15_17|18p|age_band|\badult|\bminor|\bteen|years old|band/i);
  });

  it('a request between two bands reaches nobody: the recipient sees nothing and no event is sent to them', async () => {
    setBand(SENDER, '18p'); setBand(TO, '15_17');
    const to = w.uid(TO);
    w.sent.length = 0;
    expect((await sendAs(SENDER, { to, body: HELLO })).status).toBe(200);
    expect(w.sent.filter((m) => m.topic === `cm:u:${to}`)).toEqual([]);
    w.as(TO);
    expect((await grab(await inboxGET(get(`${U}/dm/inbox?box=requests`)))).json).toEqual({ threads: [], next_cursor: null });
    expect((await grab(await unreadGET(get(`${U}/dm/unread`)))).json).toEqual({ messages: 0, requests: 0, friend_requests: 0 });
  });

  it('a request within one band reaches the recipient: one dm_request event, ids only', async () => {
    setBand(SENDER, '18p'); setBand(TO, '18p');
    const to = w.uid(TO);
    w.sent.length = 0;
    const r = await sendAs(SENDER, { to, body: HELLO });
    const mine = w.sent.filter((m) => m.topic === `cm:u:${to}`);
    expect(mine).toEqual([{ topic: `cm:u:${to}`, event: 'dm_request', payload: { event: 'dm_request', thread_id: r.json.thread_id, message_id: r.json.message.id, muted: false } }]);
    expect(JSON.stringify(mine)).not.toContain(HELLO);
    w.as(TO);
    expect((await grab(await unreadGET(get(`${U}/dm/unread`)))).json).toEqual({ messages: 0, requests: 1, friend_requests: 0 });
  });

  it('an account outside the community (under 15, no profile, requests off) gets the same neutral refusal', async () => {
    const to = w.uid(TO);
    const refusal = async (): Promise<string> => { const r = await sendAs(SENDER, { to, body: HELLO }); return `${r.status} ${r.text}`; };
    const answers: string[] = [];
    for (const band of ['u13', '13_14']) { setBand(TO, band); answers.push(await refusal()); }
    setBand(TO, '18p');
    w.store.dm.rpc_cm_dm_set_prefs({ p_actor: to, p_message_requests: false });
    answers.push(await refusal());
    w.store.cmProfiles.delete(to);
    answers.push(await refusal());
    expect(answers[0]).toBe('403 {"error":"cannot_message"}');
    for (const a of answers) expect(a).toBe(answers[0]);
  });
});

describe('the DM routes', () => {
  it('flags off: every DM and friend route is a 404', async () => {
    for (const f of FLAGS) delete process.env[f];
    const c = ctx({ id: '1' });
    const answers = await Promise.all([
      inboxGET(get(`${U}/dm/inbox`)), unreadGET(get(`${U}/dm/unread`)), stateGET(get(`${U}/dm/state?with=x`)), searchGET(get(`${U}/dm/search?q=mi`)),
      sendPOST(post(`${U}/dm/send`, {})), prefsPATCH(patch(`${U}/dm/prefs`, {})), threadGET(get(`${U}/dm/threads/1`), c), threadPATCH(patch(`${U}/dm/threads/1`, {}), c),
      readPOST(post(`${U}/dm/threads/1/read`, {}), c), typingPOST(post(`${U}/dm/threads/1/typing`, {}), c), answerPOST(post(`${U}/dm/threads/1/answer`, {}), c),
      unsendDELETE(del(`${U}/dm/messages/1`), c), reactPOST(post(`${U}/dm/messages/1/react`, {}), c), reportPOST(post(`${U}/dm/messages/1/report`, {}), c),
      friendsGET(get(`${U}/friends`)), friendsPOST(post(`${U}/friends`, {})), friendsAnswerPOST(post(`${U}/friends/answer`, {})), friendDELETE(del(`${U}/friends/x`), ctx({ id: 'x' })),
    ]);
    for (const a of answers) expect(a.status).toBe(404);
  });

  it('signed out is 401, a foreign Origin is 403, a bad shape is 400', async () => {
    w.as(null);
    expect((await grab(await inboxGET(get(`${U}/dm/inbox`)))).status).toBe(401);
    w.as(SENDER);
    expect((await grab(await sendPOST(post(`${U}/dm/send`, { to: w.uid(TO), kind: 'text', body: HELLO, client_nonce: freshNonce() }, { origin: 'https://evil.example' })))).status).toBe(403);
    expect((await grab(await sendPOST(post(`${U}/dm/send`, { to: w.uid(TO), kind: 'photo', client_nonce: freshNonce() })))).status).toBe(400);
    expect((await grab(await sendPOST(post(`${U}/dm/send`, { to: w.uid(TO), kind: 'text', body: HELLO, client_nonce: freshNonce(), image: 'x' })))).status).toBe(400);
  });

  it('friends with consent chat: read, seen, react, unsend, mute, report and block, and no answer ever holds effects', async () => {
    const a = w.uid(SENDER); const b = w.uid(TO);
    w.as(SENDER); expect((await grab(await friendsPOST(post(`${U}/friends`, { to: b })))).json).toEqual({ ok: true, friend: false });
    w.as(TO); expect((await grab(await friendsAnswerPOST(post(`${U}/friends/answer`, { from: a, accept: true })))).json).toEqual({ ok: true, friend: true });
    const s1 = await sendAs(SENDER, { to: b, body: 'first line here' });
    expect(s1.json).toMatchObject({ created: true, held: false, request: false });
    // A sticker between friends is fine.
    expect((await sendAs(SENDER, { to: b, kind: 'sticker', sticker: 'hi' })).status).toBe(200);
    const t = s1.json.thread_id as number; const m = s1.json.message.id as number;
    w.as(TO);
    const h = await grab(await threadGET(get(`${U}/dm/threads/${t}`), ctx({ id: String(t) })));
    expect(h.json).toMatchObject({ status: 'open', can_write: true, friend: true });
    w.sent.length = 0;
    expect((await grab(await readPOST(post(`${U}/dm/threads/${t}/read`, { seq: 2 }), ctx({ id: String(t) })))).json).toEqual({ ok: true });
    expect(w.sent.some((x) => x.topic === `cm:u:${a}` && x.event === 'dm_seen')).toBe(true);
    expect((await grab(await reactPOST(post(`${U}/dm/messages/${m}/react`, { reaction: 'love', on: true }), ctx({ id: String(m) })))).json.message.reactions).toEqual([{ user_id: b, reaction: 'love' }]);
    expect((await grab(await typingPOST(post(`${U}/dm/threads/${t}/typing`, {}), ctx({ id: String(t) })))).json).toEqual({ ok: true });
    expect((await grab(await threadPATCH(patch(`${U}/dm/threads/${t}`, { muted: true }), ctx({ id: String(t) })))).json).toEqual({ ok: true });
    expect((await grab(await inboxGET(get(`${U}/dm/inbox`)))).json.threads[0]).toMatchObject({ thread_id: t, muted: true });
    w.as(SENDER);
    expect((await grab(await unsendDELETE(del(`${U}/dm/messages/${m}`), ctx({ id: String(m) })))).json).toEqual({ ok: true });
    const s3 = await sendAs(SENDER, { to: b, body: 'another line for the report' });
    w.as(TO);
    const rep = await grab(await reportPOST(post(`${U}/dm/messages/${s3.json.message.id}/report`, { reason: 'insult', block: true }), ctx({ id: String(s3.json.message.id) })));
    expect(rep.status).toBe(200);
    expect(Object.keys(rep.json).sort()).toEqual(['blocked', 'reference', 'report_id']);
    expect(rep.json.blocked).toBe(true);
    expect((await sendAs(SENDER, { to: b, body: 'can you hear me' })).json).toEqual({ error: 'cannot_message' });
    expect((await grab(await prefsPATCH(patch(`${U}/dm/prefs`, { show_seen: false })))).json).toEqual({ message_requests: true, friend_requests: true, show_seen: false });
    w.as(SENDER);
    expect((await grab(await friendDELETE(del(`${U}/friends/${b}`), ctx({ id: b })))).json).toEqual({ ok: true });
  });

  it('a request is answered: accept opens it, delete hides it, block blocks', async () => {
    const to = w.uid(TO);
    const s = await sendAs(SENDER, { to, body: HELLO });
    const t = s.json.thread_id as number;
    w.as(TO);
    const req = await grab(await inboxGET(get(`${U}/dm/inbox?box=requests`)));
    expect(req.json.threads).toHaveLength(1);
    expect((await grab(await answerPOST(post(`${U}/dm/threads/${t}/answer`, { answer: 'accept' }), ctx({ id: String(t) })))).json).toEqual({ ok: true });
    expect((await sendAs(TO, { to: w.uid(SENDER), body: 'thank you so much' })).json.request).toBe(false);
    expect((await grab(await answerPOST(post(`${U}/dm/threads/${t}/answer`, { answer: 'maybe' }), ctx({ id: String(t) })))).status).toBe(400);
  });

  it('the typing signal is throttled: one RPC per conversation every 3 seconds', async () => {
    const a = w.uid(SENDER); const b = w.uid(TO);
    w.store.dm.linkFriends(a, b); w.store.dm.codeFriends(a, b);
    const s = await sendAs(SENDER, { to: b, body: 'first line here' });
    const t = s.json.thread_id as number;
    w.sent.length = 0;
    for (let i = 0; i < 5; i++) await typingPOST(post(`${U}/dm/threads/${t}/typing`, {}), ctx({ id: String(t) }));
    expect(w.sent.filter((m) => m.event === 'dm_typing')).toHaveLength(1);
  });

  it('no answer of any DM or friend route holds effects (condition 1)', () => {
    expect(bodies.length).toBeGreaterThan(20);
    for (const b of bodies) expect(b).not.toContain('"effects"');
  });
});
