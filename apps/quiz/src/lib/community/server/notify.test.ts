import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { fakeDriver, nonce, seedWorld, uniqueText } from '../contract-cases';

import { useMailPort } from './email';
import { applyEffects, bundleUndone, sendNoticeEmailAfterUndo, useEffectSink } from './notify';
import { useFakeCommunity } from './rpc';

import type { Mail } from './email';

type D = ReturnType<typeof fakeDriver>;
let d: D;
const sent: Array<{ to: string; mail: Mail }> = [];
beforeEach(async () => {
  vi.stubEnv('NET_COMMUNITY', '1');
  vi.stubEnv('NET_COMMUNITY_EMAIL', '1');
  d = fakeDriver();
  await seedWorld(d);
  useFakeCommunity(d.store);
  sent.length = 0;
  useMailPort({ emailOf: async (id) => `${id.slice(-4)}@example.test`, staffEmails: async () => ['owner@example.test'], send: async (to, mail) => { sent.push({ to, mail }); return true; } });
});
afterEach(() => {
  useFakeCommunity(null);
  useMailPort(null);
  useEffectSink(null);
  vi.unstubAllEnvs();
});

describe('applyEffects', () => {
  it('calls the sink once per effect list and never fails the write', async () => {
    const calls: string[] = [];
    useEffectSink({
      removed: () => void calls.push('d'),
      kicks: () => { throw new Error('socket closed'); },
      pings: () => void calls.push('n'),
      gifChannels: (c) => void calls.push(`gif${c.length}`),
    });
    await applyEffects({ removed: [{ channel_id: 1, id: 2, status: 'hidden' }], kicks: [{ user_id: 'u', space_id: 1, kind: 'mute' }], pings: [{ user_id: 'u', type: 'cm_mod' }], gif_channels: [1, 2, 3] }, { gif: { p: 'fixture', id: 'g' } });
    expect(calls).toEqual(['d', 'n', 'gif3']);
  });
  it('mails an alert to the staff when email is on', async () => {
    await applyEffects({ alerts: [{ kind: 'p0', space_id: 1, ref: 'report:1' }] }, { spaceName: 'STAY' });
    expect(sent).toHaveLength(1);
    expect(sent[0]!.mail.subject).toContain('P0 item in STAY');
  });
  it('does nothing without effects', async () => {
    await applyEffects(undefined);
    expect(sent).toHaveLength(0);
  });
});

describe('the heavy-case email waits for the undo window, then sends unless undone', () => {
  async function ban(): Promise<{ bundle: number; id: number; res: Awaited<ReturnType<D['call']>> }> {
    const id = ((await d.call('service', 'cm_send', { p_actor: d.world.user.sol, p_channel: d.world.channel.stay_general, p_kind: 'text', p_body: uniqueText('s'), p_nonce: nonce() })) as { message: { id: number } }).message.id;
    const res = await d.call('service', 'cm_mod_act', { p_actor: d.world.user.lucie, p_space: d.world.space.stay, p_target_type: 'message', p_target_id: String(id), p_actions: [{ action: 'hide' }, { action: 'mute', duration_s: 86400 }], p_rule: 'R5', p_reason: 'War.' });
    return { bundle: (res as { bundle_id: number }).bundle_id, id, res };
  }
  const job = (b: Awaited<ReturnType<typeof ban>>) => ({ actor: d.world.user.lucie!, space: d.world.space.stay!, target: { type: 'message', id: String(b.id) }, result: b.res as never, waitMs: 0 });

  it('sends the six parts of the notice (D1)', async () => {
    const b = await ban();
    expect((b.res as { notify_email: boolean }).notify_email).toBe(true);
    expect(await sendNoticeEmailAfterUndo(job(b))).toBe(true);
    const m = sent[0]!.mail;
    expect(m.text).toContain(`/community/notices/${b.bundle}`);
    for (const label of ['What we did', 'Why', 'The facts', 'How we decided', 'Your options']) expect(m.text).toContain(label);
    expect(m.text).toContain('Rule R5: no fan wars.');
  });
  it('does not send when the decision was undone', async () => {
    const b = await ban();
    await d.call('service', 'cm_mod_undo', { p_actor: d.world.user.lucie, p_bundle: b.bundle });
    expect(await bundleUndone(d.world.user.lucie!, d.world.space.stay!, b.bundle, { type: 'message', id: String(b.id) })).toBe(true);
    expect(await sendNoticeEmailAfterUndo(job(b))).toBe(false);
    expect(sent).toHaveLength(0);
  });
  it('does not send with NET_COMMUNITY off, or when the case is not heavy; NET_COMMUNITY_EMAIL plays no part (CM-1b MOD1)', async () => {
    const b = await ban();
    vi.stubEnv('NET_COMMUNITY', '');
    expect(await sendNoticeEmailAfterUndo(job(b))).toBe(false);
    vi.stubEnv('NET_COMMUNITY', '1');
    vi.stubEnv('NET_COMMUNITY_EMAIL', '');
    expect(await sendNoticeEmailAfterUndo(job(b))).toBe(true);
    vi.stubEnv('NET_COMMUNITY_EMAIL', '1');
    expect(await sendNoticeEmailAfterUndo({ ...job(b), result: { ...(b.res as object), notify_email: false } as never })).toBe(false);
  });
});

describe('without a test sink, every effect goes through lane B\'s one sender', () => {
  it('sends d, k, n and gif_removed on the right topics', async () => {
    const { useBroadcaster } = await import('./send');
    const got: Array<{ topic: string; event: string }> = [];
    useBroadcaster(async (m) => { got.push(...m.map((x) => ({ topic: x.topic, event: x.event as string }))); return true; });
    try {
      await applyEffects(
        { removed: [{ channel_id: 7, id: 3, status: 'hidden' }], kicks: [{ user_id: 'u1', space_id: 1, kind: 'mute' }], pings: [{ user_id: 'u1', type: 'cm_mod' }], gif_channels: [7, 7, 8] },
        { gif: { p: 'fixture', id: 'g1' } },
      );
    } finally {
      useBroadcaster(null);
    }
    const ev = got.map((g) => g.event).sort();
    expect(ev).toEqual(['d', 'gif_removed', 'gif_removed', 'k', 'n']);
    expect(got.find((g) => g.event === 'd')!.topic).toBe('cm:c:7');
    expect(got.filter((g) => g.event === 'gif_removed').map((g) => g.topic).sort()).toEqual(['cm:c:7', 'cm:c:8']);
    expect(got.find((g) => g.event === 'k')!.topic).toBe('cm:u:u1');
  });
});
