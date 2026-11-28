// SEO-2 P1 (rulebook 0 and 6.5: CC-licensed images only with a visible credit; CR-021 of 2026-11-02: /credits is the one place a credit is
// printed). The group photos kpopquiz.org shows are the Wikimedia Commons files of group-photo-credits.ts (groupPhotoUrl serves no other
// since SEO-2 A7-04), all CC BY or CC BY-SA. Their credits live in the code, not in the stored rows /credits reads, so the page never listed
// them: this module turns each one the site actually serves into a line of the Groups section. Pure, no import of a read: the caller passes
// the names of the groups table (rule 2.5), and a group it does not name is left out.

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
