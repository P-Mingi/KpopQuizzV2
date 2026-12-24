// CM-SP01: cm_spaces_pulse on PGlite (C01 to C04 plus stand-ins for AM04's cm_mod_presence, the cards friends and profiles.avatar_url).
// The SQL file is private (docs/community/sql, never in git): the suite reads it from the main checkout when it is there and skips otherwise.
// Set CM_SP01_SQL_DIR to point at the folder. A run from 23:50 to 00:30 UTC puts the clock after the window for the file, like the AM files.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { beforeAll, describe, expect, it, vi } from 'vitest';

import { freshDb, inGuardWindow, rows } from './harness';

import type { PGlite } from '@electric-sql/pglite';
import type { PulseResult } from '../spaces-pulse.types';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const HERE = path.dirname(fileURLToPath(import.meta.url));
function findDir(): string | null {
  const cands = [process.env.CM_SP01_SQL_DIR ?? ''];
  for (let d = HERE, i = 0; i < 12; i++, d = path.dirname(d)) cands.push(path.join(d, 'docs/community/sql'));
  return cands.find((c) => c && existsSync(path.join(c, 'CM-SP01-pulse.sql'))) ?? null;
}
const DIR = findDir();
const FILE = DIR ? readFileSync(path.join(DIR, 'CM-SP01-pulse.sql'), 'utf8') : '';
const ROLLBACK = DIR ? readFileSync(path.join(DIR, 'CM-SP01-pulse.rollback.sql'), 'utf8') : '';

async function run(db: PGlite, sql: string): Promise<void> {
  if (vi.isFakeTimers() || !inGuardWindow(new Date())) { await db.exec(sql); return; }
  const at = new Date(); at.setUTCHours(0, 31, 0, 0);
  if (at.getTime() <= Date.now()) at.setUTCDate(at.getUTCDate() + 1);
  vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(at);
  try { await db.exec(sql); } finally { vi.useRealTimers(); }
}
async function failure(db: PGlite, sql: string): Promise<string | null> { try { await run(db, sql); return null; } catch (e) { return (e as Error).message; } }

const STAND_IN = `
alter table public.profiles add column avatar_url text;
create table public.cards_friends (user_id uuid not null references auth.users(id) on delete cascade, friend_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(), primary key (user_id, friend_id), check (user_id <> friend_id));
create table public.cm_mod_presence (user_id uuid primary key references public.profiles(id) on delete cascade, last_seen_at timestamptz not null default now());
`;

