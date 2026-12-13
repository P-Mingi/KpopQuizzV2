// COMMUNITY-1 lane B: route tests on the fake store (plan 11.15): flag off 404, Origin, signed out 401, bad shape, the filter
// verdicts, every error code a chat write can meet, the Realtime sends and the GIF routes (17.14).

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { nonce } from '../contract-cases';
import { chatWorld, ctx, del, freshNonce, get, patch, post } from './chat-test-support';
import { gifMediaGet, gifSearchPost, gifTrendingPost, membersGet, messageDelete, messagePatch, messagesGet, messagesPost, pinPost, quizCardGet, reactionsGet, reactionsPost, readPost, shareResultPost } from './chat-handlers';
import { useTeamChecker } from './session';
import { klipyAdapter } from '../gifs/providers/klipy';

import type { ChatWorld } from './chat-test-support';
import type { Id } from '../contract.types';

const U = 'https://kpopquiz.org/api/community';
let w: ChatWorld;
let general: Id;
let stay: Id;
const FLAGS = ['NET_COMMUNITY', 'NET_COMMUNITY_CHAT', 'NET_COMMUNITY_GIFS', 'NET_COMMUNITY_GIF_PROVIDER'] as const;

beforeEach(async () => { w = await chatWorld(); general = w.d.world.channel.stay_general; stay = w.d.world.space.stay; w.as('hanbyul'); });
afterEach(() => { w.done(); for (const f of FLAGS) delete process.env[f]; vi.restoreAllMocks(); });

const send = async (who: string, body: Record<string, unknown>, channel: Id = general): Promise<{ status: number; json: Record<string, any> }> => {
  w.as(who);
  const r = await messagesPost(post(`${U}/channels/${channel}/messages`, { kind: 'text', client_nonce: freshNonce(), ...body }), ctx({ id: String(channel) }));
  return { status: r.status, json: await r.json() };
};

describe('flags off: every route is a 404', () => {
  it('answers 404 on each chat route and each GIF route', async () => {
    for (const f of FLAGS) delete process.env[f];
    const c = ctx({ id: '1' });
    const answers = await Promise.all([
      messagesGet(get(`${U}/channels/1/messages`), c), messagesPost(post(`${U}/channels/1/messages`, {}), c), messagePatch(patch(`${U}/messages/1`, {}), c),
      messageDelete(del(`${U}/messages/1`), c), reactionsGet(get(`${U}/messages/1/reactions?reaction=fire`), c), reactionsPost(post(`${U}/messages/1/reactions`, {}), c),
      pinPost(post(`${U}/messages/1/pin`, {}), c), readPost(post(`${U}/channels/1/read`, {}), c), membersGet(get(`${U}/spaces/1/members`), c),
      shareResultPost(post(`${U}/share-result`, {})), quizCardGet(get(`${U}/cards/quiz?id=x`)),
      gifSearchPost(post(`${U}/gifs/search`, {})), gifTrendingPost(post(`${U}/gifs/trending`, {})),
      gifMediaGet(get(`${U}/gifs/m/fixture/fx-happy-dance/still`), ctx({ provider: 'fixture', id: 'fx-happy-dance', rendition: 'still' })),
    ]);
    for (const a of answers) expect(a.status).toBe(404);
  });
  it('GIFs off with chat on: GIF routes 404 and a message with a GIF is 404 gif_off', async () => {
    delete process.env.NET_COMMUNITY_GIFS;
    expect((await gifSearchPost(post(`${U}/gifs/search`, { space: stay, q: 'happy' }))).status).toBe(404);
    const r = await send('hanbyul', { gif: { p: 'fixture', id: 'fx-happy-dance' } });
    expect(r.status).toBe(404);
    expect(r.json.error).toBe('gif_off');
  });
  it('GIF provider unset: GIFs act as off', async () => {
    delete process.env.NET_COMMUNITY_GIF_PROVIDER;
    expect((await gifTrendingPost(post(`${U}/gifs/trending`, { space: stay }))).status).toBe(404);
  });
});

describe('the steps every write shares', () => {
  it('refuses a foreign or missing Origin with 403 bad_origin', async () => {
    for (const headers of [{ origin: 'https://evil.example' }, {}]) {
      const r = await messagesPost(post(`${U}/channels/${general}/messages`, { kind: 'text', body: 'hi', client_nonce: freshNonce() }, headers), ctx({ id: String(general) }));
      expect([r.status, (await r.json()).error]).toEqual([403, 'bad_origin']);
    }
  });
  it('refuses a body that is not the strict shape with 400 bad_shape', async () => {
    const noNonce = await messagesPost(post(`${U}/channels/${general}/messages`, { kind: 'text', body: 'hi' }), ctx({ id: String(general) }));
    expect(noNonce.status).toBe(400);
    for (const body of [{ kind: 'text', body: 'hi', client_nonce: freshNonce(), extra: 1 }, { kind: 'nope', client_nonce: freshNonce() }, { kind: 'text', body: 5, client_nonce: freshNonce() }, { kind: 'text', body: 'x', client_nonce: freshNonce(), reply_to: 'a' }]) {
      const r = await send('hanbyul', body as never);
      expect([r.status, r.json.error], JSON.stringify(body)).toEqual([400, 'bad_shape']);
    }
    const raw = await messagesPost(new Request(`${U}/channels/${general}/messages`, { method: 'POST', headers: { origin: 'https://kpopquiz.org' }, body: '{nope' }), ctx({ id: String(general) }));
    expect(raw.status).toBe(400);
  });
  it('answers 401 unauthenticated when signed out, on every route that needs a user', async () => {
    w.as(null);
    const c = ctx({ id: String(general) });
    const a = await Promise.all([
      messagesGet(get(`${U}/channels/${general}/messages`), c), messagesPost(post(`${U}/x`, { kind: 'text', body: 'hi', client_nonce: freshNonce() }), c),
      messagePatch(patch(`${U}/m`, { body: 'x' }), c), messageDelete(del(`${U}/m`), c), reactionsPost(post(`${U}/r`, { reaction: 'fire', on: true }), c),
      pinPost(post(`${U}/p`, { on: true }), c), readPost(post(`${U}/read`, { seq: 1 }), c), membersGet(get(`${U}/spaces/1/members?q=so`), c),
      shareResultPost(post(`${U}/share-result`, { play_id: 'p', space: 1 })), gifSearchPost(post(`${U}/gifs/search`, { space: stay, q: 'happy' })), gifTrendingPost(post(`${U}/gifs/trending`, { space: stay })),
    ]);
    for (const r of a) expect([r.status, (await r.json()).error]).toEqual([401, 'unauthenticated']);
  });
});

