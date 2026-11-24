// COMMUNITY-1: what the shared cases do not reach: payload size, erasure, the purge, the world helpers. Lane A.

import { describe, expect, it } from 'vitest';

import { fakeDriver, nonce, seedWorld, uniqueText } from './contract-cases';
import { RT_PAYLOAD_MAX_BYTES } from './types';

import type { CmHistory } from './contract.types';

describe('fake store', () => {
  it('a Realtime payload of a full message stays under 4 KB', async () => {
    const d = fakeDriver();
    await seedWorld(d);
    const u = d.world.user;
    const ments = ['hanbyul', 'mira', 'sol', 'yuna', 'noor', 'pablo', 'kai', 'teo', 'dawoon', 'kenji'].map((k, i) => ({ user_id: u[k]!, handle: k, start: i * 10, end: i * 10 + 9 }));
    const long = Array.from({ length: 12 }, (_, i) => `${'x'.repeat(78)}${i}`).join('\n').slice(0, 1000);
    const r = (await d.call('lucie', 'cm_topic_ok', { p_topic: 'cm:u:x' })) as boolean;
    expect(r).toBe(false);
    const sent = (await d.call('service', 'cm_send', { p_actor: u.lucie, p_channel: d.world.channel.stay_general, p_kind: 'text', p_body: long, p_entities: { mentions: ments, spoilers: [{ start: 0, end: 50 }], links: [] }, p_nonce: nonce() })) as { message: unknown };
    expect(JSON.stringify(sent.message).length).toBeLessThan(RT_PAYLOAD_MAX_BYTES);
    expect(JSON.stringify(sent.message)).not.toMatch(/email|birth|band|ip_hash/);
  });

  it('erasing a user leaves tombstones only', async () => {
    const d = fakeDriver();
    await seedWorld(d);
    const u = d.world.user;
    await d.call('service', 'cm_send', { p_actor: u.mira, p_channel: d.world.channel.stay_general, p_kind: 'text', p_body: uniqueText('gone'), p_nonce: nonce() });
    await d.call('service', 'cm_block', { p_actor: u.mira, p_other: u.sol, p_kind: 'block', p_on: true });
    d.store.eraseUser(u.mira!);
    const mine = d.store.messages.filter((m) => m.author_id === u.mira);
    expect(mine.length).toBe(0);
    const stones = d.store.messages.filter((m) => m.status === 'deleted');
    expect(stones.length).toBeGreaterThan(0);
    expect(stones.every((m) => m.body === null && m.author_id === null)).toBe(true);
    expect(d.store.members.some((m) => m.user_id === u.mira)).toBe(false);
    expect(d.store.blocks.some((b) => b.user_id === u.mira || b.other_id === u.mira)).toBe(false);
    expect(d.store.ages.has(u.mira!)).toBe(false);
    expect(d.store.cmProfiles.has(u.mira!)).toBe(false);
  });

  it('the daily purge deletes old chat, keeps pinned messages, wipes hidden text after the appeal window', async () => {
    const d = fakeDriver();
    await seedWorld(d);
    const u = d.world.user;
    const sent = async (k: string): Promise<number> => ((await d.call('service', 'cm_send', { p_actor: u[k], p_channel: d.world.channel.stay_general, p_kind: 'text', p_body: uniqueText(k), p_nonce: nonce() })) as { message: { id: number } }).message.id;
    const old = await sent('mira');
    const pinned = await sent('lucie');
    await d.call('service', 'cm_pin', { p_actor: u.lucie, p_message: pinned, p_on: true });
    const hidden = await sent('sol');
    await d.call('service', 'cm_mod_act', { p_actor: u.lucie, p_space: d.world.space.stay, p_target_type: 'message', p_target_id: String(hidden), p_actions: [{ action: 'hide' }], p_rule: 'R1', p_reason: 'No.' });
    await d.advance(200 * 86400_000);
    const day = new Date(d.now()).toISOString().slice(0, 10);
    const res = (await d.call('service', 'cm_daily', { p_day: day })) as { purged: { hidden_text: number; messages: number } };
    expect(res.purged.hidden_text).toBe(1);
    expect(d.store.messages.find((m) => m.id === hidden)?.body).toBeNull();
    await d.advance(200 * 86400_000);
    const res2 = (await d.call('service', 'cm_daily', { p_day: new Date(d.now()).toISOString().slice(0, 10) })) as { purged: { messages: number } };
    expect(res2.purged.messages).toBeGreaterThan(0);
    expect(d.store.messages.some((m) => m.id === old)).toBe(false);
    expect(d.store.messages.some((m) => m.id === pinned)).toBe(true);
    const audit = (await d.call('dawoon', 'cm_history', { p_channel: d.world.channel.stay_general, p_limit: 100 })) as CmHistory;
    expect(audit.items.length).toBeGreaterThan(0);
  });

  it('a result is a copy: changing it never changes the store', async () => {
    const d = fakeDriver();
    await seedWorld(d);
    const r = (await d.call('anon', 'cm_get_space', { p_site: 'kpop', p_slug: 'lounge' })) as { space: { name: string } };
    r.space.name = 'changed';
    expect(d.store.spaces.find((s) => s.slug === 'lounge' && s.site_id === 'kpop')?.name).toBe('K-pop Lounge');
  });
});
