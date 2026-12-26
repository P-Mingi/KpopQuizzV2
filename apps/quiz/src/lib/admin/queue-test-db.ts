// Test stand-in for the service client of the queue: rows in memory, the filters the queue uses, writes applied to the rows.
import type { SupabaseClient } from '@supabase/supabase-js';

export type Tables = Record<string, Record<string, unknown>[]>;

export interface Faults { update?: (table: string, patch: Record<string, unknown>) => boolean; auth?: boolean }

export function memoryDb(tables: Tables, faults: Faults = {}): { db: SupabaseClient; tables: Tables; bans: [string, string][] } {
  const bans: [string, string][] = [];
  const auth = { admin: {
    updateUserById: async (id: string, p: { ban_duration: string }) => {
      if (faults.auth) return { error: { message: 'refused' } };
      bans.push([id, p.ban_duration]);
      return { error: null };
    },
    getUserById: async () => ({ data: { user: { email: 'player@example.test' } }, error: null }),
  } };
  const from = (name: string): unknown => {
    const filters: ((r: Record<string, unknown>) => boolean)[] = [];
    let patch: Record<string, unknown> | null = null;
    let head = false;
    let one = false;
    let max = Infinity;
    let from_ = 0;
    const q: Record<string, unknown> = {};
    const chain = (f: (...a: never[]) => void) => (...a: never[]) => { f(...a); return q; };
    q['select'] = chain((_c: never, o: never) => { head = (o as { head?: boolean } | undefined)?.head === true; });
    q['eq'] = chain((k: never, v: never) => { filters.push((r) => r[k as string] === v); });
    q['is'] = chain((k: never, v: never) => { filters.push((r) => (r[k as string] ?? null) === v); });
    q['in'] = chain((k: never, v: never) => { filters.push((r) => (v as unknown[]).includes(r[k as string])); });
    q['order'] = chain(() => {});
    q['limit'] = chain((n: never) => { max = n; });
    q['range'] = chain((a: never, b: never) => { from_ = a; max = Number(b) - Number(a) + 1; });
    q['update'] = chain((p: never) => { patch = p; });
    q['insert'] = async (row: Record<string, unknown>) => { (tables[name] ??= []).push(row); return { error: null }; };
    q['maybeSingle'] = () => { one = true; return q; };
    q['then'] = (ok: (v: unknown) => unknown) => {
      if (!tables[name]) return Promise.resolve({ data: null, error: { code: '42P01' }, count: null }).then(ok);
      const rows = tables[name].filter((r) => filters.every((f) => f(r))).slice(from_, from_ + max);
      if (patch && faults.update?.(name, patch)) return Promise.resolve({ data: null, error: { code: 'XX000' }, count: null }).then(ok);
      if (patch) for (const r of rows) Object.assign(r, patch);
      const copy = rows.map((r) => ({ ...r }));
      return Promise.resolve({ data: head ? null : one ? copy[0] ?? null : copy, error: null, count: rows.length }).then(ok);
    };
    return q;
  };
  return { db: { from, auth } as unknown as SupabaseClient, tables, bans };
}
