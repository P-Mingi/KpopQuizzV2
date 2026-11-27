// Lot BRAND-OG-1 (BRAND-OG.md 2.3, the 560 x 560 centre of the 120 px crop): a long series name or quiz title stays inside the centre square, and the chip and the pill have their Inter 800.
// Renders the real tree with next/og (satori) and measures the bright pixels of the title band.
import { createRequire } from 'node:module';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { ogFonts, rabbitDataUri } from './assets';
import { bigMarkTree } from './big-mark';
import { ogFamily } from './families';

import type { FamilyData, FamilyId } from './families';

const ROOT = process.cwd();
const require = createRequire(join(ROOT, 'package.json'));

/** Bright pixels of a real render: the x extent of the title band, and the y extent of the whole centre column (x 285 to 915, so the wings' address and chip stay out). */
async function extents(id: FamilyId, data: FamilyData): Promise<{ x: [number, number]; y: [number, number] }> {
  const sharp = require('sharp');
  const { ImageResponse } = await import(/* @vite-ignore */ require.resolve('next/og'));
  const res = new ImageResponse(bigMarkTree(ogFamily(id, data), { rabbit: rabbitDataUri(ROOT) }), { width: 1200, height: 630, fonts: ogFonts(ROOT).map((f) => ({ ...f })) });
  const { data: px } = await sharp(Buffer.from(await res.arrayBuffer())).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let lo = 1e9, hi = -1, top = 1e9, bottom = -1;
  const bright = (i: number): boolean => px[i] > 235 && px[i + 1] > 200 && px[i + 2] > 170;
  for (let y = 250; y < 520; y++) for (let x = 0; x < 1200; x++) {
    if (bright((y * 1200 + x) * 4)) { lo = Math.min(lo, x); hi = Math.max(hi, x); }
  }
  for (let y = 0; y < 630; y++) for (let x = 285; x < 915; x++) {
    if (bright((y * 1200 + x) * 4)) { top = Math.min(top, y); bottom = Math.max(bottom, y); }
  }
  return { x: [lo, hi], y: [top, bottom] };
}

async function titleSpan(id: FamilyId, data: FamilyData): Promise<[number, number]> {
  return (await extents(id, data)).x;
}

describe('the centre square of the 120 px crop (x 285 to 915)', () => {
  it.each(['One Piece', 'Demon Slayer', 'Jujutsu Kaisen', 'Hunter x Hunter', 'My Hero Academia', "JoJo's Bizarre Adventure", 'Fullmetal Alchemist: Brotherhood'])('series hub "%s"', async (name) => {
    const [lo, hi] = await titleSpan('anime-series', { name, quizCount: 3 });
    expect(lo).toBeGreaterThanOrEqual(285);
    expect(hi).toBeLessThanOrEqual(915);
  }, 30000);

  it.each(['Who said it? Naruto edition', 'Kimetsu no Yaiba characters', 'Guess the One Piece character from their silhouette', 'Guess the One Piece character from their silhouette in this very long quiz title ok'])('quiz "%s"', async (title) => {
    const [lo, hi] = await titleSpan('anime-quiz', { title, questionCount: 10 });
    expect(lo).toBeGreaterThanOrEqual(285);
    expect(hi).toBeLessThanOrEqual(915);
  }, 30000);

  it.each([
    'Match every Jujutsu Kaisen sorcerer with their cursed technique',
    'Name every Attack on Titan character who appeared in Season One',
    'Which Demon Slayer Hashira would you be based on your zodiac sign',
    'Guess the One Piece character from their silhouette',
    'WHO WANTS MORE MEGUMI MOMENTS WITH WHOLE WORLD WONDER MAGIC WARS',
    'WWWWWWWWWWWWWWWW WWWWWWWWWWWWWWWW WWWWWWWWWWWWWWWW WWWWWWWWWWWWWWW',
    'ŴŴŴŴŴŴŴŴŴŴŴŴŴŴ',
    'Ŵŵ Ŵŵ ŴŴŴŴŴŴŴŴŴŴŴŴ ŴŴŴŴŴŴŴŴŴŴŴŴŴ ŴŴŴŴŴŴŴŴŴŴŴŴŴŴ ŴŴŴŴŴŴŴŴŴŴŴŴ',
  ])('long quiz title "%s" sits inside x 320 to 880 and the square', async (title) => {
    const { x, y } = await extents('anime-quiz', { title, questionCount: 10 });
    expect(x[0]).toBeGreaterThanOrEqual(320);
    expect(x[1]).toBeLessThanOrEqual(880);
    expect(y[0]).toBeGreaterThanOrEqual(35);
    expect(y[1]).toBeLessThanOrEqual(595);
  }, 30000);

  it.each([
    'Fullmetal Alchemist: Brotherhood and friends of the long road',
    'WHO WANTS MORE MEGUMI MOMENTS WITH WHOLE WORLD WONDER MAGIC WARS',
    'Mobile Suit Gundam The Witch from Mercury Season Two',
    'Kaguya-sama: Love Is War - The First Kiss That Never Ends',
    'ŴŴŴŴŴŴŴŴŴŴ',
  ])('long series name "%s" sits inside x 320 to 880 and the square', async (name) => {
    const { x, y } = await extents('anime-series', { name, quizCount: 12 });
    expect(x[0]).toBeGreaterThanOrEqual(320);
    expect(x[1]).toBeLessThanOrEqual(880);
    expect(y[0]).toBeGreaterThanOrEqual(35);
    expect(y[1]).toBeLessThanOrEqual(595);
  }, 30000);

  it('the validated examples keep their sizes', () => {
    expect(ogFamily('anime-series', { name: 'One Piece' }).title.size).toBe(100);
    expect(ogFamily('anime-quiz', { title: 'Who said it? Naruto edition' }).title.size).toBe(78);
  });
});

describe('the faces', () => {
  it('Inter 800 is loaded for the chip and the pill', () => {
    expect(ogFonts(ROOT).some((f) => f.name === 'Inter' && f.weight === 800)).toBe(true);
  });
});
