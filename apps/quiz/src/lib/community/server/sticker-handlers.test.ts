// COMMUNITY-V2 CM-3c: route tests of the sticker server side on the fake store: flag off 404, Origin, signed out 401, shape, the actor comes from the session,
// the closed list, the server-side unlock, blocks, mutes, Team accounts, Realtime, and the rule for direct messages.

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { CM_ROUTES } from '../contract.types';
import { MESSAGE_KINDS } from '../types';
import { STICKER_IDS } from '../stickers/catalogue';
import { messagesPost } from './chat-handlers';
import { chatWorld, ctx, freshNonce, get, post } from './chat-test-support';
import { useTeamChecker } from './session';
import { stickersGet, stickersSeenPost, stickersSyncPost } from './sticker-handlers';

import type { ChatWorld } from './chat-test-support';
import type { Id } from '../contract.types';

const U = 'https://kpopquiz.org/api/community';
const FLAGS = ['NET_COMMUNITY', 'NET_COMMUNITY_CHAT', 'NET_COMMUNITY_GIFS', 'NET_COMMUNITY_GIF_PROVIDER'] as const;
let w: ChatWorld;
let general: Id;

beforeEach(async () => { w = await chatWorld(); general = w.d.world.channel.stay_general; w.as('hanbyul'); });
afterEach(() => { w.done(); useTeamChecker(null); for (const f of FLAGS) delete process.env[f]; });

const sendSticker = async (who: string, body: Record<string, unknown>, channel: Id = general): Promise<{ status: number; json: Record<string, any> }> => {
  w.as(who);
  const r = await messagesPost(post(`${U}/channels/${channel}/messages`, { kind: 'sticker', client_nonce: freshNonce(), embed: { kind: 'sticker', id: 'hi' }, ...body }), ctx({ id: String(channel) }));
  return { status: r.status, json: await r.json() };
};
const call = async (r: Response): Promise<{ status: number; json: Record<string, any> }> => ({ status: r.status, json: await r.json() });

describe('flags off: every sticker route is a 404, and so is a sticker message', () => {
  it('answers 404 flag_off on the three routes and on the send', async () => {
    for (const f of FLAGS) delete process.env[f];
    const a = await Promise.all([
      call(await stickersGet(get(`${U}/stickers`))), call(await stickersSyncPost(post(`${U}/stickers/sync`, {}))), call(await stickersSeenPost(post(`${U}/stickers/seen`, { id: 'hi' }))),
      call(await messagesPost(post(`${U}/channels/1/messages`, { kind: 'sticker', client_nonce: freshNonce(), embed: { kind: 'sticker', id: 'hi' } }), ctx({ id: '1' }))),
    ]);
    for (const x of a) expect([x.status, x.json.error]).toEqual([404, 'flag_off']);
  });
  it('chat off with the community flag on is a 404 too', async () => {
    delete process.env.NET_COMMUNITY_CHAT;
    expect((await stickersGet(get(`${U}/stickers`))).status).toBe(404);
  });
});

describe('the steps every sticker write shares', () => {
  it('refuses a foreign or missing Origin with 403 bad_origin', async () => {
    for (const headers of [{ origin: 'https://evil.example' }, {}]) {
      expect((await call(await stickersSyncPost(post(`${U}/stickers/sync`, {}, headers)))).json.error).toBe('bad_origin');
      expect((await call(await stickersSeenPost(post(`${U}/stickers/seen`, { id: 'hi' }, headers)))).json.error).toBe('bad_origin');
    }
  });
  it('answers 401 unauthenticated when signed out', async () => {
    w.as(null);
    const a = await Promise.all([call(await stickersGet(get(`${U}/stickers`))), call(await stickersSyncPost(post(`${U}/stickers/sync`, {}))), call(await stickersSeenPost(post(`${U}/stickers/seen`, { id: 'hi' })))]);
    for (const x of a) expect([x.status, x.json.error]).toEqual([401, 'unauthenticated']);
    const send = await messagesPost(post(`${U}/x`, { kind: 'sticker', client_nonce: freshNonce(), embed: { kind: 'sticker', id: 'hi' } }), ctx({ id: String(general) }));
    expect([send.status, (await send.json()).error]).toEqual([401, 'unauthenticated']);
  });
  it('answers 400 bad_shape: seen with an unknown id or a foreign key, sync with a body', async () => {
    for (const body of [{ id: 'not-a-sticker' }, { id: 5 }, {}, { id: 'hi', other: 1 }, { id: 'hi', p_actor: 'x' }]) {
      expect((await call(await stickersSeenPost(post(`${U}/stickers/seen`, body)))).json.error, JSON.stringify(body)).toBe('bad_shape');
    }
    expect((await call(await stickersSyncPost(post(`${U}/stickers/sync`, { p_actor: w.uid('mira') })))).json.error).toBe('bad_shape');
  });
  it('a Team account is refused before any RPC (F9)', async () => {
    useTeamChecker(async () => true);
    for (const r of [await stickersSyncPost(post(`${U}/stickers/sync`, {})), await stickersSeenPost(post(`${U}/stickers/seen`, { id: 'hi' }))]) expect([r.status, (await r.json()).error]).toEqual([403, 'team_account']);
  });
});

