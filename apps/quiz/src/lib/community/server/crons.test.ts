import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { fakeDriver, seedWorld } from '../contract-cases';

import { useMailPort } from './email';
import { DISABLED, runDaily, runDailyThread, runDigest, useDailyQuizReader, utcDay, weekStart } from './crons';
import { useFakeCommunity } from './rpc';

import type { Mail } from './email';

type D = ReturnType<typeof fakeDriver>;
let d: D;
beforeEach(async () => {
  d = fakeDriver();
  await seedWorld(d);
  useFakeCommunity(d.store);
});
afterEach(() => {
  useFakeCommunity(null);
  useDailyQuizReader(null);
  useMailPort(null);
  vi.unstubAllEnvs();
});

describe('crons answer disabled when the flags are off', () => {
  it('all three', async () => {
    expect(await runDailyThread()).toEqual(DISABLED);
    expect(await runDaily()).toEqual(DISABLED);
    expect(await runDigest(new Date(), { origin: 'https://x', secret: 's' })).toEqual(DISABLED);
  });
});

describe('with the community on', () => {
  beforeEach(() => vi.stubEnv('NET_COMMUNITY', '1'));
  const now = (): Date => new Date(d.store.now());

  it('the daily thread: one post per open Lounge, none without the quiz of the day, none on the hub', async () => {
    useDailyQuizReader(async () => null);
    expect(await runDailyThread(now(), 'kpop')).toMatchObject({ ok: true, skipped: 'no_quiz' });
    useDailyQuizReader(async () => '11111111-1111-4111-8111-111111111111');
    const a = await runDailyThread(now(), 'kpop');
    expect(a).toMatchObject({ ok: true, created: true });
    const b = await runDailyThread(now(), 'kpop');
    expect(b).toMatchObject({ ok: true, created: false });
    expect(await runDailyThread(now(), 'hub')).toMatchObject({ skipped: 'no_lounge_thread_on_hub' });
    expect(d.store.posts.filter((p) => p.author_kind === 'system')).toHaveLength(1);
  });

  it('cm_daily runs for the day that ended', async () => {
    const r = await runDaily(now());
    expect(r).toMatchObject({ ok: true, day: utcDay(new Date(d.store.now() - 86_400_000)) });
  });

  it('the digest needs NET_COMMUNITY_EMAIL, sends once a week to opted-in fans, and marks before sending', async () => {
    const sent: Array<{ to: string; mail: Mail }> = [];
    useMailPort({ emailOf: async (id) => `${id.slice(-4)}@example.test`, staffEmails: async () => [], send: async (to, mail) => { sent.push({ to, mail }); return true; } });
    expect(await runDigest(now(), { origin: 'https://kpopquiz.org', secret: 's' })).toMatchObject({ skipped: 'email_off' });
    vi.stubEnv('NET_COMMUNITY_EMAIL', '1');
    await d.call('service', 'cm_set_prefs', { p_actor: d.world.user.sol, p_digest_weekly: true });
    await d.call('service', 'cm_send', { p_actor: d.world.user.hanbyul, p_channel: d.world.channel.stay_general, p_kind: 'text', p_body: 'A message for the digest', p_nonce: '99999999-0000-4000-8000-000000000001' });
    await d.call('service', 'cm_post_create', { p_actor: d.world.user.hanbyul, p_space: d.world.space.stay, p_flair: 'Discussion', p_title: 'Best stage of the year', p_slug: 'best-stage', p_body: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Tell me.' }] }] }, p_body_text: 'Tell me.' });
    const r = await runDigest(now(), { origin: 'https://kpopquiz.org', secret: 's' });
    expect(r.ok).toBe(true);
    const again = await runDigest(now(), { origin: 'https://kpopquiz.org', secret: 's' });
    expect(again.sent).toBe(0);
    expect(sent.every((s) => s.mail.headers['List-Unsubscribe'])).toBe(true);
    // no secret, no unsubscribe link, no mail
    expect((await runDigest(new Date(d.store.now() + 8 * 86_400_000), { origin: 'https://kpopquiz.org', secret: undefined })).sent).toBe(0);
  });

  it('week keys start on Monday', () => {
    expect(weekStart(new Date('2026-11-24T12:00:00Z'))).toBe('2026-11-23');
    expect(weekStart(new Date('2026-11-29T23:59:00Z'))).toBe('2026-11-23');
    expect(weekStart(new Date('2026-11-30T00:00:00Z'))).toBe('2026-11-30');
  });
});
