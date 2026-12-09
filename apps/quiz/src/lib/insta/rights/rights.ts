// Lot INSTA-1, lane B: the rights guard (I3 4.2). A picture may enter a post only from three places:
//  - render:  a graphic of our own (a template drawn by the renderer, the mascot, the rabbit art);
//  - commons: a Wikimedia Commons photo with a verified free licence and its author, credited in the caption;
//  - owner:   a photo the owner uploaded herself, with her written attestation that it is hers (and that no minor is on it).
// Everything else is refused: a creator's quiz cover, a group logo, any file of public/idols or of the idol photo bucket, any bare URL.
// The function never reads a file or the network: it judges a description and returns the credit line the caption must carry, or throws.

export class RightsRefused extends Error {
  readonly code: 'source_not_allowed' | 'commons_unverified' | 'owner_unattested' | 'render_input_url';
  constructor(code: RightsRefused['code'], message: string) {
    super(message);
    this.name = 'RightsRefused';
    this.code = code;
  }
}

export type CommonsLicence = 'CC0' | 'PD' | 'CC BY 2.0' | 'CC BY 3.0' | 'CC BY 4.0' | 'CC BY-SA 2.0' | 'CC BY-SA 3.0' | 'CC BY-SA 4.0';

const LICENCES: ReadonlySet<string> = new Set<CommonsLicence>(['CC0', 'PD', 'CC BY 2.0', 'CC BY 3.0', 'CC BY 4.0', 'CC BY-SA 2.0', 'CC BY-SA 3.0', 'CC BY-SA 4.0']);

export type ImageClaim =
  | { readonly source: 'render'; readonly ref: string }
  | { readonly source: 'commons'; readonly ref: string; readonly licence: string; readonly author: string | null; readonly fileTitle: string | null; readonly verified: boolean }
  | { readonly source: 'owner'; readonly ref: string; readonly attestedOwn: boolean; readonly noMinor: boolean; readonly credit: string | null }
  | { readonly source: string; readonly ref: string };

export interface RightsVerdict {
  readonly ok: true;
  readonly source: 'render' | 'commons' | 'owner';
  /** the line the caption must carry for this picture, or null when none is due */
  readonly creditLine: string | null;
  /** false for CC BY-SA: the photo may be shown but never carries overlaid text of ours */
  readonly overlayTextAllowed: boolean;
}

// Where a picture must never come from, whatever the claim says about it.
const FORBIDDEN_REF: readonly RegExp[] = [
  /(^|[\\/])idols?([\\/]|$)/i,            // public/idols/* and any idols/ folder
  /idol[-_ ]?(photo|image|picture)s?/i,   // the idol photo bucket
  /(^|[\\/])groups?[-_]?logos?([\\/.]|$)/i,
  /(^|[\\/_.-])logos?([\\/_.-]|$)/i,      // a group logo, any logo file
  /quiz[-_]?images?/i,                     // quiz-images bucket: creator uploads, covers included
  /(^|[\\/_.-])covers?([\\/_.-]|$)/i,      // a creator quiz cover
  /(^|[\\/])thumbnails?([\\/]|$)/i,
];

function refusedPlace(ref: string): boolean {
  return FORBIDDEN_REF.some((re) => re.test(ref));
}

const URL_LIKE = /^(https?:|\/\/|file:|ftp:)/i;

/** Judges one picture. Throws RightsRefused; returns the verdict otherwise. */
export function checkImageRights(claim: ImageClaim): RightsVerdict {
  if (typeof claim.ref !== 'string' || claim.ref.trim() === '') throw new RightsRefused('source_not_allowed', 'a picture needs a reference');
  if (refusedPlace(claim.ref)) throw new RightsRefused('source_not_allowed', `this place is never used in a post: ${claim.ref}`);
  switch (claim.source) {
    case 'render': {
      // Our own graphic is named by a repo asset id or a template id, never by a link.
      if (URL_LIKE.test(claim.ref)) throw new RightsRefused('render_input_url', 'a render source is an asset id, not a link');
      return { ok: true, source: 'render', creditLine: null, overlayTextAllowed: true };
    }
    case 'commons': {
      const c = claim as Extract<ImageClaim, { source: 'commons' }>;
      if (!c.verified) throw new RightsRefused('commons_unverified', 'the Commons licence was not verified');
      if (!LICENCES.has(c.licence)) throw new RightsRefused('commons_unverified', `licence not on the allow-list: ${c.licence}`);
      const needsAuthor = c.licence.startsWith('CC BY');
      if (needsAuthor && (c.author === null || c.author.trim() === '')) throw new RightsRefused('commons_unverified', 'this licence needs the author');
      if (c.licence === 'CC0' || c.licence === 'PD') {
        return { ok: true, source: 'commons', creditLine: c.author ? `Photo: ${c.author} via Wikimedia Commons` : 'Photo: Wikimedia Commons', overlayTextAllowed: true };
      }
      return { ok: true, source: 'commons', creditLine: `Photo: ${c.author} (${c.licence}) via Wikimedia Commons`, overlayTextAllowed: !c.licence.startsWith('CC BY-SA') };
    }
    case 'owner': {
      const o = claim as Extract<ImageClaim, { source: 'owner' }>;
      if (!o.attestedOwn || !o.noMinor) throw new RightsRefused('owner_unattested', 'the owner must attest the photo is hers and shows no minor');
      return { ok: true, source: 'owner', creditLine: o.credit && o.credit.trim() !== '' ? `Photo: ${o.credit.trim()}` : null, overlayTextAllowed: true };
    }
    default:
      throw new RightsRefused('source_not_allowed', `source not allowed: ${String(claim.source)}`);
  }
}
