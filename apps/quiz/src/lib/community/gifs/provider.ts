// COMMUNITY-1 lane B, GIFs (plan 17.4, 17.15): the provider interface. Adapters return normalised items; they never see a user.

import type { GifProvider, SiteId } from '../types';

/** One GIF as an adapter normalises it. Every URL is the provider's own (https, host in the adapter's allowlist). */
export interface ProviderGif {
  id: string;
  /** Untrusted text: cleaned and filtered before it goes anywhere. */
  title: string;
  tags: string[];
  /** `g`, `pg`, ... or null when the provider does not say. */
  rating: string | null;
  w: number;
  h: number;
  thumb_url: string;
  thumb_loop_url: string;
  still_url: string;
  loop_url: string;
  webm_url: string | null;
  /** Bytes of the largest rendition we serve inline, when the provider says (the 2 MB refusal). */
  loop_bytes: number | null;
}

export interface ProviderPage { items: ProviderGif[]; next: string | null }

export interface ProviderQuery { site: SiteId; locale: 'en'; rating: 'g'; perPage: number; cursor?: string | undefined }

export interface GifAdapter {
  readonly id: GifProvider;
  search(q: string, o: ProviderQuery): Promise<ProviderPage>;
  trending(o: ProviderQuery): Promise<ProviderPage>;
  /** Re-reads one item (the 24 hour refresh of 17.4). Null when the provider no longer has it. */
  byId(id: string, site: SiteId): Promise<ProviderGif | null>;
  /** Tells the provider a GIF was blocked (17.8). No user data. Never throws. */
  report(id: string): Promise<void>;
  /** The hosts a media URL of this provider may have. */
  readonly mediaHosts: readonly string[];
}

export class ProviderError extends Error {
  constructor(readonly kind: 'timeout' | 'upstream' | 'shape', message: string = kind) { super(message); }
}
