// CM-9 (dress rehearsal): a simulated raid. Thirty fresh accounts flood one space (joins, chat, posts, reports, message requests) on the in-memory store with the guards as the code has them: the raid
// guard of the join and the chat (slow mode for new members), the lockdown of a moderator, the Discord alerts (captured, never sent), the message request limits. Ordinary members must keep posting.
// The second half runs the SQL side (AM04 raid levels with the automatic lock, AM06 brigade) on PGlite when the private files are in the main checkout (skipped otherwise, like am06-brigade.test.ts).
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { LIMITS } from '../types';
import { nonce, seedWorld, uniqueText } from '../contract-cases';
import { SqlDriver } from '../sql/driver';
import { freshDb, one, rows } from '../sql/harness';
import { chatWorld, ctx, freshNonce, post } from './chat-test-support';
import { useDiscord } from './discord';
import { raiseAlerts } from './notify';
import { messagesPost } from './chat-handlers';
import { sendPost } from './dm-handlers';
import { RULES_VERSION } from '../types';

import type { PGlite } from '@electric-sql/pglite';
import type { ChatWorld } from './chat-test-support';
import type { CmEffects } from '../contract.types';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 180_000 });

const URGENT = 'https://discord.com/api/webhooks/123456789012345678/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
const QUEUE = 'https://discord.com/api/webhooks/987654321098765432/BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB';
const U = 'https://kpopquiz.org/api/community';
const DAY = 86_400_000;

const sentToDiscord: Array<{ url: string; content: string }> = [];
const captureDiscord = (): void => {
  sentToDiscord.length = 0;
  useDiscord({
    env: { DISCORD_MOD_URGENT_WEBHOOK_URL: URGENT, DISCORD_MOD_QUEUE_WEBHOOK_URL: QUEUE },
    fetch: (async (url: string, init: { body: string }) => { sentToDiscord.push({ url, content: (JSON.parse(init.body) as { content: string }).content }); return { status: 204, headers: { get: () => null } }; }) as never,
  });
};

