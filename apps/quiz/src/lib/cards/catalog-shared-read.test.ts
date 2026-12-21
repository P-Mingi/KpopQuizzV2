// P6 (outage of 2026-12-20): the catalogue read in flight is shared. Ten requests on a cold instance read cards_catalog,
// cards_entities and cards_photos once, not ten times; a failed read is not kept; the payload is the one a lone call builds.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  ranges: [] as string[],
  rpcs: [] as string[],
  made: 0,
  gate: null as Promise<void> | null,
  failTable: null as string | null,
  rows: {} as Record<string, unknown[]>,
}));

vi.mock('@/lib/supabase/server', () => ({
  createServiceRoleClient: () => {
    h.made += 1;
    return {
      from(table: string) {
        const f: Record<string, unknown> = {};
        const q: Record<string, unknown> = {};
        q.select = () => q; q.order = () => q; q.in = () => q;
        q.eq = (c: string, v: unknown) => { f[c] = v; return q; };
        q.range = async (from: number) => {
          const name = table === 'cards_catalog' ? `${table}:${f.in_packs ? 'in' : 'out'}` : table;
          h.ranges.push(name);
          if (h.gate) await h.gate;
          if (h.failTable === name) return { data: null, error: { message: 'statement timeout' } };
          return { data: from === 0 ? h.rows[name] ?? [] : [], error: null };
        };
        return q;
      },
      rpc: async (fn: string) => { h.rpcs.push(fn); return { data: [], error: null }; },
    };
  },
}));

import { CATALOG_TTL_MS, loadCatalog, resetCatalogCache } from './catalog';

const ENTITY = { id: 'e1', kind: 'idol', name: 'Karina', group_name: 'aespa', group_slug: 'aespa', debut_year: 2020, sort_key: 'karina', active: true, age_lock: false, lock_reasons: [] };
const CARD = { card_no: 1, entity_id: 'e1', kind: 'idol', rarity: 'common', in_packs: true, photo_id: null };
const NOW = Date.parse('2026-12-20T12:00:00Z');

beforeEach(() => {
  resetCatalogCache();
  h.ranges = []; h.rpcs = []; h.made = 0; h.gate = null; h.failTable = null;
  h.rows = { 'cards_catalog:in': [CARD], 'cards_entities': [ENTITY], 'cards_photos': [], 'cards_catalog:out': [], 'cards_panoramas': [] };
  delete process.env.NET_CARDS_NEW_TYPES;
});

const READS_OF_ONE = ['cards_catalog:in', 'cards_catalog:out', 'cards_entities', 'cards_panoramas', 'cards_photos'];

describe('loadCatalog: one read in flight for every caller', () => {
  it('ten concurrent calls on a cold instance make ONE read and get the same payload', async () => {
    let open: () => void = () => {};
    h.gate = new Promise<void>((r) => { open = r; });
    const calls = Array.from({ length: 10 }, (_, i) => loadCatalog(NOW + i));
    await vi.waitFor(() => expect(h.ranges.length).toBeGreaterThanOrEqual(4));
    open();
    const payloads = await Promise.all(calls);
    expect([...h.ranges].sort()).toEqual(READS_OF_ONE);
    expect(h.made).toBe(1);
    for (const p of payloads) expect(p).toBe(payloads[0]);
  });

  it('the shared payload is the payload a lone call builds', async () => {
    const lone = await loadCatalog(NOW);
    resetCatalogCache();
    const [a, b] = await Promise.all([loadCatalog(NOW), loadCatalog(NOW)]);
    expect(a).toEqual(lone);
    expect(b).toBe(a);
    expect(JSON.stringify(a)).toBe(JSON.stringify(lone));
  });

  it('after the read, calls within the TTL read nothing; after the TTL, one read again', async () => {
    await loadCatalog(NOW);
    await Promise.all([loadCatalog(NOW + 1000), loadCatalog(NOW + CATALOG_TTL_MS - 1)]);
    expect(h.made).toBe(1);
    await Promise.all([loadCatalog(NOW + CATALOG_TTL_MS), loadCatalog(NOW + CATALOG_TTL_MS + 1)]);
    expect(h.made).toBe(2);
  });

  it('a failed read rejects every waiter, is not kept, and the next call reads again', async () => {
    h.failTable = 'cards_entities';
    const settled = await Promise.allSettled([loadCatalog(NOW), loadCatalog(NOW), loadCatalog(NOW)]);
    expect(settled.map((s) => s.status)).toEqual(['rejected', 'rejected', 'rejected']);
    expect(h.made).toBe(1);
    h.failTable = null;
    const healed = await loadCatalog(NOW + 10);
    expect(healed.cards.map((c) => c.n)).toEqual([1]);
    expect(h.made).toBe(2);
  });

  it('with the dated cards on, a call of another Paris day does not join the read of the day before', async () => {
    process.env.NET_CARDS_NEW_TYPES = '1';
    const { upgradeFlags } = await import('./upgrade-flags');
    expect(upgradeFlags().newTypes).toBe(true);
    const lateNight = Date.parse('2026-12-20T22:59:59Z'); // 23:59:59 in Paris
    const nextDay = Date.parse('2026-12-20T23:00:01Z'); // 00:00:01 in Paris
    await Promise.all([loadCatalog(lateNight), loadCatalog(nextDay)]);
    expect(h.made).toBe(2);
  });
});
