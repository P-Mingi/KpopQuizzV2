// LC02 (Founding member badge): three rows, idempotent, refused rollback once held. The stand-in badge_definitions is extended with the
// columns 002a (site_id) and L06 (icon) added in production.
import { describe, expect, it, vi } from 'vitest';

import { failure, freshDb, one, readSql, rollbackOf, rows } from './harness';

vi.setConfig({ testTimeout: 90_000, hookTimeout: 90_000 });

const FILE = 'launch/LC02-founding-badge.sql';
async function db() {
  const d = await freshDb();
  await d.exec(`alter table public.badge_definitions add column icon text, add column site_id text not null default 'kpop' references public.sites(id);
    create table if not exists public.user_badges (id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete cascade, badge_id text not null references public.badge_definitions(id), earned_at timestamptz not null default now());`);
  return d;
}

describe('LC02 founding badge', () => {
  it('defines one badge per site, a second run changes nothing, the rollback removes them', async () => {
    const d = await db();
    await d.exec(readSql(FILE));
    const snap = async (): Promise<string> => JSON.stringify(await rows(d, `select * from public.badge_definitions order by id`));
    const first = await snap();
    expect(await rows(d, `select id, site_id from public.badge_definitions where id like '%founding\\_member' order by site_id`)).toEqual([
      { id: 'anime_founding_member', site_id: 'anime' }, { id: 'hub_founding_member', site_id: 'hub' }, { id: 'founding_member', site_id: 'kpop' }]);
    await d.exec(readSql(FILE));
    expect(await snap()).toEqual(first);
    await d.exec(readSql(rollbackOf(FILE)));
    expect(await one(d, `select count(*) from public.badge_definitions where id like '%founding\\_member'`)).toBe(0);
    await d.exec(readSql(rollbackOf(FILE)));
    await d.exec(readSql(FILE));
    expect(await one(d, `select count(*) from public.badge_definitions where id like '%founding\\_member'`)).toBe(3);
  });

  it('corrects a drifted row but never another site\'s, and refuses a clash and a held badge', async () => {
    const d = await db();
    await d.exec(readSql(FILE));
    await d.exec(`update public.badge_definitions set name = 'Old' where id = 'founding_member'`);
    await d.exec(readSql(FILE));
    expect(await one(d, `select name from public.badge_definitions where id = 'founding_member'`)).toBe('Founding member');
    await d.exec(`insert into auth.users (id) values ('00000000-0000-4000-8000-000000000001'); insert into public.profiles (id, username) values ('00000000-0000-4000-8000-000000000001', 'someone');
      insert into public.user_badges (user_id, badge_id) values ('00000000-0000-4000-8000-000000000001', 'hub_founding_member')`);
    expect(await failure(d, readSql(rollbackOf(FILE)))).toMatch(/a member holds a founding member badge/);
    const d2 = await db();
    await d2.exec(`insert into public.badge_definitions (id, name, description, icon_type, color_bg, color_stroke, color_text, site_id) values ('hub_founding_member', 'x', 'x', 'x', 'x', 'x', 'x', 'kpop')`);
    expect(await failure(d2, readSql(FILE))).toMatch(/belongs to another site/);
    const d3 = await freshDb();
    expect(await failure(d3, readSql(FILE))).toMatch(/site_id is missing|user_badges is missing/);
  });
});