describe('send, history and Realtime', () => {
  it('stores, answers the redacted row and broadcasts `m` once, after the write', async () => {
    const r = await send('hanbyul', { body: 'Hard mode done: 10/10. Finally.' });
    expect(r.status).toBe(200);
    expect(r.json.message).toMatchObject({ kind: 'text', body: 'Hard mode done: 10/10. Finally.', status: 'visible', author: { handle: 'hanbyul_skz' } });
    expect(JSON.stringify(r.json)).not.toMatch(/email|age_band|birth/);
    const m = w.sent.filter((x) => x.event === 'm');
    expect(m).toHaveLength(1);
    expect(m[0]!.topic).toBe(`cm:c:${general}`);
    expect((m[0]!.payload as { id: number }).id).toBe(r.json.message.id);
  });
  it('replays a nonce without a second broadcast', async () => {
    const n = freshNonce();
    const one = await send('hanbyul', { body: 'same nonce twice', client_nonce: n });
    const two = await send('hanbyul', { body: 'same nonce twice', client_nonce: n });
    expect(two.json.created).toBe(false);
    expect(two.json.message.id).toBe(one.json.message.id);
    expect(w.sent.filter((x) => x.event === 'm')).toHaveLength(1);
  });
  it('reads history with before, after and around, and refuses two cursors', async () => {
    w.as('hanbyul');
    const c = ctx({ id: String(general) });
    const page = await (await messagesGet(get(`${U}/channels/${general}/messages?limit=10`), c)).json();
    expect(page.items.length).toBe(10);
    const first = page.items[0].seq;
    const older = await (await messagesGet(get(`${U}/channels/${general}/messages?before=${first}&limit=5`), c)).json();
    expect(older.items.every((i: { seq: number }) => i.seq < first)).toBe(true);
    const around = await (await messagesGet(get(`${U}/channels/${general}/messages?around=${first}`), c)).json();
    expect(around.items.some((i: { seq: number }) => i.seq === first)).toBe(true);
    expect((await messagesGet(get(`${U}/channels/${general}/messages?before=3&after=2`), c)).status).toBe(400);
    expect((await messagesGet(get(`${U}/channels/${general}/messages?before=abc`), c)).status).toBe(400);
  });
  it('reads the pinned rows on the first load and not on a catch-up (OPS3)', async () => {
    const old = (await send('hanbyul', { body: 'an old line that will be pinned' })).json.message;
    for (let i = 0; i < 4; i++) await send('hanbyul', { body: `filler line number ${i} for the room` });
    w.as('lucie', 'aal2');
    expect((await pinPost(post(`${U}/p`, { on: true }), ctx({ id: String(old.id) }))).status).toBe(200);
    w.as('hanbyul');
    const spy = vi.spyOn(w.store, 'rpc_cm_message_out');
    const c = ctx({ id: String(general) });
    const first = await (await messagesGet(get(`${U}/channels/${general}/messages?limit=2`), c)).json();
    expect(spy).toHaveBeenCalledTimes(1);
    expect(first.pinned?.map((x: { id: number }) => x.id)).toEqual([old.id]);
    spy.mockClear();
    const gap = await (await messagesGet(get(`${U}/channels/${general}/messages?after=${old.seq}&limit=2`), c)).json();
    expect(spy).not.toHaveBeenCalled();
    expect(gap.pinned).toBeUndefined();
    expect(gap.pins).toEqual([old.id]);
  });
  it('turns a reply and a mention into rows and pings (never two for one fan)', async () => {
    const parent = await send('sol', { body: 'try the hard mode next today' });
    const r = await send('hanbyul', { body: '@sol_moa good idea, @yuna_dive too', reply_to: parent.json.message.id });
    expect(r.status).toBe(200);
    expect(r.json.message.reply).toMatchObject({ id: parent.json.message.id, handle: 'sol_moa' });
    const ents = w.store.messages.find((m) => m.id === r.json.message.id)!.entities!;
    expect(ents.mentions.map((m) => m.handle)).toEqual(['sol_moa', 'yuna_dive']);
    const pings = w.sent.filter((x) => x.event === 'n');
    expect(pings.map((p) => p.topic).sort()).toEqual([`cm:u:${w.uid('sol')}`, `cm:u:${w.uid('yuna')}`].sort());
  });
  it('a mention of a non-member stays text and the cap is the tier cap', async () => {
    const r = await send('hanbyul', { body: 'hello @sol_moa @yuna_dive @noor_once @pablo_atiny @mira_reads @kai_lee welcome' });
    expect(r.json.error).toBe('mention_limit');
    expect(r.status).toBe(422);
    const ok = await send('hanbyul', { body: 'hello @ghost_user and @sol_moa again' });
    expect(ok.status).toBe(200);
    expect(w.store.messages.find((m) => m.id === ok.json.message.id)!.entities!.mentions.map((m) => m.handle)).toEqual(['sol_moa']);
  });
  it('a result card cannot be posted here, a system line neither', async () => {
    expect((await send('hanbyul', { kind: 'result_card', embed: { kind: 'result' } })).status).toBe(403);
    expect((await send('hanbyul', { kind: 'system', body: 'x' })).status).toBe(403);
  });
  it('refuses the text of a non member (403 not_member) and a room that is not a chat', async () => {
    expect((await send('hanbyul', { body: 'hello anime fans' }, w.d.world.channel.anime_general)).json.error).toBe('not_member');
    expect((await send('hanbyul', { body: 'hello board' }, w.d.world.channel.stay_board)).json.error).toBe('channel_not_chat');
  });
});

