// CR-021: /credits of OtakuQuiz and of the hub exists only while an image in use needs a credit (CC BY, CC BY-SA); with none it is a 404 like
// any unknown URL, in the metadata and in the page. On OtakuQuiz it lists the owner's uploads that need a credit (and the bundled photos that do
// and that he has not replaced), never the others. The reads are stand-ins; no network.
// SEO-2 (owner, 2026-12-07, SEO-2A answers point 5, R2-08): the hub's /credits and /fr/credits also list the credited Commons group photos its
// home shows, named as kpopquiz.org names them; the same Commons file as a stored row is listed once; both pages are noindex.
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const reads = vi.hoisted(() => ({ site: 'anime' as string, owner: [] as unknown[], bundled: {} as Record<string, unknown>, pictures: [] as unknown[], groupNames: [] as [string, string][], indexing: false }));
vi.mock('@/lib/site/registry', async (orig) => {
  const real = await orig<typeof import('@/lib/site/registry')>();
  return { ...real, get SITE_ID() { return reads.site; } };
});
vi.mock('@/lib/anime/entity-images-read', () => ({ getOwnerCreditRows: async () => reads.owner, getCreditNames: async () => ({ series: {}, character: {} }) }));
vi.mock('@/lib/anime/series-images.generated', () => ({ SERIES_IMAGES: {}, get SERIES_IMAGE_CREDITS() { return reads.bundled; } }));
vi.mock('@/lib/photos/public-read', () => ({ getPublicPictures: async () => reads.pictures, getLiveAssets: async () => [] }));
vi.mock('@/lib/dle/idol-pictures-read', () => ({ getKpopdleIdolPictures: async () => ({ credits: [] }) }));
vi.mock('@/lib/credits/kpop-group-names', () => ({ kpopGroupPhotoNames: async () => new Map(reads.groupNames) }));
vi.mock('@/lib/site/hub/daily-guess', async (orig) => ({ ...(await orig<typeof import('@/lib/site/hub/daily-guess')>()), dleOpen: () => reads.site === 'hub' }));
// robotsFor as with NET_INDEXING on or off (INDEXING_OPEN is read once, when the module loads).
vi.mock('@/lib/site/indexing', async (orig) => ({
  ...(await orig<typeof import('@/lib/site/indexing')>()),
  robotsFor: (index: boolean, follow = true) => (reads.indexing ? { index, follow } : { index: false, follow: false }),
}));
vi.mock('@/components/hub/home/home-font', () => ({ dmSans: { variable: 'dm-sans-var' }, dmMono: { variable: 'dm-mono-var' }, bigShoulders: { variable: 'big-shoulders-var' } }));
vi.mock('next/image', async () => {
  const { createElement } = await import('react');
  return { default: (p: Record<string, unknown>) => createElement('img', { src: p.src as string, alt: p.alt as string }) };
});

import { GROUP_PHOTO_CREDITS } from '@/lib/ux-v1/a0/group-photo-credits';

import * as fr from '../(hub)/fr/credits/page';
import * as page from './page';

const NOT_FOUND = /NEXT_HTTP_ERROR_FALLBACK;404|NEXT_NOT_FOUND/;
const owner = (slug: string, credited: boolean, over: Record<string, unknown> = {}): Record<string, unknown> => ({
  kind: 'series', slug, name: slug, src: `https://s/${slug}.webp`, width: 736, height: 981, position: '50% 50%', sourceUrl: 'https://example.org/p', author: 'Jane Doe',
  license: credited ? 'CC BY' : 'CC0', licenseUrl: 'https://creativecommons.org/share-your-work/cclicenses/', note: null, retrieved: '2026-11-02', credited, href: `/${slug}-quiz`, locked: false, ...over,
});
const bundled = (name: string, required: boolean): Record<string, unknown> => ({
  name, file: `/series/${name}.webp`, alt: name, sourceUrl: 'https://commons.wikimedia.org/wiki/File:B.jpg', author: 'Bea', license: required ? 'CC BY 4.0' : 'CC0', licenseUrl: 'https://l', retrieved: '2026-10-20', attributionRequired: required,
});

