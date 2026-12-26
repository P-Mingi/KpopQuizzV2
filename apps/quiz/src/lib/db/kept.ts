// COUTS-1: two small shapes over unstable_cache.
//
// kept(): one entry, its key given by hand. The function given to unstable_cache is always the same text, so the key (Next puts
// that text in it) does not change when the code around a caller does, and a deployment does not read a long history again.
//
// keptFrom(): an entry COMPOSED of other entries. Inside unstable_cache every inner unstable_cache is skipped (Next does not nest
// them), so a total built from thirty kept days would read the thirty days from the database. Here the entry is looked up first;
// when it is missing, `compute` runs OUTSIDE the cache (so its own kept entries are used) and only the value is stored.
//
// A read that throws is never stored, in either.

import { unstable_cache } from 'next/cache';

export interface KeptOptions { readonly revalidate: number; readonly tags?: string[] }

export function kept<T>(key: readonly string[], read: () => Promise<T>, opts: KeptOptions): Promise<T> {
  return unstable_cache(() => read(), [...key], { revalidate: opts.revalidate, tags: [...(opts.tags ?? [])] })();
}

/** The entry when it is there, else undefined. Never reads anything else. */
export async function peekKept<T>(key: readonly string[], opts: KeptOptions): Promise<T | undefined> {
  const missing = new Error('not kept');
  try {
    return await kept<T>(key, () => Promise.reject(missing), opts);
  } catch (err) {
    if (err === missing) return undefined;
    throw err;
  }
}

export async function keptFrom<T>(key: readonly string[], compute: () => Promise<T>, opts: KeptOptions): Promise<T> {
  const hit = await peekKept<T>(key, opts);
  if (hit !== undefined) return hit;
  const value = await compute();
  return kept(key, () => Promise.resolve(value), opts);
}

/** `run` over `items`, at most `width` at a time, results in order. A failure rejects. */
export async function inTurn<A, B>(items: readonly A[], width: number, run: (item: A) => Promise<B>): Promise<B[]> {
  const out = new Array<B>(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(width, items.length) }, async () => {
    while (next < items.length) {
      const i = next;
      next += 1;
      out[i] = await run(items[i]!);
    }
  }));
  return out;
}
