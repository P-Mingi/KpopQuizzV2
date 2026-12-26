// A small in-memory stand-in for the service client: enough of PostgREST for the Pulse reads (filters, a dotted filter
// on an embed, order, range, limit, head count, maybeSingle, upsert, update), with its 1000-row cap. Test data only.

type Row = Record<string, unknown>;

export interface FakeRead {
  table: string;
  orders: string[];
  range: boolean;
  after: string | null;
}

export function fakeDb(tables: Record<string, Row[]>) {
  const reads: FakeRead[] = [];
  const writes: Array<{ table: string; row: Row }> = [];
  const at = (row: Row, path: string): unknown => path.split('.').reduce<unknown>((v, k) => (v as Row | null)?.[k], row);
  function from(table: string) {
    const filters: Array<(r: Row) => boolean> = [];
    const read: FakeRead = { table, orders: [], range: false, after: null };
    let head = false;
    let slice: [number, number] | null = null;
    let max = 1000;
    let patch: Row | null = null;
    const rows = (): Row[] => {
      let out = (tables[table] ?? []).filter((r) => filters.every((f) => f(r)));
      for (const col of [...read.orders].reverse()) out = [...out].sort((a, b) => String(at(a, col) ?? '').localeCompare(String(at(b, col) ?? '')));
      return slice ? out.slice(slice[0], slice[1] + 1) : out;
    };
    const run = () => {
      reads.push(read);
      if (patch) {
        for (const r of rows()) Object.assign(r, patch);
        return { data: null, error: null };
      }
      const all = rows();
      return head ? { data: null, count: all.length, error: null } : { data: all.slice(0, max), error: null };
    };
    const q = {
      select(_cols: string, opts?: { head?: boolean }) { head = Boolean(opts?.head); return q; },
      eq(c: string, v: unknown) { filters.push((r) => at(r, c) === v); return q; },
      neq(c: string, v: unknown) { filters.push((r) => at(r, c) !== v); return q; },
      gte(c: string, v: string) { filters.push((r) => String(at(r, c)) >= v); return q; },
      lt(c: string, v: string) { filters.push((r) => String(at(r, c)) < v); return q; },
      gt(c: string, v: string) { if (c === 'id') read.after = v; filters.push((r) => String(at(r, c)) > v); return q; },
      in(c: string, v: unknown[]) { filters.push((r) => v.includes(at(r, c))); return q; },
      not() { return q; },
      order(c: string) { read.orders.push(c); return q; },
      limit(n: number) { max = Math.min(1000, n); return q; },
      range(a: number, b: number) { read.range = true; slice = [a, b]; return q; },
      async maybeSingle() { const r = run(); return { data: (r.data as Row[])[0] ?? null, error: null }; },
      update(p: Row) { patch = p; writes.push({ table, row: p }); return q; },
      async upsert(row: Row) {
        writes.push({ table, row });
        const list = (tables[table] ??= []);
        const i = list.findIndex((r) => r.month === row.month);
        if (i >= 0) list[i] = row; else list.push(row);
        return { error: null };
      },
      then<T>(ok: (v: ReturnType<typeof run>) => T, ko?: (e: unknown) => T) { return Promise.resolve(run()).then(ok, ko); },
    };
    return q;
  }
  return { db: { from } as never, reads, writes, tables };
}
