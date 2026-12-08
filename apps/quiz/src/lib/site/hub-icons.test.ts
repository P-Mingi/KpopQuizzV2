// Lot BRAND-OG-1 (owner decision D-133, 2026-11-27, BRAND-OG.md 1.3 and 1.4): the icons and the Organization logo of bunnyverse.org are the pink rabbit
// (the white rabbit on #D13A6E, the art of public/brand/kpop/), never kpopquiz.org's star. D-099 no longer applies to public/brand/hub; this file holds
// the hub to more than the old bytes-equal check did. Mirror of kpop-icons.test.ts.
import { spawnSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import sharp from 'sharp';
import { describe, expect, it } from 'vitest';

import { HUB_WORDMARK_TAIL } from './brand';
import { siteRootMetadata } from './metadata';
import { REGISTRY } from './registry';

const QUIZ = fileURLToPath(new URL('../../../', import.meta.url));
const PUBLIC = join(QUIZ, 'public');
const HUB = join(PUBLIC, 'brand', 'hub');
const PINK = [0xd1, 0x3a, 0x6e];
const SQUARES: readonly (readonly [string, number])[] = [
  ['icon-192.png', 192], ['apple-touch-icon.png', 180], ['android-chrome-192x192.png', 192], ['android-chrome-512x512.png', 512],
  ['pwa-192.png', 192], ['pwa-512.png', 512], ['pwa-maskable-512.png', 512], ['logo-512.png', 512], ['logo-192.png', 192], ['logo-96.png', 96],
];
const ROUNDED: readonly (readonly [string, number])[] = [['favicon-16x16.png', 16], ['favicon-32x32.png', 32], ['favicon-48x48.png', 48]];

function ihdr(png: Buffer): { width: number; height: number; colorType: number; tRNS: boolean } {
  expect(png.subarray(1, 4).toString()).toBe('PNG');
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20), colorType: png[25]!, tRNS: png.includes(Buffer.from('tRNS')) };
}

async function pixels(file: Buffer): Promise<{ at: (x: number, y: number) => number[]; width: number; channels: number }> {
  const { data, info } = await sharp(file).raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, channels: info.channels, at: (x, y) => [...data.subarray((y * info.width + x) * info.channels, (y * info.width + x) * info.channels + info.channels)] };
}

async function expectRounded(png: Buffer, size: number): Promise<void> {
  const px = await pixels(png);
  expect([px.width, px.channels]).toEqual([size, 4]);
  for (const [x, y] of [[0, 0], [size - 1, 0], [0, size - 1], [size - 1, size - 1]] as const) expect(px.at(x, y)[3], `${size} px corner ${x},${y}`).toBe(0);
  const mid = Math.floor(size / 2);
  for (const [x, y] of [[mid, 0], [mid, size - 1], [0, mid], [size - 1, mid]] as const) expect(px.at(x, y), `${size} px edge ${x},${y}`).toEqual([...PINK, 255]);
}

function icoImages(ico: Buffer): { size: number; png: Buffer }[] {
  expect([ico.readUInt16LE(0), ico.readUInt16LE(2)]).toEqual([0, 1]);
  return Array.from({ length: ico.readUInt16LE(4) }, (_, i) => {
    const e = 6 + 16 * i;
    return { size: ico[e]!, png: ico.subarray(ico.readUInt32LE(e + 12), ico.readUInt32LE(e + 12) + ico.readUInt32LE(e + 8)) };
  });
}

