// CM-1b MOD4 and MOD5: the names a community legal text needs, and the one function that fills them in. The texts of terms.ts and privacy.ts are
// templates with these tokens; docs/community/LEGAL-DRAFTS.md holds the templates word for word, so counsel reads what the code holds.
//   {site}        the brand of the site the page is on (KpopQuiz, OtakuQuiz, Bunnyverse)
//   {sites}       the three brands, "KpopQuiz, OtakuQuiz and Bunnyverse"
//   {email}       the one mailbox the sites publish
//   {rules_url}   the community rules page of this site
//   {report_url}  the public notice form of this site
//   {legal_url}   the legal notice of this site (it names the point of contact of the Digital Services Act)

import { siteAddress } from '@/lib/site/brand';
import { MAILBOX, REGISTRY } from '@/lib/site/registry';
import { SITE_IDS } from '@/lib/site/types';

import type { SiteConfig } from '@/lib/site/types';

export interface LegalNames {
  readonly site: string;
  readonly sites: string;
  readonly email: string;
  readonly rulesUrl: string;
  readonly reportUrl: string;
  readonly legalUrl: string;
}

export interface LegalSection {
  /** The heading, without a number: the page numbers its own sections. */
  readonly heading: string;
  /** Paragraph templates, in reading order. */
  readonly paragraphs: readonly string[];
}

function andList(names: readonly string[]): string {
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : (names[0] ?? '');
}

/** The names of a site: its brand, the three brands, the mailbox, and the address of its rules page, notice form and legal notice. */
export function legalNamesFor(site: SiteConfig): LegalNames {
  return {
    site: site.brand.name,
    sites: andList(SITE_IDS.map((id) => REGISTRY[id].brand.name)),
    email: MAILBOX,
    rulesUrl: `${siteAddress(site)}/community/rules`,
    reportUrl: `${siteAddress(site)}/community/report`,
    legalUrl: `${siteAddress(site)}/legal`,
  };
}

/** Fills the tokens of a template. A token that is not known stays as written, which the tests catch. */
export function fill(template: string, n: LegalNames): string {
  return template
    .replaceAll('{site}', n.site)
    .replaceAll('{sites}', n.sites)
    .replaceAll('{email}', n.email)
    .replaceAll('{rules_url}', n.rulesUrl)
    .replaceAll('{report_url}', n.reportUrl)
    .replaceAll('{legal_url}', n.legalUrl);
}

/** The sections of a list of templates, filled. */
export function fillSections(sections: readonly LegalSection[], n: LegalNames): LegalSection[] {
  return sections.map((s) => ({ heading: fill(s.heading, n), paragraphs: s.paragraphs.map((p) => fill(p, n)) }));
}