beforeEach(() => { reads.site = 'anime'; reads.owner = []; reads.bundled = {}; reads.pictures = []; reads.groupNames = []; reads.indexing = false; vi.unstubAllEnvs(); });

describe('OtakuQuiz /credits', () => {
  it('is a 404 (metadata and page) while no image needs a credit: nothing, or only CC0 and bundled photos that ask for none', async () => {
    await expect(page.default()).rejects.toThrow(NOT_FOUND);
    await expect(page.generateMetadata()).rejects.toThrow(NOT_FOUND);
    reads.owner = [owner('naruto', false)];
    reads.bundled = { 'death-note': bundled('death-note', false) };
    await expect(page.default()).rejects.toThrow(NOT_FOUND);
    await expect(page.generateMetadata()).rejects.toThrow(NOT_FOUND);
  });

  it('lists the uploads that need a credit, with their link, and not the others', async () => {
    reads.owner = [owner('naruto', false, { name: 'Naruto' }), owner('bleach', true, { name: 'Bleach' })];
    const html = renderToStaticMarkup(await page.default());
    expect(html).toContain('Bleach');
    expect(html).not.toContain('Naruto');
    expect(html).toContain('href="https://example.org/p"');
    expect(html).not.toContain('Credit shown');
    expect((await page.generateMetadata()).alternates).toEqual({ canonical: '/credits' });
  });

  it('lists a bundled photo that needs a credit unless the owner replaced it', async () => {
    reads.bundled = { 'death-note': bundled('death-note', true), naruto: bundled('naruto', true) };
    reads.owner = [owner('naruto', false, { name: 'Naruto' })];
    const html = renderToStaticMarkup(await page.default());
    expect(html).toContain('data-slug="death-note"');
    expect(html).not.toContain('data-slug="naruto"');
    // Replaced by an upload that needs none: the bundled photo is no longer shown, so nothing is left to credit.
    reads.bundled = { naruto: bundled('naruto', true) };
    await expect(page.default()).rejects.toThrow(NOT_FOUND);
  });

  it('a build that is neither OtakuQuiz nor the hub has no page here', async () => {
    reads.site = 'kpop';
    await expect(page.default()).rejects.toThrow(NOT_FOUND);
  });
});

describe('the hub /credits', () => {
  it('is a 404 with nothing that needs a credit', async () => {
    reads.site = 'hub';
    await expect(page.default()).rejects.toThrow(NOT_FOUND);
    await expect(page.generateMetadata()).rejects.toThrow(NOT_FOUND);
  });
});

