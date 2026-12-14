// UX-1 T1: the server reads of the search groups (lib/search/group-search.ts). Before the owner applies UX-1-T1-aliases.sql the
// table is missing: the alias read gives none and the search is today's, without an error. Any other failure is never cached.
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Group } from '@/lib/db/types';

const state = vi.hoisted(() => ({ aliases: { data: null as unknown, error: null as unknown } }));

vi.mock('next/cache', () => ({ unstable_cache: <T extends (...a: never[]) => unknown>(fn: T) => fn }));
vi.mock('@/lib/supabase/server', () => ({
  createPublicReadClient: () => ({
    from: (t: string) => ({ select: () => ({ limit: async () => (t === 'group_aliases' ? state.aliases : { data: [], error: null }) }) }),
  }),
}));

afterEach(() => { state.aliases = { data: null, error: null }; });

const row = (id: number, slug: string, name: string, extra: Partial<Group> = {}): Group => ({
  id, slug, name, fandom_name: 'fan', display_color: '#F1EFE8', text_color: '#444441', logo_url: null, quiz_count: 9, total_plays: 0,
  seo_intro: null, is_custom: false, needs_review: false, created_by_user: false, created_at: '2026-01-01T00:00:00Z', generation: null, ...extra,
});

describe('getGroupAliases', () => {
  it('a missing table (PGRST205 or 42P01) gives no alias', async () => {
    const { getGroupAliases } = await import('./group-search');
    for (const error of [{ code: 'PGRST205', message: 'Could not find the table public.group_aliases in the schema cache' }, { code: '42P01', message: 'relation "public.group_aliases" does not exist' }]) {
      state.aliases = { data: null, error };
      expect(await getGroupAliases()).toEqual({});
    }
  });
  it('another error throws (so it is never cached)', async () => {
    const { getGroupAliases } = await import('./group-search');
    state.aliases = { data: null, error: { code: '57014', message: 'canceling statement due to statement timeout' } };
    await expect(getGroupAliases()).rejects.toThrow(/group aliases/);
  });
  it('groups the rows by group id and drops an unknown kind or an empty alias', async () => {
    const { getGroupAliases } = await import('./group-search');
    state.aliases = { data: [
      { group_id: 1, alias: 'Bangtan', kind: 'romanization' }, { group_id: 1, alias: ' 방탄소년단 ', kind: 'hangul' },
      { group_id: 2, alias: 'x', kind: 'nickname' }, { group_id: 2, alias: '  ', kind: 'abbr' },
    ], error: null };
    expect(await getGroupAliases()).toEqual({ 1: [{ alias: 'Bangtan', kind: 'romanization' }, { alias: '방탄소년단', kind: 'hangul' }] });
  });
});

describe('joinSearchGroups', () => {
  it('reads the published count of the index (the hub counter), the fandom, the generation and the aliases', async () => {
    const { joinSearchGroups } = await import('./group-search');
    const out = joinSearchGroups(
      [row(1, 'bts', 'BTS', { fandom_name: 'ARMY', quiz_count: 36 }), row(2, 'general-kpop', 'General K-pop'), row(3, 'kara', 'KARA', { generation: '2nd Gen' })],
      [{ slug: 'bts', name: 'BTS', quizzes: 33, plays: 9000, photo: '/p/bts.jpg' }, { slug: 'kara', name: 'KARA', quizzes: 0, plays: 0, photo: null }],
      { 1: [{ alias: 'Bangtan', kind: 'romanization' }] },
    );
    expect(out.map((g) => [g.slug, g.quizzes, g.plays, g.fandom, g.aliases.length])).toEqual([['bts', 33, 9000, 'ARMY', 1], ['kara', 0, 0, null, 0]]);
    expect(out[1]!.generation).toBe('2nd gen');
  });
  it('without the index (a failed read) the stored counter stands in, and every visible group is kept', async () => {
    const { joinSearchGroups } = await import('./group-search');
    const out = joinSearchGroups([row(1, 'bts', 'BTS', { quiz_count: 36 })], null, {});
    expect(out.map((g) => [g.slug, g.quizzes])).toEqual([['bts', 36]]);
  });
});
