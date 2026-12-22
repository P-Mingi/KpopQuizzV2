// UX-1 T1: proof of docs/pending-migrations/UX-1-T1-aliases.sql on PGlite (never a database write): the table, its rows, its key
// (the same as group-match.ts aliasKey), its access rules, a second run, the time guard, and the metric of the item: on a fixed
// list of 40 searches (nicknames, Hangul, typos, punctuation), how many name the right group before and after.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import fixture from './__fixtures__/groups-2026-12-14.json';
import { aliasKey, findGroups, similarity } from './group-match';

import type { AliasKind, GroupAlias, MatchableGroup } from './group-match';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../..');
const SQL = readFileSync(path.join(REPO, 'docs/pending-migrations/UX-1-T1-aliases.sql'), 'utf8');
const GROUPS = (fixture as { groups: MatchableGroup[] }).groups;

let db: PGlite;
let notices: string[];
const run = async (sql: string): Promise<void> => { notices = []; await db.exec(sql, { onNotice: (n) => notices.push(n.message ?? '') }); };
const q = async <T = Record<string, unknown>>(sql: string): Promise<T[]> => (await db.query<T>(sql)).rows;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-14T12:00:00Z'));
  db = new PGlite({ extensions: { pg_trgm } });
  await db.exec(`
    create role anon nologin; create role authenticated nologin;
    create table public.groups (id serial primary key, name text unique not null, slug text unique not null);
    insert into public.groups (name, slug) values ${GROUPS.map((g) => `('${g.name.replace(/'/g, "''")}', '${g.slug}')`).join(', ')};
  `);
});
afterEach(async () => {
  await db.close();
  vi.useRealTimers();
});

describe('UX-1-T1-aliases.sql', () => {
  it('is one DO block with its Verify lines and no temp table', () => {
    expect(SQL.match(/^do \$ux1t1\$/gm)).toHaveLength(1);
    expect(SQL.slice(SQL.indexOf("do $ux1t1$"))).not.toMatch(/temp(orary)? table/i);
    expect(SQL.match(/^-- Verify:/gm)!.length).toBeGreaterThanOrEqual(6);
  });

  it('creates the table and its 47 rows, one source each, a key equal to aliasKey, and the Verify answers', async () => {
    await run(SQL);
    expect(notices.some((n) => n.includes('rows added: 47 (skipped: 0'))).toBe(true);
    const rows = await q<{ alias: string; alias_key: string; kind: string; source_url: string; slug: string }>(
      'select a.alias, a.alias_key, a.kind, a.source_url, g.slug from public.group_aliases a join public.groups g on g.id = a.group_id');
    expect(rows).toHaveLength(47);
    for (const r of rows) {
      expect(r.alias_key, r.alias).toBe(aliasKey(r.alias));
      expect(r.source_url).toMatch(/^https:\/\/(www\.wikidata\.org\/wiki\/Q\d+|en\.wikipedia\.org\/wiki\/.+)$/);
      expect(r.source_url).not.toMatch(/fandom\.com|kprofiles|namu\.wiki/);
    }
    const kinds = await q<{ kind: string; n: number }>('select kind, count(*)::int as n from public.group_aliases group by kind order by kind');
    expect(kinds).toEqual([{ kind: 'abbr', n: 6 }, { kind: 'fandom', n: 4 }, { kind: 'hangul', n: 33 }, { kind: 'romanization', n: 4 }]);
    const verify = await q<{ alias_key: string; slug: string }>(`select a.alias_key, g.slug from public.group_aliases a join public.groups g on g.id = a.group_id
      where a.alias_key in ('bangtan', '방탄소년단', 'svt', 'snsd', 'skz', 'army', 'tomorrowxtogether', '여자아이들') order by 1`);
    expect(verify.map((v) => `${v.alias_key} ${v.slug}`)).toEqual([
      'army bts', 'bangtan bts', 'skz stray-kids', 'snsd girls-generation', 'svt seventeen', 'tomorrowxtogether txt', '방탄소년단 bts', '여자아이들 g-i-dle',
    ]);
  });

  it('lets anon read and never write; RLS is on', async () => {
    await run(SQL);
    const [p] = await q<{ rls: boolean; sel: boolean; ins: boolean; upd: boolean }>(`select
      (select relrowsecurity from pg_class where oid = 'public.group_aliases'::regclass) as rls,
      has_table_privilege('anon', 'public.group_aliases', 'select') as sel,
      has_table_privilege('anon', 'public.group_aliases', 'insert') as ins,
      has_table_privilege('authenticated', 'public.group_aliases', 'update') as upd`);
    expect(p).toEqual({ rls: true, sel: true, ins: false, upd: false });
  });

  it('a second run adds nothing; a missing slug is skipped with a notice', async () => {
    await run(SQL);
    await run(SQL);
    expect(notices.some((n) => n.includes('rows added: 0 (skipped: 0, table total: 47)'))).toBe(true);
    await db.exec("drop table public.group_aliases; delete from public.groups where slug = 'kep1er'");
    await run(SQL);
    expect(notices.some((n) => n.includes('skipped "케플러"'))).toBe(true);
    expect(notices.some((n) => n.includes('rows added: 46 (skipped: 1'))).toBe(true);
  });

  it('refuses between 23:50 and 00:30 UTC and writes nothing', async () => {
    for (const t of ['2026-12-14T23:55:00Z', '2026-12-15T00:10:00Z']) {
      vi.setSystemTime(new Date(t));
      await expect(run(SQL)).rejects.toThrow(/refused between 23:50 and 00:30 UTC/);
      expect((await q<{ t: string | null }>("select to_regclass('public.group_aliases')::text as t"))[0]!.t).toBeNull();
    }
  });

  it('pg_trgm similarity and the JS formula agree', async () => {
    await db.exec('create extension pg_trgm');
    for (const [a, b] of [['blakpink', 'BLACKPINK'], ['seventen', 'SEVENTEEN'], ['lesserafim', 'LE SSERAFIM'], ['babymonstr', 'BABYMONSTER'], ['aepsa', 'aespa']] as const) {
      const [r] = await q<{ s: number }>(`select similarity('${a}', '${b}') as s`);
      expect(similarity(a, b), `${a} ~ ${b}`).toBeCloseTo(r!.s, 5);
    }
  });
});

// The metric of T1 ("searches with no result"), on the group answer: for each search, the group the fan means.
const EXPECTED: Record<string, string | null> = {
  bangtan: 'bts', 'bangtan boys': 'bts', svt: 'seventeen', snsd: 'girls-generation', skz: 'stray-kids', zb1: 'zerobaseone', gidle: 'g-i-dle',
  army: 'bts', carat: 'seventeen', blink: 'blackpink', stay: 'stray-kids', 'tomorrow x together': 'txt', 'sonyeo sidae': 'girls-generation',
  'neo culture technology': 'nct', 방탄: 'bts', 방탄소년단: 'bts', 세븐틴: 'seventeen', 소녀시대: 'girls-generation', 블랙핑크: 'blackpink',
  '스트레이 키즈': 'stray-kids', 트와이스: 'twice', 뉴진스: 'newjeans', 에스파: 'aespa', 아이브: 'ive', 르세라핌: 'le-sserafim',
  blakpink: 'blackpink', seventen: 'seventeen', 'stray kid': 'stray-kids', newjean: 'newjeans', twicee: 'twice', lesserafim: 'le-sserafim',
  enhypn: 'enhypen', babymonstr: 'babymonster', aepsa: 'aespa', itzzy: 'itzy', 'f(x)': 'fx', 'girls generation': 'girls-generation',
  'i-dle': 'g-i-dle', kara: 'kara', zzqx: null,
};

/** Today's /search group read: ILIKE '%q%' on the name, after "%", "," and the parentheses became spaces (search/page.tsx before T1). */
function todayGroups(query: string): string[] {
  const safe = query.trim().replace(/[%,()]/g, ' ').trim().toLowerCase();
  return GROUPS.filter((g) => g.name.toLowerCase().includes(safe)).map((g) => g.slug);
}

describe('T1 metric: 40 fixed searches, the group they mean', () => {
  it('before: 4 of the 39 that mean a group name it; after, without the file: 14; with it: 38 ("aepsa", a swap of two letters, stays under the 0.4 floor)', async () => {
    await run(SQL);
    const rows = await q<{ slug: string; alias: string; kind: string }>('select g.slug, a.alias, a.kind from public.group_aliases a join public.groups g on g.id = a.group_id');
    const withAliases = GROUPS.map((g) => ({ ...g, aliases: rows.filter((r) => r.slug === g.slug).map((r): GroupAlias => ({ alias: r.alias, kind: r.kind as AliasKind })) }));
    const bare = GROUPS.map((g) => ({ ...g, aliases: [] }));
    const right = (found: (s: string) => string[]): string[] => Object.entries(EXPECTED).filter(([s, want]) => want !== null && found(s)[0] === want).map(([s]) => s);
    const before = right(todayGroups);
    const afterBare = right((s) => findGroups(bare, s).hits.map((h) => h.group.slug));
    const after = right((s) => findGroups(withAliases, s).hits.map((h) => h.group.slug));
    expect(Object.keys(EXPECTED)).toHaveLength(40);
    expect(before).toEqual(['stray kid', 'newjean', 'i-dle', 'kara']);
    expect(afterBare.length).toBe(14);
    expect(after.length).toBe(38);
    expect(Object.keys(EXPECTED).filter((k) => EXPECTED[k] !== null && !after.includes(k))).toEqual(['aepsa']);
    // No search that named its group before stops naming it.
    for (const s of before) expect(after, s).toContain(s);
    expect(findGroups(withAliases, 'zzqx').hits).toEqual([]);
  });
});
