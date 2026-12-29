// COUTS-1 tests: a small in-memory PostgREST (the filters, order, limit, range and head count the reads use) that writes down each request, and
// a next/cache that keeps values like the real one: by key, JSON in and out, a failed read never kept, an inner entry skipped inside another.

export type FakeRow = Record<string, unknown>;
export interface FakeRequest { table: string; rows: number; head: boolean; select: string }

type Cond = (r: FakeRow) => boolean;
const cmp = (a: unknown, b: unknown): number => {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  const x = String(a); const y = String(b);
  const dx = /^\d{4}-\d{2}-\d{2}T/.test(x) ? Date.parse(x) : NaN;
  const dy = /^\d{4}-\d{2}-\d{2}T/.test(y) ? Date.parse(y) : NaN;
  if (!Number.isNaN(dx) && !Number.isNaN(dy)) return dx - dy;
  return x < y ? -1 : x > y ? 1 : 0;
};

export class FakeRest {
  requests: FakeRequest[] = [];
  /** Set to answer an error on the tables it returns true for. */
  fails: (table: string) => boolean = () => false;
  rpcs: Record<string, (args: FakeRow) => unknown> = {};
  constructor(public tables: Record<string, FakeRow[]>) {}

  client = {
    from: (table: string) => this.query(table),
    rpc: async (fn: string, args: FakeRow) => {
      this.requests.push({ table: `rpc:${fn}`, rows: 0, head: false, select: '' });
      return this.fails(`rpc:${fn}`) ? { data: null, error: { message: 'timeout' } } : { data: this.rpcs[fn]!(args), error: null };
    },
  };

  private query(table: string): unknown {
    const conds: Cond[] = [];
    const orders: Array<[string, boolean]> = [];
    let head = false; let select = ''; let from = 0; let size = 1000; let single = false;
    const run = (): unknown => {
      if (this.fails(table)) { this.requests.push({ table, rows: 0, head, select }); return { data: null, error: { message: 'timeout' }, count: null, status: 500 }; }
      let rows = (this.tables[table] ?? []).filter((r) => conds.every((c) => c(r)));
      const count = rows.length;
      rows = [...rows].sort((a, b) => { for (const [k, asc] of orders) { const d = cmp(a[k], b[k]); if (d) return asc ? d : -d; } return 0; }).slice(from, from + Math.min(size, 1000));
      this.requests.push({ table, rows: head ? 0 : rows.length, head, select });
      if (single) return { data: rows[0] ?? null, error: null, count, status: 200 };
      return { data: head ? null : rows, error: null, count, status: 200 };
    };
    const q: Record<string, unknown> = {
      select: (s: string, o?: { head?: boolean }) => { select = s; head = o?.head === true; return q; },
      eq: (k: string, v: unknown) => { conds.push((r) => r[k] === v); return q; },
      gte: (k: string, v: unknown) => { conds.push((r) => r[k] != null && cmp(r[k], v) >= 0); return q; },
      gt: (k: string, v: unknown) => { conds.push((r) => r[k] != null && cmp(r[k], v) > 0); return q; },
      lt: (k: string, v: unknown) => { conds.push((r) => r[k] != null && cmp(r[k], v) < 0); return q; },
      in: (k: string, v: unknown[]) => { conds.push((r) => v.includes(r[k])); return q; },
      not: (k: string, op: string, v: unknown) => {
        if (op === 'is') conds.push((r) => r[k] !== v && r[k] !== undefined);
        else if (op === 'like') conds.push((r) => !String(r[k]).startsWith(String(v).slice(0, -1)));
        else throw new Error(`not ${op}`);
        return q;
      },
      or: (s: string) => {
        const m = /^created_at\.gt\."([^"]+)",and\(created_at\.eq\."([^"]+)",id\.gt\.([^)]+)\)$/.exec(s);
        if (!m) throw new Error(`or ${s}`);
        conds.push((r) => cmp(r.created_at, m[1]) > 0 || (cmp(r.created_at, m[2]) === 0 && cmp(r.id, typeof r.id === 'number' ? Number(m[3]) : m[3]) > 0));
        return q;
      },
      order: (k: string, o?: { ascending?: boolean }) => { orders.push([k, o?.ascending !== false]); return q; },
      limit: (n: number) => { size = n; return q; },
      range: (a: number, b: number) => { from = a; size = b - a + 1; return q; },
      maybeSingle: () => { single = true; return q; },
      then: (ok: (v: unknown) => unknown, ko?: (e: unknown) => unknown) => Promise.resolve().then(run).then(ok, ko),
    };
    return q;
  }
}

const store = new Map<string, string>();
let depth = 0;
export const fakeCache = {
  store,
  clear: (): void => { store.clear(); },
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the shape of next/cache
  unstable_cache: (fn: (...a: any[]) => Promise<any>, key: string[] = []) => async (...args: unknown[]): Promise<unknown> => {
    const k = JSON.stringify([key, args]);
    if (depth === 0 && store.has(k)) return JSON.parse(store.get(k)!);
    depth += 1;
    let v: unknown;
    try { v = await fn(...args); } finally { depth -= 1; }
    store.set(k, JSON.stringify(v));
    return JSON.parse(JSON.stringify(v));
  },
  revalidateTag: (): void => undefined,
};
