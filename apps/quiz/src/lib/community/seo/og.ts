// COMMUNITY-1, lane C (CMC). The social tags of a community page. In Next a page's `openGraph` object REPLACES the root layout's (segment openGraph is not merged),
// so a page that sets only {title, description} loses og:image, og:site_name, og:type and og:locale, and twitter keeps a stale title. A page therefore builds its
// openGraph and twitter from the site's own root values (the same ones the root layout gives) and overrides only title, description and url.

import { siteRootMetadata } from '@/lib/site/metadata';
import { SITE } from '@/lib/site/registry';

import type { Metadata } from 'next';
import type { SiteConfig } from '@/lib/site/types';

type OpenGraph = NonNullable<Metadata['openGraph']>;
type Twitter = NonNullable<Metadata['twitter']>;

/**
 * The root openGraph and twitter of `site`. anime and hub: exactly what lib/site/metadata.ts gives their root layout. kpop: the literals of app/layout.tsx
 * (a layout file may export nothing but the metadata, so they are written here and og.test.ts reads them back from the layout source).
 */
export function rootSocial(site: SiteConfig = SITE): { openGraph: OpenGraph; twitter: Twitter } {
  if (site.id !== 'kpop') {
    const root = siteRootMetadata({}, site);
    return { openGraph: (root.openGraph ?? {}) as OpenGraph, twitter: (root.twitter ?? {}) as Twitter };
  }
  const title = 'KpopQuiz - Play K-pop Quizzes Made by Fans for Fans';
  const description = 'Play and create K-pop quizzes about BTS, BLACKPINK, Stray Kids, aespa, NewJeans and many more groups. Made by real fans, played by thousands.';
  return {
    openGraph: { type: 'website', locale: 'en_US', siteName: site.brand.name, title, description, images: [{ url: site.brand.ogTemplate, width: 1200, height: 630, alt: title }] },
    twitter: { card: 'summary_large_image', title, description, images: [site.brand.ogTemplate] },
  };
}

/** openGraph and twitter of a page: the root's values, with the page's title, description (when it has one) and url. */
export function pageSocial(o: { title: string; description?: string | undefined; path: string; type?: 'article' | undefined }, site: SiteConfig = SITE): { openGraph: OpenGraph; twitter: Twitter } {
  const root = rootSocial(site);
  const description = o.description ? { description: o.description } : {};
  return {
    openGraph: { ...root.openGraph, ...(o.type ? { type: o.type } : {}), title: o.title, ...description, url: o.path } as OpenGraph,
    twitter: { ...root.twitter, title: o.title, ...description } as Twitter,
  };
}
