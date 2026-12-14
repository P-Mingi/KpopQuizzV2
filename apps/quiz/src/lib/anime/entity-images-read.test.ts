// Run O1 (ADM front): the server reads of the owner's images, against a fake client: the whole table in pages past the 1000 row cap, the
// anime scope, the pictures by series and by character, the names of /credits with no locked character, and an empty answer on any failure.
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ENTITY_IMAGE_COLUMNS, VERIFIED_VIEW, characterPictures, loadCreditNames, loadEntityImageRows, seriesPictures } from './entity-images-read';
import { ownerSeriesPicture, setOwnerSeriesPictures } from './entity-images-store';

import type { ImagesDb } from './entity-images-read';
import type { EntityImage } from './entity-images-rules';

vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://proj.supabase.co');
vi.stubEnv('NEXT_PUBLIC_SITE_ID', 'anime');

const row = (over: Partial<EntityImage> = {}): EntityImage => ({
  kind: 'series', slug: 'death-note', path: 'series/death-note.webp', width: 736, height: 981, focal_x: 50, focal_y: 50,
  source_url: 'https://example.org/p', author: 'Ana', license: 'cc0', license_note: null, updated_at: '2026-10-26T10:00:00.000Z', ...over,
});

/** A fake builder that records its filters and answers range(from, to) from `rows`. */
function fakeDb(tables: Record<string, unknown[]>, seen: { filters: string[]; selects: string[]; ranges: Array<[number, number]> } = { filters: [], selects: [], ranges: [] }, fail = false): ImagesDb {
  return {
    from(table: string) {
      const rows = tables[table] ?? [];
      const q: any = { // eslint-disable-line @typescript-eslint/no-explicit-any
        select(cols: string) { seen.selects.push(`${table}:${cols}`); return q; },
        eq(col: string, v: unknown) { seen.filters.push(`${table}.${col}=${String(v)}`); return q; },
        order() { return q; },
        range(from: number, to: number) { seen.ranges.push([from, to]); return Promise.resolve(fail ? { data: null, error: { message: 'relation does not exist' } } : { data: rows.slice(from, to + 1), error: null }); },
        then(res: (v: unknown) => unknown) { return Promise.resolve({ data: rows, error: null }).then(res); },
      };
      return q;
    },
  };
}

afterEach(() => { setOwnerSeriesPictures({}); vi.restoreAllMocks(); });

describe('loadEntityImageRows', () => {
  it('reads only the display columns, scoped to the anime site', async () => {
    const seen = { filters: [] as string[], selects: [] as string[], ranges: [] as Array<[number, number]> };
    const rows = await loadEntityImageRows(fakeDb({ entity_images: [row(), row({ kind: 'character', slug: 'death-note/light' })], [VERIFIED_VIEW]: [{ slug: 'death-note/light' }, { slug: 'death-note' }] }, seen));
    expect(rows).toHaveLength(2);
    expect(seen.selects).toEqual([`entity_images:${ENTITY_IMAGE_COLUMNS}`, `${VERIFIED_VIEW}:slug`]);
    expect(seen.filters).toContain('entity_images.site_id=anime');
    expect(seen.filters).toContain(`${VERIFIED_VIEW}.site_id=anime`);
    expect(seen.filters).toContain(`${VERIFIED_VIEW}.kind=character`);
    expect(ENTITY_IMAGE_COLUMNS.split(', ').sort()).toEqual(['author', 'focal_x', 'focal_y', 'height', 'kind', 'license', 'license_note', 'path', 'slug', 'source_url', 'updated_at', 'width']);
  });

  it('pages past the 1000 row cap', async () => {
    const many = Array.from({ length: 2300 }, (_, i) => row({ kind: 'character', slug: `s/c${i}` }));
    const seen = { filters: [] as string[], selects: [] as string[], ranges: [] as Array<[number, number]> };
    const rows = await loadEntityImageRows(fakeDb({ entity_images: many, [VERIFIED_VIEW]: many.map((r) => ({ slug: r.slug })) }, seen));
    expect(rows).toHaveLength(2300);
    expect(seen.ranges).toEqual([[0, 999], [1000, 1999], [2000, 2999], [0, 999], [1000, 1999], [2000, 2999]]);
  });

  it('drops a row it does not understand', async () => {
    const rows = await loadEntityImageRows(fakeDb({ entity_images: [row(), row({ license: 'gpl' as never }), row({ kind: 'poster' as never }), row({ path: '' })], [VERIFIED_VIEW]: [{ slug: 'death-note' }] }));
    expect(rows).toHaveLength(1);
  });

  it('is an empty list when the read fails (the table is not there yet): the pages then show the bundled photo', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await loadEntityImageRows(fakeDb({}, undefined, true))).toEqual([]);
    expect(spy).toHaveBeenCalled();
  });
});

