// COMMUNITY-1 lane B, GIFs (plan 17.2 to 17.6, 17.12). One place for the constants of the provider layer.
// The numbers that also sit in `limits.ts` (`GIF`) are read from there, never copied.

import { withBasePath } from '@/lib/site/base-path';
import { GIF } from '../limits';

import type { SiteId } from '../types';

/** 17.4 step 5: the cache lifetime of a provider answer. K-G2 may force 0: change this one constant. */
export const GIF_RESULT_TTL_S = { search: GIF.resultTtlSeconds.search, trending: GIF.resultTtlSeconds.trending } as const;

/** 17.2: a constant per site, never a user id, email, IP, cookie or user agent. */
export const CUSTOMER_ID: Readonly<Record<SiteId, string>> = { kpop: 'bunnyverse-kpop', anime: 'bunnyverse-anime', hub: 'bunnyverse-hub' };

export const PROVIDER_TIMEOUT_MS = 5000;
export const MEDIA_TIMEOUT_MS = 5000;
/** 17.6 step 4: the proxy cuts a stream above this. */
export const MEDIA_MAX_BYTES = 4 * 1024 * 1024;
/** 17.12: a rendition above this is refused (the whole item is dropped from results). */
export const LOOP_MAX_BYTES = GIF.mediaMaxBytes;

export const RENDITIONS = ['thumb', 'thumb-loop', 'still', 'loop', 'loop-webm'] as const;
export type Rendition = (typeof RENDITIONS)[number];
export const isRendition = (v: string): v is Rendition => (RENDITIONS as readonly string[]).includes(v);

export const MEDIA_CONTENT_TYPES = ['video/mp4', 'video/webm', 'image/jpeg', 'image/webp', 'image/png'] as const;

/** The path of one rendition on our own origin: the only URL a browser ever loads (17.6). */
export function mediaPath(provider: string, id: string, rendition: Rendition): string {
  return withBasePath(`/api/community/gifs/m/${provider}/${id}/${rendition}`);
}

/** 17.4: the fixed category chips are our own words. */
export const GIF_CHIPS: readonly string[] = GIF.chips;

export const SEARCH_MIN = GIF.searchQueryMin;
export const SEARCH_MAX = GIF.searchQueryMax;
export const PER_PAGE = GIF.perPage;
export const MIN_BEFORE_NEXT = GIF.minResultsBeforeNextPage;
/** The blocklist is kept this long in a function instance (17.4 step 8). */
export const BLOCKLIST_TTL_MS = GIF.blocklistCacheSeconds * 1000;
