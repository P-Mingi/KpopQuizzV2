// Test code only: an in-memory stand-in for the slice of the supabase-js query builder the insta helpers use. No network, no database.
// Tables are arrays of plain rows. It records every write so a test can assert what was (not) written.
import type { SupabaseClient } from '@supabase/supabase-js';

type Row = Record<string, unknown>;
type Filter = (r: Row) => boolean;

export interface FakeDb {
  client: SupabaseClient;
  tables: Record<string, Row[]>;
  writes: Array<{ table: string; op: 'insert' | 'upsert' | 'update' | 'delete'; payload: unknown }>;
  rpcs: Array<{ fn: string; args: unknown }>;
  /** What an rpc returns, by function name. */
  rpcResult: Record<string, (args: Record<string, unknown>) => unknown>;
}

export function fakeDb(tables: Record<string, Row[]> = {}, opts: { identity?: Record<string, string> } = {}): FakeDb {
  const state: FakeDb = { client: undefined as unknown as SupabaseClient, tables, writes: [], rpcs: [], rpcResult: {} };
  const nextId: Record<string, number> = {};

  const builder = (table: string) => {
    const filters: Filter[] = [];
    let op: 'select' | 'insert' | 'upsert' | 'update' | 'delete' = 'select';
    let payload: unknown;
    let onConflict: string | undefined;
    let ignoreDuplicates = false;
    let orderKey: string | undefined;
    let asc = true;
    let from = 0;
    let to = Infinity;
    let single: 'single' | 'maybe' | null = null;

    const exec = (): { data: unknown; error: { message: string } | null } => {
      const rows = (state.tables[table] ??= []);
      if (op === 'select') {
        let out = rows.filter((r) => filters.every((f) => f(r)));
        if (orderKey) out = [...out].sort((a, b) => (String(a[orderKey!]) < String(b[orderKey!]) ? -1 : 1) * (asc ? 1 : -1));
        out = out.slice(from, to === Infinity ? undefined : to + 1);
        if (single) return { data: out[0] ?? null, error: single === 'single' && !out[0] ? { message: 'no row' } : null };
        return { data: out, error: null };
      }
      state.writes.push({ table, op, payload });
      if (op === 'insert' || op === 'upsert') {
        const list = (Array.isArray(payload) ? payload : [payload]) as Row[];
        const made: Row[] = [];
        for (const p of list) {
          const keys = onConflict?.split(',') ?? [];
          const dup = keys.length ? rows.find((r) => keys.every((k) => r[k] === p[k])) : undefined;
          if (dup) {
            if (!ignoreDuplicates) { Object.assign(dup, p); made.push(dup); }
            continue;
          }
          const row = { ...p };
          const idCol = opts.identity?.[table];
          if (idCol && row[idCol] === undefined) { nextId[table] = (nextId[table] ?? 0) + 1; row[idCol] = nextId[table]; }
          rows.push(row);
          made.push(row);
        }
        return { data: made, error: null };
      }
      const hit = rows.filter((r) => filters.every((f) => f(r)));
      if (op === 'update') for (const r of hit) Object.assign(r, payload);
      if (op === 'delete') state.tables[table] = rows.filter((r) => !hit.includes(r));
      if (single) return { data: hit[0] ?? null, error: single === 'single' && !hit[0] ? { message: 'no row' } : null };
      return { data: hit, error: null };
    };

    const api: Record<string, unknown> = {
      select: () => api,
      insert: (p: unknown) => { op = 'insert'; payload = p; return api; },
      upsert: (p: unknown, o?: { onConflict?: string; ignoreDuplicates?: boolean }) => { op = 'upsert'; payload = p; onConflict = o?.onConflict; ignoreDuplicates = o?.ignoreDuplicates === true; return api; },
      update: (p: unknown) => { op = 'update'; payload = p; return api; },
      delete: () => { op = 'delete'; return api; },
      eq: (k: string, v: unknown) => { filters.push((r) => r[k] === v); return api; },
      in: (k: string, v: unknown[]) => { filters.push((r) => v.includes(r[k])); return api; },
      gte: (k: string, v: string) => { filters.push((r) => String(r[k]) >= v); return api; },
      lt: (k: string, v: string) => { filters.push((r) => String(r[k]) < v); return api; },
      neq: (k: string, v: unknown) => { filters.push((r) => r[k] !== v); return api; },
      gt: (k: string, v: number) => { filters.push((r) => Number(r[k]) > v); return api; },
      not: (k: string, o: string, v: unknown) => { if (o === 'is') filters.push((r) => (r[k] ?? null) !== v); return api; },
      order: (k: string, o?: { ascending?: boolean }) => { orderKey ??= k; asc = o?.ascending !== false; return api; },
      limit: () => api,
      range: (a: number, b: number) => { from = a; to = b; return api; },
      single: () => { single = 'single'; return api; },
      maybeSingle: () => { single = 'maybe'; return api; },
      then: (resolve: (v: unknown) => void, reject?: (e: unknown) => void) => { try { resolve(exec()); } catch (e) { reject?.(e); } },
    };
    return api;
  };

  state.client = {
    from: (t: string) => builder(t),
    rpc: async (fn: string, args: Record<string, unknown>) => {
      state.rpcs.push({ fn, args });
      const f = state.rpcResult[fn];
      return { data: f ? f(args) : null, error: null };
    },
  } as unknown as SupabaseClient;
  return state;
}
