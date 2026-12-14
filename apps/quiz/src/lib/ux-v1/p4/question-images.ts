// UX-1 T3 (prototype A): the timer of a question starts once its pictures are on screen, and the pictures come smaller.
//
// Same pictures, smaller files: a picture on a host the site's image optimizer accepts (lib/image-hosts.ts, the list of
// next.config.ts remotePatterns) is asked from /_next/image, which answers AVIF or WebP at the width the tile needs
// (MO5: a 848 x 902 JPEG of 118 KB for a tile drawn at 169 px). The widths are the ones next.config.ts already allows
// (imageSizes 220, deviceSizes 640 / 750 / 1080): the prototype's 360 px is not one of them, and adding it would change
// the srcset of every next/image of the site. Any other host, a relative path, or an optimizer error keeps the file as it
// is (the <img> falls back to it on error). Nothing is hidden or replaced.
import { isConfiguredImageHost } from '@/lib/image-hosts';
import { isUnrecordedPhoto } from '@/lib/ux-v1/a0/unrecorded-photos';

import type { QuestionData } from './engine';

/** The 2 x 2 photo tiles: 169 px on a 390 px phone (338 px at 2x), about 290 px in the 600 px column. */
export const TILE_WIDTHS = [220, 640] as const;
export const TILE_SIZES = '(max-width: 640px) 46vw, 290px';
/** The one picture of an image question: the column's width. */
export const QIMG_WIDTHS = [640, 750, 1080] as const;
export const QIMG_SIZES = '(max-width: 640px) 100vw, 600px';
/** The prototype's ceiling: a broken or slow picture never holds the timer longer than this. */
export const READY_CAP_MS = 2500;

export interface ShownImage { src: string; srcSet?: string; sizes?: string; original: string }

const opt = (base: string, url: string, w: number): string => `${base}/_next/image?url=${encodeURIComponent(url)}&w=${w}&q=75`;

/** The picture as the game draws it: through the optimizer when its host allows, else the file itself. */
export function shownImage(url: string, widths: readonly number[], sizes: string, base = ''): ShownImage {
  if (!/^https:\/\//.test(url) || !isConfiguredImageHost(url)) return { src: url, original: url };
  return {
    src: opt(base, url, widths[widths.length - 1]!),
    srcSet: widths.map((w) => `${opt(base, url, w)} ${w}w`).join(', '),
    sizes,
    original: url,
  };
}

/** The pictures a question shows (the ones game.tsx draws), as drawn. Empty: the question is ready at once. */
export function questionImages(q: QuestionData | undefined, quizType: string, base = ''): ShownImage[] {
  if (!q) return [];
  if (quizType === 'image') {
    return q.image_url && !isUnrecordedPhoto(q.image_url) ? [shownImage(q.image_url, QIMG_WIDTHS, QIMG_SIZES, base)] : [];
  }
  if (quizType === 'intruder') {
    const opts = (q.options ?? []) as unknown as Array<{ image_url?: string | null } | string>;
    return opts
      .map((o) => (typeof o === 'object' && o && o.image_url && !isUnrecordedPhoto(o.image_url) ? o.image_url : null))
      .filter((u): u is string => Boolean(u))
      .map((u) => shownImage(u, TILE_WIDTHS, TILE_SIZES, base));
  }
  return [];
}

/** Pictures already decoded in this page (loaded during the question before): their question is ready at once, no flash. */
const decoded = new Set<string>();
export function allDecoded(list: readonly ShownImage[]): boolean {
  return list.length > 0 && list.every((s) => decoded.has(s.original));
}

/**
 * Loads and decodes the pictures the way the <img> will ask them (same srcset and sizes, so the same file comes from the
 * cache), and resolves when all are decoded, failed, or after the cap. Never rejects.
 */
export function preloadImages(list: readonly ShownImage[], capMs: number = READY_CAP_MS): Promise<void> {
  if (typeof window === 'undefined' || list.length === 0) return Promise.resolve();
  const one = (s: ShownImage): Promise<void> => new Promise<void>((resolve) => {
    const img = new Image();
    let tried = false;
    const done = (): void => resolve();
    const ok = (): void => { decoded.add(s.original); resolve(); };
    img.onerror = () => {
      // the optimizer refused it: the <img> falls back to the file, so wait for the file
      if (!tried && s.src !== s.original) { tried = true; img.removeAttribute('srcset'); img.src = s.original; return; }
      done();
    };
    img.onload = () => { (img.decode ? img.decode() : Promise.resolve()).then(ok, done); };
    if (s.sizes) img.sizes = s.sizes;
    if (s.srcSet) img.srcset = s.srcSet;
    img.src = s.src;
  });
  return Promise.race([
    Promise.all(list.map(one)).then(() => undefined),
    new Promise<void>((resolve) => { window.setTimeout(resolve, capMs); }),
  ]);
}
