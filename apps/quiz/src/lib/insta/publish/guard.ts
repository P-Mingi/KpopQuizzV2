// INSTA-1 lane D: the checks the publisher runs by itself just before every Meta call (I3 4.2 and 6.1 step 6), over the STORED row.
// They are deliberately small and fail closed; lane B's richer guard is chained after them in wire.ts.
//  - caption: 2,200 characters at most, 5 hashtags at most, no em dash, en dash or ellipsis, no emoji, no '@';
//  - the payload says the post's own type; a birthday carries a month and a day and nothing else;
//  - every image on a card: a Commons photo or an owner upload, a licence we accept, an author, and for BY and BY-SA the credit line in the caption;
//  - a post whose images are not allowed (a creator cover, a group mark, an MV still, a roster file) never has a field to carry one:
//    the payload types hold only an ImageCredit, and a text field that looks like a URL to an image is refused here too.
import { MAX_CAPTION, MAX_HASHTAGS, birthdayPayloadIsClean, payloadMatches } from '../contract';

import type { ImageCredit } from '../contract';
import type { InstaPostRow } from '../rows';
import type { RightsGate, RightsVerdict } from './media';

const EM = '\u2014';
const EN = '\u2013';
const ELLIPSIS = '\u2026';
// Emoji and pictographs (the planes of emoji, the dingbats, the symbols block, the variation selector and the keycap).
const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{20E3}]/u;
const ACCEPTED_LICENCES: readonly string[] = ['cc0', 'public_domain', 'cc_by', 'cc_by_sa', 'owner'];

/** The text Instagram receives: the caption, then the hashtags that are not already in it, on their own paragraph. Stories carry no caption. */
export function finalCaption(post: Pick<InstaPostRow, 'caption' | 'hashtags' | 'format'>): string {
  if (post.format === 'story') return '';
  const body = post.caption.trim();
  const lower = body.toLowerCase();
  const extra = (post.hashtags ?? [])
    .map((h) => `#${String(h).trim().replace(/^#+/, '')}`)
    .filter((h) => h.length > 1 && !lower.includes(h.toLowerCase()));
  return extra.length > 0 ? `${body}${body === '' ? '' : '\n\n'}${extra.join(' ')}` : body;
}

export function captionProblem(post: Pick<InstaPostRow, 'caption' | 'hashtags' | 'format'>): string | null {
  const text = finalCaption(post);
  if (post.format !== 'story' && text.trim() === '') return 'caption_empty';
  if ([...text].length > MAX_CAPTION) return 'caption_too_long';
  if (text.includes(EM) || text.includes(EN) || text.includes(ELLIPSIS) || text.includes('...')) return 'caption_dash_or_ellipsis';
  if (EMOJI.test(text)) return 'caption_emoji';
  if (text.includes('@')) return 'caption_mention';
  const tags = text.match(/#[\p{L}\p{N}_]+/gu) ?? [];
  if (new Set(tags.map((t) => t.toLowerCase())).size > MAX_HASHTAGS) return 'caption_hashtags';
  return null;
}

function creditsOf(post: InstaPostRow): ImageCredit[] {
  const p = post.payload as unknown as Record<string, unknown>;
  const out: ImageCredit[] = [];
  for (const key of ['image', 'photo']) {
    const v = p[key];
    if (v && typeof v === 'object') out.push(v as ImageCredit);
  }
  return out;
}

function creditProblem(c: ImageCredit, caption: string): string | null {
  if (c.kind !== 'commons' && c.kind !== 'owner_upload') return 'image_source_not_allowed';
  if (!ACCEPTED_LICENCES.includes(c.licence)) return 'image_licence';
  if (c.kind === 'owner_upload' && c.licence !== 'owner') return 'image_licence';
  if (c.kind === 'commons' && c.licence === 'owner') return 'image_licence';
  if (typeof c.author !== 'string' || c.author.trim() === '') return 'image_author';
  if ((c.licence === 'cc_by' || c.licence === 'cc_by_sa') && (typeof c.creditLine !== 'string' || c.creditLine.trim() === '' || !caption.includes(c.creditLine))) return 'image_credit_not_in_caption';
  return null;
}

/** Finds a string anywhere in the payload that is a URL to an image file (a cover, a group mark, a still): none is ever allowed in the payload. */
function hasImageUrl(v: unknown, depth = 0): boolean {
  if (typeof v === 'string') return /^https?:\/\/\S+\.(jpe?g|png|webp|gif)(\?\S*)?$/i.test(v.trim());
  if (depth > 5 || v === null || typeof v !== 'object') return false;
  for (const x of Object.values(v as Record<string, unknown>)) if (hasImageUrl(x, depth + 1)) return true;
  return false;
}

/** The built-in gate. Synchronous in substance; async to match RightsGate. */
export function builtInProblem(post: InstaPostRow): string | null {
  if (!payloadMatches(post.post_type, post.payload)) return 'payload_type';
  const p = post.payload as unknown as { type: string };
  if (p.type === 'birthday' && !birthdayPayloadIsClean(post.payload as never)) return 'birthday_not_clean';
  if (hasImageUrl(post.payload)) return 'payload_image_url';
  const cap = finalCaption(post);
  for (const c of creditsOf(post)) {
    const bad = creditProblem(c, cap);
    if (bad) return bad;
  }
  return captionProblem(post);
}

export const builtInRightsGate: RightsGate = {
  async check(post): Promise<RightsVerdict> {
    const bad = builtInProblem(post);
    return bad === null ? { ok: true } : { ok: false, reason: bad };
  },
};

/** Both gates must pass; the first refusal wins. */
export function allOf(...gates: RightsGate[]): RightsGate {
  return {
    async check(post) {
      for (const g of gates) {
        const v = await g.check(post);
        if (!v.ok) return v;
      }
      return { ok: true };
    },
  };
}

export const MAX_JPEG_BYTES = 8 * 1024 * 1024;

/** A slide the API accepts: a JPEG (magic bytes) of at most 8 MB. Width and colour space are lane B's job (it renders 1080 wide, sRGB). */
export function jpegProblem(buf: Buffer): string | null {
  if (buf.length < 100) return 'jpeg_too_small';
  if (buf[0] !== 0xff || buf[1] !== 0xd8 || buf[2] !== 0xff) return 'jpeg_not_jpeg';
  if (buf.length > MAX_JPEG_BYTES) return 'jpeg_over_8mb';
  return null;
}

/** How many slides a format takes: a Story and a single post one, a carousel 2 to 10 (Meta refuses a carousel of one). */
export function slideCountProblem(format: InstaPostRow['format'], n: number): string | null {
  if (format === 'carousel') return n >= 2 && n <= 10 ? null : 'carousel_size';
  return n === 1 ? null : 'slide_count';
}
