// COMMUNITY-1 lane B, GIFs (plan 17.4): the strict payload of a GIF in a write. `{ p, id, alt?, spoiler? }` and nothing else:
// a `url`, `src`, `w` or `h` key from the client is `400 bad_shape`. Width and height come from the media row, never the client.

import { GIF_ID_RE } from '../types';
import { altHasMentionOrLink, cleanUserAlt } from './alt';
import { GIF } from '../limits';

import type { GifInput } from '../contract.types';

const KEYS = new Set(['p', 'id', 'alt', 'spoiler']);

/** The parsed input, or null when the shape is wrong in any way (the route answers `bad_shape`). */
export function parseGifInput(v: unknown): GifInput | null {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  for (const k of Object.keys(o)) if (!KEYS.has(k)) return null;
  if (o.p !== 'klipy' && o.p !== 'fixture') return null;
  if (typeof o.id !== 'string' || !GIF_ID_RE.test(o.id)) return null;
  const out: GifInput = { p: o.p, id: o.id };
  if (o.alt !== undefined) {
    if (typeof o.alt !== 'string' || o.alt.length > GIF.altMaxChars * 4) return null;
    const alt = cleanUserAlt(o.alt);
    if (altHasMentionOrLink(alt)) return null;
    if (alt) out.alt = alt;
  }
  if (o.spoiler !== undefined) {
    if (typeof o.spoiler !== 'boolean') return null;
    if (o.spoiler) out.spoiler = true;
  }
  return out;
}
