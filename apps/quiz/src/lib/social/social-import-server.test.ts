// SOCIAL-1 S1c: plan, upload and commit of the import, on the insta fake client plus an in-memory bucket, with real pictures made by sharp.
// Every handle, key and text is INVENTED.
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';

import { fakeDb } from '../insta/fake-db';

import { commitImport, planImport, storeUpload } from './import-server';

import type { SupabaseClient } from '@supabase/supabase-js';

const NOW = new Date('2026-12-22T12:00:00Z');

function withBucket(f: ReturnType<typeof fakeDb>): { db: SupabaseClient; objects: Map<string, Uint8Array> } {
  const objects = new Map<string, Uint8Array>();
  const bucket = {
    upload: async (path: string, body: Uint8Array) => { objects.set(path, new Uint8Array(body)); return { data: { path }, error: null }; },
    download: async (path: string) => (objects.has(path) ? { data: new Blob([objects.get(path)! as BlobPart]), error: null } : { data: null, error: { message: 'not found' } }),
    remove: async (paths: string[]) => { for (const p of paths) objects.delete(p); return { data: [], error: null }; },
    getPublicUrl: (path: string) => ({ data: { publicUrl: `https://storage.invented/social-media/${path}` } }),
  };
  (f.client as unknown as { storage: unknown }).storage = { from: () => bucket };
  return { db: f.client, objects };
}

const jpeg = (w: number, h: number, exif = false): Promise<Buffer> => {
  const img = sharp({ create: { width: w, height: h, channels: 3, background: '#7a5cf0' } });
  return (exif ? img.withMetadata({ exif: { IFD0: { Copyright: 'Invented Person' } } }) : img).jpeg().toBuffer();
};

const PASS = { verdict: 'PASS', at: '2026-12-22' };
const draft = (key: string, files: string[], over: Record<string, unknown> = {}): { source: string; json: unknown } => ({
  source: `${key}.json`,
  json: { idempotency_key: key, platform: 'instagram', account: 'invented_handle', format: 'carousel', pillar: 'p1', scheduled_at: '2026-12-28T18:00:00Z',
    caption: 'Invented caption', media: files.map((file) => ({ file, alt: `Alt of ${file}` })), guardian_verdict: PASS, ...over },
});
const facts = async (m: Record<string, Buffer>) => Object.entries(m).map(([name, b]) => ({ name, bytes: b.length, mime: 'image/jpeg', width: 1080, height: 1350 }));

describe('import, plan then upload then commit', () => {
  it('plans without writing, stores cleaned pictures, inserts the PASS draft once', async () => {
    const f = fakeDb({ social_posts: [] });
    const { db, objects } = withBucket(f);
    const a = await jpeg(1080, 1350, true);
    const b = await jpeg(1080, 1350);
    const drafts = [draft('2026-12-28-ig-invented-1', ['a.jpg', 'b.jpg']), draft('2026-12-28-ig-invented-2', ['c.jpg', 'd.jpg'], { guardian_verdict: { verdict: 'FAIL', notes: 'no source' } })];

    const plan = await planImport(db, drafts, await facts({ 'a.jpg': a, 'b.jpg': b }), NOW);
    expect(plan.problem).toBeNull();
    expect(plan.rows.map((r) => r.status)).toEqual(['ok', 'refused']);
    expect(plan.uploads).toEqual([{ key: '2026-12-28-ig-invented-1', index: 0, file: 'a.jpg' }, { key: '2026-12-28-ig-invented-1', index: 1, file: 'b.jpg' }]);
    expect(f.writes).toEqual([]);

    expect(await storeUpload(db, '2026-12-28-ig-invented-1', 0, 'a.jpg', new Uint8Array(a))).toBeNull();
    expect(await storeUpload(db, '2026-12-28-ig-invented-1', 1, 'b.jpg', new Uint8Array(b))).toBeNull();
    expect([...objects.keys()]).toEqual(['2026-12-28-ig-invented-1/1.jpg', '2026-12-28-ig-invented-1/2.jpg']);
    expect((await sharp(Buffer.from(objects.get('2026-12-28-ig-invented-1/1.jpg')!)).metadata()).exif).toBeUndefined();

    const done = await commitImport(db, drafts, NOW);
    expect(done.rows.map((r) => r.status)).toEqual(['imported', 'refused']);
    const row = f.tables.social_posts![0]!;
    expect(row).toMatchObject({ status: 'guarded', idempotency_key: '2026-12-28-ig-invented-1' });
    const media = row.media as Array<{ path: string; url: string; width: number; sha256: string; bytes: number }>;
    expect(media.map((m) => m.path)).toEqual(['2026-12-28-ig-invented-1/1.jpg', '2026-12-28-ig-invented-1/2.jpg']);
    expect(media[0]!).toMatchObject({ width: 1080, url: 'https://storage.invented/social-media/2026-12-28-ig-invented-1/1.jpg' });
    expect(media[0]!.sha256).toMatch(/^[0-9a-f]{64}$/);

    const again = await commitImport(db, drafts, NOW);
    expect(again.rows[0]!.status).toBe('already');
    expect(f.tables.social_posts).toHaveLength(1);
    expect((await planImport(db, drafts, await facts({ 'a.jpg': a, 'b.jpg': b }), NOW)).uploads).toEqual([]);
    expect(await storeUpload(db, '2026-12-28-ig-invented-1', 0, 'a.jpg', new Uint8Array(a))).toMatch(/Déjà importé/);
  });

  it('checks the stored bytes, not what the browser said, and removes the pictures of a refused draft', async () => {
    const f = fakeDb({ social_posts: [] });
    const { db, objects } = withBucket(f);
    const wide = await jpeg(1440, 400);
    const ok = await jpeg(1080, 1350);
    const d = [draft('2026-12-28-ig-invented-3', ['w.jpg', 'o.jpg'])];
    // The browser lies: it says 1080x1350 for the wide picture.
    expect((await planImport(db, d, await facts({ 'w.jpg': wide, 'o.jpg': ok }), NOW)).rows[0]!.status).toBe('ok');
    await storeUpload(db, '2026-12-28-ig-invented-3', 0, 'w.jpg', new Uint8Array(wide));
    await storeUpload(db, '2026-12-28-ig-invented-3', 1, 'o.jpg', new Uint8Array(ok));
    const done = await commitImport(db, d, NOW);
    expect(done.rows[0]!.status).toBe('refused');
    expect(done.rows[0]!.reasons.join()).toMatch(/hors des proportions/);
    expect(objects.size).toBe(0);
    expect(f.tables.social_posts).toHaveLength(0);
  });

  it('refuses an upload whose bytes do not match its name, or that is not a picture', async () => {
    const { db } = withBucket(fakeDb({ social_posts: [] }));
    const png = await sharp({ create: { width: 10, height: 10, channels: 3, background: '#000' } }).png().toBuffer();
    expect(await storeUpload(db, '2026-12-28-ig-invented-4', 0, 'a.jpg', new Uint8Array(png))).toMatch(/ne correspond pas/);
    expect(await storeUpload(db, '2026-12-28-ig-invented-4', 0, 'a.jpg', new TextEncoder().encode('<svg/>'))).toMatch(/ni JPEG ni PNG/);
    expect(await storeUpload(db, 'bad key', 0, 'a.jpg', new Uint8Array(png))).toBe('Envoi invalide.');
    expect(await storeUpload(db, '2026-12-28-ig-invented-4', 0, '../x.jpg', new Uint8Array(png))).toBe('Envoi invalide.');
  });
});