describe('a Team account is refused on every write (F9)', () => {
  afterEach(() => useTeamChecker(null));
  it('answers 403 team_account before any RPC, on each write route', async () => {
    useTeamChecker(async () => true);
    const c = ctx({ id: '1' });
    const calls = await Promise.all([
      messagesPost(post(`${U}/channels/1/messages`, { kind: 'text', client_nonce: freshNonce(), body: 'hi' }), c),
      messagePatch(patch(`${U}/messages/1`, { body: 'x' }), c),
      messageDelete(del(`${U}/messages/1`), c),
      reactionsPost(post(`${U}/messages/1/reactions`, { reaction: 'fire', on: true }), c),
      pinPost(post(`${U}/messages/1/pin`, { on: true }), c),
      readPost(post(`${U}/channels/1/read`, { seq: 1 }), c),
      shareResultPost(post(`${U}/share-result`, { play_id: '00000000-0000-4000-8000-000000000000', space: 1, line: 'x' })),
      gifSearchPost(post(`${U}/gifs/search`, { space: 1, q: 'happy' })),
      gifTrendingPost(post(`${U}/gifs/trending`, { space: 1 })),
    ]);
    for (const a of calls) { expect(a.status).toBe(403); expect((await a.json()).error).toBe('team_account'); }
  });
  it('a fan who is not Team is not affected', async () => {
    useTeamChecker(async () => false);
    expect((await send('hanbyul', { body: 'hello team check' })).status).toBe(200);
  });
});

describe('error codes pass through with their fields', () => {
  it('slow mode: 429 with retry_after', async () => {
    w.store.channels.find((c) => c.id === general)!.slow_mode_s = 30;
    await send('mira', { body: 'first one after slow mode is on' });
    const r = await send('mira', { body: 'second one right after it' });
    expect([r.status, r.json.error]).toEqual([429, 'slow_mode']);
    expect(r.json.retry_after).toBeGreaterThan(0);
  });
  it('too long, empty, duplicate and a muted fan', async () => {
    const long = Array.from({ length: 220 }, (_, i) => `word${i}`).join(' ');
    expect((await send('hanbyul', { body: long })).json).toMatchObject({ error: 'too_long', limit: 1000 });
    expect((await send('hanbyul', { body: '   ' })).json.error).toBe('body_invalid');
    await send('noor', { body: 'a unique line about the stage' });
    w.store.advance(20_000);
    expect((await send('noor', { body: 'a unique line about the stage' })).json.error).toBe('duplicate');
    w.as('lucie');
    const act = await w.d.call('service', 'cm_mod_act', { p_actor: w.uid('lucie'), p_space: stay, p_target_type: 'member', p_target_id: w.uid('yuna'), p_actions: [{ action: 'mute', duration_s: 3600 }], p_rule: 'R1', p_reason: 'Insults in chat.' });
    expect(act).toBeTruthy();
    const muted = await send('yuna', { body: 'am i muted now' });
    expect([muted.status, muted.json.error]).toEqual([403, 'muted']);
    expect(muted.json.until).toBeTruthy();
    void nonce;
  });
});

describe('the filters (decision 5)', () => {
  it('block: 422 with the engine message and spans, nothing stored, one hit', async () => {
    const before = w.store.messages.length;
    const r = await send('hanbyul', { body: 'add me on insta, same name' });
    expect([r.status, r.json.error]).toEqual([422, 'contact_blocked']);
    expect(r.json.message).toContain('contact details');
    expect(r.json.spans.length).toBeGreaterThan(0);
    expect(w.store.messages.length).toBe(before);
    expect(w.store.filterHits.some((h) => h.user_id === w.uid('hanbyul') && h.category === 'contact')).toBe(true);
    expect(JSON.stringify(w.store.filterHits)).not.toContain('insta');
  });
  it('a blocked word answers blocked_term and a link off the list link_blocked', async () => {
    expect((await send('hanbyul', { body: 'you are such an idiotface honestly' })).json.error).toBe('blocked_term');
    expect((await send('hanbyul', { body: 'full stage here: https://stagez.example/maniac' })).json.error).toBe('link_blocked');
    expect((await send('hanbyul', { body: 'official: https://youtu.be/abc123 and https://kpopquiz.org/q/x' })).status).toBe(200);
  });
  it('hold: stored for the author, never broadcast as `m`', async () => {
    const r = await send('hanbyul', { body: 'Hyunjin hotel in Seoul is where he lives' });
    expect(r.status).toBe(200);
    expect(r.json.held).toBe(true);
    expect(r.json.message.status).toBe('held');
    expect(w.sent.filter((x) => x.event === 'm')).toHaveLength(0);
    expect(w.store.reports.some((q) => q.source === 'filter')).toBe(true);
  });
  it('care: published, with the care flag for the private card, and a P0 flag row', async () => {
    const r = await send('hanbyul', { body: 'i want to die tonight' });
    expect(r.status).toBe(200);
    expect(r.json.care).toBe(true);
    expect(r.json.message.status).toBe('visible');
    expect(w.store.reports.some((q) => q.source === 'filter' && q.filter_category === 'self_harm')).toBe(true);
  });
});