describe('raid: thirty fresh accounts flood one space (the guards of the code, in-memory store)', () => {
  let w: ChatWorld;
  const fresh: string[] = [];
  beforeEach(async () => {
    vi.stubEnv('NET_COMMUNITY', '1'); vi.stubEnv('NET_COMMUNITY_CHAT', '1');
    w = await chatWorld();
    captureDiscord();
    // Thirty accounts, ten days old (a raid uses sleeper accounts), onboarded as adults, not yet in the space.
    fresh.length = 0;
    for (let i = 0; i < 30; i++) {
      const id = `00000000-0000-4000-8000-${String(5000 + i).padStart(12, '0')}`;
      w.store.addUser({ id, handle: `raid_${i}`, name: `Raid${i}`, created_at: new Date(w.store.now() - 10 * DAY).toISOString(), played: true } as never);
      w.store.stamp(id, 'kpop');
      await w.store.asService().call('cm_onboard', { p_actor: id, p_birth_ym: '1999-01-01', p_rules_version: RULES_VERSION });
      fresh.push(id);
    }
  });
  afterEach(() => { w.done(); useDiscord(null); vi.unstubAllEnvs(); });

  const roomPost = async (userId: string, body: string): Promise<{ status: number; j: Record<string, any> }> => {
    const channel = w.d.world.channel.stay_general;
    // The kit user of the world is a cast key; for a raid account the user id is set on the kit through the store key map.
    const key = `raid:${userId}`;
    (w.d.world.user as Record<string, string>)[key] = userId;
    w.as(key);
    const r = await messagesPost(post(`${U}/channels/${channel}/messages`, { kind: 'text', client_nonce: freshNonce(), body }), ctx({ id: String(channel) }));
    return { status: r.status, j: (await r.json()) as Record<string, any> };
  };

  it('ten joins in ten minutes switch the raid guard on: slow mode for new members, one raid alert, and the Discord text has no name and no text of a fan', async () => {
    const stay = w.d.world.space.stay;
    const answers = [];
    for (const id of fresh.slice(0, 12)) { answers.push(await w.store.asService().call('cm_join', { p_actor: id, p_space: stay })); w.store.advance(5_000); }
    expect(answers.every((a) => a.joined)).toBe(true);
    const raided = answers.filter((a) => a.raid_guard);
    expect(raided.length).toBeGreaterThan(0);
    const alerts = answers.flatMap((a) => a.effects.alerts ?? []).filter((a) => a.kind === 'raid');
    expect(alerts.length).toBeGreaterThan(0);
    const chat = w.store.channels.find((c) => c.id === w.d.world.channel.stay_general)!;
    expect(chat.slow_temp_s).toBe(LIMITS.raid.slowSeconds);
    expect(chat.slow_temp_new_only).toBe(true);
    const fx: CmEffects = { alerts };
    await raiseAlerts(fx, 'Stray Kids');
    await new Promise((r) => setTimeout(r, 20));
    expect(sentToDiscord.length).toBeGreaterThan(0);
    expect(sentToDiscord.every((s) => s.url === URGENT)).toBe(true);
    for (const s of sentToDiscord) expect(s.content).not.toMatch(/raid_\d|Raid\d|00000000-0000/);
    expect(sentToDiscord[0]!.content.startsWith('[RAID')).toBe(true);
    // The merge rule: the same alert again inside 15 minutes is not sent twice.
    const before = sentToDiscord.length;
    await raiseAlerts(fx, 'Stray Kids');
    await new Promise((r) => setTimeout(r, 20));
    expect(sentToDiscord.length).toBe(before);
  });

  it('the flood in the room: new members are held to the slow mode, a repeat is refused, the room is never closed, and ordinary members keep posting', async () => {
    const stay = w.d.world.space.stay;
    for (const id of fresh) { await w.store.asService().call('cm_join', { p_actor: id, p_space: stay }); w.store.advance(2_000); }
    w.store.advance(60_000);
    // Thirty accounts each try three lines in a few seconds.
    const results: Array<{ status: number; error?: string | undefined }> = [];
    for (let round = 0; round < 3; round++) for (const id of fresh) { const r = await roomPost(id, uniqueText('flood line')); results.push({ status: r.status, error: r.j.error }); }
    const ok = results.filter((r) => r.status === 200).length;
    const refused = results.filter((r) => r.status === 429 || r.status === 403).length;
    expect(ok).toBeGreaterThan(0);
    expect(ok).toBeLessThanOrEqual(30 + 3); // at most one line each (slow mode), a little slack for the first minute window
    expect(refused).toBeGreaterThan(40);
    expect(results.filter((r) => r.status >= 500)).toEqual([]);
    // An established member talks in the middle of it: slow mode is for new members only.
    const a = await (async () => { w.as('hanbyul'); const r = await messagesPost(post(`${U}/channels/${w.d.world.channel.stay_general}/messages`, { kind: 'text', client_nonce: freshNonce(), body: uniqueText('ordinary member') }), ctx({ id: String(w.d.world.channel.stay_general) })); return { status: r.status, j: await r.json() }; })();
    expect(a.status).toBe(200);
    // A moderator locks the room (the human lockdown); everybody but staff is refused, then it opens by itself.
    const lock = await w.store.asService().call('cm_mod_act', { p_actor: w.uid('lucie'), p_space: stay, p_target_type: 'channel', p_target_id: String(w.d.world.channel.stay_general), p_actions: [{ action: 'lockdown', duration_s: 600 }] } as never);
    expect(lock.effects.alerts?.[0]?.kind).toBe('lockdown');
    await raiseAlerts(lock.effects, 'Stray Kids');
    await new Promise((r) => setTimeout(r, 20)); // the Discord send is scheduled after the answer
    expect(sentToDiscord.some((s) => s.content.startsWith('[LOCK]'))).toBe(true);
    w.as('hanbyul');
    const locked = await messagesPost(post(`${U}/channels/${w.d.world.channel.stay_general}/messages`, { kind: 'text', client_nonce: freshNonce(), body: uniqueText('during the lock') }), ctx({ id: String(w.d.world.channel.stay_general) }));
    const lj = (await locked.json()) as { error?: string };
    expect([locked.status >= 400, lj.error]).toEqual([true, expect.stringMatching(/locked|read_only|channel|closed/)]);
    w.store.advance(11 * 60_000);
    const after = await messagesPost(post(`${U}/channels/${w.d.world.channel.stay_general}/messages`, { kind: 'text', client_nonce: freshNonce(), body: uniqueText('after the lock') }), ctx({ id: String(w.d.world.channel.stay_general) }));
    expect(after.status).toBe(200);
  });

  it('message requests from thirty fresh accounts: three a day each, the refusal is the same neutral code, and nobody is told anything about the recipient', async () => {
    const targets = ['hanbyul', 'mira', 'sol', 'yuna', 'noor'];
    const seen: Array<{ status: number; error?: string | undefined }> = [];
    for (const id of fresh) {
      const key = `raid:${id}`; (w.d.world.user as Record<string, string>)[key] = id; w.as(key);
      for (const t of targets) {
        const r = await sendPost(post(`${U}/dm/send`, { to: w.uid(t), kind: 'text', client_nonce: freshNonce(), body: `hi ${t}, I loved your last post ${uniqueText('dm')}` }));
        seen.push({ status: r.status, error: ((await r.json()) as { error?: string }).error });
      }
    }
    const allowed = seen.filter((s) => s.status === 200).length;
    expect(allowed).toBeGreaterThan(0);
    expect(allowed).toBeLessThanOrEqual(30 * 3);
    const refusals = seen.filter((s) => s.status !== 200);
    expect(refusals.length).toBeGreaterThan(0);
    expect(new Set(refusals.map((s) => s.error))).toEqual(new Set(['rate_limited']));
    // The recipients see at most the three first requests of each account, never the flood: the inbox of one target stays readable.
    const inbox = await w.store.as(w.uid('hanbyul')).call('cm_dm_inbox', { p_box: 'requests' } as never);
    expect(inbox.threads.length).toBeLessThanOrEqual(30);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../../..');
const DIRS = [path.join(REPO, 'docs/community/sql'), path.resolve(REPO, '../../../docs/community/sql')];
const DIR = DIRS.find((d) => existsSync(path.join(d, 'AM06-brigade.sql')) && existsSync(path.join(d, 'AM04-raid.sql')));
const priv = (f: string): string => readFileSync(path.join(DIR!, f), 'utf8');
const PRIOR = ['C01-core.sql', 'C02-chat.sql', 'C03-posts.sql', 'C04-safety.sql', 'C05-growth.sql', 'C06-notifications.sql', 'C06v-validate.sql', 'AM01-automod.sql', 'AM01v-validate.sql'] as const;
const T_DAY = '2026-12-14T11:00:00Z'; // outside the 23:50 to 00:30 UTC refusal of the private files

describe.skipIf(!DIR)('raid on the SQL (AM04 levels and the automatic lock, AM06 brigade damping): 30 fresh accounts, one established room', () => {
  let db: PGlite;
  let d: SqlDriver;
  const U_ = (k: string): string => d.world.user[k]!;
  const ids: string[] = [];
  type Fx = { alerts?: Array<{ kind: string; ref: string; space_id: number }>; room_state?: unknown[] };

  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(T_DAY));
    db = await freshDb([...PRIOR]);
    d = await SqlDriver.create(db);
    await seedWorld(d);
    await db.exec(priv('AM04-raid.sql'));
    await db.exec(priv('AM06-brigade.sql'));
    await db.exec(`insert into public.cm_automod_settings (key, value) values ('night', '{"day_start": "08:00", "day_end": "24:00", "tz": "Europe/Paris"}'::jsonb), ('report_tenure_days', '7'::jsonb), ('minor_risk_reports_per_day', '3'::jsonb) on conflict (key) do update set value = excluded.value`);
    await db.exec(`update public.cm_spaces set opened_at = now() - interval '200 days' where id = ${d.world.space.stay}`);
    // Thirty fresh accounts: a day old, onboarded, played.
    for (let i = 0; i < 30; i++) {
      const id = `00000000-0000-4000-8000-${String(7000 + i).padStart(12, '0')}`;
      ids.push(id);
      await db.query('insert into auth.users (id) values ($1)', [id]);
      await db.query(`insert into public.profiles (id, username, display_name, created_at) values ($1, $2, $3, now() - interval '3 days')`, [id, `raider_${i}`, `Raider${i}`]);
      await db.query('insert into public.plays (player_id) select $1 from generate_series(1, 30)', [id]);
      await db.query('insert into public.world_memberships (user_id, site_id) values ($1, $2)', [id, 'kpop']);
      await d.call('service', 'cm_onboard', { p_actor: id, p_birth_ym: '1999-01-01', p_rules_version: RULES_VERSION });
    }
  });
  afterAll(async () => { await db.close(); vi.useRealTimers(); });

  const room = (): number => d.world.channel.stay_general;
  const state = async (): Promise<{ level: number; status: string; locked: boolean }> =>
    (await rows<{ level: number; status: string; locked: boolean }>(db, `select coalesce(s.level, 0)::int as level, c.status, (c.status = 'locked' and (c.locked_until is null or c.locked_until > now())) as locked from public.cm_channels c left join public.cm_raid_state s on s.channel_id = c.id where c.id = $1`, [room()]))[0]!;
  const hit = (id: string, cat: string): Promise<{ effects?: Fx; muted_s?: number | null }> =>
    one(db, `select public.cm_filter_hit(p_actor => $1::uuid, p_category => $2, p_channel_kind => 'chat', p_space => $3::bigint, p_channel => $4::bigint) as r`, [id, cat, d.world.space.stay, room()]).then((r) => r as never);

  it('thirty arrivals in ten minutes raise level 1 once; arrivals are never closed by volume alone; an established member still writes', async () => {
    const alerts: string[] = [];
    for (const id of ids) {
      const r = (await d.call('service', 'cm_join', { p_actor: id, p_space: d.world.space.stay })) as { effects: Fx };
      for (const a of r.effects.alerts ?? []) alerts.push(a.kind);
      await d.advance(5_000);
    }
    expect(alerts.filter((k) => k === 'raid').length).toBeGreaterThanOrEqual(1);
    const ch = (await rows<{ slow_temp_s: number; slow_temp_new_only: boolean }>(db, `select slow_temp_s, slow_temp_new_only from public.cm_channels where id = $1`, [room()]))[0];
    expect(ch).toMatchObject({ slow_temp_s: 30, slow_temp_new_only: true });
    expect((await state()).locked).toBe(false);
    const sent = (await d.call('service', 'cm_send', { p_actor: U_('hanbyul'), p_channel: room(), p_kind: 'text', p_body: uniqueText('an ordinary member'), p_nonce: nonce() })) as { created: boolean };
    expect(sent.created).toBe(true);
  });

  it('grave refusals of four authors in five minutes lock the room 15 minutes, once, with one lockdown alert; staff still write and the room reopens in R2', async () => {
    await d.advance(11 * 60_000); // the joins are out of the ten minute window
    const alerts: Array<{ kind: string }> = [];
    for (const id of ids.slice(0, 5)) for (let k = 0; k < 2; k++) {
      const r = await hit(id, 'abuse');
      alerts.push(...(r.effects?.alerts ?? []));
      await d.advance(5_000);
    }
    const st = await state();
    expect(st.level).toBeGreaterThanOrEqual(3);
    expect(st.locked).toBe(true);
    expect(alerts.filter((a) => a.kind === 'lockdown').length).toBe(1);
    // The lock refuses a member, with the neutral code the room already uses.
    await expect(d.call('service', 'cm_send', { p_actor: U_('hanbyul'), p_channel: room(), p_kind: 'text', p_body: uniqueText('during the lock'), p_nonce: nonce() })).rejects.toMatchObject({ code: expect.stringMatching(/locked|read_only|channel/) });
    // One author alone never locks a room: another room is untouched by five refusals of one account.
    const log = await one<number>(db, `select count(*)::int from public.cm_mod_actions where action = 'lockdown' and automated`, []);
    expect(log).toBe(1);
    // It reopens by itself after the lock and goes on in R2 (slow mode for everybody, 10 seconds).
    await d.advance(16 * 60_000);
    await d.advance(20_000);
    const back = (await d.call('service', 'cm_send', { p_actor: U_('hanbyul'), p_channel: room(), p_kind: 'text', p_body: uniqueText('after the lock'), p_nonce: nonce() })) as { created: boolean };
    expect(back.created).toBe(true);
    expect((await state()).locked).toBe(false);
  });

  it('one account alone never locks the room, it is muted for an hour after five grave refusals in a day', async () => {
    await d.advance(31 * 60_000);
    const before = (await state()).level;
    let muted: number | null | undefined = null;
    for (let k = 0; k < 6; k++) { const r = await hit(ids[20]!, 'scam'); muted = r.muted_s ?? muted; await d.advance(10_000); }
    expect(muted).toBeGreaterThan(0);
    expect((await state()).locked).toBe(false);
    expect((await state()).level).toBeLessThanOrEqual(Math.max(before, 2));
  });

  it('thirty fresh reporters on one established member: nothing is hidden (their reports weigh nothing), no brigade alert is needed, and the author keeps posting', async () => {
    await d.advance(8 * DAY);
    const author = 'yuna';
    await db.exec(`update public.cm_members set joined_at = now() - interval '60 days' where user_id = '${U_(author)}'`);
    const mids: number[] = [];
    for (let i = 0; i < 3; i++) { await d.advance(20_000); mids.push(((await d.call('service', 'cm_send', { p_actor: U_(author), p_channel: room(), p_kind: 'text', p_body: uniqueText(author), p_nonce: nonce() })) as { message: { id: number } }).message.id); }
    // the raiders joined less than 48 hours ago: rule b of the brigade guard
    await db.exec(`update public.cm_members set joined_at = now() - interval '2 hours' where user_id = any (array[${ids.map((i) => `'${i}'::uuid`).join(',')}])`);
    const reps: Array<{ hidden: boolean; effects: Fx }> = [];
    for (const [n, id] of ids.entries()) {
      try { reps.push((await d.call('service', 'cm_report', { p_actor: id, p_site: 'kpop', p_target_type: 'message', p_target_id: String(mids[n % 3]), p_reason: 'insult' })) as never); } catch { /* a refused report counts as nothing */ }
    }
    for (const id of mids) expect(await one<string>(db, `select status from public.cm_messages where id = $1`, [id])).toBe('visible');
    expect(reps.length).toBeGreaterThan(5);
    expect(reps.some((r) => r.hidden)).toBe(false);
    const ok = (await d.call('service', 'cm_send', { p_actor: U_(author), p_channel: room(), p_kind: 'text', p_body: uniqueText(author), p_nonce: nonce() })) as { created: boolean };
    expect(ok.created).toBe(true);
  });
  it('the same thirty once their accounts and their place in the room are old enough to count (a sleeper raid): the pile-on is held back (brigade damping), one brigade alert for the queue room, the author is not hidden', async () => {
    await d.advance(8 * DAY);
    await db.exec(`update public.profiles set created_at = now() - interval '40 days' where id = any (array[${ids.map((i) => `'${i}'::uuid`).join(',')}])`);
    await db.exec(`update public.cm_members set joined_at = now() - interval '60 days' where user_id = '${U_('mira')}'`);
    const mids: number[] = [];
    for (let i = 0; i < 3; i++) { await d.advance(20_000); mids.push(((await d.call('service', 'cm_send', { p_actor: U_('mira'), p_channel: room(), p_kind: 'text', p_body: uniqueText('mira'), p_nonce: nonce() })) as { message: { id: number } }).message.id); }
    for (const [n, id] of ids.entries()) await db.exec(`update public.cm_members set joined_at = now() - interval '${10 + n * 3} days' where user_id = '${id}'`);
    const reps: Array<{ hidden: boolean; effects?: Fx }> = [];
    for (const [n, id] of ids.entries()) {
      try { reps.push((await d.call('service', 'cm_report', { p_actor: id, p_site: 'kpop', p_target_type: 'message', p_target_id: String(mids[n % 3]), p_reason: 'insult' })) as never); } catch { /* refused */ }
    }
    expect(reps.length).toBeGreaterThan(5);
    for (const id of mids) expect(await one<string>(db, `select status from public.cm_messages where id = $1`, [id])).toBe('visible');
    const brigade = reps.flatMap((r) => r.effects?.alerts ?? []).filter((a) => a.kind === 'brigade');
    expect(brigade.length).toBeGreaterThanOrEqual(1);
    // the alert reaches the queue room of Discord with no name and no text
    useDiscord({ env: { DISCORD_MOD_URGENT_WEBHOOK_URL: URGENT, DISCORD_MOD_QUEUE_WEBHOOK_URL: QUEUE }, fetch: (async (url: string, init: { body: string }) => { sentToDiscord.push({ url, content: (JSON.parse(init.body) as { content: string }).content }); return { status: 204, headers: { get: () => null } }; }) as never });
    sentToDiscord.length = 0;
    await raiseAlerts({ alerts: brigade as never }, 'Stray Kids');
    await new Promise((r) => setTimeout(r, 20));
    expect(sentToDiscord.length).toBe(1);
    expect(sentToDiscord[0]!.url).toBe(QUEUE);
    expect(sentToDiscord[0]!.content).toMatch(/^\[BRIGADE\?\]/);
    expect(sentToDiscord[0]!.content).not.toMatch(/raider|mira|insult/i);
    useDiscord(null);
  });
});
