// COUTS-1: read many rows of a table in time order WITHOUT a deep OFFSET. With .range(120000, 120999) Postgres reads and throws
// away the 120,000 rows before the page, and does it again for the next one; here each page starts at the last row of the page
// before (created_at, then id), so every page costs the same. The rows must carry `id` and `created_at`.
//
// `make` returns a FRESH query with its own filters (a built query is awaited once); the time bounds, the order and the limit are
// added here. A failed page throws: a partial list is never returned.

interface TimedRow { readonly id: string | number; readonly created_at: string }

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the app's clients are untyped
type Query = any;

export async function fetchRowsByTime<T extends TimedRow>(make: () => Query, bounds: { readonly from?: string | undefined; readonly before?: string | undefined } = {}, pageSize = 1000): Promise<T[]> {
  const out: T[] = [];
  let last: T | null = null;
  for (;;) {
    let q = make();
    // The plain >= lets the index on created_at start at the cursor; the OR alone would not.
    if (last) q = q.gte('created_at', last.created_at).or(`created_at.gt."${last.created_at}",and(created_at.eq."${last.created_at}",id.gt.${last.id})`);
    else if (bounds.from) q = q.gte('created_at', bounds.from);
    if (bounds.before) q = q.lt('created_at', bounds.before);
    const { data, error, status } = await q.order('created_at', { ascending: true }).order('id', { ascending: true }).limit(pageSize);
    if (error) throw Object.assign(new Error(`fetchRowsByTime: ${error.message}`), { code: error.code, status });
    const rows = (data ?? []) as T[];
    for (const r of rows) out.push(r);
    if (rows.length < pageSize) return out;
    last = rows[rows.length - 1]!;
  }
}
