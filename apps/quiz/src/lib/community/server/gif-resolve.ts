// COMMUNITY-1 lane B (R-C-10, CONTRACT.md decision 18): a write that carries a GIF whose media row is older than 24 hours is refused by the RPC
// (`gif_invalid`). The route of another lane calls `reresolveGif` and retries once; `withFreshGif` is that loop.

import { ensureFreshMedia } from '../gifs/service';
import { CmError } from '../types';
import { kit } from './chat-kit';
import { cmService } from './rpc';

import type { GifProvider } from '../types';

/** Re-reads the GIF from its provider and upserts its media row. True when the row is fresh now; false when the provider no longer has it. */
export async function reresolveGif(provider: GifProvider, id: string): Promise<boolean> {
  const k = kit();
  const adapter = k.adapter();
  if (!adapter || adapter.id !== provider) return false;
  try {
    await ensureFreshMedia({ adapter, svc: cmService(), now: k.now, media: await k.media(), site: k.site }, provider, id, true);
    return true;
  } catch (e) {
    if (e instanceof CmError) return false;
    throw e;
  }
}

/** Runs `write`; if it fails with `gif_invalid` for a GIF of this write, re-resolves the GIF and runs it once more. */
export async function withFreshGif<T>(gif: { p: GifProvider; id: string } | null | undefined, write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (e) {
    if (!gif || !(e instanceof CmError) || e.code !== 'gif_invalid') throw e;
    if (!(await reresolveGif(gif.p, gif.id))) throw e;
    return write();
  }
}
