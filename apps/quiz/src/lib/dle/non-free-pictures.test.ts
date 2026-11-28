// Lot 3 DLE (E2.3): the pictures that are not free never reach the public games. Rows shaped like the 1,012 official artworks of 2026-11-11 and the
// 56 cc0 rows of Fandom (never verified, no 96 px file, as the import left them) stay out of dle_entities (the nightly refresh reads the source view of
// 023) and out of entity_images_public (022), on PGlite with the real files. A verified, licensed row is the control that does enter. No SQL change is
// needed: license_verified defaults to false, both views and the refresh filter on it, and 022's trigger drops the check of any row whose licence or file changes.
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { NON_FREE_SQL } from '@/lib/entity-images/non-free';

import { afterJ4, afterSessionG, seedOtakudle } from './otakudle-fixture';
import { failure, one, readMigration, rows } from './pglite-harness';

import type { PGlite } from '@electric-sql/pglite';

vi.setConfig({ testTimeout: 90_000, hookTimeout: 90_000 });

const OFFICIAL = 'Official artwork, rights belong to the original creators and studio';
const WIKI = 'Creative Commons Zero';

let db: PGlite;

const insert = (slug: string, o: { license: string; note?: string | null; source?: string | null; at?: string; verified?: boolean; thumb?: string | null }): Promise<unknown> =>
  db.query(
    `insert into public.entity_images (site_id, kind, slug, path, width, height, license, license_note, source_url, created_at, license_verified, thumb_path)
     values ('anime', 'character', $1, $2, 360, 480, $3, $4, $5, $6::timestamptz, $7, $8)`,
    [slug, `anime/character/${slug}/h.webp`, o.license, o.note ?? null, o.source ?? null, o.at ?? '2026-11-11T21:10:00+00:00', o.verified ?? false, o.thumb ?? null],
  );

beforeAll(async () => {
  db = await afterSessionG();
  await db.exec(readMigration('022-photos-admin.sql'));
  await afterJ4(db);
  await seedOtakudle(db);
  // the shapes of the import: official artwork (licence other), cc0 from Fandom, a cc0 from Commons, and the control: licensed and verified, with its 96 px file
  await insert('one-piece/luffy', { license: 'other', note: OFFICIAL });
  await insert('one-piece/zoro', { license: 'cc0', note: WIKI, source: 'https://onepiece.fandom.com/wiki/Roronoa_Zoro', at: '2026-10-02T08:00:00+00:00' });
  await insert('naruto/naruto', { license: 'cc0', source: 'https://static.wikia.nocookie.net/naruto/images/a/a1/Naruto.png', at: '2026-10-02T08:00:00+00:00' });
  await insert('bleach/ichigo', { license: 'cc0', source: 'https://commons.wikimedia.org/wiki/File:Ichigo.png', at: '2026-10-02T08:00:00+00:00', verified: true, thumb: 'anime/character/bleach/ichigo/t.webp' });
  await db.exec(`select public.dle_refresh_entities('otakudle')`);
});

describe('rows shaped like the non-free import', () => {
  it('are selected by the one selection: Luffy, Zoro and Naruto, not the verified Commons row', async () => {
    expect(Number(await one(db, NON_FREE_SQL))).toBe(3);
  });

  it('never enter dle_entities with a picture: the pool has them, with no thumb (the entity id is the character id)', async () => {
    const r = await rows<{ slug: string; thumb_path: string | null }>(db, `
      select g.slug || '/' || c.slug as slug, e.thumb_path from public.dle_entities e
      join public.characters c on c.id::text = e.entity_id join public.groups g on g.id = c.group_id
      where e.game_id = 'otakudle' and g.slug || '/' || c.slug in ('one-piece/luffy', 'one-piece/zoro', 'naruto/naruto', 'bleach/ichigo') order by 1`);
    expect(r).toEqual([
      { slug: 'bleach/ichigo', thumb_path: 'anime/character/bleach/ichigo/t.webp' },
      { slug: 'naruto/naruto', thumb_path: null },
      { slug: 'one-piece/luffy', thumb_path: null },
      { slug: 'one-piece/zoro', thumb_path: null },
    ]);
    // and nothing in the pool points at a file of the import
    expect(await one(db, `select count(*)::int from public.dle_entities where thumb_path like '%/h.webp'`)).toBe(0);
  });

  it('never appear in entity_images_public, and the dle source view carries no picture of theirs', async () => {
    expect(await rows(db, `select slug from public.entity_images_public where kind = 'character' order by slug`)).toEqual([{ slug: 'bleach/ichigo' }]);
    expect(await rows(db, `select c.slug from public.dle_src_anime_character v join public.characters c on c.id::text = v.entity_id where v.thumb_path is not null`)).toEqual([{ slug: 'ichigo' }]);
  });

  it('cannot be marked verified without a 96 px file (the check of 022): the import leaves them unverified', async () => {
    expect(await failure(db, `update public.entity_images set license_verified = true where slug = 'one-piece/luffy'`)).toMatch(/entity_images_verified_thumb_check/);
    expect(await failure(db, `insert into public.entity_images (site_id, kind, slug, path, width, height, license, license_note, license_verified) values ('anime', 'character', 'one-piece/nami', 'anime/character/one-piece/nami/h.webp', 360, 480, 'other', 'Official artwork', true)`)).toMatch(/entity_images_verified_thumb_check/);
  });

  it('lose any check the day their licence or file changes (022 trigger), so a verified row cannot keep a verified flag through a swap into the selection', async () => {
    await db.exec(`update public.entity_images set license = 'other', license_note = 'Official artwork, rights belong to the original creators and studio', created_at = created_at where slug = 'bleach/ichigo'`);
    expect(await one(db, `select license_verified from public.entity_images where slug = 'bleach/ichigo'`)).toBe(false);
    await db.exec(`select public.dle_refresh_entities('otakudle')`);
    expect(await rows(db, `select slug from public.entity_images_public where kind = 'character'`)).toEqual([]);
  });
});

