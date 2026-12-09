// CARDS-UPGRADE-1 lane A: the races of 131 to 138 on a REAL Postgres (PGlite has one connection and cannot show a race): a throwaway cluster on 127.0.0.1
// (apps/quiz/scripts/o1/contract/pg.ts), the 127 state built with psql from the same files, then 131 to 138, then psql sessions fired at once.
// Contract section 4: invariant 1 (no negative or overspent balance), 5 (one Full Art guarantee per 100 packs), 8 (the caps of the invites), 9 (one key, one effect),
// and the once-a-local-day rules. Skipped, loudly, when no Postgres binary is found. Nothing here touches a real database.
import { spawn } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { OUTPUTS, readCards } from '../../../scripts/cards/bundle-sql.mjs';
import { PG_BIN, psqlCommand, psqlFile, startCluster, workDir } from '../../../scripts/o1/contract/pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

vi.setConfig({ testTimeout: 240_000, hookTimeout: 240_000 });

import { prodStateSql } from '../cards/bundle-fixture';
import { at } from '../cards/harvest-fixture';
import { build, rd } from '../cards/parts-fixture';
import { CARDS_SQL } from '../cards/sql-harness';

import { L41, UP_FILES } from './upgrade-fixture';

import type { Cluster } from '../../../scripts/o1/contract/pg';

const HAVE_PG = existsSync(join(PG_BIN, 'postgres'));
if (!HAVE_PG) console.warn('UPGRADE CONCURRENCY TEST SKIPPED: no Postgres binary at ' + PG_BIN);

const T0 = '2026-12-10T10:00:00Z';
const uuid = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const RAR = ['C', 'U', 'R', 'SR', 'UR', 'L'] as const;
const EDITION: Record<string, string> = { C: 'std', U: 'stage', R: 'holo', SR: 'era', UR: 'gold', L: 'full' };
let keyN = 0;
const key = (p: string): string => `${p}-${String(++keyN).padStart(8, '0')}`;

/** The catalog of the proofs as SQL: 3 groups of 4 idols, a card of each rarity per entity (card_no from 5001). */
function worldSql(): { sql: string; card: (e: string, r: string) => number } {
  const map = new Map<string, number>();
  let no = 5000;
  const lines: string[] = [`update public.cards_catalog set in_packs = false;`];
  const add = (id: string, kind: string, name: string, group: string | null): void => {
    lines.push(`insert into public.cards_entities (id, kind, name, group_id, sort_key) values ('${id}', '${kind}', '${name}', ${group ? `'${group}'` : 'null'}, '${name.toLowerCase()}');`);
    for (const r of RAR) {
      no += 1;
      map.set(`${id}|${r}`, no);
      lines.push(`insert into public.cards_catalog (card_no, num, entity_id, rarity, edition, photo_id, in_packs, part) values (${no}, 'BV1-${String(no).padStart(4, '0')}', '${id}', '${r}', '${EDITION[r]}', (select min(id) from public.cards_photos), true, 0);`);
    }
  };
  for (let g = 1; g <= 3; g++) {
    add(`group:wg${g}`, 'group', `WG${g}`, null);
    for (let k = 1; k <= 4; k++) add(`idol:wg${g}i${k}`, 'idol', `Wg${g} Idol${k}`, `group:wg${g}`);
  }
  return { sql: lines.join('\n'), card: (e, r) => map.get(`${e}|${r}`)! };
}
const W = worldSql();
const plainDraw = (i = 0): { c: number[]; g: number; u: number } => {
  const ents = [1, 2, 3].flatMap((g) => [`group:wg${g}`, ...[1, 2, 3, 4].map((k) => `idol:wg${g}i${k}`)]);
  const pick = (k: number, r: string): number => W.card(ents[(i * 5 + k) % ents.length]!, r);
  return { c: [pick(0, 'C'), pick(1, 'C'), pick(2, 'C'), pick(3, 'C'), pick(4, 'U')], g: pick(5, 'R'), u: pick(6, 'UR') };
};
const draws = (n: number, from = 0): string => JSON.stringify(Array.from({ length: n }, (_, i) => plainDraw(from + i)));

function psqlAsync(port: number, sql: string): Promise<{ code: number; out: string }> {
  return new Promise((resolve) => {
    const p = spawn(join(PG_BIN, 'psql'), ['-X', '-q', '-A', '-t', '-h', '127.0.0.1', '-p', String(port), '-U', 'postgres', '-d', 'cards', '-c', sql], { env: { ...process.env, LC_ALL: 'en_US.UTF-8' } });
    let out = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (out += d));
    p.on('close', (code) => resolve({ code: code ?? 1, out: out.trim() }));
  });
}

