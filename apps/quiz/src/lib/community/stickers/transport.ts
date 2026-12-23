// COMMUNITY-V2 CM-3b: how the picker reads the server. Three calls, all through a transport so a test (or the room) can swap it:
//   list: the 16 stickers, open or locked for the viewer (cm_sticker_list)
//   sync: write the unlocks just earned, return them and the progress of the others (cm_sticker_sync, service role: a route calls it)
//   seen: the member opened a new sticker (cm_sticker_seen)
// The routes behind `fetchStickerTransport` belong to the server lot of CM-3 (they are not in this lane): until they exist the calls
// answer a 404 and the picker shows its error state with Try again.

import { withBasePath } from '@/lib/site/base-path';

import { parseStickerList, parseStickerSync } from './catalogue';

import type { StickerId, StickerState, StickerSync } from './catalogue';

export interface StickerTransport {
  list(): Promise<StickerState[]>;
  sync(): Promise<StickerSync>;
  seen(id: StickerId): Promise<void>;
}

export class StickerLoadError extends Error { constructor() { super('stickers'); } }

async function call(path: string, init: RequestInit): Promise<unknown> {
  let res: Response;
  try { res = await fetch(withBasePath(path), { credentials: 'same-origin', cache: 'no-store', ...init }); } catch { throw new StickerLoadError(); }
  if (!res.ok) throw new StickerLoadError();
  return res.json().catch(() => null);
}

export function fetchStickerTransport(): StickerTransport {
  return {
    async list() {
      const out = parseStickerList(await call('/api/community/stickers', { method: 'GET' }));
      if (!out) throw new StickerLoadError();
      return out;
    },
    async sync() {
      const out = parseStickerSync(await call('/api/community/stickers/sync', { method: 'POST' }));
      if (!out) throw new StickerLoadError();
      return out;
    },
    async seen(id) {
      try { await call('/api/community/stickers/seen', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) }); } catch { /* best effort: the dot stays until the next open */ }
    },
  };
}