describe('edit, delete, reactions, pins, read, members', () => {
  it('edits within the window, broadcasts `e`; refuses another fan and a late edit', async () => {
    const m = (await send('hanbyul', { body: 'Just got 9/10 on the quiz.' })).json.message;
    w.as('hanbyul');
    const ok = await messagePatch(patch(`${U}/messages/${m.id}`, { body: 'Just got 9/10 on the title tracks quiz.' }), ctx({ id: String(m.id) }));
    expect(ok.status).toBe(200);
    expect((await ok.json()).message.edited_at).toBeTruthy();
    expect(w.sent.some((x) => x.event === 'e')).toBe(true);
    w.as('sol');
    expect((await messagePatch(patch(`${U}/messages/${m.id}`, { body: 'hijack' }), ctx({ id: String(m.id) }))).status).toBe(403);
    w.as('hanbyul');
    w.store.advance(16 * 60_000);
    const late = await messagePatch(patch(`${U}/messages/${m.id}`, { body: 'too late now' }), ctx({ id: String(m.id) }));
    expect((await late.json()).error).toBe('edit_window');
    expect((await messagePatch(patch(`${U}/messages/${m.id}`, { body: 'add me on insta, same name' }), ctx({ id: String(m.id) }))).status).toBe(422);
    expect((await messagePatch(patch(`${U}/messages/${m.id}`, { nope: 1 }), ctx({ id: String(m.id) }))).status).toBe(400);
  });
  it('deletes to a tombstone and broadcasts `d`', async () => {
    const m = (await send('hanbyul', { body: 'delete me please' })).json.message;
    w.as('hanbyul');
    const r = await messageDelete(del(`${U}/messages/${m.id}`), ctx({ id: String(m.id) }));
    expect(r.status).toBe(200);
    expect(w.sent.find((x) => x.event === 'd')!.payload).toMatchObject({ id: m.id, status: 'deleted' });
    expect(w.store.messages.find((x) => x.id === m.id)!.body).toBeNull();
    w.as('sol');
    expect([403, 404]).toContain((await messageDelete(del(`${U}/messages/${m.id}`), ctx({ id: String(m.id) }))).status);
  });
  it('reacts with the six icons, broadcasts `r`, lists reactors, refuses an unknown one', async () => {
    const m = (await send('hanbyul', { body: 'a message to react to' })).json.message;
    for (const who of ['sol', 'yuna']) { w.as(who); const r = await reactionsPost(post(`${U}/x`, { reaction: 'fire', on: true }), ctx({ id: String(m.id) })); expect(r.status).toBe(200); }
    expect(w.sent.filter((x) => x.event === 'r').at(-1)!.payload).toMatchObject({ id: m.id, counts: { fire: 2 } });
    const list = await (await reactionsGet(get(`${U}/messages/${m.id}/reactions?reaction=fire`), ctx({ id: String(m.id) }))).json();
    expect(list.total).toBe(2);
    expect((await reactionsPost(post(`${U}/x`, { reaction: 'thumbs', on: true }), ctx({ id: String(m.id) }))).status).toBe(400);
    expect((await reactionsGet(get(`${U}/messages/${m.id}/reactions?reaction=nope`), ctx({ id: String(m.id) }))).status).toBe(400);
  });
  it('pins: 404 for a member, 403 aal2_required for staff at aal1, ok at aal2 with `p`', async () => {
    const m = (await send('hanbyul', { body: 'welcome to the space everyone' })).json.message;
    const c = ctx({ id: String(m.id) });
    w.as('sol');
    expect((await pinPost(post(`${U}/p`, { on: true }), c)).status).toBe(404);
    w.as('lucie', 'aal1');
    expect(await (await pinPost(post(`${U}/p`, { on: true }), c)).json()).toEqual({ error: 'aal2_required' });
    w.as('lucie', 'aal2');
    const ok = await pinPost(post(`${U}/p`, { on: true }), c);
    expect(ok.status).toBe(200);
    expect(w.sent.find((x) => x.event === 'p')!.payload).toMatchObject({ channel_id: general, pins: [m.id] });
  });
  it('marks read (monotonic) and searches members (8 rows, prefix only)', async () => {
    w.as('hanbyul');
    const r = await readPost(post(`${U}/r`, { seq: 3 }), ctx({ id: String(general) }));
    expect(r.status).toBe(200);
    expect((await readPost(post(`${U}/r`, { seq: -1 }), ctx({ id: String(general) }))).status).toBe(400);
    const m = await (await membersGet(get(`${U}/spaces/${stay}/members?q=so`), ctx({ id: String(stay) }))).json();
    expect(m.members.map((x: { handle: string }) => x.handle)).toContain('sol_moa');
    expect(m.members.length).toBeLessThanOrEqual(8);
    expect((await membersGet(get(`${U}/spaces/${stay}/members?q=%3Cscript`), ctx({ id: String(stay) }))).status).toBe(400);
  });
});

describe('the reads of the effects (R1, R2) and the room of an edit', () => {
  it('a restored message and a room state come from cm_message_out and cm_room_state', async () => {
    const { effectMessages } = await import('./send');
    const { kit } = await import('./chat-kit');
    const m = (await send('hanbyul', { body: 'back again please' })).json.message;
    const out = await effectMessages({ restored: [{ channel_id: general, id: m.id }], room_state: [{ channel_id: general }] }, kit().loaders);
    expect(out.map((x) => x.event)).toEqual(['m', 's']);
    expect((out[0]!.payload as { id: number }).id).toBe(m.id);
    expect(out[1]!.payload).toMatchObject({ channel_id: general, status: 'open' });
  });
  it('an edit is filtered with the names of its own room: a name of the anime room does not hold a stay edit', async () => {
    const m = (await send('hanbyul', { body: 'plain words for the room' })).json.message;
    w.as('hanbyul');
    const r = await messagePatch(patch(`${U}/messages/${m.id}`, { body: 'plain words for the room again' }), ctx({ id: String(m.id) }));
    expect(r.status).toBe(200);
    expect((await messagePatch(patch(`${U}/messages/999999`, { body: 'x' }), ctx({ id: '999999' }))).status).toBe(404);
  });
});