// BRAND-OG-1 test 6 (BRAND-OG.md 3.3 and 4.4): the two public surfaces of the owner's pictures hold the licence line in SQL itself. The SQL needs no
// change: site_assets_public (022) and dle_pool (019, fed by the nightly refresh of 023) both filter on license_verified, in the view or in the source
// view. What the SQL cannot judge is the licence the owner ticked (own_photo, cc0): that is the admin save's rule (lib/photos/store.ts, fix D).
describe('what the public surfaces of the pictures let through', () => {
  const LEAK = `select key from public.site_assets_public where path is not null and not exists (select 1 from public.site_assets s where s.key = site_assets_public.key and s.license_verified)`;

  it('site_assets_public returns no row whose path is set and whose license_verified is false, for every licence', async () => {
    // 022's check (site_assets_published_check) already refuses to publish such a row: the first proof is the refusal.
    for (const license of ['cc_by', 'cc_by_sa', 'cc0', 'public_domain', 'own_photo', 'licensed']) {
      expect(await failure(db, `insert into public.site_assets (key, type, page, path, width, height, source_url, author, license, license_verified, published_at)
        values ('banner:daily', 'banner', 'daily', 'hub/banner/daily/${license}-1920.webp', 1920, 600, 'https://x.example/a', 'A', '${license}', false, now())`), license).toMatch(/site_assets_published_check/);
    }
    // The second proof drops that check on purpose and shows the view alone still filters (defence in depth), then puts the check back.
    await db.exec('alter table public.site_assets drop constraint site_assets_published_check');
    try {
      await db.exec(`insert into public.site_assets (key, type, page, path, width, height, source_url, author, license, license_verified, published_at) values
        ('banner:daily', 'banner', 'daily', 'hub/banner/daily/u1-1920.webp', 1920, 600, 'https://x.example/a', 'A', 'own_photo', false, now()),
        ('home:otakudle', 'card_image', 'home', 'hub/home/otakudle/u2-1920.webp', 1920, 600, 'https://x.example/b', 'B', 'cc0', false, now()),
        ('home:kpopdle', 'card_image', 'home', 'hub/home/kpopdle/ok-1920.webp', 1920, 600, 'https://x.example/c', 'C', 'cc_by', true, now())`);
      expect(await rows(db, `select key from public.site_assets_public where path is not null order by key`)).toEqual([{ key: 'home:kpopdle' }]);
      expect(await rows(db, LEAK)).toEqual([]);
    } finally {
      await db.exec(`delete from public.site_assets`);
      await db.exec('alter table public.site_assets add constraint site_assets_published_check check (published_at is null or path is null or license_verified)');
    }
  });

  it('dle_pool returns no thumb of an unverified entity_images row, and still the thumb of a verified one', async () => {
    // Naruto: unverified but with a 96 px file (a row the owner has not ticked). Ichigo: ticked again (the statement names license_verified, so 022's trigger keeps it).
    await db.exec(`update public.entity_images set thumb_path = 'anime/character/naruto/naruto/t.webp', license = 'own_photo' where slug = 'naruto/naruto'`);
    await db.exec(`update public.entity_images set license = 'cc0', license_verified = true where slug = 'bleach/ichigo'`);
    await db.exec(`update public.dle_games set active = true, epoch = current_date where id = 'otakudle'`); // the pool answers an active game only
    await db.exec(`select public.dle_refresh_entities('otakudle')`);
    const pool = await one<{ entities: { id: string; thumb: string | null }[] }>(db, `select public.dle_pool('otakudle')`);
    const thumbs = pool.entities.map((e) => e.thumb).filter((t): t is string => typeof t === 'string');
    const unverified = (await rows<{ thumb_path: string }>(db, `select thumb_path from public.entity_images where not license_verified and thumb_path is not null`)).map((r) => r.thumb_path);
    expect(unverified).toEqual(['anime/character/naruto/naruto/t.webp']);
    for (const t of unverified) expect(thumbs).not.toContain(t);
    expect(thumbs).toContain('anime/character/bleach/ichigo/t.webp');
  });
});
