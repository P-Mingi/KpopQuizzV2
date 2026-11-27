// SEO-2 A3-10: a phone at DPR 3 gets a file near 1200 px, not the 1920 one; a banner the optimizer would refuse keeps its two stored files.
import { describe, expect, it } from 'vitest';

import { BANNER_WIDTHS, bannerSrcSet } from './banner-srcset';

const SB = 'https://abc.supabase.co/storage/v1/object/public/site/hub/b/a-1920.webp';
const MID = 'https://abc.supabase.co/storage/v1/object/public/site/hub/b/a-400.webp';

describe('bannerSrcSet', () => {
  it('lists 400, 640, 828, 1200 and 1920 wide candidates for a stored banner, in increasing width', () => {
    const set = bannerSrcSet({ src: SB, mid: MID })!;
    const widths = [...set.matchAll(/ (\d+)w(?:,|$)/g)].map((m) => Number(m[1]));
    expect(widths).toEqual([400, 640, 828, 1200, 1920]);
    expect(set.startsWith(`${MID} 400w`)).toBe(true);
    expect(set.endsWith(`${SB} 1920w`)).toBe(true);
  });

  it('the in-between widths go through the optimizer with a configured width and the encoded source', () => {
    const set = bannerSrcSet({ src: SB, mid: null })!;
    for (const w of BANNER_WIDTHS) expect(set).toContain(`/_next/image?url=${encodeURIComponent(SB)}&w=${w}&q=75 ${w}w`);
    expect(set).not.toContain('400w');
  });

  it('a source the optimizer does not accept keeps the two stored files, or no srcset at all', () => {
    const off = 'https://cdn.example.test/a-1920.webp';
    expect(bannerSrcSet({ src: off, mid: 'https://cdn.example.test/a-400.webp' })).toBe('https://cdn.example.test/a-400.webp 400w, https://cdn.example.test/a-1920.webp 1920w');
    expect(bannerSrcSet({ src: off, mid: null })).toBeUndefined();
    expect(bannerSrcSet({ src: '/local.webp', mid: null })).toBeUndefined();
  });
});
