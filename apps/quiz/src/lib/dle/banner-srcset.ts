// SEO-2 A3-10: the srcset of the banner of a daily game page (the LCP image, fetchPriority high). The admin pipeline stores two files, 400 and 1920 wide, so a phone of 390 px at
// DPR 3 (about 1170 px wanted) took the 1920 one. The sizes in between come from the image optimizer of the site (/_next/image, the widths of next.config.ts deviceSizes), made
// once per width and kept a year: no new file to upload. Only a URL the optimizer accepts (lib/image-hosts.ts, the same list as next.config.ts remotePatterns) gets them;
// any other keeps the two stored files, as before.
import { isConfiguredImageHost } from '@/lib/image-hosts';

/** Widths of the optimizer (a subset of next.config.ts images.deviceSizes: any other width is a 400 answer). */
export const BANNER_WIDTHS = [640, 828, 1200] as const;

export const BANNER_SIZES = '100vw';

export function bannerSrcSet(b: { readonly src: string; readonly mid: string | null }): string | undefined {
  const optimized = /^https:\/\//.test(b.src) && isConfiguredImageHost(b.src)
    ? BANNER_WIDTHS.map((w) => `/_next/image?url=${encodeURIComponent(b.src)}&w=${w}&q=75 ${w}w`)
    : [];
  if (!b.mid && optimized.length === 0) return undefined;
  return [...(b.mid ? [`${b.mid} 400w`] : []), ...optimized, `${b.src} 1920w`].join(', ');
}