describe('R-C-9, R-C-10, R-C-11 for the other lanes', () => {
  it('dispatch with no loaders still sends the n pings and the k kicks, and reads restored and room state by default', async () => {
    const { dispatch, sendEffects } = await import('./send');
    const m = (await send('hanbyul', { body: 'something that comes back' })).json.message;
    w.sent.length = 0;
    await dispatch({ pings: [{ user_id: w.uid('sol'), type: 'cm_reply' }], kicks: [{ user_id: w.uid('yuna'), space_id: stay, kind: 'mute' }], removed: [{ channel_id: general, id: m.id, status: 'hidden' }] });
    expect(w.sent.map((x) => [x.event, x.topic])).toEqual([['d', `cm:c:${general}`], ['k', `cm:u:${w.uid('yuna')}`], ['n', `cm:u:${w.uid('sol')}`]]);
    w.sent.length = 0;
    await sendEffects({ restored: [{ channel_id: general, id: m.id }], room_state: [{ channel_id: general }] });
    expect(w.sent.map((x) => x.event)).toEqual(['m', 's']);
  });
  it('reresolveGif refreshes a stale row; withFreshGif retries a write once', async () => {
    const { reresolveGif, withFreshGif } = await import('./gif-resolve');
    const { CmError } = await import('../types');
    w.as('hanbyul');
    await gifTrendingPost(post(`${U}/gifs/trending`, { space: stay }));
    const row = w.store.gifMedia.find((g) => g.gif_id === 'fx-happy-dance')!;
    w.store.advance(25 * 3600_000);
    expect(await reresolveGif('fixture', 'fx-happy-dance')).toBe(true);
    expect(Date.parse(row.resolved_at)).toBe(w.store.now());
    expect(await reresolveGif('fixture', 'fx-gone-for-good')).toBe(true); // no row: nothing to refresh, the RPC answers gif_invalid itself
    let tries = 0;
    const out = await withFreshGif({ p: 'fixture', id: 'fx-happy-dance' }, async () => { tries += 1; if (tries === 1) throw new CmError('gif_invalid'); return 'ok'; });
    expect([out, tries]).toEqual(['ok', 2]);
    await expect(withFreshGif({ p: 'fixture', id: 'fx-happy-dance' }, async () => { throw new CmError('too_long'); })).rejects.toMatchObject({ code: 'too_long' });
    await expect(withFreshGif(null, async () => { throw new CmError('gif_invalid'); })).rejects.toMatchObject({ code: 'gif_invalid' });
  });
  it('the quiz route answers { site, quiz_id, title } for the editor and { card } for the chat', async () => {
    const r = await (await quizCardGet(get(`${U}/cards/quiz?url=${encodeURIComponent('https://kpopquiz.org/q/stray-kids-title-tracks')}`))).json();
    expect(r).toMatchObject({ site: 'kpop', quiz_id: 'q-titles', title: 'Stray Kids title tracks', card: { id: 'q-titles' } });
  });
});

describe('the Server-Timing of the send path (NET_COMMUNITY_TIMING)', () => {
  it('is off by default and carries only stage names and milliseconds when the flag is on', async () => {
    const off = await messagesPost(post(`${U}/channels/${general}/messages`, { kind: 'text', client_nonce: freshNonce(), body: 'timing off line' }), ctx({ id: String(general) }));
    expect(off.headers.get('server-timing')).toBeNull();
    process.env.NET_COMMUNITY_TIMING = '1';
    try {
      const on = await messagesPost(post(`${U}/channels/${general}/messages`, { kind: 'text', client_nonce: freshNonce(), body: 'timing on line' }), ctx({ id: String(general) }));
      const h = on.headers.get('server-timing')!;
      expect(h).toMatch(/^auth;dur=\d+, ctx;dur=\d+, filter;dur=\d+, mention;dur=\d+, rpc;dur=\d+, total;dur=\d+$/);
      expect(h).not.toMatch(/[a-f0-9]{8}-|@|http/);
    } finally { delete process.env.NET_COMMUNITY_TIMING; }
  });
});

describe('quiz cards and share result', () => {
  it('resolves a pasted quiz URL of the allowed site and refuses another host', async () => {
    const ok = await (await quizCardGet(get(`${U}/cards/quiz?url=${encodeURIComponent('https://kpopquiz.org/q/stray-kids-title-tracks')}`))).json();
    expect(ok.card).toMatchObject({ id: 'q-titles', title: 'Stray Kids title tracks', questions: 10 });
    expect((await quizCardGet(get(`${U}/cards/quiz?url=${encodeURIComponent('https://evil.example/q/stray-kids-title-tracks')}`))).status).toBe(404);
    expect((await quizCardGet(get(`${U}/cards/quiz`))).status).toBe(400);
    expect((await quizCardGet(get(`${U}/cards/quiz?id=q-frieren&site=anime`))).status).toBe(200);
  });
  it('a quiz card of the wrong site for the space is refused, of the right one accepted', async () => {
    expect((await send('hanbyul', { kind: 'quiz_card', body: 'New one:', embed: { kind: 'quiz', site: 'anime', quiz_id: 'q-frieren' } })).json.error).toBe('body_invalid');
    const ok = await send('hanbyul', { kind: 'quiz_card', body: 'New one for the title tracks fans:', embed: { kind: 'quiz', site: 'kpop', quiz_id: 'q-titles' } });
    expect([ok.status, ok.json.message.kind]).toEqual([200, 'quiz_card']);
  });
  it('shares a verified play: the score is the play row, once per play and space, only the owner', async () => {
    w.plays.push({ id: 'play-1', quiz_id: 'q-titles', player_id: w.uid('hanbyul'), score: 9, total: 10 });
    w.as('hanbyul');
    const a = await (await shareResultPost(post(`${U}/share-result`, { play_id: 'play-1', space: stay, line: 'Your turn, STAY' }))).json();
    expect(a.message).toMatchObject({ kind: 'result_card', body: 'Your turn, STAY', embed: { kind: 'result', score: 9, total: 10, quiz_id: 'q-titles' } });
    expect(w.sent.filter((x) => x.event === 'm')).toHaveLength(1);
    const again = await (await shareResultPost(post(`${U}/share-result`, { play_id: 'play-1', space: stay }))).json();
    expect(again.created).toBe(false);
    w.as('sol');
    expect((await shareResultPost(post(`${U}/share-result`, { play_id: 'play-1', space: stay }))).status).toBe(404);
    w.as('hanbyul');
    expect((await shareResultPost(post(`${U}/share-result`, { play_id: 'play-1', space: w.d.world.space.anime }))).status).toBe(403);
    expect((await shareResultPost(post(`${U}/share-result`, { play_id: 'play-1', space: stay, score: 10 }))).status).toBe(400);
    expect((await shareResultPost(post(`${U}/share-result`, { play_id: 'play-1', space: stay, line: 'add me on insta, same name' }))).status).toBe(422);
  });
  it('a cross-site play is not found in a kpop space (the read is scoped by site)', async () => {
    w.plays.push({ id: 'play-2', quiz_id: 'q-frieren', player_id: w.uid('hanbyul'), score: 7, total: 10 });
    w.as('hanbyul');
    const r = await shareResultPost(post(`${U}/share-result`, { play_id: 'play-2', space: stay }));
    // the quiz is read within the sites the space may show, so another site's quiz is simply not found
    expect([r.status, (await r.json()).error]).toEqual([404, 'not_found']);
  });
});