describe('the icon files of bunnyverse.org (D-133)', () => {
  it('the pink is the pink of the Bunnyverse tile', () => {
    expect(`#${PINK.map((c) => c.toString(16).padStart(2, '0')).join('').toUpperCase()}`).toBe(HUB_WORDMARK_TAIL);
  });

  it.each(SQUARES)('%s is exactly %i px, RGB with no alpha, the four corners and the four edge midpoints the exact pink', async (file, size) => {
    const bytes = readFileSync(join(HUB, file));
    expect(ihdr(bytes)).toEqual({ width: size, height: size, colorType: 2, tRNS: false });
    const px = await pixels(bytes);
    const mid = Math.floor(size / 2);
    for (const [x, y] of [[0, 0], [size - 1, 0], [0, size - 1], [size - 1, size - 1], [mid, 0], [mid, size - 1], [0, mid], [size - 1, mid]] as const) {
      expect(px.at(x, y), `${file} ${x},${y}`).toEqual(PINK);
    }
  });

  it.each(ROUNDED)('%s is exactly %i px, RGBA, a rounded square (corners transparent, edges the exact pink)', async (file, size) => {
    const bytes = readFileSync(join(HUB, file));
    expect(ihdr(bytes)).toEqual({ width: size, height: size, colorType: 6, tRNS: false });
    await expectRounded(bytes, size);
  });

  it('favicon.ico holds 16, 32 and 48 px, each RGBA with rounded corners', async () => {
    const images = icoImages(readFileSync(join(HUB, 'favicon.ico')));
    expect(images.map((x) => x.size)).toEqual([16, 32, 48]);
    for (const { size, png } of images) {
      expect(ihdr(png)).toEqual({ width: size, height: size, colorType: 6, tRNS: false });
      await expectRounded(png, size);
    }
  });

  it('favicon.svg is the rounded 192 px picture in a square', async () => {
    const svg = readFileSync(join(HUB, 'favicon.svg'), 'utf8');
    expect(svg).toContain('viewBox="0 0 192 192"');
    const png = Buffer.from(/base64,([^"]+)"/.exec(svg)![1]!, 'base64');
    expect(ihdr(png)).toEqual({ width: 192, height: 192, colorType: 6, tRNS: false });
    await expectRounded(png, 192);
  });

  it('the rabbit is there: the centre pixel of every full square is white', async () => {
    for (const [file] of SQUARES) {
      const px = await pixels(readFileSync(join(HUB, file)));
      const mid = Math.floor(px.width / 2);
      expect(px.at(mid, mid), file).toEqual([255, 255, 255]);
    }
  });

  it('512 px: the rabbit is centred and inside the circle with room (nothing but pink beyond 42% of the side)', async () => {
    const size = 512;
    const px = await pixels(readFileSync(join(HUB, 'pwa-maskable-512.png')));
    let x0 = size, x1 = 0, y0 = size, y1 = 0;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const p = px.at(x, y);
        if (Math.abs(p[0]! - PINK[0]!) + Math.abs(p[1]! - PINK[1]!) + Math.abs(p[2]! - PINK[2]!) <= 6) continue;
        expect(Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2), `${x},${y}`).toBeLessThanOrEqual(0.42 * size);
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      }
    }
    expect(Math.abs((x0 + x1) / 2 - (size - 1) / 2)).toBeLessThanOrEqual(3);
    expect(Math.abs((y0 + y1) / 2 - (size - 1) / 2)).toBeLessThanOrEqual(3);
  });

  it('the logos and the Organization logo are the rabbit, never the star of public/logo-*.png', async () => {
    for (const size of [512, 192, 96]) {
      const hub = readFileSync(join(HUB, `logo-${size}.png`));
      expect(hub.equals(readFileSync(join(PUBLIC, `logo-${size}.png`))), `logo-${size}.png is the star`).toBe(false);
      const px = await pixels(hub);
      expect(px.at(0, 0)).toEqual(PINK);
      expect(px.at(Math.floor(size / 2), Math.floor(size / 2))).toEqual([255, 255, 255]);
    }
    const org = REGISTRY.hub.seo.organization.logo;
    expect(org).toMatch(/^\/brand\/hub\/logo-\d+\.png$/);
    expect(readFileSync(join(PUBLIC, org)).equals(readFileSync(join(PUBLIC, 'logo-512.png')))).toBe(false);
    expect(readFileSync(join(PUBLIC, org)).equals(readFileSync(join(HUB, 'logo-512.png')))).toBe(true);
    expect(REGISTRY.hub.brand.logo).toBe(org);
    // and it is the value the JSON-LD of every hub page prints (organizationJsonLdFor reads the registry, not a constant of its own)
    const { organizationJsonLdFor } = await import('./jsonld');
    expect(organizationJsonLdFor(REGISTRY.hub).logo).toBe('https://bunnyverse.org/brand/hub/logo-512.png');
  });

  it('the manifest names the hub app icons, each an existing pink square of its size', async () => {
    const m = JSON.parse(readFileSync(join(HUB, 'site.webmanifest'), 'utf8')) as { icons: { src: string; sizes: string }[]; theme_color: string };
    expect(m.theme_color).toBe('#1F1B17');
    expect(m.icons.map((i) => i.src).sort()).toEqual(['/brand/hub/pwa-192.png', '/brand/hub/pwa-512.png', '/brand/hub/pwa-maskable-512.png']);
    for (const i of m.icons) {
      expect(statSync(join(PUBLIC, i.src)).isFile()).toBe(true);
      const { width } = ihdr(readFileSync(join(PUBLIC, i.src)));
      expect(`${width}x${width}`).toBe(i.sizes);
    }
  });

  it('the hub icons are not the black rabbit of the root: favicon.ico, apple-touch-icon and android-chrome differ from public/', () => {
    for (const f of ['favicon.ico', 'apple-touch-icon.png', 'android-chrome-192x192.png', 'android-chrome-512x512.png', 'favicon.svg']) {
      expect(readFileSync(join(HUB, f)).equals(readFileSync(join(PUBLIC, f))), f).toBe(false);
    }
  });
});

describe('the head of bunnyverse.org', () => {
  const icons = siteRootMetadata({}, REGISTRY.hub).icons as { icon: { url: string; sizes?: string; type?: string }[]; apple: { url: string; sizes?: string }[] };

  it('links a PNG icon whose sizes is a multiple of 48, at a file that exists with that size', () => {
    const png = icons.icon.filter((i) => i.type === 'image/png');
    expect(png.length).toBeGreaterThan(0);
    for (const i of png) {
      const n = Number(/^(\d+)x\1$/.exec(i.sizes ?? '')?.[1]);
      expect(n % 48, i.url).toBe(0);
      expect(ihdr(readFileSync(join(PUBLIC, i.url))).width).toBe(n);
    }
  });

  it('links /favicon.ico with 16, 32 and 48, the SVG, and the 180 px apple-touch-icon', () => {
    expect(icons.icon.find((i) => i.url === '/favicon.ico')?.sizes).toBe('16x16 32x32 48x48');
    expect(icons.icon.some((i) => i.url === '/brand/hub/favicon.svg' && i.type === 'image/svg+xml')).toBe(true);
    expect(icons.apple).toEqual([{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }]);
  });

  it('keeps the manifest', () => {
    expect(siteRootMetadata({}, REGISTRY.hub).manifest).toBe('/site.webmanifest');
  });

  it('gen-kpop-icons.mjs --site hub --check exits 0 (every file is a fresh render)', () => {
    const r = spawnSync(process.execPath, [join(QUIZ, 'scripts', 'gen-kpop-icons.mjs'), '--site', 'hub', '--check'], { encoding: 'utf8' });
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
  });
});
