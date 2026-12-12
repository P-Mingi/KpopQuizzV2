import { UX_STYLESHEET_PATH } from '@/lib/ux-v1/a0/stylesheet-href';
import { SITEMAP_INDEX_PATH } from '@/lib/seo/sitemap-segments';
import { SITE, SITE_ID } from '@/lib/site/registry';

import type { MetadataRoute } from 'next';

// SEO (owner, 2026-10-13): the site-wide v1/v12 stylesheet is served from
// /api/ux-v1/a0/styles. A crawler that renders pages (Googlebot, Bingbot) must be able to
// fetch it, or it sees every page unstyled: the /api/ block below would hide it. Longest
// match wins, so these allows override the /api/ disallow.
const API_RENDER_ALLOW = ['/api/og/', UX_STYLESHEET_PATH];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        // OG image endpoints (/api/og/*) stay crawlable so Google + social can
        // fetch link-preview images; the rest of /api is blocked. Longest-match
        // wins, so the /api/og/ allow overrides the /api/ disallow.
        userAgent: '*',
        allow: ['/', ...API_RENDER_ALLOW],
        // SEO P2.2: /admin /settings /onboarding are already noindex, but the
        // generic crawler was still free to crawl them (only the AI-bot rules below
        // blocked them). Disallow them for * too so Googlebot does not spend crawl
        // budget on gated, non-indexable pages.
        disallow: ['/api/', '/auth/', '/admin/', '/settings/', '/onboarding/'],
      },
      {
        // Launch polish, lane ADS: Google's crawlers named explicitly, so AdSense (Mediapartners-Google, which reads a page to choose its ads) and search
        // (Googlebot) never depend on how a crawler reads the * group, and no later rule can lock them out. Same rules as *.
        userAgent: 'Googlebot',
        allow: ['/', ...API_RENDER_ALLOW],
        disallow: ['/api/', '/auth/', '/admin/', '/settings/', '/onboarding/'],
      },
      {
        userAgent: 'Mediapartners-Google',
        allow: ['/', ...API_RENDER_ALLOW],
        disallow: ['/api/', '/auth/', '/admin/', '/settings/', '/onboarding/'],
      },
      {
        // SEO (owner, 2026-10-14): ChatGPT search's crawler, named explicitly so its access
        // never depends on how it reads the * group. Same rules as *.
        userAgent: 'OAI-SearchBot',
        allow: ['/', ...API_RENDER_ALLOW],
        disallow: ['/api/', '/auth/', '/admin/', '/settings/', '/onboarding/'],
      },
      {
        userAgent: 'GPTBot',
        allow: ['/', ...API_RENDER_ALLOW],
        disallow: ['/api/', '/auth/', '/admin/', '/settings/', '/onboarding/'],
      },
      {
        userAgent: 'ChatGPT-User',
        allow: ['/', ...API_RENDER_ALLOW],
        disallow: ['/api/', '/auth/', '/admin/', '/settings/', '/onboarding/'],
      },
      {
        userAgent: 'Google-Extended',
        allow: '/',
      },
      {
        userAgent: 'anthropic-ai',
        allow: ['/', ...API_RENDER_ALLOW],
        disallow: ['/api/', '/auth/', '/admin/', '/settings/', '/onboarding/'],
      },
      {
        userAgent: 'ClaudeBot',
        allow: ['/', ...API_RENDER_ALLOW],
        disallow: ['/api/', '/auth/', '/admin/', '/settings/', '/onboarding/'],
      },
      {
        userAgent: 'PerplexityBot',
        allow: ['/', ...API_RENDER_ALLOW],
        disallow: ['/api/', '/auth/', '/admin/', '/settings/', '/onboarding/'],
      },
      {
        // SEO-2 G4: the newer assistant user agents, named like the others (they fall under * and are allowed there; the groups make that explicit and independent of how a reader merges *).
        // Same rules as *: Claude-SearchBot (Anthropic search), Claude-User (a visitor's own request through Claude), Perplexity-User (a visitor's own request through Perplexity).
        userAgent: 'Claude-SearchBot',
        allow: ['/', ...API_RENDER_ALLOW],
        disallow: ['/api/', '/auth/', '/admin/', '/settings/', '/onboarding/'],
      },
      {
        userAgent: 'Claude-User',
        allow: ['/', ...API_RENDER_ALLOW],
        disallow: ['/api/', '/auth/', '/admin/', '/settings/', '/onboarding/'],
      },
      {
        userAgent: 'Perplexity-User',
        allow: ['/', ...API_RENDER_ALLOW],
        disallow: ['/api/', '/auth/', '/admin/', '/settings/', '/onboarding/'],
      },
      {
        userAgent: 'Bytespider',
        allow: ['/', ...API_RENDER_ALLOW],
        disallow: ['/api/', '/auth/', '/admin/', '/settings/', '/onboarding/'],
      },
      {
        userAgent: 'cohere-ai',
        allow: ['/', ...API_RENDER_ALLOW],
        disallow: ['/api/', '/auth/', '/admin/', '/settings/', '/onboarding/'],
      },
    ],
    // SEO-2 A7-11: the whole sitemap, then (the kpop build only: the hub and anime builds serve this file too, and have no such route) the index of its segments.
    sitemap: SITE_ID === 'kpop' ? [`${SITE.url}/sitemap.xml`, `${SITE.url}${SITEMAP_INDEX_PATH}`] : `${SITE.url}/sitemap.xml`,
  };
}
