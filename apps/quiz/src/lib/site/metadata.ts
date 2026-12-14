// Run O1, lane B1. The root layout's metadata and viewport, by site.
//
// kpop keeps exactly the object app/layout.tsx holds today (passed in, returned as it is: the
// kpop build renders the same bytes). anime and hub get a root that carries their own brand only:
// no K-pop description, keywords, authors, Pinterest verification tag or kpop origin
// (F0 report, slice 13: the spike layout had to reset them; this removes the need).

import { adsenseMetaOther } from './adsense';
import { withBasePath } from './base-path';
import { KPOP_THEME_COLOR } from './kpop';
import { SITE } from './registry';

import type { Metadata, Viewport } from 'next';
import type { SiteConfig } from './types';

/**
 * The icons of bunnyverse.org (owner decision D-133, BRAND-OG.md 1.3): the pink rabbit. Google wants a square that is a multiple of 48, at a stable URL,
 * linked from the home page: icon-192.png (4 x 48). The hub is served at the root, so the addresses carry no base path.
 */
const HUB_ICONS: NonNullable<Metadata['icons']> = {
  icon: [
    { url: '/favicon.ico', sizes: '16x16 32x32 48x48' },
    { url: '/brand/hub/icon-192.png', sizes: '192x192', type: 'image/png' },
    { url: '/brand/hub/favicon.svg', type: 'image/svg+xml' },
  ],
  apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
};

/**
 * The root metadata of `site`. `kpopMetadata` is the kpop object of app/layout.tsx, returned
 * untouched on the kpop build; every other site gets a root built from its registry entry.
 */
export function siteRootMetadata(kpopMetadata: Metadata, site: SiteConfig = SITE): Metadata {
  // Launch polish, lane ADS: the AdSense site verification tag, from NEXT_PUBLIC_ADSENSE_PUB_ID alone (no ad flag): see lib/site/adsense.ts. The hub,
  // and kpopquiz.org since LAUNCH-POLISH-2 E (2026-11-23): with the variable unset the kpop object is returned untouched (the same bytes).
  const other = site.id === 'hub' || site.id === 'kpop' ? adsenseMetaOther(process.env.NEXT_PUBLIC_ADSENSE_PUB_ID) : {};
  if (site.id === 'kpop') {
    if (Object.keys(other).length === 0) return kpopMetadata;
    return { ...kpopMetadata, other: { ...((kpopMetadata.other as Record<string, string> | undefined) ?? {}), ...other } };
  }
  const image = { url: site.brand.ogTemplate, width: 1200, height: 630, alt: site.brand.name };
  return {
    metadataBase: new URL(site.url),
    title: { default: site.brand.name, template: site.seo.titleTemplate },
    formatDetection: { telephone: false },
    openGraph: { type: 'website', siteName: site.brand.name, images: [image] },
    twitter: { card: 'summary_large_image', images: [site.brand.ogTemplate] },
    // Next writes icon and manifest URLs as they are (no metadataBase): the anime build serves them under its base path.
    icons: site.id === 'hub' ? HUB_ICONS : { icon: [{ url: withBasePath(site.brand.favicon), type: 'image/svg+xml' }] },
    manifest: withBasePath('/site.webmanifest'),
    ...(Object.keys(other).length > 0 ? { other } : {}),
  };
}

/** The root viewport: kpop keeps its two literals, the others use the `page` token of their theme; every site covers the whole screen (UX-1 Q12). */
export function siteViewport(site: SiteConfig = SITE): Viewport {
  const light = site.id === 'kpop' ? KPOP_THEME_COLOR.light : site.theme.light.page ?? KPOP_THEME_COLOR.light;
  const dark = site.id === 'kpop' ? KPOP_THEME_COLOR.dark : site.theme.dark.page ?? KPOP_THEME_COLOR.dark;
  return {
    colorScheme: 'light dark',
    // UX-1 Q12 (MO9): without cover, iOS answers 0 for every env(safe-area-inset-*) the bars already read.
    viewportFit: 'cover',
    themeColor: [
      { media: '(prefers-color-scheme: light)', color: light },
      { media: '(prefers-color-scheme: dark)', color: dark },
    ],
  };
}