describe.skipIf(!HAVE_PG)('131 to 138 under concurrency (throwaway Postgres)', () => {
  let cluster: Cluster;
  const q = (sql: string): string => psqlCommand(cluster.conn('cards'), sql, 'query').trim();
  const call = (sql: string): Promise<{ code: number; out: string }> => psqlAsync(cluster.port, sql);
  const user = (n: number, nick = true): string => {
    const u = uuid(n);
    q(`insert into auth.users (id) values ('${u}') on conflict do nothing; ${nick ? `insert into public.profiles (id, username) values ('${u}', 'player${n}') on conflict do nothing;` : ''}`);
    return u;
  };
  const wallet = (u: string, stock: number, packs = 0, shards = 0): void => {
    q(`insert into public.cards_wallets (user_id, stock, anchor, paris_day, shards, packs_opened, created_at, seen_at)
       values ('${u}', ${stock}, '${T0}', ('${T0}'::timestamptz at time zone 'Europe/Paris')::date, ${shards}, ${packs}, '${T0}', '${T0}')
       on conflict (user_id) do update set stock = ${stock}, packs_opened = ${packs}, shards = ${shards}`);
  };
  const open = (u: string, k: string, n = 1, o: { source?: string; theme?: string | null; focus?: string | null; now?: string; d?: string } = {}): Promise<{ code: number; out: string }> =>
    call(`select public.cards_open('${u}', '${k}', '${o.source ?? 'stock'}', ${o.theme === undefined ? "'all'" : o.theme === null ? 'null' : `'${o.theme}'`}, ${o.focus ? `'${o.focus}'` : 'null'}, '${o.d ?? draws(n)}'::jsonb, '${o.now ?? T0}', 10, 3, 40, false, false)`);

  beforeAll(async () => {
    cluster = await startCluster();
    cluster.createDb('cards');
    const work = workDir();
    const conn = cluster.conn('cards');
    let i = 0;
    const apply = (sql: string, label: string): void => {
      const f = join(work, `${String(++i).padStart(2, '0')}-${label}.sql`);
      writeFileSync(f, sql.replace('create role anon nologin;', "do $r$ begin if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if; end $r$;"));
      psqlFile(conn, f, label);
    };
    prodStateSql().forEach((s, k) => apply(at(s, '12:00'), `state${k}`));
    apply(at(readCards(OUTPUTS.bundle), '12:00'), 'bundle');
    for (const f of ['116-photos-harvest.sql', '117-catalog-safeupdate.sql']) apply(at(rd(f), '12:00'), f);
    apply(at(build([]).sql, '12:00'), '118');
    for (const f of ['120-cap-7.sql', '121-ad-packs.sql', '125-cap-5.sql', '126-dup-bias.sql', '128-admin-stats.sql']) apply(at(rd(f), '12:00'), f);
    apply(at(readCardsFile(L41), '12:00'), 'L41');
    apply(at(rd('127-trade-provenance.sql'), '12:00'), '127');
    apply("alter table auth.users add column if not exists created_at timestamptz not null default '2026-12-10T10:00:00Z';", 'auth-created-at');
    for (const f of UP_FILES) apply(at(rd(`${f}.sql`), '12:00'), f);
    apply(W.sql, 'world');
  }, 600_000);
  afterAll(() => cluster?.stop());

  it('20 openings in parallel around the 100th pack: pack numbers 100 to 119 once each, exactly one Full Art guarantee, on pack 100', async () => {
    const u = user(1);
    wallet(u, 20, 99);
    q(`insert into public.cards_packs (user_id, source, cards, opened_at, seq, theme)
       select '${u}', 'stock', array[${plainDraw(0).c.join(',')}], '2026-11-01T10:00:00Z'::timestamptz + s * interval '1 second', s, 'all' from generate_series(1, 99) s`);
    const rs = await Promise.all(Array.from({ length: 20 }, () => open(u, key('o'))));
    expect(rs.map((r) => r.code)).toEqual(Array(20).fill(0));
    expect(q(`select string_agg(seq::text, ',' order by seq) from public.cards_packs where user_id = '${u}' and seq > 99`)).toBe(Array.from({ length: 20 }, (_, k) => 100 + k).join(','));
    expect(q(`select string_agg(p.seq::text, ',') from public.cards_packs p join public.cards_catalog c on c.card_no = p.cards[5] where p.user_id = '${u}' and p.seq > 99 and c.rarity = 'L'`)).toBe('100');
    expect(q(`select stock || '|' || packs_opened from public.cards_wallets where user_id = '${u}'`)).toBe('0|119');
    expect(q(`select public.cards_fa_count('${u}')`)).toBe('19');
  });

  it('an opening of 5 and openings of 1 at once on a stack of 5: the stack never goes below 0, the packs are the ones paid for', async () => {
    const u = user(2);
    wallet(u, 5);
    const rs = await Promise.all([open(u, key('o'), 5), open(u, key('o'), 1), open(u, key('o'), 1), open(u, key('o'), 2)]);
    const ok = rs.filter((r) => r.code === 0);
    const taken = ok.reduce((s, r) => s + (JSON.parse(r.out) as { packs: unknown[] }).packs.length, 0);
    expect(taken).toBeLessThanOrEqual(5);
    expect(rs.filter((r) => r.code !== 0).every((r) => /cards: (stack_short|empty)/.test(r.out))).toBe(true);
    expect(q(`select stock from public.cards_wallets where user_id = '${u}'`)).toBe(String(5 - taken));
    expect(q(`select count(*) from public.cards_packs where user_id = '${u}'`)).toBe(String(taken));
    expect(q(`select string_agg(seq::text, ',' order by seq) from public.cards_packs where user_id = '${u}'`)).toBe(Array.from({ length: taken }, (_, k) => k + 1).join(','));
  });

  it('the group pack, once a local day: 10 at once give one pack; the stack is not touched', async () => {
    const u = user(3);
    wallet(u, 0);
    q(`select public.cards_my_group_set('${u}', 'group:wg1', '${T0}')`);
    const d = JSON.stringify([{ c: [W.card('idol:wg2i1', 'C'), W.card('group:wg1', 'C'), W.card('idol:wg3i1', 'C'), W.card('idol:wg1i1', 'C'), W.card('idol:wg3i2', 'U')], g: W.card('idol:wg2i2', 'R'), u: W.card('idol:wg2i2', 'UR') }]);
    const rs = await Promise.all(Array.from({ length: 10 }, () => open(u, key('f'), 1, { source: 'focus', theme: null, focus: 'group:wg1', d })));
    expect(rs.filter((r) => r.code === 0)).toHaveLength(1);
    expect(rs.filter((r) => r.code !== 0).every((r) => /cards: focus_used/.test(r.out))).toBe(true);
    expect(q(`select count(*) from public.cards_packs where user_id = '${u}' and theme = 'focus'`)).toBe('1');
    expect(q(`select stock || '|' || packs_opened from public.cards_wallets where user_id = '${u}'`)).toBe('0|1');
  });

  it('the welcome gift, once a local day: 8 at once with different keys give one gift', async () => {
    const u = user(4);
    wallet(u, 0);
    const before = Number(q(`select stock from public.cards_wallets where user_id = '${u}'`));
    const rs = await Promise.all(Array.from({ length: 8 }, () => call(`select public.cards_welcome_claim('${u}', '${key('w')}', '${T0}')`)));
    expect(rs.filter((r) => r.code === 0)).toHaveLength(1);
    expect(rs.filter((r) => r.code !== 0).every((r) => /cards: welcome_today/.test(r.out))).toBe(true);
    expect(q(`select count(*) from public.cards_welcome where user_id = '${u}'`)).toBe('1');
    expect(Number(q(`select stock from public.cards_wallets where user_id = '${u}'`))).toBeGreaterThan(before);
  });

  it('the one-time conversion: 6 at once give one conversion and one credit of shards', async () => {
    const u = user(5);
    wallet(u, 0, 0, 10);
    q(`insert into public.cards_owned (user_id, card_no, copies, first_at, last_at, first_pack_no, first_source, seen) values ('${u}', ${W.card('idol:wg1i3', 'C')}, 4, '${T0}', '${T0}', 1, 'pack', true)`);
    const rs = await Promise.all(Array.from({ length: 6 }, () => call(`select public.cards_convert('${u}', '${key('c')}', array[${W.card('idol:wg1i3', 'C')}], '${T0}')`)));
    expect(rs.filter((r) => r.code === 0)).toHaveLength(1);
    expect(rs.filter((r) => r.code !== 0).every((r) => /cards: nothing_to_convert/.test(r.out))).toBe(true);
    expect(q(`select count(*) from public.cards_convert_log where user_id = '${u}'`)).toBe('1');
    expect(q(`select copies from public.cards_owned where user_id = '${u}'`)).toBe('1');
    expect(q(`select shards from public.cards_wallets where user_id = '${u}'`)).toBe('13'); // 10 + 3 copies of a Standard card at 1 shard
  });

  describe('the invites (invariant 8)', () => {
    it('20 new players accept one link at once: 20 friendships, 20 uses, 10 rewards at most, no deadlock', async () => {
      const inviter = user(100);
      q(`select public.cards_invite_set('${inviter}', 'new', 'RACE0001', '${T0}')`);
      const guests = Array.from({ length: 20 }, (_, i) => user(200 + i));
      const rs = await Promise.all(guests.map((g) => call(`select public.cards_invite_accept('${g}', '${key('iv')}', 'RACE0001', '${T0}')`)));
      expect(rs.map((r) => r.code)).toEqual(Array(20).fill(0));
      expect(rs.some((r) => /deadlock/.test(r.out))).toBe(false);
      const rewards = rs.map((r) => (JSON.parse(r.out) as { reward: string }).reward);
      expect(rewards.filter((x) => x === 'pending')).toHaveLength(10);
      expect(rewards.filter((x) => x === 'none')).toHaveLength(10);
      expect(q(`select uses from public.cards_invites where code = 'RACE0001'`)).toBe('20');
      expect(q(`select count(*) from public.cards_friends where user_id = '${inviter}'`)).toBe('20');
      expect(q(`select count(*) from public.cards_invite_uses where inviter = '${inviter}' and reward = 'pending'`)).toBe('10');
    });

    it('the link is full at 50 uses: 60 at once, 50 accepted and 10 refused invite_full', async () => {
      const inviter = user(101);
      q(`select public.cards_invite_set('${inviter}', 'new', 'RACE0002', '${T0}')`);
      const guests = Array.from({ length: 60 }, (_, i) => user(300 + i));
      const rs: Array<{ code: number; out: string }> = [];
      for (let k = 0; k < guests.length; k += 20) rs.push(...(await Promise.all(guests.slice(k, k + 20).map((g) => call(`select public.cards_invite_accept('${g}', '${key('iv')}', 'RACE0002', '${T0}')`)))));
      expect(rs.filter((r) => r.code === 0)).toHaveLength(50);
      expect(rs.filter((r) => r.code !== 0).every((r) => /cards: invite_full/.test(r.out))).toBe(true);
      expect(q(`select uses from public.cards_invites where code = 'RACE0002'`)).toBe('50');
      expect(q(`select count(*) from public.cards_invite_uses where inviter = '${inviter}' and reward <> 'none'`)).toBe('10');
    });

    it('two players accept each other\'s link at once, 10 pairs: no deadlock, one friendship each way', async () => {
      const pairs = Array.from({ length: 10 }, (_, i) => [user(400 + i * 2), user(401 + i * 2), `PAXX${String(i).padStart(4, '0')}`, `PBXX${String(i).padStart(4, '0')}`] as const);
      for (const [a, b, ca, cb] of pairs) q(`select public.cards_invite_set('${a}', 'new', '${ca}', '${T0}'); select public.cards_invite_set('${b}', 'new', '${cb}', '${T0}')`);
      const rs = await Promise.all(pairs.flatMap(([a, b, ca, cb]) => [
        call(`select public.cards_invite_accept('${a}', '${key('iv')}', '${cb}', '${T0}')`),
        call(`select public.cards_invite_accept('${b}', '${key('iv')}', '${ca}', '${T0}')`),
      ]));
      expect(rs.some((r) => /deadlock/.test(r.out))).toBe(false);
      expect(rs.every((r) => r.code === 0)).toBe(true);
      for (const [a, b] of pairs) expect(q(`select count(*) from public.cards_friends where (user_id = '${a}' and friend_id = '${b}') or (user_id = '${b}' and friend_id = '${a}')`)).toBe('2');
    });
  });

  describe('one key, one effect (invariant 9)', () => {
    it('8 openings of 3 packs with one key: one set of packs, the same answer to all', async () => {
      const u = user(6);
      wallet(u, 10);
      const k = key('o');
      const rs = await Promise.all(Array.from({ length: 8 }, () => open(u, k, 3)));
      expect(rs.map((r) => r.code)).toEqual(Array(8).fill(0));
      expect(new Set(rs.map((r) => (JSON.parse(r.out) as { packs: Array<{ id: string }> }).packs[0]!.id)).size).toBe(1);
      expect(rs.filter((r) => (JSON.parse(r.out) as { replayed: boolean }).replayed)).toHaveLength(7);
      expect(q(`select stock || '|' || packs_opened from public.cards_wallets where user_id = '${u}'`)).toBe('7|3');
      expect(q(`select count(*) from public.cards_packs where user_id = '${u}'`)).toBe('3');
    });

    it('8 welcome claims, 8 invite acceptances and 8 wait starts with one key each: one effect each', async () => {
      const u = user(7);
      wallet(u, 0);
      const kw = key('w');
      const rw = await Promise.all(Array.from({ length: 8 }, () => call(`select public.cards_welcome_claim('${u}', '${kw}', '${T0}')`)));
      expect(rw.map((r) => r.code)).toEqual(Array(8).fill(0));
      expect(q(`select count(*) from public.cards_welcome where user_id = '${u}'`)).toBe('1');

      const inviter = user(102);
      q(`select public.cards_invite_set('${inviter}', 'new', 'RACE0003', '${T0}')`);
      const g = user(8);
      const ki = key('iv');
      const ri = await Promise.all(Array.from({ length: 8 }, () => call(`select public.cards_invite_accept('${g}', '${ki}', 'RACE0003', '${T0}')`)));
      expect(ri.map((r) => r.code)).toEqual(Array(8).fill(0));
      expect(q(`select uses from public.cards_invites where code = 'RACE0003'`)).toBe('1');
      expect(q(`select count(*) from public.cards_invite_uses where invited = '${g}'`)).toBe('1');

      const p = user(9);
      wallet(p, 0);
      q(`insert into public.cards_owned (user_id, card_no, copies, first_at, last_at, first_pack_no, first_source, seen) values ('${p}', ${W.card('idol:wg1i1', 'C')}, 1, '${T0}', '${T0}', 1, 'pack', true), ('${p}', ${W.card('idol:wg1i2', 'C')}, 1, '${T0}', '${T0}', 1, 'pack', true)`);
      const kt = key('wt');
      const rt = await Promise.all(Array.from({ length: 8 }, () => call(`select public.cards_wait_start('${p}', '${kt}', '${T0}')`)));
      expect(rt.map((r) => r.code)).toEqual(Array(8).fill(0));
      expect(q(`select count(*) from public.cards_wait_rounds where user_id = '${p}'`)).toBe('1');
    });

    it('a wait answer given 6 times at once is counted once (review R2-6: the retries get the same result back, the shards are credited once)', async () => {
      const p = uuid(9);
      const round = q(`select id from public.cards_wait_rounds where user_id = '${p}' limit 1`);
      const rs = await Promise.all(Array.from({ length: 6 }, () => call(`select public.cards_wait_answer('${p}', '${round}', 'idol:wg1i1', '${T0}')`)));
      expect(rs.map((r) => r.code)).toEqual(Array(6).fill(0));
      expect(rs.filter((r) => !/"replayed": true/.test(r.out))).toHaveLength(1);
      const won = q(`select won::int from public.cards_wait_rounds where id = '${round}'`);
      expect(q(`select count(*) from public.cards_audit where user_id = '${p}' and kind = 'claim' and detail ->> 'target' = 'wait:${round}'`)).toBe(won);
      expect(q(`select shards from public.cards_wallets where user_id = '${p}'`)).toBe(String(Number(won) * 5));
      const other = q(`select id from public.cards_entities where kind = 'idol' and id <> 'idol:wg1i1' limit 1`);
      const diff = await call(`select public.cards_wait_answer('${p}', '${round}', '${other}', '${T0}')`);
      expect(diff.code !== 0 && /cards: wait_done/.test(diff.out)).toBe(true);
    });
  });

  it('no wallet or card row is out of its bounds after all of the above (invariants 1 and 2)', () => {
    expect(q(`select count(*) from public.cards_wallets where shards < 0 or shards_kept < 0 or shards_kept > shards or stock < 0 or stock > 500`)).toBe('0');
    expect(q(`select count(*) from public.cards_owned where copies < 1 or bound < 0 or bound > copies`)).toBe('0');
  });
});

import { readFileSync } from 'node:fs';
function readCardsFile(p: string): string { return readFileSync(p, 'utf8'); }
void CARDS_SQL;