// Owner, 2026-11-20: OtakuQuiz shows only license_verified character pictures (prod holds unverified fandom.com ones).
// BRAND-OG-1 fix A (owner, 2026-11-27) had put the series pictures under the same check, which hid the owner's own uploads. PHOTOS-BACK (owner,
// 2026-12-12: "my pictures, the ones I chose for OtakuQuiz, all disappeared, put them back"): a series picture is uploaded and chosen by the
// owner in the admin, so it shows, ticked or not. The characters keep the check.
describe('the verified safety net', () => {
  const chars = [row({ kind: 'character', slug: 'death-note/light' }), row({ kind: 'character', slug: 'death-note/ryuk', license: 'other' })];
  const series = row({ slug: 'death-note' });
  it('returns a verified character picture and never an unverified one', async () => {
    const rows = await loadEntityImageRows(fakeDb({ entity_images: [series, ...chars], [VERIFIED_VIEW]: [{ slug: 'death-note/light' }, { slug: 'death-note' }] }));
    expect(rows.map((r) => r.slug).sort()).toEqual(['death-note', 'death-note/light']);
    expect(Object.keys(characterPictures(rows, 'death-note'))).toEqual(['light']);
  });
  it('shows no character picture (the pages draw their fallback) when none is verified, and keeps the series picture of the owner', async () => {
    const rows = await loadEntityImageRows(fakeDb({ entity_images: [series, ...chars], [VERIFIED_VIEW]: [] }));
    expect(rows.map((r) => r.slug)).toEqual(['death-note']);
    expect(characterPictures(rows, 'death-note')).toEqual({});
    expect(Object.keys(seriesPictures(rows))).toEqual(['death-note']);
  });
  it('keeps a series row that entity_images_public does not list, beside a verified one (PHOTOS-BACK)', async () => {
    const other = row({ slug: 'bleach' });
    const rows = await loadEntityImageRows(fakeDb({ entity_images: [series, other], [VERIFIED_VIEW]: [{ slug: 'bleach' }] }));
    expect(rows.map((r) => r.slug).sort()).toEqual(['bleach', 'death-note']);
    expect(Object.keys(seriesPictures(rows)).sort()).toEqual(['bleach', 'death-note']);
    setOwnerSeriesPictures(seriesPictures(rows));
    expect(ownerSeriesPicture('death-note')).not.toBeNull();
    expect(ownerSeriesPicture('bleach')).not.toBeNull();
  });
  it('fails closed: when the verified list cannot be read no character picture shows', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const base = fakeDb({ entity_images: [series, ...chars] });
    const db: ImagesDb = { from: (t: string) => (t === VERIFIED_VIEW ? { select() { throw new Error('view missing'); } } : base.from(t)) };
    const rows = await loadEntityImageRows(db);
    expect(rows.map((r) => [r.kind, r.slug])).toEqual([['series', 'death-note']]);
  });
});

describe('the pictures', () => {
  const rows = [
    row({ slug: 'death-note', focal_x: 20, focal_y: 80 }),
    row({ slug: 'bleach', license: 'cc_by' }),
    row({ kind: 'character', slug: 'death-note/light' }),
    row({ kind: 'character', slug: 'death-note/ryuk' }),
    row({ kind: 'character', slug: 'death-note-2/light' }),
    row({ kind: 'character', slug: 'bleach/ichigo' }),
  ];
  it('keys the series by slug', () => {
    const m = seriesPictures(rows);
    expect(Object.keys(m).sort()).toEqual(['bleach', 'death-note']);
    expect(m['death-note']).toMatchObject({ position: '20% 80%', width: 736, height: 981 });
    expect(m.bleach!.credit?.license).toBe('CC BY');
    expect(m['death-note']!.credit).toBeNull();
  });
  it('keys the characters of one series by the slug of the character, and only that series', () => {
    expect(Object.keys(characterPictures(rows, 'death-note')).sort()).toEqual(['light', 'ryuk']);
    expect(Object.keys(characterPictures(rows, 'bleach'))).toEqual(['ichigo']);
    expect(characterPictures(rows, 'naruto')).toEqual({});
  });
  it('is read by the series store, and forgotten when the store is emptied', () => {
    setOwnerSeriesPictures(seriesPictures(rows));
    expect(ownerSeriesPicture('bleach')?.src).toContain('/storage/v1/object/public/entity-images/series/death-note.webp');
    expect(ownerSeriesPicture('naruto')).toBeNull();
    expect(ownerSeriesPicture(undefined)).toBeNull();
    expect(ownerSeriesPicture('constructor')).toBeNull();
    setOwnerSeriesPictures({});
    expect(ownerSeriesPicture('bleach')).toBeNull();
  });
});

describe('the names of /credits', () => {
  it('names the series and the characters with no spoiler only', async () => {
    const seen = { filters: [] as string[], selects: [] as string[], ranges: [] as Array<[number, number]> };
    const db = fakeDb({
      groups: [{ id: 1, slug: 'death-note', name: 'Death Note' }],
      characters: [{ group_id: 1, slug: 'light', name: 'Light Yagami' }],
    }, seen);
    const names = await loadCreditNames(db);
    expect(names).toEqual({ series: { 'death-note': 'Death Note' }, character: { 'death-note/light': 'Light Yagami' } });
    expect(seen.filters).toContain('characters.spoiler_level=0');
    expect(seen.filters).toContain('characters.status=published');
  });
  it('is empty on a failure', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const bad: ImagesDb = { from() { throw new Error('down'); } };
    expect(await loadCreditNames(bad)).toEqual({ series: {}, character: {} });
  });
});
