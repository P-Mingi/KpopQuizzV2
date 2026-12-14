// COMMUNITY-1, lane C (CMC). The server HTML of a GIF block of a post (plan 17.7 and 17.11): `<figure><img alt width height></figure>`,
// no `<video>` (lane B's GifTile mounts it on the client in chat and comments). The still lives under /api/community/gifs/m/, which
// robots.txt disallows and which answers X-Robots-Tag: noindex, so a GIF is never indexed. A GIF adds 0 words, never feeds JSON-LD.
// Box: width = min(100% of the text column, 560 px), height capped at 480 px, aspect ratio from the stored w and h (CLS under 0.05).
// Tombstone: a 48 px line "GIF removed". No URL is ever stored: the src is built from provider and id only.

import type { GifStored } from '@/lib/community/contract.types';

const BASE = process.env.__NEXT_ROUTER_BASEPATH || '';
export const gifStillSrc = (p: string, id: string): string => `${BASE}/api/community/gifs/m/${encodeURIComponent(p)}/${encodeURIComponent(id)}/still`;

export function GifFigure({ gif, max = 560, maxH = 480 }: { gif: GifStored; max?: number; maxH?: number }): React.ReactElement {
  if ('removed' in gif) return <p className="cm-gif-removed cm-muted" style={{ minHeight: 48, display: 'flex', alignItems: 'center', margin: 0 }}>GIF removed</p>;
  const w = Math.min(gif.w, max);
  const h = Math.round((w * gif.h) / gif.w);
  const capped = h > maxH ? { w: Math.round((maxH * gif.w) / gif.h), h: maxH } : { w, h };
  const alt = gif.alt?.trim() ? gif.alt : 'GIF';
  return (
    <figure className="cm-gif" style={{ margin: '1em auto', width: '100%', maxWidth: capped.w, borderRadius: 12, overflow: 'hidden', background: 'var(--ux-surface)' }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={gifStillSrc(gif.p, gif.id)} width={capped.w} height={capped.h} alt={alt} loading="lazy" decoding="async" style={{ display: 'block', width: '100%', height: 'auto', aspectRatio: `${gif.w} / ${gif.h}` }} />
    </figure>
  );
}
