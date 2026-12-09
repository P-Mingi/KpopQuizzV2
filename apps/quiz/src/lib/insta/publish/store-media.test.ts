// INSTA-1 integration: the one media path. Files stored at approval with their hash; checked before Meta and by the manual kit. Invented bytes.
import { describe, expect, it } from 'vitest';

import { buildStoredKitFiles, hasStoredMedia } from '../compose/kit';

import { MediaProblem } from './media';
import { sha256Of, storeApprovedMedia, verifyStoredMedia } from './store-media';
import { fakeJpeg, fakeMediaHost } from './testkit';

const post = (format: 'single' | 'carousel' | 'story' = 'carousel') => ({ id: 9, format });

describe('stored media', () => {
  it('stores each slide under a path that carries its hash, with the hash and the size, and verifies it', async () => {
    const host = fakeMediaHost();
    const media = await storeApprovedMedia(host, post(), [fakeJpeg(1), fakeJpeg(2)]);
    expect(media).toHaveLength(2);
    media.forEach((m, i) => {
      expect(m.sha256).toBe(sha256Of(fakeJpeg(i + 1)));
      expect(m.path).toBe(`m/9/0${i + 1}-${m.sha256!.slice(0, 10)}.jpg`);
      expect(m).toMatchObject({ width: 1080, height: 1350 });
    });
    expect((await storeApprovedMedia(host, post('story'), [fakeJpeg(3)]))[0]).toMatchObject({ height: 1920 });
    expect(await verifyStoredMedia(host, { format: 'carousel', media, media_ready: true })).toEqual(media.map((m) => m.path));
  });

  it('a second storage of the same bytes writes the same path (idempotent)', async () => {
    const host = fakeMediaHost();
    const a = await storeApprovedMedia(host, post('single'), [fakeJpeg(5)]);
    const b = await storeApprovedMedia(host, post('single'), [fakeJpeg(5)]);
    expect(b).toEqual(a);
    expect(host.stored.size).toBe(1);
  });

  it('refuses what Meta would refuse: a carousel of one, a file that is not a JPEG', async () => {
    const host = fakeMediaHost();
    await expect(storeApprovedMedia(host, post('carousel'), [fakeJpeg(1)])).rejects.toMatchObject({ code: 'media_invalid' });
    await expect(storeApprovedMedia(host, post('single'), [Buffer.alloc(500, 1)])).rejects.toMatchObject({ code: 'media_invalid' });
  });

  it('verify: not ready, a missing file, a changed file, a row without a hash', async () => {
    const host = fakeMediaHost();
    const media = await storeApprovedMedia(host, post(), [fakeJpeg(1), fakeJpeg(2)]);
    const row = { format: 'carousel' as const, media, media_ready: true };
    await expect(verifyStoredMedia(host, { ...row, media_ready: false })).rejects.toMatchObject({ code: 'media_missing' });
    await expect(verifyStoredMedia(host, { ...row, media: [] })).rejects.toMatchObject({ code: 'media_missing' });
    await expect(verifyStoredMedia(host, { ...row, media: media.map((m) => ({ path: m.path })) })).rejects.toMatchObject({ code: 'media_hash_mismatch' });
    host.stored.set(media[1]!.path, fakeJpeg(99));
    await expect(verifyStoredMedia(host, row)).rejects.toMatchObject({ code: 'media_hash_mismatch' });
    host.stored.delete(media[1]!.path);
    await expect(verifyStoredMedia(host, row)).rejects.toBeInstanceOf(MediaProblem);
  });
});

describe('the manual kit reads the same stored files', () => {
  it('the kit of an approved post is the stored bytes and the caption; a changed file refuses the kit', async () => {
    const host = fakeMediaHost();
    const media = await storeApprovedMedia(host, post(), [fakeJpeg(1), fakeJpeg(2)]);
    const row = { format: 'carousel' as const, media, media_ready: true, caption: 'Invented caption #kpopquiz' };
    expect(hasStoredMedia(row)).toBe(true);
    expect(hasStoredMedia({ media: [], media_ready: false })).toBe(false);
    const files = await buildStoredKitFiles(host, row);
    expect(files.map((f) => f.name)).toEqual(['slide-01.jpg', 'slide-02.jpg', 'caption.txt']);
    expect(Buffer.from(files[0]!.bytes).equals(fakeJpeg(1))).toBe(true);
    expect(Buffer.from(files[1]!.bytes).equals(fakeJpeg(2))).toBe(true);
    expect(Buffer.from(files[2]!.bytes).toString()).toBe('Invented caption #kpopquiz');
    host.stored.set(media[0]!.path, fakeJpeg(7));
    await expect(buildStoredKitFiles(host, row)).rejects.toMatchObject({ code: 'media_hash_mismatch' });
  });
});