let n = 0;
const id = (): string => `20000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;

describe.skipIf(!DIR)('CM-SP01 cm_spaces_pulse', () => {
  let db: PGlite;
  const users = new Map<string, string>();
  const spaces = new Map<string, { id: number; chat: number; chat2: number }>();
  const seqs = new Map<number, number>();

  const q = async <T = unknown>(sql: string, p: unknown[] = []): Promise<T[]> => (await db.query<T>(sql, p)).rows;
  async function user(name: string, o: { team?: boolean; avatar?: string; display?: string | null; banned?: boolean } = {}): Promise<string> {
    const u = id(); users.set(name, u);
    await q('insert into auth.users (id) values ($1)', [u]);
    await q(`insert into public.profiles (id, username, display_name, avatar_url, banned_at) values ($1, $2, $3, $4, $5)`, [u, name, o.display === undefined ? name : o.display, o.avatar ?? null, o.banned ? new Date().toISOString() : null]);
    for (const s of ['kpop', 'anime', 'hub']) await q('insert into public.world_memberships (user_id, site_id) values ($1, $2)', [u, s]);
    if (o.team) await q(`insert into public.editorial_accounts (user_id, display_name, beat) values ($1, $2, $2)`, [u, name]);
    return u;
  }
  async function space(slug: string, site = 'kpop', status = 'open'): Promise<void> {
    const s = (await q<{ id: number }>(`insert into public.cm_spaces (site_id, kind, slug, name, status) values ($1, 'lounge', $2, $2, $3) returning id`, [site, slug, status]))[0]!.id;
    const c1 = (await q<{ id: number }>(`insert into public.cm_channels (space_id, kind, slug, name) values ($1, 'chat', 'general', 'General') returning id`, [s]))[0]!.id;
    const c2 = (await q<{ id: number }>(`insert into public.cm_channels (space_id, kind, slug, name) values ($1, 'chat', 'second', 'Second') returning id`, [s]))[0]!.id;
    spaces.set(slug, { id: s, chat: c1, chat2: c2 });
  }
  const join = (name: string, slug: string, o: { status?: string; seen?: string | null; joined?: string } = {}): Promise<unknown> =>
    q(`insert into public.cm_members (space_id, user_id, status, last_seen_at, joined_at) values ($1, $2, $3, $4, coalesce($5::timestamptz, now() - interval '30 days'))`,
      [spaces.get(slug)!.id, users.get(name), o.status ?? 'active', o.seen ?? null, o.joined ?? null]);
  async function msg(slug: string, author: string, o: { status?: string; kind?: string; mentions?: string[]; ch?: 'chat' | 'chat2'; at?: string } = {}): Promise<number> {
    const sp = spaces.get(slug)!; const ch = o.ch === 'chat2' ? sp.chat2 : sp.chat;
    const seq = (seqs.get(ch) ?? 0) + 1; seqs.set(ch, seq);
    const ent = o.mentions ? JSON.stringify({ mentions: o.mentions.map((m) => ({ user_id: users.get(m), handle: m, start: 0, end: 3 })) }) : null;
    return (await q<{ id: number }>(`insert into public.cm_messages (channel_id, space_id, site_id, seq, author_id, kind, body, entities, status, created_at)
      values ($1, $2, 'kpop', $3, $4, $5, 'hello', $6::jsonb, $7, coalesce($8::timestamptz, now())) returning id`,
      [ch, sp.id, seq, users.get(author), o.kind ?? 'text', ent, o.status ?? 'visible', o.at ?? null]))[0]!.id;
  }
  const seenAgo = (min: number): string => new Date(Date.now() - min * 60_000).toISOString();
  async function pulse(who: string, site = 'kpop'): Promise<PulseResult> {
    return (await q<{ r: PulseResult }>('select public.cm_spaces_pulse($1, $2) as r', [users.get(who), site]))[0]!.r;
  }
  const spaceOf = (r: PulseResult, slug: string) => r.spaces.find((s) => s.space_id === spaces.get(slug)!.id);

  beforeAll(async () => {
    db = await freshDb(['C01-core.sql', 'C02-chat.sql', 'C03-posts.sql', 'C04-safety.sql']);
    await db.exec(STAND_IN);
    expect(await failure(db, FILE)).toBeNull();
    await space('lounge'); await space('left-room'); await space('not-mine'); await space('hub-room', 'hub'); await space('resting-room', 'kpop', 'resting'); await space('closed-room', 'kpop', 'closed');
    for (const u of ['me', 'ann', 'bob', 'cat', 'dan', 'eve', 'fan', 'solo']) await user(u);
    await join('me', 'lounge'); await join('me', 'left-room', { status: 'left' }); await join('me', 'hub-room'); await join('me', 'resting-room'); await join('me', 'closed-room');
    for (const u of ['ann', 'bob', 'cat', 'dan', 'eve', 'fan']) await join(u, 'lounge');
    await join('ann', 'not-mine');
  });

  it('applies, applies again without a change, rolls back, applies again', async () => {
    const cat = async (): Promise<string> => (await rows<Record<string, unknown>>(db, `select p.proname || md5(pg_get_functiondef(p.oid)) as x from pg_proc p where p.proname = 'cm_spaces_pulse' union all select indexdef from pg_indexes where indexname in ('cm_members_seen_idx','cm_reads_channel_updated_idx') order by 1`)).map((r) => r.x).join('\n');
    const before = await cat();
    expect(before).toContain('cm_spaces_pulse');
    expect(await failure(db, FILE)).toBeNull();
    expect(await cat()).toBe(before);
    expect(await failure(db, ROLLBACK)).toBeNull();
    expect(await cat()).toBe('');
    expect(await failure(db, ROLLBACK)).toBeNull();
    expect(await failure(db, FILE)).toBeNull();
    expect(await cat()).toBe(before);
  });

  it('refuses to run between 23:50 and 00:30 UTC, file and rollback', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-12-24T23:55:00Z'));
      expect(await failure(db, FILE)).toMatch(/refused between 23:50 and 00:30/);
      expect(await failure(db, ROLLBACK)).toMatch(/refused between 23:50 and 00:30/);
      vi.setSystemTime(new Date('2026-12-25T00:10:00Z'));
      expect(await failure(db, FILE)).toMatch(/refused/);
    } finally { vi.useRealTimers(); }
  });

  it('refuses when a need is missing', async () => {
    const d = await freshDb(['C01-core.sql', 'C02-chat.sql', 'C03-posts.sql', 'C04-safety.sql']);
    expect(await failure(d, FILE)).toMatch(/AM04 is not applied/);
  });

  it('grants: anon and authenticated cannot execute, service_role can', async () => {
    const r = (await q<Record<string, boolean>>(`select has_function_privilege('anon','public.cm_spaces_pulse(uuid,text)','execute') a, has_function_privilege('authenticated','public.cm_spaces_pulse(uuid,text)','execute') b, has_function_privilege('service_role','public.cm_spaces_pulse(uuid,text)','execute') c`))[0]!;
    expect([r.a, r.b, r.c]).toEqual([false, false, true]);
    for (const role of ['anon', 'authenticated']) {
      await db.exec(`set role ${role}`);
      try { await expect(db.query('select public.cm_spaces_pulse($1, $2)', [users.get('me'), 'kpop'])).rejects.toThrow(/permission denied/); } finally { await db.exec('reset role'); }
    }
    await db.exec('set role service_role');
    try { expect((await db.query('select public.cm_spaces_pulse($1, $2) r', [users.get('me'), 'kpop'])).rows.length).toBe(1); } finally { await db.exec('reset role'); }
  });

  it('only the spaces where the person is an active member, open or resting, of the site asked', async () => {
    const r = await pulse('me');
    expect(r.spaces.map((s) => s.space_id).sort()).toEqual([spaces.get('lounge')!.id, spaces.get('resting-room')!.id].sort());
    expect(spaceOf(r, 'left-room')).toBeUndefined();
    expect(spaceOf(r, 'not-mine')).toBeUndefined();
    expect(spaceOf(r, 'closed-room')).toBeUndefined();
    expect(spaceOf(r, 'hub-room')).toBeUndefined();
    const hub = await pulse('me', 'hub');
    expect(hub.spaces.map((s) => s.space_id).sort()).toEqual([spaces.get('lounge')!.id, spaces.get('hub-room')!.id, spaces.get('resting-room')!.id].sort());
    expect((await pulse('solo')).spaces).toEqual([]);
  });

  it('rejects an unknown user, a Team account, a banned account and a bad site', async () => {
    const t = await user('team1', { team: true }); const b = await user('banned1', { banned: true });
    for (const [u, site, msgRe] of [[id(), 'kpop', /cm:unauthorized/], [null, 'kpop', /cm:unauthorized/], [t, 'kpop', /cm:team_account/], [b, 'kpop', /cm:platform_banned/], [users.get('me'), 'nope', /cm:bad_shape/], [users.get('me'), null, /cm:bad_shape/]] as const) {
      await expect(db.query('select public.cm_spaces_pulse($1, $2)', [u, site])).rejects.toThrow(msgRe);
    }
  });

  it('unread counts visible messages of others after the read marker; own, system, held, hidden and deleted are not counted', async () => {
    await msg('resting-room', 'ann'); await msg('resting-room', 'ann'); await msg('resting-room', 'me');
    await msg('resting-room', 'ann', { status: 'held' }); await msg('resting-room', 'ann', { status: 'hidden' }); await msg('resting-room', 'ann', { status: 'deleted' });
    await msg('resting-room', 'ann', { kind: 'system' });
    expect(spaceOf(await pulse('me'), 'resting-room')).toMatchObject({ unread: 2, mention: false });
    await q(`insert into public.cm_reads (user_id, channel_id, last_read_seq) values ($1, $2, 1)`, [users.get('me'), spaces.get('resting-room')!.chat]);
    expect(spaceOf(await pulse('me'), 'resting-room')!.unread).toBe(1);
    await q(`update public.cm_reads set last_read_seq = 99 where user_id = $1`, [users.get('me')]);
    expect(spaceOf(await pulse('me'), 'resting-room')!.unread).toBe(0);
  });

  it('with no read marker only the messages since the person joined count', async () => {
    await msg('lounge', 'ann', { at: seenAgo(60 * 24 * 40) });
    await msg('lounge', 'ann');
    expect(spaceOf(await pulse('me'), 'lounge')!.unread).toBe(1);
  });

  it('is capped: 150 unread in one room, and 80 + 80 across two rooms, both give 100', async () => {
    await space('big');
    await join('me', 'big');
    await q(`insert into public.cm_messages (channel_id, space_id, site_id, seq, author_id, kind, body, status)
             select $1, $2, 'kpop', g, $3, 'text', 'x', 'visible' from generate_series(1, 150) g`, [spaces.get('big')!.chat, spaces.get('big')!.id, users.get('ann')]);
    expect(spaceOf(await pulse('me'), 'big')!.unread).toBe(100);
    await space('big2'); await join('me', 'big2');
    for (const ch of [spaces.get('big2')!.chat, spaces.get('big2')!.chat2]) {
      await q(`insert into public.cm_messages (channel_id, space_id, site_id, seq, author_id, kind, body, status)
               select $1, $2, 'kpop', g, $3, 'text', 'x', 'visible' from generate_series(1, 80) g`, [ch, spaces.get('big2')!.id, users.get('ann')]);
    }
    expect(spaceOf(await pulse('me'), 'big2')!.unread).toBe(100);
    await space('exact'); await join('me', 'exact');
    await q(`insert into public.cm_messages (channel_id, space_id, site_id, seq, author_id, kind, body, status)
             select $1, $2, 'kpop', g, $3, 'text', 'x', 'visible' from generate_series(1, 99) g`, [spaces.get('exact')!.chat, spaces.get('exact')!.id, users.get('ann')]);
    expect(spaceOf(await pulse('me'), 'exact')!.unread).toBe(99);
  });

  it('mentions: an unread visible message that mentions the person; not a hidden one, not one already read, not one that mentions someone else', async () => {
    await space('ment'); await join('me', 'ment'); await join('ann', 'ment');
    await msg('ment', 'ann', { mentions: ['bob'] });
    expect(spaceOf(await pulse('me'), 'ment')).toMatchObject({ unread: 1, mention: false });
    const hidden = await msg('ment', 'ann', { mentions: ['me'], status: 'hidden' });
    await msg('ment', 'ann', { mentions: ['me'], status: 'deleted' }); await msg('ment', 'ann', { mentions: ['me'], status: 'held' });
    expect(hidden).toBeGreaterThan(0);
    expect(spaceOf(await pulse('me'), 'ment')).toMatchObject({ unread: 1, mention: false });
    await msg('ment', 'ann', { mentions: ['bob', 'me'] });
    expect(spaceOf(await pulse('me'), 'ment')).toMatchObject({ unread: 2, mention: true });
    await q(`insert into public.cm_reads (user_id, channel_id, last_read_seq) values ($1, $2, 99)`, [users.get('me'), spaces.get('ment')!.chat]);
    expect(spaceOf(await pulse('me'), 'ment')).toMatchObject({ unread: 0, mention: false });
  });

  it('messages of a blocked or muted author, and of someone who blocked the person, are neither counted nor a mention', async () => {
    await space('blk'); await join('me', 'blk'); for (const u of ['ann', 'bob', 'cat', 'dan']) await join(u, 'blk');
    await msg('blk', 'ann', { mentions: ['me'] }); await msg('blk', 'bob', { mentions: ['me'] }); await msg('blk', 'cat', { mentions: ['me'] }); await msg('blk', 'dan');
    expect(spaceOf(await pulse('me'), 'blk')).toMatchObject({ unread: 4, mention: true });
    await q(`insert into public.cm_blocks (user_id, other_id, kind) values ($1, $2, 'block')`, [users.get('me'), users.get('ann')]);   // I blocked ann
    await q(`insert into public.cm_blocks (user_id, other_id, kind) values ($1, $2, 'mute')`, [users.get('me'), users.get('bob')]);    // I muted bob
    expect(spaceOf(await pulse('me'), 'blk')).toMatchObject({ unread: 2, mention: true });
    await q(`insert into public.cm_blocks (user_id, other_id, kind) values ($1, $2, 'block')`, [users.get('cat'), users.get('me')]);   // cat blocked me
    expect(spaceOf(await pulse('me'), 'blk')).toMatchObject({ unread: 1, mention: false });
    await q(`insert into public.cm_blocks (user_id, other_id, kind) values ($1, $2, 'mute')`, [users.get('dan'), users.get('me')]);    // a mute by dan does not hide dan's message from me
    expect(spaceOf(await pulse('me'), 'blk')!.unread).toBe(1);
  });

  it('active: null under 3 other people, the number from 3, the person and Team and blocked people not counted, 5 minutes only', async () => {
    await q('delete from public.cm_blocks where true');
    await space('act'); await join('me', 'act', { seen: seenAgo(0.1) });
    await join('ann', 'act', { seen: seenAgo(1) }); await join('bob', 'act', { seen: seenAgo(2) });
    expect(spaceOf(await pulse('me'), 'act')!.active).toBeNull();
    await join('cat', 'act', { seen: seenAgo(6) });
    expect(spaceOf(await pulse('me'), 'act')!.active).toBeNull();
    await q(`update public.cm_members set last_seen_at = $1 where user_id = $2 and space_id = $3`, [seenAgo(4.5), users.get('cat'), spaces.get('act')!.id]);
    expect(spaceOf(await pulse('me'), 'act')!.active).toBe(3);
    // a read marker is a signal too
    await join('dan', 'act');
    await q(`insert into public.cm_reads (user_id, channel_id, last_read_seq, updated_at) values ($1, $2, 0, $3)`, [users.get('dan'), spaces.get('act')!.chat2, seenAgo(3)]);
    expect(spaceOf(await pulse('me'), 'act')!.active).toBe(4);
    // seen by both signals: counted once
    await q(`update public.cm_members set last_seen_at = $1 where user_id = $2 and space_id = $3`, [seenAgo(1), users.get('dan'), spaces.get('act')!.id]);
    expect(spaceOf(await pulse('me'), 'act')!.active).toBe(4);
    // a read marker of a person who is not a member of the space does not count
    await q(`insert into public.cm_reads (user_id, channel_id, last_read_seq, updated_at) values ($1, $2, 0, $3)`, [users.get('eve'), spaces.get('act')!.chat, seenAgo(1)]);
    expect(spaceOf(await pulse('me'), 'act')!.active).toBe(4);
    // blocked people, Team accounts
    await q(`insert into public.cm_blocks (user_id, other_id, kind) values ($1, $2, 'block')`, [users.get('me'), users.get('ann')]);
    expect(spaceOf(await pulse('me'), 'act')!.active).toBe(3);
    await q(`insert into public.cm_blocks (user_id, other_id, kind) values ($1, $2, 'block')`, [users.get('bob'), users.get('me')]);
    expect(spaceOf(await pulse('me'), 'act')!.active).toBeNull();
    await q('delete from public.cm_blocks where true');
    const t = await user('team2', { team: true }); await q(`insert into public.cm_members (space_id, user_id, status, last_seen_at) values ($1, $2, 'active', now())`, [spaces.get('act')!.id, t]);
    expect(spaceOf(await pulse('me'), 'act')!.active).toBe(4);
    await q('update public.cm_members set last_seen_at = $1 where user_id = $2', [seenAgo(60), t]);
  });

  describe('online (distinct people across all the spaces of the person)', () => {
    const onlineOf = async (who: string, site = 'kpop'): Promise<number | null> => (await pulse(who, site)).online;
    const seen = (name: string, slug: string, min = 1): Promise<unknown> => join(name, slug, { seen: seenAgo(min) });
    const names = ['ola', 'olb', 'olc', 'old', 'ole', 'olf'];
    beforeAll(async () => {
      await q('delete from public.cm_blocks where true');
      for (const u of ['olme', ...names]) await user(u);
      for (const sl of ['ol1', 'ol2', 'ol3', 'ol-left', 'ol-closed', 'ol-notmine']) await space(sl, 'kpop', sl === 'ol-closed' ? 'closed' : 'open');
      await space('ol-anime', 'anime');
      for (const sl of ['ol1', 'ol2', 'ol3', 'ol-closed', 'ol-anime']) await join('olme', sl);
      await join('olme', 'ol-left', { status: 'left' });
    });

    it('is a bare number or null at the top level, next to spaces and circle', async () => {
      const r = await pulse('olme');
      expect(Object.keys(r).sort()).toEqual(['circle', 'online', 'spaces']);
      expect(r.online).toBeNull();
      expect(await onlineOf('solo')).toBeNull();
    });

    it('is null under 3 distinct people and the number from 3', async () => {
      await seen('ola', 'ol1'); await seen('olb', 'ol2');
      expect(await onlineOf('olme')).toBeNull();
      await seen('olc', 'ol3');
      expect(await onlineOf('olme')).toBe(3);
    });

    it('counts one person active in 3 spaces once, and counts people whom no single space reaches 3 for', async () => {
      // each space has exactly 1 active person: every per-space number is null, the total is 3
      const r1 = await pulse('olme');
      for (const sl of ['ol1', 'ol2', 'ol3']) expect(spaceOf(r1, sl)!.active).toBeNull();
      expect(r1.online).toBe(3);
      // ola is now active in the three spaces: still 3 people
      await seen('ola', 'ol2'); await seen('ola', 'ol3');
      expect(await onlineOf('olme')).toBe(3);
      // a fourth person seen by a read marker of a room of ol1 and a last_seen in ol2: one person, counted once
      await seen('old', 'ol2', 2);
      await q(`insert into public.cm_reads (user_id, channel_id, last_read_seq, updated_at) values ($1, $2, 0, $3)`, [users.get('old'), spaces.get('ol1')!.chat, seenAgo(1)]);
      await join('old', 'ol1');
      expect(await onlineOf('olme')).toBe(4);
    });

    it('does not count 5 minutes ago or more, a space the person is not an active member of, a closed or other-site space, or a read marker of a non-member', async () => {
      await seen('ole', 'ol-notmine'); await seen('ole', 'ol-left'); await seen('ole', 'ol-closed'); await seen('ole', 'ol-anime');
      await q(`insert into public.cm_reads (user_id, channel_id, last_read_seq, updated_at) values ($1, $2, 0, $3)`, [users.get('ole'), spaces.get('ol2')!.chat, seenAgo(1)]);
      expect(await onlineOf('olme')).toBe(4);
      await seen('olf', 'ol1', 6);
      await q(`insert into public.cm_reads (user_id, channel_id, last_read_seq, updated_at) values ($1, $2, 0, $3)`, [users.get('olf'), spaces.get('ol2')!.chat2, seenAgo(9)]);
      expect(await onlineOf('olme')).toBe(4);
      // the other site shows up only for 'hub': ole is a member of the anime room, olme too
      expect(await onlineOf('olme', 'hub')).toBe(5);
      // anime site asked: only the anime space counts (ole alone), under 3
      expect(await onlineOf('olme', 'anime')).toBeNull();
    });

    it('leaves out the person, Team accounts, and blocked or muted people in both directions', async () => {
      await q(`insert into public.cm_members (space_id, user_id, status, last_seen_at) values ($1, $2, 'active', now()) on conflict (space_id, user_id) do update set last_seen_at = now()`, [spaces.get('ol1')!.id, users.get('olme')]);
      expect(await onlineOf('olme')).toBe(4);   // the person herself is not counted
      const t = await user('olteam', { team: true });
      await q(`insert into public.cm_members (space_id, user_id, status, last_seen_at) values ($1, $2, 'active', now())`, [spaces.get('ol2')!.id, t]);
      expect(await onlineOf('olme')).toBe(4);
      await q(`insert into public.cm_blocks (user_id, other_id, kind) values ($1, $2, 'block')`, [users.get('olme'), users.get('olc')]);   // I blocked olc
      expect(await onlineOf('olme')).toBe(3);
      await q(`insert into public.cm_blocks (user_id, other_id, kind) values ($1, $2, 'mute')`, [users.get('olme'), users.get('old')]);    // I muted old
      expect(await onlineOf('olme')).toBeNull();                                                                                        // ola and olb remain: 2
      await q('delete from public.cm_blocks where true');
      await q(`insert into public.cm_blocks (user_id, other_id, kind) values ($1, $2, 'block')`, [users.get('ola'), users.get('olme')]);   // ola blocked me
      expect(await onlineOf('olme')).toBe(3);
      await q(`insert into public.cm_blocks (user_id, other_id, kind) values ($1, $2, 'mute')`, [users.get('olb'), users.get('olme')]);    // a mute by olb does not hide olb from me
      expect(await onlineOf('olme')).toBe(3);
      await q('delete from public.cm_blocks where true');
      expect(await onlineOf('olme')).toBe(4);
      await q('update public.cm_members set last_seen_at = $1 where user_id = $2', [seenAgo(60), t]);   // keep the Team account out of the circle tests below
    });
  });

  it('active is a bare number: no id or name in the spaces part', async () => {
    const r = await pulse('me');
    for (const s of r.spaces) expect(Object.keys(s).sort()).toEqual(['active', 'mention', 'space_id', 'unread']);
  });

  describe('circle', () => {
    it('has accepted friends and Team accounts active in the last 5 minutes, with id, name, avatar and team only', async () => {
      await q('delete from public.cm_blocks where true');
      await space('cir'); await join('me', 'cir');
      const fr = await user('frienda', { avatar: 'https://img.example/a.png', display: 'Friend A' }); const fb = await user('friendb', { display: null });
      const fidle = await user('friendidle'); const stranger = await user('stranger', { avatar: 'https://img.example/s.png' }); const half = await user('halffriend');
      const team = await user('teamgal', { team: true, avatar: 'https://img.example/t.png', display: 'Team Gal' }); const teamIdle = await user('teamidle', { team: true });
      await q(`insert into public.cards_friends (user_id, friend_id) values ($1,$2),($2,$1),($1,$3),($3,$1),($1,$4),($4,$1)`, [users.get('me'), fr, fb, fidle]);
      await q(`insert into public.cards_friends (user_id, friend_id) values ($1,$2)`, [half, users.get('me')]);
      for (const [u, slug, ago] of [[fr, 'cir', 1], [fb, 'cir', 2], [fidle, 'cir', 20], [stranger, 'cir', 0.5], [half, 'cir', 1], [team, 'cir', 3], [teamIdle, 'cir', 30]] as const) {
        await q(`insert into public.cm_members (space_id, user_id, status, last_seen_at) values ($1, $2, 'active', $3)`, [spaces.get(slug)!.id, u, seenAgo(ago)]);
      }
      const r = await pulse('me');
      expect(r.circle.map((p) => p.name)).toEqual(['Friend A', 'friendb', 'Team Gal']);
      expect(r.circle.map((p) => p.team)).toEqual([false, false, true]);
      expect(r.circle[0]).toEqual({ user_id: fr, name: 'Friend A', avatar_url: 'https://img.example/a.png', team: false });
      expect(r.circle[1]!.avatar_url).toBeNull();
      for (const p of r.circle) expect(Object.keys(p).sort()).toEqual(['avatar_url', 'name', 'team', 'user_id']);
      expect(JSON.stringify(r)).not.toContain(stranger);
      expect(JSON.stringify(r)).not.toContain('stranger');
      expect(JSON.stringify(r)).not.toContain(half);
    });

    it('a friend seen through a read marker or a moderator duty touch counts; a site other than the one asked does not', async () => {
      const f = await user('friendread'); const g = await user('friendduty'); const h = await user('friendanime');
      await q(`insert into public.cards_friends (user_id, friend_id) values ($1,$2),($2,$1),($1,$3),($3,$1),($1,$4),($4,$1)`, [users.get('me'), f, g, h]);
      await q(`insert into public.cm_reads (user_id, channel_id, last_read_seq, updated_at) values ($1, $2, 0, $3)`, [f, spaces.get('cir')!.chat, seenAgo(1)]);
      await q(`insert into public.cm_mod_presence (user_id, last_seen_at) values ($1, $2)`, [g, seenAgo(2)]);
      await space('anime-room', 'anime'); await q(`insert into public.cm_members (space_id, user_id, status, last_seen_at) values ($1, $2, 'active', now())`, [spaces.get('anime-room')!.id, h]);
      const names = (await pulse('me')).circle.map((p) => p.name);
      expect(names).toContain('friendread'); expect(names).toContain('friendduty'); expect(names).not.toContain('friendanime');
      expect((await pulse('me', 'hub')).circle.map((p) => p.name)).toContain('friendanime');
    });

    it('leaves out blocked people (both ways) and banned accounts, and holds 12 at most, most recent first', async () => {
      const b1 = await user('blockedfriend'); const b2 = await user('blocksme'); const b3 = await user('bannedfriend', { banned: true });
      await q(`insert into public.cards_friends (user_id, friend_id) values ($1,$2),($2,$1),($1,$3),($3,$1),($1,$4),($4,$1)`, [users.get('me'), b1, b2, b3]);
      for (const u of [b1, b2, b3]) await q(`insert into public.cm_members (space_id, user_id, status, last_seen_at) values ($1, $2, 'active', now())`, [spaces.get('cir')!.id, u]);
      await q(`insert into public.cm_blocks (user_id, other_id, kind) values ($1,$2,'block'),($3,$1,'block')`, [users.get('me'), b1, b2]);
      const names = (await pulse('me')).circle.map((p) => p.name);
      for (const x of ['blockedfriend', 'blocksme', 'bannedfriend']) expect(names).not.toContain(x);
      for (let i = 0; i < 15; i++) {
        const f = await user('many' + i);
        await q(`insert into public.cards_friends (user_id, friend_id) values ($1,$2),($2,$1)`, [users.get('me'), f]);
        await q(`insert into public.cm_members (space_id, user_id, status, last_seen_at) values ($1, $2, 'active', $3)`, [spaces.get('cir')!.id, f, seenAgo(0.1 + i * 0.2)]);
      }
      const r = await pulse('me');
      expect(r.circle).toHaveLength(12);
      expect(r.circle[0]!.name).toBe('many0');
    });

    it('a person with no friends sees only the active Team accounts, and a friend is never shown to a non-friend', async () => {
      const r = await pulse('solo');
      expect(r.circle.every((p) => p.team)).toBe(true);
      expect(r.circle.map((p) => p.name)).toContain('Team Gal');
      expect(JSON.stringify(r)).not.toContain('Friend A');
    });
  });

  it('the unread read goes through cm_messages_channel_seq_idx and stays cheap on a big room (EXPLAIN)', async () => {
    const d = await freshDb(['C01-core.sql', 'C02-chat.sql', 'C03-posts.sql', 'C04-safety.sql']);
    await d.exec(STAND_IN); await run(d, FILE);
    const a = id(); const b = id();
    for (const [u, nm] of [[a, 'reader'], [b, 'writer']] as const) { await d.query('insert into auth.users (id) values ($1)', [u]); await d.query('insert into public.profiles (id, username) values ($1, $2)', [u, nm]); }
    await d.exec(`insert into public.cm_spaces (site_id, kind, slug, name, status) values ('kpop','lounge','plan','plan','open')`);
    await d.exec(`insert into public.cm_channels (space_id, kind, slug, name) select id, 'chat', 'general', 'General' from public.cm_spaces where slug = 'plan'`);
    await d.query(`insert into public.cm_members (space_id, user_id, status, joined_at) select s.id, $1, 'active', now() - interval '60 days' from public.cm_spaces s`, [a]);
    await d.query(`insert into public.cm_messages (channel_id, space_id, site_id, seq, author_id, kind, body, status, created_at)
                   select c.id, c.space_id, 'kpop', g, $1, 'text', 'x', 'visible', now() - (200000 - g) * interval '1 second' from public.cm_channels c, generate_series(1, 20000) g`, [b]);
    await d.query(`insert into public.cm_reads (user_id, channel_id, last_read_seq) select $1, id, 19950 from public.cm_channels`, [a]);
    await d.query(`insert into auth.users (id) select ('30000000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid from generate_series(1, 20000) g`);
    await d.query(`insert into public.profiles (id, username) select ('30000000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid, 'u' || g from generate_series(1, 20000) g`);
    await d.query(`insert into public.cm_members (space_id, user_id, status, last_seen_at, joined_at)
                   select s.id, ('30000000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid, 'active', now() - g * interval '1 minute', now() - interval '60 days' from public.cm_spaces s, generate_series(1, 20000) g`);
    await d.query(`insert into public.cm_reads (user_id, channel_id, last_read_seq, updated_at)
                   select ('30000000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid, c.id, 0, now() - g * interval '1 minute' from public.cm_channels c, generate_series(1, 20000) g`);
    await d.exec('analyze');
    const src = (await d.query<{ s: string }>(`select prosrc as s from pg_proc where proname = 'cm_spaces_pulse'`)).rows[0]!.s;
    const sel = src.slice(src.indexOf('-- pulse-spaces-begin') + 21, src.indexOf('-- pulse-spaces-end')).replace(/into v_spaces/, '')
      .replace(/\bp_user\b/g, `'${a}'::uuid`).replace(/\bp_site\b/g, `'kpop'::text`).replace(/\bv_since\b/g, `(now() - interval '5 minutes')`);
    const plan = (await d.query<Record<string, string>>(`explain (analyze, costs off, timing off, summary off, buffers off) ${sel}`)).rows.map((r) => r['QUERY PLAN']!).join('\n');
    const csel = src.slice(src.indexOf('-- pulse-circle-begin') + 21, src.indexOf('-- pulse-circle-end')).replace(/into v_circle/, '')
      .replace(/\bp_user\b/g, `'${a}'::uuid`).replace(/\bp_site\b/g, `'kpop'::text`).replace(/\bv_since\b/g, `(now() - interval '5 minutes')`);
    const cplan = (await d.query<Record<string, string>>(`explain (analyze, costs off, timing off, summary off, buffers off) ${csel}`)).rows.map((r) => r['QUERY PLAN']!).join('\n');
    if (process.env.CM_SP01_PLAN_OUT) writeFileSync(process.env.CM_SP01_PLAN_OUT, 'SPACES\n' + plan + '\n\nCIRCLE\n' + cplan + '\n');
    const osel = src.slice(src.indexOf('-- pulse-online-begin') + 21, src.indexOf('-- pulse-online-end')).replace(/into v_online/, '')
      .replace(/\bp_user\b/g, `'${a}'::uuid`).replace(/\bp_site\b/g, `'kpop'::text`).replace(/\bv_since\b/g, `(now() - interval '5 minutes')`);
    const oplan = (await d.query<Record<string, string>>(`explain (analyze, costs off, timing off, summary off, buffers off) ${osel}`)).rows.map((r) => r['QUERY PLAN']!).join('\n');
    if (process.env.CM_SP01_ONLINE_PLAN_OUT) writeFileSync(process.env.CM_SP01_ONLINE_PLAN_OUT, 'ONLINE (20000 active-flagged members and 20000 read markers in 1 space, 5 minute window)\n' + oplan + '\n');
    expect(oplan).toMatch(/cm_members_seen_idx/);
    expect(oplan).toMatch(/cm_reads_channel_updated_idx/);
    expect(oplan).not.toMatch(/Seq Scan on (public\.)?(cm_members|cm_reads|cm_messages)/);
    expect(plan).toMatch(/cm_messages_channel_seq_idx|cm_messages_channel_seq_uq/);
    expect(plan).not.toMatch(/Seq Scan on (public\.)?cm_messages/);
    expect(plan).toMatch(/cm_members_seen_idx|cm_reads_channel_updated_idx|cm_members_space_user_key|cm_members_user_status_idx/);
    const res = (await d.query<{ r: PulseResult }>('select public.cm_spaces_pulse($1, $2) r', [a, 'kpop'])).rows[0]!.r;
    expect(res.spaces[0]!.unread).toBe(50);
    expect(res.online).toBe(4);   // members seen 1..4 minutes ago and read markers 1..4 minutes ago are the same 4 people, counted once
  });
});
