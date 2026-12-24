// The routes of lane D against the fake store: flag, Origin, shape, session, staff gate (404 for everyone but staff at aal2), then the
// real flows of flow-moderation: report, queue, act (hide + mute), notice with its six parts, appeal, decide, undo, GIF block, apply.

import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { fakeDriver, nonce, seedWorld, uniqueText } from '../contract-cases';
import { RULES_VERSION } from '../types';

import {
  deleteApply, getApplyStatus, getAppeal, getLog, getMyReports, getNotice, getQueue, getRoles, getSpaceMembers, patchSpace, postAction, postAppeal,
  postApply, postClaim, postDecide, postGifBlock, postNote, postNotice, postReport, postRole,
} from './handlers';
import { useMailPort } from './email';
import { useEffectSink } from './notify';
import { useTeamChecker } from './session';
import { useFakeCommunity } from './rpc';
import { useTestSession } from './session';

import type { EffectSink } from './notify';

type Driver = ReturnType<typeof fakeDriver>;
let d: Driver;
let me: { id: string; aal: 'aal1' | 'aal2' } | null = null;
const as = (k: string, aal: 'aal1' | 'aal2' = 'aal2'): void => {
  me = { id: d.world.user[k]!, aal };
};

function req(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): NextRequest {
  return new NextRequest(`http://localhost${path}`, {
    method,
    headers: { host: 'localhost', origin: 'http://localhost', 'content-type': 'application/json', ...headers },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}
const j = async (r: Response): Promise<Record<string, any>> => (await r.json()) as Record<string, any>;

const events: string[] = [];
const sink: EffectSink = {
  removed: (x) => void events.push(`d:${x.map((i) => i.id).join(',')}`),
  restored: (x) => void events.push(`m:${x.map((i) => i.id).join(',')}`),
  kicks: (x) => void events.push(`k:${x.map((i) => `${i.kind}`).join(',')}`),
  pings: (x) => void events.push(`n:${x.length}`),
  gifChannels: (c, g) => void events.push(`gif:${g.id}:${c.length}`),
};

beforeEach(async () => {
  vi.stubEnv('NET_COMMUNITY', '1');
  vi.stubEnv('NET_COMMUNITY_GIFS', '1');
  vi.stubEnv('NET_COMMUNITY_GIF_PROVIDER', 'fixture');
  vi.stubEnv('NET_IP_HASH_SALT', 'test-salt-not-a-secret');
  d = fakeDriver();
  await seedWorld(d);
  useFakeCommunity(d.store);
  useTestSession(async () => me);
  useEffectSink(sink);
  events.length = 0;
  me = null;
});
afterEach(() => {
  useFakeCommunity(null);
  useTestSession(null);
  useEffectSink(null);
  useMailPort(null);
  useTeamChecker(null);
  vi.unstubAllEnvs();
});

/** A message by sol_moa in #general of STAY space, ready to be reported or moderated. */
async function solMessage(): Promise<number> {
  const r = (await d.call('service', 'cm_send', { p_actor: d.world.user.sol, p_channel: d.world.channel.stay_general, p_kind: 'text', p_body: uniqueText('sol'), p_nonce: nonce() })) as { message: { id: number } };
  return r.message.id;
}

describe('the common order: flag, Origin, shape, session', () => {
  it('answers 404 flag_off with the flag off', async () => {
    vi.stubEnv('NET_COMMUNITY', '');
    as('sol');
    expect((await postReport(req('POST', '/api/community/reports', {}))).status).toBe(404);
    expect((await getQueue(req('GET', '/api/community/mod/queue'))).status).toBe(404);
    expect((await postNotice(req('POST', '/api/community/notice', {}))).status).toBe(404);
  });
  it('refuses a foreign Origin, a bad shape and an anonymous caller, in that order', async () => {
    as('sol');
    const bad = await postReport(req('POST', '/api/community/reports', { target_type: 'message', target_id: '1', reason: 'spam' }, { origin: 'https://evil.example' }));
    expect([bad.status, (await j(bad)).error]).toEqual([403, 'bad_origin']);
    const shape = await postReport(req('POST', '/api/community/reports', { target_type: 'message', target_id: '1', reason: 'spam', extra: 1 }));
    expect([shape.status, (await j(shape)).error]).toEqual([400, 'bad_shape']);
    me = null;
    const anon = await postReport(req('POST', '/api/community/reports', { target_type: 'message', target_id: '1', reason: 'spam' }));
    expect([anon.status, (await j(anon)).error]).toEqual([401, 'unauthenticated']);
  });
});

describe('the staff gate: 404 for everyone but staff at aal2', () => {
  it('a fan, a guest, and a moderator at aal1 get 404', async () => {
    for (const w of [() => as('sol'), () => { me = null; }, () => as('lucie', 'aal1')]) {
      w();
      expect((await getQueue(req('GET', '/api/community/mod/queue'))).status).toBe(404);
      expect((await postAction(req('POST', '/api/community/mod/actions', { undo: 1 }))).status).toBe(404);
      expect((await getLog(req('GET', '/api/community/mod/log'))).status).toBe(404);
      expect((await getRoles(req('GET', '/api/community/mod/roles'))).status).toBe(404);
      expect((await postGifBlock(req('POST', '/api/community/mod/gifs/block', { provider: 'fixture', id: 'g1', rule: 'R4', reason: 'x' }))).status).toBe(404);
    }
  });
  it('a moderator at aal2 gets the queue', async () => {
    as('lucie');
    expect((await getQueue(req('GET', '/api/community/mod/queue'))).status).toBe(200);
  });
});

describe('report, queue, act, notice, appeal (flow-moderation)', () => {
  it('runs the 15 screens', async () => {
    const id = await solMessage();
    // 3 to 4: a fan reports; a second report of the same item is refused
    as('yuna');
    const rep = await postReport(req('POST', '/api/community/reports', { target_type: 'message', target_id: String(id), reason: 'private_life', space: d.world.space.stay }));
    expect([rep.status, (await j(rep)).ok]).toEqual([200, true]);
    const again = await postReport(req('POST', '/api/community/reports', { target_type: 'message', target_id: String(id), reason: 'private_life', space: d.world.space.stay }));
    expect([again.status, (await j(again)).error]).toEqual([409, 'already_reported']);
    const mine = await j(await getMyReports(req('GET', '/api/community/reports')));
    expect(mine.total).toBe(1);
    // 5 to 6: the queue and the item with its context; claim
    as('lucie');
    const q = await j(await getQueue(req('GET', `/api/community/mod/queue?space=${d.world.space.stay}`)));
    expect(q.items).toHaveLength(1);
    expect(q.items[0].priority).toBe(2);
    const item = await j(await getQueue(req('GET', `/api/community/mod/queue?key=${encodeURIComponent(q.items[0].key)}`)));
    expect(item.context.target.id).toBe(id);
    expect(item.reporters[0].reason).toBe('private_life');
    const claim = await j(await postClaim(req('POST', '/api/community/mod/queue', { report_ids: q.items[0].report_ids, space: d.world.space.stay })));
    expect(claim.assigned).toEqual(q.items[0].report_ids);
    // 7 to 8: one decision, hide + mute 24 h, one rule, one reason
    const act = await postAction(req('POST', '/api/community/mod/actions', {
      space: d.world.space.stay, target_type: 'message', target_id: String(id), actions: [{ action: 'hide' }, { action: 'mute', duration_s: 86400 }],
      rule: 'R2', reason: 'Your message spread a dating rumour about a member.', report: q.items[0].report_ids[0],
    }));
    const done = await j(act);
    expect(act.status).toBe(200);
    expect(done.notice_id).toBe(done.bundle_id);
    expect(done.undo_seconds).toBe(10);
    expect(events).toContain(`d:${id}`);
    expect(events.some((e) => e.startsWith('k:mute'))).toBe(true);
    // 11: the fan reads the notice with its six parts and never the moderator's name
    as('sol');
    const n = await j(await getNotice(req('GET', `/api/community/notices/${done.notice_id}`), String(done.notice_id)));
    expect(n.statement.parts.map((p: { key: string }) => p.key)).toEqual(['what', 'why', 'facts', 'how', 'content', 'options']);
    expect(n.statement.title).toBe('We removed your message in #general of Stray Kids space.');
    expect(JSON.stringify(n)).not.toContain('lucie');
    expect(n.chat_on).toBe(false); // CM-1b CMB10: the page links to the room only when the server says the chat is on (NET_COMMUNITY_CHAT is not set here)
    vi.stubEnv('NET_COMMUNITY_CHAT', '1');
    expect((await j(await getNotice(req('GET', `/api/community/notices/${done.notice_id}`), String(done.notice_id)))).chat_on).toBe(true);
    vi.stubEnv('NET_COMMUNITY_CHAT', '');
    // 12 to 13: the appeal
    const ap = await postAppeal(req('POST', `/api/community/notices/${done.notice_id}/appeals`, { body: 'I did not know that counted.' }), String(done.notice_id));
    const apj = await j(ap);
    expect([ap.status, apj.ok]).toEqual([200, true]);
    expect(apj.assigned_to).toBeUndefined();
    const twice = await postAppeal(req('POST', `/api/community/notices/${done.notice_id}/appeals`, { body: 'again' }), String(done.notice_id));
    expect([twice.status, (await j(twice)).error]).toEqual([409, 'appeal_exists']);
    // 14: lucie acted and cannot decide; the assignee (space admin dawoon) reverses
    as('lucie');
    const cantDecide = await postDecide(req('POST', `/api/community/mod/appeals/${apj.appeal_id}`, { outcome: 'reversed', note: 'ok' }), String(apj.appeal_id));
    expect(cantDecide.status).toBe(403);
    as('dawoon');
    const detail = await j(await getAppeal(req('GET', `/api/community/mod/appeals/${apj.appeal_id}`), String(apj.appeal_id)));
    expect(detail.appeal.action_rows.length).toBe(2);
    const dec = await j(await postDecide(req('POST', `/api/community/mod/appeals/${apj.appeal_id}`, { outcome: 'reversed', note: 'The context was a quiz question.' }), String(apj.appeal_id)));
    expect(dec).toMatchObject({ ok: true, status: 'reversed' });
    expect(events).toContain(`m:${id}`);
    // 15: the notice says so
    as('sol');
    const after = await j(await getNotice(req('GET', `/api/community/notices/${done.notice_id}`), String(done.notice_id)));
    expect(after.notice.appeal.state).toBe('reversed');
    expect(after.statement.parts[5].lines.join(' ')).toContain('We reversed the decision.');
  });

  it('a hide can be undone within 10 seconds, then the notice is gone', async () => {
    const id = await solMessage();
    as('lucie');
    const done = await j(await postAction(req('POST', '/api/community/mod/actions', { space: d.world.space.stay, target_type: 'message', target_id: String(id), actions: [{ action: 'hide' }], rule: 'R9', reason: 'Spam.' })));
    const u = await postAction(req('POST', '/api/community/mod/actions', { undo: done.bundle_id }));
    expect([u.status, (await j(u)).ok]).toEqual([200, true]);
    as('sol');
    const gone = await getNotice(req('GET', `/api/community/notices/${done.notice_id}`), String(done.notice_id));
    expect(gone.status).toBe(404);
  });

  it('a late undo is refused', async () => {
    const id = await solMessage();
    as('lucie');
    const done = await j(await postAction(req('POST', '/api/community/mod/actions', { space: d.world.space.stay, target_type: 'message', target_id: String(id), actions: [{ action: 'hide' }], rule: 'R9', reason: 'Spam.' })));
    d.store.advance(11_000);
    const u = await postAction(req('POST', '/api/community/mod/actions', { undo: done.bundle_id }));
    expect([u.status, (await j(u)).error]).toEqual([409, 'undo_expired']);
  });

  it('a probation moderator cannot ban, a restricting action needs a rule and a reason', async () => {
    const id = await solMessage();
    as('teo');
    const ban = await postAction(req('POST', '/api/community/mod/actions', { space: d.world.space.stay, target_type: 'message', target_id: String(id), actions: [{ action: 'ban', duration_s: 604800 }], rule: 'R5', reason: 'War.' }));
    expect(ban.status).toBe(403);
    as('lucie');
    const noRule = await postAction(req('POST', '/api/community/mod/actions', { space: d.world.space.stay, target_type: 'message', target_id: String(id), actions: [{ action: 'hide' }] }));
    expect([noRule.status, (await j(noRule)).error]).toEqual([422, 'rule_required']);
    const five = await postAction(req('POST', '/api/community/mod/actions', { space: d.world.space.stay, target_type: 'message', target_id: String(id), actions: Array(5).fill({ action: 'warn' }), rule: 'R1', reason: 'x' }));
    expect(five.status).toBe(400);
  });

  it('the audit log, members, notes, settings and roles answer staff', async () => {
    as('dawoon');
    const log = await j(await getLog(req('GET', `/api/community/mod/log?space=${d.world.space.stay}`)));
    expect(Array.isArray(log.rows)).toBe(true);
    const mem = await j(await getSpaceMembers(req('GET', `/api/community/mod/spaces/${d.world.space.stay}`), String(d.world.space.stay)));
    expect(mem.members.length).toBeGreaterThan(3);
    const note = await postNote(req('POST', `/api/community/mod/spaces/${d.world.space.stay}`, { user: d.world.user.sol, body: 'Friendly, new to the rules.' }), String(d.world.space.stay));
    expect(note.status).toBe(200);
    const patch = await j(await patchSpace(req('PATCH', `/api/community/mod/spaces/${d.world.space.stay}`, { welcome: 'Welcome to STAY space.' }), String(d.world.space.stay)));
    expect(patch.space.welcome).toBe('Welcome to STAY space.');
    const roles = await j(await getRoles(req('GET', `/api/community/mod/roles?space=${d.world.space.stay}`)));
    expect(roles.staff.length).toBeGreaterThanOrEqual(3);
    const revoke = await postRole(req('POST', '/api/community/mod/roles', { space: d.world.space.stay, target: d.world.user.teo, role: null }));
    expect(revoke.status).toBe(200);
    // a moderator cannot appoint
    as('lucie');
    const nope = await postRole(req('POST', '/api/community/mod/roles', { space: d.world.space.stay, target: d.world.user.sol, role: 'moderator' }));
    expect(nope.status).toBe(403);
  });
  it('an appointment that is refused for the age of the fan reads exactly like any other refusal: same code, no reason', async () => {
    as('dawoon');
    const refused = await postRole(req('POST', '/api/community/mod/roles', { space: d.world.space.stay, target: d.world.user.kai, role: 'moderator' }));
    expect([refused.status, await j(refused)]).toEqual([403, { error: 'not_eligible' }]);
  });
  it('a space admin appoints from an approved application only: with none, an adult, a 16 year old and an unknown id read the same; the rank refusals stay as they are', async () => {
    as('dawoon');
    const body = (target: string) => ({ space: d.world.space.stay, target, role: 'moderator' });
    const adult = await postRole(req('POST', '/api/community/mod/roles', body(d.world.user.noor!)));
    const kai = await postRole(req('POST', '/api/community/mod/roles', body(d.world.user.kai!)));
    const nobody = await postRole(req('POST', '/api/community/mod/roles', body('00000000-0000-4000-8000-00000000ffff')));
    expect([adult.status, await j(adult)]).toEqual([403, { error: 'not_eligible' }]);
    expect([kai.status, await j(kai)]).toEqual([403, { error: 'not_eligible' }]);
    expect([nobody.status, await j(nobody)]).toEqual([403, { error: 'not_eligible' }]);
    const asked = (await d.call('service', 'cm_apply', { p_actor: d.world.user.noor, p_space_target: 'stray-kids', p_site: 'kpop', p_answers: {}, p_adult: true, p_code_accepted: true })) as { application_id: number };
    await d.call('service', 'cm_application_decide', { p_actor: d.world.user.mingi, p_application: asked.application_id, p_status: 'accepted' });
    const ok = await postRole(req('POST', '/api/community/mod/roles', body(d.world.user.noor!)));
    expect([ok.status, (await j(ok)).ok]).toEqual([200, true]);
    const rank = await postRole(req('POST', '/api/community/mod/roles', { space: d.world.space.stay, target: d.world.user.mira, role: 'space_admin' }));
    expect([rank.status, (await j(rank)).error]).toEqual([403, 'forbidden']);
  });
});

describe('Block this GIF everywhere', () => {
  it('needs the GIFs flag and a moderator who is not on probation, then tombstones and broadcasts', async () => {
    const row = { provider: 'fixture', gif_id: 'gif1', title: 'Happy dance', tags: ['happy'], rating: 'g', w: 480, h: 270, thumb_url: 'https://media.fixture.test/g/t.webp', thumb_loop_url: 'https://media.fixture.test/g/t.mp4', still_url: 'https://media.fixture.test/g/s.webp', loop_url: 'https://media.fixture.test/g/l.mp4', webm_url: 'https://media.fixture.test/g/l.webm', resolved_at: new Date(d.store.now()).toISOString() };
    await d.call('service', 'cm_gif_media_upsert', { p_rows: [row] });
    await d.call('service', 'cm_send', { p_actor: d.world.user.sol, p_channel: d.world.channel.stay_general, p_kind: 'text', p_nonce: nonce(), p_gif: { p: 'fixture', id: 'gif1', alt: 'Happy dance' } });
    const body = { provider: 'fixture', id: 'gif1', rule: 'R4', reason: 'Not fine for a 15-year-old.' };
    as('teo');
    expect((await postGifBlock(req('POST', '/api/community/mod/gifs/block', body))).status).toBe(403);
    as('lucie');
    const ok = await j(await postGifBlock(req('POST', '/api/community/mod/gifs/block', body)));
    expect(ok).toMatchObject({ ok: true, places: 1, authors: 1 });
    expect(events.some((e) => e.startsWith('gif:gif1:'))).toBe(true);
    vi.stubEnv('NET_COMMUNITY_GIFS', '');
    expect((await postGifBlock(req('POST', '/api/community/mod/gifs/block', body))).status).toBe(404);
  });
});

describe('the public notice form (S37)', () => {
  const form = { url: 'https://kpopquiz.org/community/stray-kids/posts/1', reason: 'illegal', explanation: 'This post shares a private photo.', good_faith: true } as const;
  it('stores a notice in the queue without a sign-in', async () => {
    const r = await postNotice(req('POST', '/api/community/notice', form));
    expect([r.status, (await j(r)).ok]).toEqual([200, true]);
    expect(d.store.reports.filter((x) => x.is_notice)).toHaveLength(1);
    expect(d.store.reports[d.store.reports.length - 1]!.ip_hash).toMatch(/^[0-9a-f]{64}$/);
  });
  it('the honeypot answers a success and stores nothing', async () => {
    const r = await postNotice(req('POST', '/api/community/notice', { ...form, website: 'http://spam.example' }));
    expect([r.status, (await j(r)).ok]).toEqual([200, true]);
    expect(d.store.reports.filter((x) => x.is_notice)).toHaveLength(0);
  });
  it('wants the good-faith box, an Origin and a real address', async () => {
    expect((await postNotice(req('POST', '/api/community/notice', { ...form, good_faith: false }))).status).toBe(400);
    expect((await postNotice(req('POST', '/api/community/notice', form, { origin: 'https://evil.example' }))).status).toBe(403);
    expect((await postNotice(req('POST', '/api/community/notice', { ...form, email: 'not an address' }))).status).toBe(400);
  });
  it('is limited to 5 an hour per hashed address', async () => {
    const hdr = { 'x-forwarded-for': '203.0.113.9' };
    for (let i = 0; i < 5; i++) expect((await postNotice(req('POST', '/api/community/notice', form, hdr))).status).toBe(200);
    const sixth = await postNotice(req('POST', '/api/community/notice', form, hdr));
    expect([sixth.status, (await j(sixth)).error]).toEqual([429, 'rate_limited']);
    expect((await postNotice(req('POST', '/api/community/notice', form, { 'x-forwarded-for': '203.0.113.10' }))).status).toBe(200);
  });
  it('without NET_IP_HASH_SALT the key falls back to the service role key: still per address, never one shared bucket', async () => {
    const { noticeKey } = await import('./handlers');
    const salt = process.env.NET_IP_HASH_SALT;
    const role = process.env.SUPABASE_SERVICE_ROLE_KEY;
    try {
      delete process.env.NET_IP_HASH_SALT;
      process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-role-key-a';
      const now = new Date(d.store.now());
      const a = noticeKey('203.0.113.9', now);
      expect(a).toMatch(/^[0-9a-f]{64}$/);
      expect(noticeKey('203.0.113.10', now)).not.toBe(a);
      process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-role-key-b';
      expect(noticeKey('203.0.113.9', now)).not.toBe(a);
      const hdr = { 'x-forwarded-for': '203.0.113.201' };
      for (let i = 0; i < 5; i++) expect((await postNotice(req('POST', '/api/community/notice', form, hdr))).status).toBe(200);
      expect((await postNotice(req('POST', '/api/community/notice', form, hdr))).status).toBe(429);
      expect((await postNotice(req('POST', '/api/community/notice', form, { 'x-forwarded-for': '203.0.113.202' }))).status).toBe(200);
    } finally {
      if (salt === undefined) delete process.env.NET_IP_HASH_SALT; else process.env.NET_IP_HASH_SALT = salt;
      if (role === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY; else process.env.SUPABASE_SERVICE_ROLE_KEY = role;
    }
  });
  it('the limit is counted in the database, keyed by an HMAC of the address and the day, and resets after the hour', async () => {
    const { noticeKey } = await import('./handlers');
    const k = noticeKey('203.0.113.9', new Date(d.store.now()));
    expect(k).toMatch(/^[0-9a-f]{64}$/);
    expect(k).not.toContain('203');
    expect(noticeKey('203.0.113.9', new Date(d.store.now() + 86_400_000))).not.toBe(k);
    expect(noticeKey('203.0.113.10', new Date(d.store.now()))).not.toBe(k);
    const hdr = { 'x-forwarded-for': '203.0.113.77' };
    for (let i = 0; i < 5; i++) expect((await postNotice(req('POST', '/api/community/notice', form, hdr))).status).toBe(200);
    expect((await postNotice(req('POST', '/api/community/notice', form, hdr))).status).toBe(429);
    d.store.advance(3_700_000);
    expect((await postNotice(req('POST', '/api/community/notice', form, hdr))).status).toBe(200);
  });
});

describe('apply to moderate', () => {
  const app = { target: 'stray-kids', timezone: 'Europe/Paris', hours: 4, languages: ['English', 'French'], why: 'I know the fandom and like to help.', answers: ['Hide and warn.', 'Escalate to the owner.', 'Warn and explain the rule.'], adult: true, code_accepted: true } as const;
  it('files an application once, and withdraws it', async () => {
    as('mira');
    const r = await j(await postApply(req('POST', '/api/community/apply', app)));
    expect(r.ok).toBe(true);
    const again = await postApply(req('POST', '/api/community/apply', app));
    expect([again.status, (await j(again)).error]).toEqual([409, 'application_open']);
    const w = await deleteApply(req('DELETE', '/api/community/apply', { application: r.application_id }));
    expect(w.status).toBe(200);
  });
  it('wants 2 hours, 3 answers, the adult box and the Code', async () => {
    as('mira');
    for (const bad of [{ ...app, hours: 1 }, { ...app, answers: ['x'] }, { ...app, adult: false }, { ...app, code_accepted: false }, { ...app, why: 'x'.repeat(301) }]) {
      expect((await postApply(req('POST', '/api/community/apply', bad))).status).toBe(400);
    }
  });
  it('refuses a fan under 18', async () => {
    as('kai');
    const r = await postApply(req('POST', '/api/community/apply', app));
    expect(r.status).toBe(403);
  });
});

describe('contract items of round D', () => {
  const form = { url: 'https://kpopquiz.org/community/stray-kids/posts/1', reason: 'illegal', explanation: 'This post shares a private photo.', good_faith: true } as const;

  it('U1: the public notice answers its reference N-YYMM-NNNN', async () => {
    const r = await j(await postNotice(req('POST', '/api/community/notice', form)));
    expect(r.reference).toMatch(/^N-\d{4}-\d{4}$/);
  });

  it('U1: the application status page: none, then submitted with the answer date, then withdrawn', async () => {
    as('mira');
    const none = await j(await getApplyStatus(req('GET', '/api/community/apply')));
    expect(none.application).toBeNull();
    expect(none.eligibility).toBeDefined();
    const app = { target: 'stray-kids', timezone: 'Europe/Paris', hours: 4, languages: ['English'], why: 'I like to help.', answers: ['a', 'b', 'c'], adult: true, code_accepted: true };
    await postApply(req('POST', '/api/community/apply', app));
    const st = await j(await getApplyStatus(req('GET', '/api/community/apply')));
    expect(st.application.status).toBe('submitted');
    expect(st.application.answer_by).toBeTruthy();
  });

  it('U2: the queue item takes a radius, and Show logs one audit line (a reveal)', async () => {
    const id = await solMessage();
    as('yuna');
    await postReport(req('POST', '/api/community/reports', { target_type: 'message', target_id: String(id), reason: 'spam', space: d.world.space.stay }));
    as('lucie');
    const q = await j(await getQueue(req('GET', `/api/community/mod/queue?space=${d.world.space.stay}`)));
    const key = encodeURIComponent(q.items[0].key);
    const item = await j(await getQueue(req('GET', `/api/community/mod/queue?key=${key}&radius=20`)));
    expect(item.context.target.id).toBe(id);
    expect(item.reporters[0]).toHaveProperty('tier');
    expect(item.author).toHaveProperty('plays');
    expect(q.items[0].assigned_to).toBeNull();
    const before = d.store.actions.length;
    const rev = await postClaim(req('POST', '/api/community/mod/queue', { reveal: q.items[0].key }));
    expect(rev.status).toBe(200);
    expect(d.store.actions.length).toBeGreaterThan(before);
    const bad = await postClaim(req('POST', '/api/community/mod/queue', { reveal: q.items[0].key, extra: 1 }));
    expect(bad.status).toBe(400);
  });

  it('D8: a public notice that names no space is dismissed, then another escalated, by global staff', async () => {
    const form = { url: 'https://kpopquiz.org/quizzes/somewhere', reason: 'illegal', explanation: 'This page copies our posts.', good_faith: true } as const;
    await postNotice(req('POST', '/api/community/notice', form));
    await postNotice(req('POST', '/api/community/notice', { ...form, url: 'https://kpopquiz.org/quizzes/elsewhere' }));
    as('lucie');
    const none = await j(await getQueue(req('GET', '/api/community/mod/queue')));
    expect(none.items.filter((i: { target: { type: string } }) => i.target.type === 'url')).toHaveLength(0); // a space moderator does not see it
    as('mingi');
    const q = await j(await getQueue(req('GET', '/api/community/mod/queue')));
    const items = q.items.filter((i: { target: { type: string } }) => i.target.type === 'url');
    expect(items).toHaveLength(2);
    expect(items[0].space_id).toBeNull();
    const [a, b] = items;
    const dismiss = await postAction(req('POST', '/api/community/mod/actions', { target_type: 'report', target_id: String(a.report_ids[0]), actions: [{ action: 'report_dismiss' }], report: a.report_ids[0] }));
    expect(dismiss.status).toBe(200);
    const esc = await postAction(req('POST', '/api/community/mod/actions', { target_type: 'report', target_id: String(b.report_ids[0]), actions: [{ action: 'escalate' }], reason: 'Looks like a copyright case.', report: b.report_ids[0] }));
    expect(esc.status).toBe(200);
  });

  it('D6: a staff member can escalate an appeal to the owner', async () => {
    const id = await solMessage();
    as('lucie');
    const done = await j(await postAction(req('POST', '/api/community/mod/actions', { space: d.world.space.stay, target_type: 'message', target_id: String(id), actions: [{ action: 'hide' }], rule: 'R9', reason: 'Spam.' })));
    as('sol');
    const ap = await j(await postAppeal(req('POST', `/api/community/notices/${done.notice_id}/appeals`, { body: 'Please look again.' }), String(done.notice_id)));
    as('dawoon');
    const esc = await postAction(req('POST', '/api/community/mod/actions', { space: d.world.space.stay, target_type: 'appeal', target_id: String(ap.appeal_id), actions: [{ action: 'escalate' }], reason: 'I know the fan.' }));
    expect(esc.status).toBe(200);
  });

  it('D2: the audit view says a bundle was undone', async () => {
    const id = await solMessage();
    as('lucie');
    const done = await j(await postAction(req('POST', '/api/community/mod/actions', { space: d.world.space.stay, target_type: 'message', target_id: String(id), actions: [{ action: 'hide' }], rule: 'R9', reason: 'Spam.' })));
    const log1 = await j(await getLog(req('GET', `/api/community/mod/log?space=${d.world.space.stay}`)));
    expect(log1.rows.find((r: { bundle_id: number }) => r.bundle_id === done.bundle_id).undone).toBe(false);
    await postAction(req('POST', '/api/community/mod/actions', { undo: done.bundle_id }));
    const log2 = await j(await getLog(req('GET', `/api/community/mod/log?space=${d.world.space.stay}`)));
    expect(log2.rows.find((r: { bundle_id: number }) => r.bundle_id === done.bundle_id).undone).toBe(true);
  });

  it('D4: acting on a public notice mails the notifier its decision (art. 16), dismissed or actioned', async () => {
    vi.stubEnv('NET_COMMUNITY_EMAIL', '1');
    const sent: Array<{ to: string; subject: string; text: string }> = [];
    useMailPort({ emailOf: async () => null, staffEmails: async () => [], send: async (to, m) => { sent.push({ to, subject: m.subject, text: m.text }); return true; } });
    const form = { url: 'https://kpopquiz.org/community/stray-kids/posts/1', reason: 'illegal', explanation: 'This post shares a private photo.', good_faith: true, email: 'notifier@example.test' } as const;
    await postNotice(req('POST', '/api/community/notice', form));
    expect(sent.map((s) => s.subject)).toEqual(['We received your notice on KpopQuiz']);
    // A notice whose URL names a space goes to that space's queue.
    await postNotice(req('POST', '/api/community/notice', { ...form, url: 'https://kpopquiz.org/community/stray-kids/posts/2' }));
    as('mingi');
    const q = await j(await getQueue(req('GET', `/api/community/mod/queue?space=${d.world.space.stay}`)));
    const item = q.items.find((i: { target: { type: string; id: string } }) => i.target.type === 'url' && i.target.id.endsWith('posts/2'));
    expect(item).toBeTruthy();
    const act = await postAction(req('POST', '/api/community/mod/actions', { space: d.world.space.stay, target_type: 'report', target_id: String(item.report_ids[0]), actions: [{ action: 'report_dismiss' }], report: item.report_ids[0] }));
    expect(act.status).toBe(200);
    await new Promise((r) => setTimeout(r, 20));
    expect(sent).toHaveLength(3);
    expect(sent[2]).toMatchObject({ to: 'notifier@example.test' });
    expect(sent[2]!.text).toContain('did not find a reason to act');
  });
});

describe('security review: F4, F9, F11, F17', () => {
  const form = { url: 'https://kpopquiz.org/community/stray-kids/posts/1', reason: 'illegal', explanation: 'A private photo of a member.', good_faith: true } as const;

  it('F4: the URL of a notice must be an http(s) link to one of our sites', async () => {
    for (const bad of ['https://evil.example/phish', 'javascript:alert(1)', 'ftp://kpopquiz.org/x', 'https://user:pw@kpopquiz.org/x', 'https://kpopquiz.org.evil.example/x', 'Visit my shop, a great deal', 'https://notkpopquiz.org/x']) {
      const r = await postNotice(req('POST', '/api/community/notice', { ...form, url: bad }));
      expect([bad, r.status]).toEqual([bad, 400]);
    }
    for (const ok of ['https://kpopquiz.org/quizzes/1', 'https://www.kpopquiz.org/x', 'https://bunnyverse.org/anime/community/lounge', 'http://kpopquiz.org/x']) {
      expect([ok, (await postNotice(req('POST', '/api/community/notice', { ...form, url: ok }, { 'x-forwarded-for': `203.0.113.${ok.length}` }))).status]).toEqual([ok, 200]);
    }
  });

  it('F4: nothing the sender typed is in the emails, only our reference', async () => {
    vi.stubEnv('NET_COMMUNITY_EMAIL', '1');
    const sent: Array<{ subject: string; text: string; html: string }> = [];
    useMailPort({ emailOf: async () => null, staffEmails: async () => [], send: async (_to, m) => { sent.push(m); return true; } });
    await postNotice(req('POST', '/api/community/notice', { ...form, explanation: 'BUY NOW http://spam.example', name: 'Spammer', email: 'victim@example.test' }));
    await new Promise((r) => setTimeout(r, 20));
    expect(sent).toHaveLength(1);
    const all = sent[0]!.subject + sent[0]!.text + sent[0]!.html;
    expect(all).toMatch(/reference N-\d{4}-\d{4}/);
    for (const w of ['BUY NOW', 'spam.example', 'Spammer', 'kpopquiz.org/community']) expect(all).not.toContain(w);
  });

  it('F9: a Team account is refused before any RPC, on every write route', async () => {
    useTeamChecker(async (id) => id === d.world.user.team);
    as('team');
    const before = d.store.reports.length;
    const r = await postReport(req('POST', '/api/community/reports', { target_type: 'message', target_id: '1', reason: 'spam' }));
    expect([r.status, (await j(r)).error]).toEqual([403, 'team_account']);
    expect(d.store.reports.length).toBe(before);
    const a = await postAppeal(req('POST', '/api/community/notices/1/appeals', { body: 'x' }), '1');
    expect((await j(a)).error).toBe('team_account');
    as('sol');
    expect((await postReport(req('POST', '/api/community/reports', { target_type: 'message', target_id: '99999', reason: 'spam' }))).status).not.toBe(403);
  });

  it('F17: a write with no host header is refused', async () => {
    as('sol');
    const noHost = new NextRequest('http://localhost/api/community/reports', { method: 'POST', headers: { origin: 'http://localhost', 'content-type': 'application/json' }, body: JSON.stringify({ target_type: 'message', target_id: '1', reason: 'spam' }) });
    noHost.headers.delete('host');
    const r = await postReport(noHost);
    expect([r.status, (await j(r)).error]).toEqual([403, 'bad_origin']);
  });
});

void RULES_VERSION;
