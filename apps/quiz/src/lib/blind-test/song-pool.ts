// COUTS-1: the song pool of a playlist, kept for ten minutes per server instance (as the ranked pool already is, lib/ranked/db.ts).
// POST /api/blind-test/generate read the whole pool (up to 4,000 songs, page by page) for each round, and the pool only changes
// when the catalogue is edited. The draw is not touched: every round still draws from the full pool with its own random numbers.
//
// Only in production: elsewhere every call reads. A failed read is never kept, an empty pool neither (the playlist comes from the request).

export const POOL_TTL_MS = 10 * 60_000;
/** Songs held at most, all pools together: the oldest pools go first. */
export const POOL_MAX_SONGS = 20_000;

interface Entry { readonly at: number; readonly songs: Promise<readonly unknown[]>; size: number }
const pools = new Map<string, Entry>();

export async function songPool<T>(key: string, read: () => Promise<T[]>, opts: { readonly now?: number; readonly on?: boolean } = {}): Promise<readonly T[]> {
  if (!(opts.on ?? process.env.NODE_ENV === 'production')) return read();
  const now = opts.now ?? Date.now();
  const hit = pools.get(key);
  if (hit && now - hit.at < POOL_TTL_MS) return hit.songs as Promise<readonly T[]>;
  const songs = read();
  const entry: Entry = { at: now, songs, size: 0 };
  pools.delete(key);
  pools.set(key, entry);
  const drop = (): void => { if (pools.get(key) === entry) pools.delete(key); };
  try {
    const list = await songs;
    entry.size = list.length;
    if (list.length === 0) drop();
    let total = [...pools.values()].reduce((n, e) => n + e.size, 0);
    for (const [k, e] of pools) {
      if (total <= POOL_MAX_SONGS) break;
      if (e === entry) continue;
      pools.delete(k);
      total -= e.size;
    }
    return list;
  } catch (err) {
    drop();
    throw err;
  }
}

/** Tests only. */
export function forgetSongPools(): void {
  pools.clear();
}