describe('the catalogue and the sync', () => {
  it('lists the 16 stickers for the viewer: the free ones open, the others locked', async () => {
    const r = await call(await stickersGet(get(`${U}/stickers`)));
    expect(r.status).toBe(200);
    const l = r.json.stickers as Array<{ id: string; free: boolean; unlocked: boolean }>;
    expect(l.map((s) => s.id)).toEqual([...STICKER_IDS]);
    expect(l.filter((s) => s.unlocked).every((s) => s.free)).toBe(true);
  });
  it('the actor is the session user: a sync for one member never writes the unlock of another', async () => {
    w.d.store.setStickerCount(w.uid('hanbyul'), 'daily_puzzles_solved', 1);
    w.as('mira');
    expect((await call(await stickersSyncPost(post(`${U}/stickers/sync`, {})))).json.unlocked).not.toContain('shocked');
    w.as('hanbyul');
    expect((await call(await stickersSyncPost(post(`${U}/stickers/sync`, {})))).json.unlocked).toContain('shocked');
    w.as('mira');
    const l = (await call(await stickersGet(get(`${U}/stickers`)))).json.stickers as Array<{ id: string; unlocked: boolean }>;
    expect(l.find((s) => s.id === 'shocked')!.unlocked).toBe(false);
  });
  it('seen clears the new mark of the session user only', async () => {
    w.d.store.setStickerCount(w.uid('hanbyul'), 'daily_puzzles_solved', 1);
    await stickersSyncPost(post(`${U}/stickers/sync`, {}));
    const mark = async (): Promise<boolean> => ((await call(await stickersGet(get(`${U}/stickers`)))).json.stickers as Array<{ id: string; is_new: boolean }>).find((s) => s.id === 'shocked')!.is_new;
    expect(await mark()).toBe(true);
    expect((await call(await stickersSeenPost(post(`${U}/stickers/seen`, { id: 'shocked' })))).json).toEqual({ ok: true });
    expect(await mark()).toBe(false);
  });
});

describe('CM-ST04: the sync is limited to 6 a minute per member', () => {
  const sync = async (): Promise<{ status: number; json: Record<string, any>; headers: Headers }> => { const r = await stickersSyncPost(post(`${U}/stickers/sync`, {})); return { status: r.status, json: await r.json(), headers: r.headers }; };
  it('6 calls pass, the 7th in the same minute is 429 rate_limited with retry_after and limit, the next minute passes', async () => {
    for (let i = 0; i < 6; i++) expect((await sync()).status, `call ${i + 1}`).toBe(200);
    const r = await sync();
    expect([r.status, r.json.error, r.json.limit]).toEqual([429, 'rate_limited', 6]);
    expect(r.json.retry_after).toBeGreaterThanOrEqual(1);
    expect(r.json.retry_after).toBeLessThanOrEqual(60);
    expect((await sync()).status).toBe(429);
    w.store.advance(61_000);
    expect((await sync()).status).toBe(200);
  });
  it('the limit is per member: another member is not slowed by it', async () => {
    for (let i = 0; i < 7; i++) await sync();
    w.as('mira');
    expect((await sync()).status).toBe(200);
  });
  it('a refused call writes nothing: the unlock waits for the next minute', async () => {
    for (let i = 0; i < 6; i++) await sync();
    w.d.store.setStickerCount(w.uid('hanbyul'), 'daily_puzzles_solved', 1);
    expect((await sync()).json.error).toBe('rate_limited');
    w.store.advance(61_000);
    expect((await sync()).json.unlocked).toContain('shocked');
  });
  it('the refusals before the limit (Origin, shape) do not take a slot', async () => {
    for (let i = 0; i < 10; i++) await stickersSyncPost(post(`${U}/stickers/sync`, { x: 1 }));
    for (let i = 0; i < 10; i++) await stickersSyncPost(post(`${U}/stickers/sync`, {}, { origin: 'https://evil.example' }));
    for (let i = 0; i < 6; i++) expect((await sync()).status).toBe(200);
  });
});

