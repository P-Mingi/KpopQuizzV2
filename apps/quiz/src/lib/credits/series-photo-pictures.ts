// NETLINKS-1 (run O1): the hub home shows the OtakuQuiz series photos on its Hot right now panel (lib/site/hub/home-photo.ts: the owner's upload
// first, else the bundled photo). Their credits live on OtakuQuiz's /credits (CR-021); the hub's /credits and /fr/credits list the same ones, as
// pictures of kind "series" in the Anime series section. Only the photos that ask for a credit (CC BY, CC BY-SA); a bundled photo the owner
// replaced is left out; a series a stored row already credits is listed once, as that row. Pure: the caller passes the reads.

import { LICENSE_LABEL } from '@/lib/anime/entity-images-rules';

import type { OwnerCreditRow } from '@/lib/anime/entity-images-rules';
import type { SeriesImageCredit } from '@/lib/anime/series-images';
import type { PublicPicture } from '@/lib/photos/public-read';

type Code = 'cc_by' | 'cc_by_sa';

/** A licence written "CC BY", "CC BY 4.0", "CC BY-SA" or "CC BY-SA 4.0" as its code, or null for anything else (no credit asked). */
function codeOf(license: string): Code | null {
  if (/^CC BY-SA( \d\.\d)?$/.test(license)) return 'cc_by_sa';
  if (/^CC BY( \d\.\d)?$/.test(license)) return 'cc_by';
  return null;
}

function picture(slug: string, name: string, license: Code, sourceUrl: string | null, author: string, licenseUrl: string | null): PublicPicture {
  return {
    site: 'anime', kind: 'series', slug, url: '', thumb: null, position: '50% 50%', name, needsCredit: true,
    sourceUrl, author, license, licenseNote: null, licenseUrl, updatedAt: '',
  };
}

/** The credit lines of the series photos of OtakuQuiz that no stored picture of kind "series" already credits. */
export function seriesCreditPicturesBeside(
  stored: readonly PublicPicture[],
  owner: readonly OwnerCreditRow[],
  bundled: Readonly<Record<string, SeriesImageCredit>>,
): PublicPicture[] {
  const have = new Set(stored.filter((p) => p.kind === 'series').map((p) => p.slug));
  const out: PublicPicture[] = [];
  const ownerSeries = new Set<string>();
  for (const o of owner) {
    if (o.kind !== 'series') continue;
    ownerSeries.add(o.slug);
    const code = o.credited ? codeOf(o.license) : null;
    if (!code || have.has(o.slug) || !LICENSE_LABEL[code]) continue;
    out.push(picture(o.slug, o.name, code, o.sourceUrl, o.author, o.licenseUrl));
  }
  for (const [slug, c] of Object.entries(bundled)) {
    const code = c.attributionRequired ? codeOf(c.license) : null;
    if (!code || have.has(slug) || ownerSeries.has(slug)) continue;
    out.push(picture(slug, c.name, code, c.sourceUrl, c.author, c.licenseUrl));
  }
  return out;
}
