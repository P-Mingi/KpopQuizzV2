// Metadata of the five safety pages, one place for the three sites (kpop, the anime twin and the hub copy import the same functions).
// Titles carry no brand (the site's title template adds it). Descriptions are 120 to 160 characters.

import { pageSocial } from '@/lib/community/seo/og';
import { robotsFor } from '@/lib/site/indexing';

import type { Metadata } from 'next';

export const RULES_PATH = '/community/rules';

export function rulesDescription(brand: string): string {
  return `The 10 community rules of ${brand}, how we enforce them, how to appeal a decision, who moderates and our monthly moderation numbers.`;
}

/**
 * The rules page is a trust page: indexable, follow (the sister sites follow `INDEXING_OPEN`). og:title and twitter:title are the page title, and the root's
 * og:image, og:site_name, og:type and og:locale stay (a page `openGraph` replaces the root's in Next 16, so `pageSocial` rebuilds it from the root values).
 */
export function rulesMetadata(brand: string, indexable: boolean = true): Metadata {
  const title = 'Community rules';
  const description = rulesDescription(brand);
  // CM-1b REG2: one indexable rules URL per domain. The anime copy (bunnyverse.org/anime/community/rules) is noindex, follow; the hub copy is the indexable one.
  return { title, description, alternates: { canonical: RULES_PATH }, robots: robotsFor(indexable, true), ...pageSocial({ title, description, path: RULES_PATH }) };
}

/** The public notice form: noindex, follow. */
export function reportMetadata(brand: string): Metadata {
  const title = 'Report content';
  const description = `Report content on ${brand} that breaks the community rules or the law. Anyone can send a notice, signed in or not, and a person reads every one.`;
  return { title, description, alternates: { canonical: '/community/report' }, robots: { index: false, follow: true }, ...pageSocial({ title, description, path: '/community/report' }) };
}

/** A notice is private to its fan: noindex, nofollow. */
export function noticeMetadata(brand: string): Metadata {
  return { title: 'Moderation notice', description: `A moderation notice on ${brand}, visible only to the fan it is about.`, robots: { index: false, follow: false } };
}

export function applyMetadata(brand: string): Metadata {
  return { title: 'Apply to moderate', description: `Apply to help moderate a fan space on ${brand}. Volunteer fans, 18 or older, about two hours a week, trained first.`, robots: { index: false, follow: false } };
}