describe('the hub /credits and /fr/credits: the Commons group photos of the hub home (owner, 2026-12-07, SEO-2A answers point 5, R2-08)', () => {
  const STORAGE = 'https://example.supabase.co';
  const cortis = GROUP_PHOTO_CREDITS.cortis!;
  const stored = (over: Record<string, unknown>): Record<string, unknown> => ({
    site: 'kpop', kind: 'group', slug: '42', url: 'https://s/42.webp', thumb: null, position: '50% 50%', name: 'CORTIS', needsCredit: true,
    sourceUrl: cortis.page, author: 'Jane Doe', license: 'cc_by', licenseNote: null, licenseUrl: 'https://creativecommons.org/licenses/by/4.0', updatedAt: '2026-11-02T00:00:00Z', ...over,
  });
  const lines = (html: string, name: string): number => html.split(`>${name}</h3>`).length - 1;

  it('lists each served photo under Groups with its kpopquiz.org name, author, licence link and Commons page; a group the table does not name is left out', async () => {
    reads.site = 'hub';
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', STORAGE);
    reads.groupNames = [['cortis', 'CORTIS']];
    const html = renderToStaticMarkup(await page.default());
    expect(html).toContain('>Groups</h2>');
    expect(lines(html, 'CORTIS')).toBe(1);
    expect(html).toContain(cortis.page.replace(/&/g, '&amp;'));
    expect(html).toContain(`href="${cortis.licenseUrl}"`);
    expect(html).toContain(cortis.author);
    // AKMU has a credited photo too, but the names read gave none for it: no line.
    expect(html).not.toContain(GROUP_PHOTO_CREDITS.akmu!.page.replace(/&/g, '&amp;'));
    // Without the Storage address no photo is served, so nothing is listed and the page is a 404 again.
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '');
    await expect(page.default()).rejects.toThrow(NOT_FOUND);
  });

  it('the same Commons file as a stored group row is listed once, as that row; another file of the same group stays beside it', async () => {
    reads.site = 'hub';
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', STORAGE);
    reads.groupNames = [['cortis', 'CORTIS']];
    // The stored row is keyed by the group's id (migration 022), so the match is by file: its source page, or its Commons file name.
    reads.pictures = [stored({})];
    let html = renderToStaticMarkup(await page.default());
    expect(lines(html, 'CORTIS')).toBe(1);
    expect(html).toContain('Jane Doe');
    expect(html).not.toContain(cortis.author);
    reads.pictures = [stored({ sourceUrl: 'https://example.org/upload', commonsFile: 'File:CORTIS Dior PhotoCall 1.jpg' })];
    html = renderToStaticMarkup(await page.default());
    expect(lines(html, 'CORTIS')).toBe(1);
    reads.pictures = [stored({ sourceUrl: 'https://commons.wikimedia.org/wiki/File:Another_CORTIS_photo.jpg' })];
    html = renderToStaticMarkup(await page.default());
    expect(lines(html, 'CORTIS')).toBe(2);
    expect(html).toContain('Jane Doe');
    expect(html).toContain(cortis.author);
  });

  it('both pages are noindex, out of the index whatever NET_INDEXING says, and the French page lists the same photos', async () => {
    reads.site = 'hub';
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', STORAGE);
    reads.groupNames = [['cortis', 'CORTIS']];
    reads.indexing = true;
    expect((await page.generateMetadata()).robots).toEqual({ index: false, follow: true });
    expect((await fr.generateMetadata()).robots).toEqual({ index: false, follow: true });
    reads.indexing = false;
    expect((await page.generateMetadata()).robots).toEqual({ index: false, follow: false });
    const html = renderToStaticMarkup(await fr.default());
    expect(lines(html, 'CORTIS')).toBe(1);
    expect(html).toContain(cortis.page.replace(/&/g, '&amp;'));
  });
});

describe('the hub /credits and /fr/credits: the OtakuQuiz series photos of the hub home (NETLINKS-1)', () => {
  it('lists the bundled and uploaded series photos that ask for a credit, once, and not the others; the French page lists the same', async () => {
    reads.site = 'hub';
    reads.bundled = { 'death-note': bundled('death-note', true), bleach: bundled('bleach', false), naruto: bundled('naruto', true) };
    reads.owner = [owner('naruto', false, { name: 'Naruto' }), owner('one-piece', true, { name: 'One Piece' })];
    const series = (html: string, name: string): number => html.split(`>${name}</h3>`).length - 1;
    for (const render of [() => page.default(), () => fr.default()]) {
      const html = renderToStaticMarkup(await render());
      expect(html).toContain('id="cr-series"');
      expect(series(html, 'death-note')).toBe(1);
      expect(series(html, 'One Piece')).toBe(1);
      // the CC0 photo and the one the owner replaced are not listed
      expect(html).not.toContain('>bleach</h3>');
      expect(html).not.toContain('>naruto</h3>');
    }
  });

  it('noindex on OtakuQuiz too, whatever NET_INDEXING says', async () => {
    reads.owner = [owner('bleach', true, { name: 'Bleach' })];
    reads.indexing = true;
    expect((await page.generateMetadata()).robots).toEqual({ index: false, follow: true });
  });
});
