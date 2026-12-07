// SEO-2 R2-08 (owner, 2026-12-07, SEO-2A answers point 5): the hub names the Commons group photos of its /credits as kpopquiz.org does. The
// read asks the kpop rows of the groups table (forSite acts on the hub build) for the served slugs only; it fails closed; and the file-key
// match that keeps one line per Commons file. The reads are stand-ins; no network.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ calls: [] as string[], rows: [] as unknown[], error: null as null | { message: string } }));
vi.mock('next/cache', () => ({ unstable_cache: (fn: unknown) => fn }));
vi.mock('@/lib/site/registry', async (orig) => ({ ...(await orig<typeof import('@/lib/site/registry')>()), SITE_ID: 'hub' }));
vi.mock('@/lib/supabase/server', () => ({
  createPublicReadClient: () => ({
    from(table: string) {
      const filters: string[] = [];
      const q: Record<string, unknown> = {
        select: (cols: string) => { filters.push(`select ${cols}`); return q; },
        eq: (c: string, v: unknown) => { filters.push(`${c}=${String(v)}`); return q; },
        in: async (c: string, v: unknown[]) => {
          db.calls.push(`${table}: ${filters.join(' & ')} & ${c} in ${v.length}`);
          return db.error ? { data: null, error: db.error } : { data: db.rows, error: null };
        },
      };
      return q;
    },
  }),
}));

import { GROUP_PHOTO_CREDITS } from '@/lib/ux-v1/a0/group-photo-credits';
import { resetHubLastGood } from '@/lib/site/hub/data/cache';

import { commonsFileKey, groupPhotoCreditPicturesBeside, servedGroupPhotoSlugs } from './group-photo-pictures';
import { kpopGroupPhotoNames } from './kpop-group-names';

import type { PublicPicture } from '@/lib/photos/public-read';

const STORAGE = 'https://example.supabase.co';

beforeEach(() => { db.calls = []; db.rows = []; db.error = null; resetHubLastGood(); vi.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe('kpopGroupPhotoNames (the hub)', () => {
  it('reads the kpop groups of the served slugs only, and maps each slug to its name', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', STORAGE);
    db.rows = [{ slug: 'cortis', name: 'CORTIS' }, { slug: 'akmu', name: 'AKMU' }, { slug: 'blank', name: ' ' }, { slug: 7, name: 'not a slug' }];
    const names = await kpopGroupPhotoNames();
    expect([...names.entries()]).toEqual([['cortis', 'CORTIS'], ['akmu', 'AKMU']]);
    expect(db.calls).toEqual([`groups: select slug, name & site_id=kpop & slug in ${servedGroupPhotoSlugs().length}`]);
    expect(servedGroupPhotoSlugs().length).toBe(Object.keys(GROUP_PHOTO_CREDITS).length);
  });

  it('fails closed: a read error gives no name; no served photo, no read', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', STORAGE);
    db.error = { message: 'boom' };
    expect((await kpopGroupPhotoNames()).size).toBe(0);
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '');
    db.calls = [];
    expect((await kpopGroupPhotoNames()).size).toBe(0);
    expect(db.calls).toEqual([]);
  });
});

describe('one line per Commons file', () => {
  it('commonsFileKey reads a file page, a file URL, a file name, decoded and in any case, and nothing else', () => {
    const key = 'cortis_dior_photocall_1.jpg';
    expect(commonsFileKey('https://commons.wikimedia.org/wiki/File:CORTIS_Dior_PhotoCall_1.jpg')).toBe(key);
    expect(commonsFileKey('https://commons.wikimedia.org/w/index.php?title=File:CORTIS_Dior_PhotoCall_1.jpg&oldid=1')).toBe(key);
    expect(commonsFileKey('https://upload.wikimedia.org/wikipedia/commons/a/ab/CORTIS_Dior_PhotoCall_1.jpg')).toBe(key);
    expect(commonsFileKey('File:CORTIS Dior PhotoCall 1.jpg')).toBe(key);
    expect(commonsFileKey('CORTIS%20Dior%20PhotoCall%201.jpg')).toBe(key);
    for (const none of ['https://example.org/p', 'https://example.org/upload', '', null, undefined]) expect(commonsFileKey(none)).toBeNull();
  });

  it('a stored group row of the same file hides the Commons line; another file, or a row of another kind, does not', () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', STORAGE);
    const names = new Map([['cortis', 'CORTIS']]);
    const row = (over: Partial<PublicPicture>): PublicPicture => ({
      site: 'kpop', kind: 'group', slug: '42', url: 'https://s/42.webp', thumb: null, position: '50% 50%', name: 'CORTIS', needsCredit: true,
      sourceUrl: null, author: 'Jane Doe', license: 'cc_by', licenseNote: null, updatedAt: '', ...over,
    });
    expect(groupPhotoCreditPicturesBeside([], names).map((p) => p.slug)).toEqual(['cortis']);
    expect(groupPhotoCreditPicturesBeside([row({ sourceUrl: GROUP_PHOTO_CREDITS.cortis!.page })], names)).toEqual([]);
    expect(groupPhotoCreditPicturesBeside([row({ commonsFile: 'File:CORTIS_Dior_PhotoCall_1.jpg' })], names)).toEqual([]);
    expect(groupPhotoCreditPicturesBeside([row({ sourceUrl: 'https://commons.wikimedia.org/wiki/File:Other.jpg' })], names).map((p) => p.slug)).toEqual(['cortis']);
    expect(groupPhotoCreditPicturesBeside([row({ kind: 'idol', sourceUrl: GROUP_PHOTO_CREDITS.cortis!.page })], names).map((p) => p.slug)).toEqual(['cortis']);
  });
});
