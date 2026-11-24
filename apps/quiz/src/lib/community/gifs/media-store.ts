// COMMUNITY-1 lane B, GIFs (plan 17.6): the media rows. The media route reads `cm_gif_media` with the service role and the
// writes refresh a stale row. Two implementations: the Supabase table (production) and the fake store's array (tests, local).

import type { CmGifMediaRow } from '../contract.types';
import type { GifProvider } from '../types';
import type { FakeCommunity } from '../fake-store';

export interface MediaStore {
  get(provider: GifProvider, gifId: string): Promise<CmGifMediaRow | null>;
  /** Upstream said 404 or 410: the row is gone. */
  markGone(provider: GifProvider, gifId: string, at: string): Promise<void>;
}

export function fakeMediaStore(store: FakeCommunity): MediaStore {
  return {
    async get(provider, gifId) { return store.gifMedia.find((g) => g.provider === provider && g.gif_id === gifId) ?? null; },
    async markGone(provider, gifId, at) { const r = store.gifMedia.find((g) => g.provider === provider && g.gif_id === gifId); if (r) r.gone_at = at; },
  };
}

export async function supabaseMediaStore(): Promise<MediaStore> {
  const { createServiceRoleClient } = await import('@/lib/supabase/server');
  const db = createServiceRoleClient();
  return {
    async get(provider, gifId) {
      const { data, error } = await db.from('cm_gif_media').select('*').eq('provider', provider).eq('gif_id', gifId).limit(1).maybeSingle();
      if (error) return null;
      return (data as CmGifMediaRow | null) ?? null;
    },
    async markGone(provider, gifId, at) {
      await db.from('cm_gif_media').update({ gone_at: at }).eq('provider', provider).eq('gif_id', gifId);
    },
  };
}
