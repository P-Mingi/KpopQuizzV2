// SEO-2 P1 (rulebook 0 and 6.5: CC-licensed images only with a visible credit; CR-021 of 2026-11-02: /credits is the one place a credit is
// printed). The group photos kpopquiz.org shows are the Wikimedia Commons files of group-photo-credits.ts (groupPhotoUrl puts them
// first), all CC BY or CC BY-SA, and the 33 group files of public/idols, whose source is not recorded and which are not credited here.
// The Commons credits live in the code, not in the stored rows /credits reads, so the page never listed
// them: this module turns each one the site actually serves into a line of the Groups section. Pure, no import of a read: the caller passes
// the names of the groups table (rule 2.5), and a group it does not name is left out. Both sites list them: kpopquiz.org, and the hub since
// the owner's answer of 2026-12-07 (SEO-2A answers point 5, R2-08: the hub home shows them too; names read by ./kpop-group-names.ts).

import { GROUP_PHOTO_CREDITS } from '@/lib/ux-v1/a0/group-photo-credits';
import { groupPhotoUrl } from '@/lib/ux-v1/a0/group-photos';

import type { PublicPicture } from '@/lib/photos/public-read';

/** The slugs whose credited Commons photo the site serves now (none without the Storage address). */
export function servedGroupPhotoSlugs(): string[] {
  return Object.keys(GROUP_PHOTO_CREDITS).filter((slug) => groupPhotoUrl(slug) !== null).sort();
}

/** A CC BY or CC BY-SA licence written "CC BY-SA 4.0" as the licence code of the credit lines, or null for anything else. */
function licenseCode(license: string): 'cc_by' | 'cc_by_sa' | null {
  if (/^CC BY-SA \d\.\d$/.test(license)) return 'cc_by_sa';
  if (/^CC BY \d\.\d$/.test(license)) return 'cc_by';
  return null;
}

/** The credit line of each served group photo, as a picture of kind "group" (no thumbnail: the Commons file is up to 1200 px wide). */
export function groupPhotoCreditPictures(names: ReadonlyMap<string, string>): PublicPicture[] {
  const out: PublicPicture[] = [];
  for (const slug of servedGroupPhotoSlugs()) {
    const credit = GROUP_PHOTO_CREDITS[slug];
    const name = names.get(slug);
    const license = credit ? licenseCode(credit.license) : null;
    const url = groupPhotoUrl(slug);
    if (!credit || !name || !license || !url) continue;
    out.push({
      site: 'kpop', kind: 'group', slug, url, thumb: null, position: '50% 50%', name, needsCredit: true,
      sourceUrl: credit.page, author: credit.author, license, licenseNote: null, licenseUrl: credit.licenseUrl, updatedAt: '',
    });
  }
  return out;
}

/**
 * The Commons file a file page, a file URL or a file name names ("https://commons.wikimedia.org/wiki/File:A_b.jpg",
 * "https://upload.wikimedia.org/wikipedia/commons/a/ab/A_b.jpg", "File:A b.jpg", "A b.jpg"), as Commons compares names (decoded, spaces
 * as underscores, any case), or null when the text names none.
 */
export function commonsFileKey(text: string | null | undefined): string | null {
  if (typeof text !== 'string' || text.trim() === '') return null;
  let t = text.trim();
  try { t = decodeURIComponent(t); } catch { /* a malformed escape: compare the raw text */ }
  const page = /(?:^|[/:=])(?:File|Image):([^?#&]+)/i.exec(t);
  const upload = /^https?:\/\/upload\.wikimedia\.org\/.+\/([^/?#]+)$/i.exec(t);
  const bare = /^[^/?#:]+\.[a-z0-9]{2,5}$/i.test(t) ? t : null;
  const name = page?.[1] ?? upload?.[1] ?? bare;
  return name ? name.trim().replace(/\s+/g, '_').toLowerCase() : null;
}

/**
 * The credit lines of the served group photos that no stored picture already credits. The same Commons file (by its file page, its file
 * URL or its file name) is listed once, as the stored row. A stored picture of the same group that is another file stays beside it: the
 * stored group rows (whose slug is the group's id, migration 022) are another photo, shown elsewhere (the Kpopdle group tiles), with its
 * own credit.
 */
export function groupPhotoCreditPicturesBeside(stored: readonly PublicPicture[], names: ReadonlyMap<string, string>): PublicPicture[] {
  const files = new Set<string>();
  for (const p of stored) {
    if (p.kind !== 'group') continue;
    for (const k of [commonsFileKey(p.sourceUrl), commonsFileKey(p.commonsFile)]) if (k) files.add(k);
  }
  return groupPhotoCreditPictures(names).filter((p) => {
    const k = commonsFileKey(p.sourceUrl);
    return !k || !files.has(k);
  });
}