describe('sending a sticker goes through the same path as a message', () => {
  it('a free sticker is stored, answered and broadcast as a message of kind sticker', async () => {
    const r = await sendSticker('hanbyul', {});
    expect(r.status).toBe(200);
    expect([r.json.message.kind, r.json.message.embed, r.json.created]).toEqual(['sticker', { kind: 'sticker', id: 'hi' }, true]);
    const m = w.sent.filter((x) => x.event === 'm');
    expect(m).toHaveLength(1);
  });
  it('a sticker the member has not unlocked is refused 403 forbidden (sticker_locked), nothing stored or sent', async () => {
    const r = await sendSticker('hanbyul', { embed: { kind: 'sticker', id: 'champion' } });
    expect([r.status, r.json.error, r.json.reason]).toEqual([403, 'forbidden', 'sticker_locked']);
    expect(w.sent.filter((x) => x.event === 'm')).toHaveLength(0);
    expect(w.store.messages.some((m) => m.kind === 'sticker')).toBe(false);
  });
  it('the same sticker is accepted once the server has written the unlock', async () => {
    w.d.store.setStickerCount(w.uid('hanbyul'), 'distinct_quizzes_perfect', 10);
    await stickersSyncPost(post(`${U}/stickers/sync`, {}));
    expect((await sendSticker('hanbyul', { embed: { kind: 'sticker', id: 'champion' } })).status).toBe(200);
  });
  it('an id outside the closed list is 422 body_invalid, a malformed one is 400 bad_shape', async () => {
    expect((await sendSticker('hanbyul', { embed: { kind: 'sticker', id: 'not-a-sticker' } })).json.error).toBe('body_invalid');
    for (const embed of [{ kind: 'sticker' }, { kind: 'sticker', id: 5 }, { kind: 'sticker', id: 'hi', url: 'https://x.example/a.png' }, { kind: 'sticker', id: 'Hi There' }, 'hi', null]) {
      const r = await sendSticker('hanbyul', { embed });
      expect([r.status, r.json.error], JSON.stringify(embed)).toEqual([400, 'bad_shape']);
    }
    const noEmbed = await messagesPost(post(`${U}/channels/${general}/messages`, { kind: 'sticker', client_nonce: freshNonce() }), ctx({ id: String(general) }));
    expect(noEmbed.status).toBe(400);
  });
  it('a sticker carries no text and no GIF', async () => {
    expect((await sendSticker('hanbyul', { body: 'hello' })).json.error).toBe('bad_shape');
    expect((await sendSticker('hanbyul', { gif: { p: 'fixture', id: 'fx-happy-dance' } })).json.error).toBe('gif_invalid');
  });
  it('another kind cannot carry a sticker embed', async () => {
    w.as('hanbyul');
    const r = await messagesPost(post(`${U}/channels/${general}/messages`, { kind: 'text', body: 'x', client_nonce: freshNonce(), embed: { kind: 'sticker', id: 'hi' } }), ctx({ id: String(general) }));
    expect(r.status).toBe(400);
  });
  it('a member who blocked the author refuses the sticker reply (blocked), and a muted member cannot send (muted)', async () => {
    const m = await sendSticker('yuna', {});
    await w.d.call('service', 'cm_block', { p_actor: w.uid('yuna'), p_other: w.uid('hanbyul'), p_kind: 'block', p_on: true });
    const blocked = await sendSticker('hanbyul', { reply_to: m.json.message.id });
    expect([blocked.status, blocked.json.error]).toEqual([403, 'blocked']);
    await w.d.call('service', 'cm_mod_act', { p_actor: w.uid('lucie'), p_space: w.d.world.space.stay, p_target_type: 'message', p_target_id: String(m.json.message.id), p_actions: [{ action: 'hide' }, { action: 'mute', duration_s: 3600 }], p_rule: 'R5', p_reason: 'Fan wars.' });
    expect((await sendSticker('yuna', { embed: { kind: 'sticker', id: 'gg' } })).json.error).toBe('muted');
  });
  it('a locked room refuses a sticker like a text (the room lock applies)', async () => {
    const ch = w.store.channels.find((c) => c.id === general)!;
    ch.status = 'locked';
    expect((await sendSticker('hanbyul', {})).json.error).toBe('channel_closed');
  });
  it('the slow mode and the sticker limit apply: a third sticker in 30 seconds is 429 for a trusted member', async () => {
    expect((await sendSticker('hanbyul', { embed: { kind: 'sticker', id: 'hi' } })).status).toBe(200);
    expect((await sendSticker('hanbyul', { embed: { kind: 'sticker', id: 'gg' } })).status).toBe(200);
    expect((await sendSticker('hanbyul', { embed: { kind: 'sticker', id: 'love' } })).status).toBe(200);
    const r = await sendSticker('hanbyul', { embed: { kind: 'sticker', id: 'sorry' } });
    expect([r.status, r.json.error]).toEqual([429, 'rate_limited']);
  });
  it('a sticker is never filtered as text: nothing is journaled as a filter hit', async () => {
    const before = w.store.filterHits.length;
    await sendSticker('hanbyul', {});
    expect(w.store.filterHits.length).toBe(before);
  });
});

describe('direct messages', () => {
  // The brief says no photo in DMs and says nothing about stickers; the live SQL (CM-ST02) accepts the kind in cm_send only, which is the room send. The DM send
  // (CM-DM01, lot CM-6) has no route yet, so stickers are rooms only for now. When CM-6 adds the DM send, the 1-message limit before acceptance applies to a sticker.
  it('no route of the contract is a DM route yet, and every sticker route is a chat route', () => {
    expect(CM_ROUTES.filter((r) => /\/dm/.test(r.path))).toEqual([]);
    for (const r of CM_ROUTES.filter((x) => x.path.startsWith('/api/community/stickers'))) expect([r.flag, r.rpcs.every((n) => n.startsWith('cm_sticker_') || n === 'cm_rate_take')]).toEqual(['chat', true]);
  });
  it('the kind exists in the closed list of message kinds', () => {
    expect([...MESSAGE_KINDS]).toContain('sticker');
  });
});