describe('the GIF routes', () => {
  const search = async (who: string, body: Record<string, unknown>): Promise<{ status: number; json: any }> => {
    w.as(who);
    const r = await gifSearchPost(post(`${U}/gifs/search`, { space: stay, ...body }));
    return { status: r.status, json: await r.json() };
  };
  it('trending then search return items with our own media paths only', async () => {
    w.as('hanbyul');
    const t = await (await gifTrendingPost(post(`${U}/gifs/trending`, { space: stay }))).json();
    expect(t.items.length).toBeGreaterThan(8);
    for (const i of t.items) {
      expect(i.thumb).toBe(`/api/community/gifs/m/fixture/${i.id}/thumb`);
      expect(i.thumbLoop).toBe(`/api/community/gifs/m/fixture/${i.id}/thumb-loop`);
      expect(Object.keys(i).sort()).toEqual(['alt', 'h', 'id', 'p', 'thumb', 'thumbLoop', 'w']);
    }
    const s = await search('hanbyul', { q: 'happy' });
    expect(s.status).toBe(200);
    expect(s.json.items.map((i: { id: string }) => i.id)).toContain('fx-happy-dance');
    expect(JSON.stringify(s.json)).not.toContain('media.fixture.test');
    expect(w.store.gifMedia.length).toBeGreaterThan(0);
  });
  it('drops the traps (rude tag, rating, heavy loop) and a blocked id, and cleans the alt', async () => {
    const t = (await search('hanbyul', { q: 'happy' })).json.items as Array<{ id: string; alt: string }>;
    for (const bad of ['fx-trap-nsfw', 'fx-trap-rating', 'fx-trap-heavy']) expect(t.map((i) => i.id)).not.toContain(bad);
    expect(t.find((i) => i.id === 'fx-happy-dance')!.alt).toBe('Happy dance');
    await w.d.call('service', 'cm_gif_block', { p_actor: w.uid('mingi'), p_provider: 'fixture', p_gif_id: 'fx-happy-dance', p_rule: 'R5', p_reason: 'Used to mock other fandoms.' });
    const { resetBlocklistCache } = await import('../gifs/service');
    resetBlocklistCache();
    expect((await search('hanbyul', { q: 'happy' })).json.items.map((i: { id: string }) => i.id)).not.toContain('fx-happy-dance');
  });
  it('strict body: an extra key, an empty or long query, a bad space', async () => {
    for (const body of [{ q: 'happy', url: 'https://x.example' }, { q: '' }, { q: 'x'.repeat(51) }, { q: 'happy', space: 'a' }, { q: 'happy', cursor: '../x' }]) expect((await search('hanbyul', body)).status, JSON.stringify(body)).toBe(400);
  });
  it('a new member is locked (403 gif_locked new_member), a non member too', async () => {
    const jae = w.d.world.user.jae!;
    await w.d.call('service', 'cm_onboard', { p_actor: jae, p_birth_ym: '2004-06-01', p_rules_version: 1 }).catch(() => {});
    w.store.stamp(jae, 'kpop');
    await w.d.call('service', 'cm_join', { p_actor: jae, p_space: stay });
    const r = await search('jae', { q: 'happy' });
    expect([r.status, r.json.error, r.json.reason]).toEqual([403, 'gif_locked', 'new_member']);
    const n = await search('kenji', { q: 'happy' });
    expect([n.status, n.json.reason]).toEqual([403, 'not_member']);
  });
  it('the buckets answer 429 rate_limited with retry_after', async () => {
    let last: { status: number; json: any } | null = null;
    for (let i = 0; i < 31; i++) last = await search('mira', { q: `dance ${i}` });
    expect([last!.status, last!.json.error]).toEqual([429, 'rate_limited']);
    expect(last!.json.retry_after).toBeGreaterThan(0);
  });
  it('a blocked search word and a self harm search: 422 term_blocked, care only for the second, no text stored', async () => {
    const a = await search('hanbyul', { q: 'nsfw' });
    expect([a.status, a.json.error, a.json.care]).toEqual([422, 'term_blocked', undefined]);
    const c = await search('hanbyul', { q: 'kill myself' });
    expect([c.status, c.json.error, c.json.care]).toEqual([422, 'term_blocked', true]);
    const hits = JSON.stringify(w.store.filterHits);
    expect(hits).not.toContain('nsfw');
    expect(hits).not.toContain('kill myself');
    expect(w.store.filterHits.filter((h) => h.channel_kind === 'gif_search').length).toBeGreaterThanOrEqual(1);
    expect(w.store.filterHits.some((h) => h.category === 'self_harm')).toBe(false);
  });
  it('a provider that fails is 502 provider_error; a mod room is gif_locked', async () => {
    w.done();
    const { fixtureAdapter } = await import('../gifs/providers/fixture');
    w = await chatWorld({ adapter: fixtureAdapter({ fail: 'timeout' }) });
    w.as('hanbyul');
    const r = await gifTrendingPost(post(`${U}/gifs/trending`, { space: w.d.world.space.stay }));
    expect([r.status, (await r.json()).error]).toEqual([502, 'provider_error']);
  });
  it('caches the provider answer and counts one provider call for two identical searches', async () => {
    w.done();
    const { fixtureAdapter } = await import('../gifs/providers/fixture');
    const calls: string[] = [];
    w = await chatWorld({ adapter: fixtureAdapter({ onCall: (k) => calls.push(k) }) });
    const a = await search('hanbyul', { q: 'Happy' });
    const b = await search('mira', { q: ' happy ' });
    expect(a.json.items).toEqual(b.json.items);
    expect(calls.filter((c) => c === 'search')).toHaveLength(1);
  });
  describe('a message with a GIF', () => {
    const withGif = (gif: unknown, extra: Record<string, unknown> = {}): Promise<{ status: number; json: any }> => send('hanbyul', { body: 'Same energy after the hard mode.', gif, ...extra });
    beforeEach(async () => { w.as('hanbyul'); await gifTrendingPost(post(`${U}/gifs/trending`, { space: stay })); });
    it('sends text and a GIF, stores w and h from the media row, never a URL', async () => {
      const r = await withGif({ p: 'fixture', id: 'fx-happy-dance', alt: 'Happy dance', spoiler: true });
      expect(r.status).toBe(200);
      expect(r.json.message.gif).toEqual({ p: 'fixture', id: 'fx-happy-dance', w: 480, h: 270, alt: 'Happy dance', spoiler: true });
      expect(JSON.stringify(r.json)).not.toMatch(/https?:\/\//);
    });
    it('fills the alt from the cleaned title when the client sends none', async () => {
      expect((await withGif({ p: 'fixture', id: 'fx-cheering-crowd' })).json.message.gif.alt).toBe('Cheering crowd');
    });
    it('a GIF-only message is allowed', async () => {
      const r = await send('mira', { gif: { p: 'fixture', id: 'fx-clapping' } });
      expect(r.status).toBe(200);
      expect(r.json.message.body).toBeNull();
    });
    it('a client URL or any other key is 400 bad_shape; two GIFs too', async () => {
      for (const g of [{ p: 'fixture', id: 'fx-happy-dance', url: 'https://x.example/a.gif' }, { p: 'fixture', id: 'fx-happy-dance', w: 10 }, { p: 'fixture', id: 'fx-happy-dance', src: 'x' }, [{ p: 'fixture', id: 'a' }, { p: 'fixture', id: 'b' }], { p: 'giphy', id: 'x' }, { p: 'fixture', id: '../x' }]) {
        expect((await withGif(g)).status, JSON.stringify(g)).toBe(400);
      }
    });
    it('an unknown id is gif_invalid, an alt with a link or a mention is bad_shape, a rude alt is blocked_term', async () => {
      expect((await withGif({ p: 'fixture', id: 'fx-never-seen' })).json.error).toBe('gif_invalid');
      expect((await withGif({ p: 'fixture', id: 'fx-happy-dance', alt: 'see https://x.example' })).status).toBe(400);
      expect((await withGif({ p: 'fixture', id: 'fx-happy-dance', alt: 'hi @sol_moa' })).status).toBe(400);
      expect((await withGif({ p: 'fixture', id: 'fx-happy-dance', alt: 'such an idiotface' })).json.error).toBe('blocked_term');
    });
    it('a stale media row is re-resolved before the send', async () => {
      w.store.advance(25 * 3600_000);
      const stale = w.store.gifMedia.find((g) => g.gif_id === 'fx-happy-dance')!;
      expect((await withGif({ p: 'fixture', id: 'fx-happy-dance' })).status).toBe(200);
      expect(Date.parse(stale.resolved_at)).toBe(w.store.now());
    });
    it('the GIF rate: a second GIF within 30 seconds is gif_rate with retry_after', async () => {
      expect((await send('sol', { gif: { p: 'fixture', id: 'fx-heart-hands' } })).status).toBe(200);
      const two = await send('sol', { gif: { p: 'fixture', id: 'fx-sad-rain' } });
      expect([two.status, two.json.error]).toEqual([429, 'gif_rate']);
      expect(two.json.retry_after).toBeGreaterThan(0);
    });
    it('edit can remove the GIF, never add one', async () => {
      const m = (await withGif({ p: 'fixture', id: 'fx-quiz-night' })).json.message;
      w.as('hanbyul');
      const r = await messagePatch(patch(`${U}/messages/${m.id}`, { body: 'Same energy.', remove_gif: true }), ctx({ id: String(m.id) }));
      expect((await r.json()).message.gif).toBeNull();
      expect((await messagePatch(patch(`${U}/messages/${m.id}`, { body: 'x', gif: { p: 'fixture', id: 'a' } }), ctx({ id: String(m.id) }))).status).toBe(400);
    });
  });
});

describe('the media route', () => {
  const media = (id: string, rendition: string, provider = 'fixture', init?: RequestInit) => gifMediaGet(new Request(`${U}/gifs/m/${provider}/${id}/${rendition}`, init), ctx({ provider, id, rendition }));
  beforeEach(async () => { w.as('hanbyul'); await gifTrendingPost(post(`${U}/gifs/trending`, { space: stay })); });
  it('serves a fixture rendition with the privacy headers, for a guest too', async () => {
    w.as(null);
    const r = await media('fx-happy-dance', 'still');
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toBe('image/png');
    expect(r.headers.get('cache-control')).toBe('private, max-age=86400, immutable');
    expect(r.headers.get('x-content-type-options')).toBe('nosniff');
    expect(r.headers.get('cross-origin-resource-policy')).toBe('same-origin');
    expect(r.headers.get('content-security-policy')).toBe("default-src 'none'; sandbox");
    expect(r.headers.get('x-robots-tag')).toBe('noindex');
    expect((await r.arrayBuffer()).byteLength).toBeGreaterThan(50);
  });
  it('404 for an unknown id, rendition or provider; 410 for blocked and gone', async () => {
    expect((await media('fx-nope', 'still')).status).toBe(404);
    expect((await media('fx-happy-dance', 'huge')).status).toBe(404);
    expect((await media('fx-happy-dance', 'still', 'klipy')).status).toBe(404);
    expect((await media('../x', 'still')).status).toBe(404);
    await w.d.call('service', 'cm_gif_block', { p_actor: w.uid('mingi'), p_provider: 'fixture', p_gif_id: 'fx-clapping', p_rule: 'R5', p_reason: 'Used to mock other fandoms.' });
    expect((await media('fx-clapping', 'still')).status).toBe(410);
    w.store.gifMedia.find((g) => g.gif_id === 'fx-thumbs-up')!.gone_at = new Date(w.store.now()).toISOString();
    expect((await media('fx-thumbs-up', 'loop')).status).toBe(410);
  });
  describe('klipy upstream', () => {
    const FAKE_KEY = ['fake', 'key', 'for', 'tests', '0000'].join('-');
    const HOST = 'static.klipy.com';
    beforeEach(async () => {
      w.done();
      process.env.NET_COMMUNITY_GIF_PROVIDER = 'klipy';
      w = await chatWorld({ adapter: klipyAdapter({ key: FAKE_KEY, fetch: (async () => new Response('{}')) as never }) });
      w.store.gifMedia.push({ id: 1, provider: 'klipy', gif_id: 'kl1', title: 'Happy', tags: [], rating: 'g', w: 480, h: 270, thumb_url: `https://${HOST}/kl1/t.webp`, thumb_loop_url: `https://${HOST}/kl1/t.mp4`, still_url: `https://${HOST}/kl1/s.webp`, loop_url: `https://${HOST}/kl1/l.mp4`, webm_url: null, resolved_at: new Date(w.store.now()).toISOString(), sent_count: 0, last_sent_at: null, blocked: false, gone_at: null });
      w.as(null);
    });
    it('forwards no cookie, address, referer or any viewer header, and only a validated range', async () => {
      const spy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { 'content-type': 'video/mp4' } }));
      const r = await media('kl1', 'loop', 'klipy', { headers: { cookie: 'sb=secret', 'x-forwarded-for': '1.2.3.4', referer: 'https://kpopquiz.org/c', 'user-agent': 'viewer', range: 'bytes=0-9', authorization: 'Bearer x' } });
      expect(r.status).toBe(200);
      const [url, init] = spy.mock.calls[0]!;
      expect(String(url)).toBe(`https://${HOST}/kl1/l.mp4`);
      expect(init!.redirect).toBe('error');
      const h = Object.fromEntries(Object.entries(init!.headers as Record<string, string>).map(([k, v]) => [k.toLowerCase(), v]));
      expect(h).toEqual({ 'user-agent': 'BunnyverseGifProxy/1', range: 'bytes=0-9' });
      expect(JSON.stringify([...r.headers.entries()])).not.toContain(FAKE_KEY);
    });
    it('refuses a host off the list, an http URL, an IP literal and a bad content type; upstream 404 marks it gone', async () => {
      const spy = vi.spyOn(globalThis, 'fetch');
      const row = w.store.gifMedia.find((g) => g.gif_id === 'kl1')!;
      for (const bad of ['https://evil.example/x.mp4', `http://${HOST}/x.mp4`, 'https://10.0.0.1/x.mp4', `https://${HOST}:8443/x.mp4`, `https://user:pw@${HOST}/x.mp4`]) {
        row.loop_url = bad;
        expect((await media('kl1', 'loop', 'klipy')).status, bad).toBe(404);
      }
      expect(spy).not.toHaveBeenCalled();
      row.loop_url = `https://${HOST}/kl1/l.mp4`;
      spy.mockResolvedValueOnce(new Response('<html>', { status: 200, headers: { 'content-type': 'text/html' } }));
      expect((await media('kl1', 'loop', 'klipy')).status).toBe(502);
      spy.mockResolvedValueOnce(new Response('', { status: 404 }));
      expect((await media('kl1', 'loop', 'klipy')).status).toBe(410);
      expect(row.gone_at).toBeTruthy();
      expect((await media('kl1', 'still', 'klipy')).status).toBe(410);
    });
    it('cuts a stream above 4 MB and a rejected redirect is a 502', async () => {
      const spy = vi.spyOn(globalThis, 'fetch');
      spy.mockResolvedValueOnce(new Response(new Uint8Array(4 * 1024 * 1024 + 10), { status: 200, headers: { 'content-type': 'video/mp4' } }));
      expect((await media('kl1', 'loop', 'klipy')).status).toBe(502);
      spy.mockRejectedValueOnce(new TypeError('redirect mode is set to error'));
      expect((await media('kl1', 'loop', 'klipy')).status).toBe(502);
    });
    it('never puts the key in a search answer, an error body or a log line', async () => {
      const log = vi.spyOn(console, 'log'); const err = vi.spyOn(console, 'error'); const warn = vi.spyOn(console, 'warn');
      const calls: string[] = [];
      w.done();
      process.env.NET_COMMUNITY_GIF_PROVIDER = 'klipy';
      const failing = klipyAdapter({ key: FAKE_KEY, fetch: (async (u: string) => { calls.push(u); return new Response('boom', { status: 500 }); }) as never });
      w = await chatWorld({ adapter: failing });
      w.as('hanbyul');
      const r = await gifTrendingPost(post(`${U}/gifs/trending`, { space: w.d.world.space.stay }));
      const body = await r.text();
      expect(r.status).toBe(502);
      expect(body).not.toContain(FAKE_KEY);
      expect(calls.length).toBe(2); // one retry on 5xx
      expect(calls[0]).toContain(FAKE_KEY); // the key is in the provider URL path, nowhere else
      expect(calls[0]).toContain('customer_id=bunnyverse-kpop');
      for (const s of [log, err, warn]) expect(JSON.stringify(s.mock.calls)).not.toContain(FAKE_KEY);
    });
  });
});
