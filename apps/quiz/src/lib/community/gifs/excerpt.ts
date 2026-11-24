// COMMUNITY-1 lane B, GIFs (plan 17.7): the excerpt of a message or comment that carries a GIF.
// GIF only: "sent a GIF" after the handle. Text and GIF: the text excerpt then " · GIF". Never media, never a URL.

import type { GifStored } from '../contract.types';

export const GIF_EXCERPT = 'sent a GIF';

/** The excerpt of an item, or null when it has neither text nor a (live) GIF. `handle` is without the `@`. */
export function gifExcerpt(opts: { handle?: string | null; text?: string | null; gif?: GifStored | null; max?: number }): string | null {
  const max = opts.max ?? 80;
  const text = (opts.text ?? '').replace(/\s+/g, ' ').trim();
  const hasGif = !!opts.gif && !('removed' in opts.gif);
  const clip = text.length > max ? `${text.slice(0, max - 1).trimEnd()}...` : text;
  if (hasGif && !text) return opts.handle ? `@${opts.handle} ${GIF_EXCERPT}` : GIF_EXCERPT;
  if (hasGif) return `${clip} · GIF`;
  return text ? clip : null;
}

/** The pin bar line: "Pinned: GIF · {alt}" for a GIF-only message, else the text. */
export function pinText(opts: { text?: string | null; gif?: GifStored | null; alt?: string | null; max?: number }): string {
  const text = (opts.text ?? '').replace(/\s+/g, ' ').trim();
  const max = opts.max ?? 80;
  if (text) return text.length > max ? `${text.slice(0, max - 1).trimEnd()}...` : text;
  if (opts.gif && !('removed' in opts.gif)) return `GIF · ${(opts.alt ?? opts.gif.alt ?? 'GIF').trim() || 'GIF'}`;
  if (opts.gif && 'removed' in opts.gif) return 'GIF removed';
  return '';
}
