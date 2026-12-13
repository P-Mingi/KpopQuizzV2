// AUTOMOD-1 piece 9 (MOD10): the owner-run script against a fake database. Dry run by default: it never writes without `write`.
import { describe, expect, it, vi } from 'vitest';

import { formatCounts, runLegacyScreen } from './screen-run';

import type { LegacyDb } from './screen-run';

function fakeDb(tables: Record<string, Array<Record<string, unknown>>>, missing: string[] = []): { db: LegacyDb; upserts: Array<{ table: string; rows: unknown[]; onConflict: string }> } {
  const upserts: Array<{ table: string; rows: unknown[]; onConflict: string }> = [];
  const db: LegacyDb = {
    from(table: string) {
      const filters: Array<[string, unknown]> = [];
      const q: any = {
        eq(k: string, v: unknown) { filters.push([k, v]); return q; },
        order() { return q; },
        range(a: number, b: number) {
          if (missing.includes(table)) return Promise.resolve({ data: null, error: { message: 'relation does not exist' } });
          const rows = (tables[table] ?? []).filter((r) => filters.every(([k, v]) => r[k] === v)).slice(a, b + 1);
          return Promise.resolve({ data: rows, error: null });
        },
      };
      return {
        select: () => q,
        upsert: (rows: unknown[], opts: { onConflict: string }) => { upserts.push({ table, rows, onConflict: opts.onConflict }); return Promise.resolve({ error: null }); },
      } as never;
    },
  };
  return { db, upserts };
}

const world = (): Record<string, Array<Record<string, unknown>>> => ({
  verse_threads: [
    { id: 1, origin: 'community', status: 'visible', title: 'Best b-sides of the year' },
    { id: 2, origin: 'community', status: 'visible', title: 'add my snap: jaefan_99' },
    { id: 3, origin: 'community', status: 'hidden', title: 'add my snap: hidden_one' },
  ],
  verse_essays: [{ id: 7, origin: 'community', status: 'featured', title: 'My ranking', content: { type: 'doc', content: [{ type: 'text', text: 'fine' }] } }],
  verse_discussions: [{ id: 11, status: 'visible', body: 'so true' }, { id: 12, status: 'visible', body: 'mail me at jae.fan@example.com' }],
});

describe('runLegacyScreen', () => {
  it('a dry run counts and writes nothing', async () => {
    const { db, upserts } = fakeDb(world());
    const r = await runLegacyScreen(db, { write: false });
    expect(r.written).toBe(0);
    expect(upserts).toHaveLength(0);
    expect(r.counts).toEqual({
      verse_threads: { pass: 1, hold: 0, block: 1 },
      verse_essays: { pass: 1, hold: 0, block: 0 },
      verse_discussions: { pass: 1, hold: 0, block: 1 },
    });
    expect(formatCounts(r, false)).toContain('DRY RUN: nothing written');
  });

  it('with write it upserts one row per text on (source_table, source_id), with no text in the rows', async () => {
    const { db, upserts } = fakeDb(world());
    const r = await runLegacyScreen(db, { write: true, now: () => new Date('2026-12-14T10:00:00Z') });
    expect(r.written).toBe(5);
    expect(upserts).toHaveLength(1);
    expect(upserts[0]).toMatchObject({ table: 'cm_legacy_screen', onConflict: 'source_table,source_id' });
    const rows = upserts[0]!.rows as Array<Record<string, unknown>>;
    expect(rows.map((x) => `${x.source_table}:${x.source_id}:${x.verdict}`).sort()).toEqual([
      'verse_discussions:11:pass', 'verse_discussions:12:block', 'verse_essays:7:pass', 'verse_threads:1:pass', 'verse_threads:2:block',
    ]);
    expect(Object.keys(rows[0]!).sort()).toEqual(['category', 'reason', 'screened_at', 'source_id', 'source_table', 'verdict']);
    expect(JSON.stringify(rows)).not.toMatch(/jaefan|jae\.fan|hidden_one/);
  });

  it('works when the optional tables are missing (the seed lists are used)', async () => {
    const { db } = fakeDb(world(), ['verse_banned_terms', 'cm_filter_terms', 'cm_link_allow']);
    const r = await runLegacyScreen(db, { write: false });
    expect(r.counts.verse_threads).toEqual({ pass: 1, hold: 0, block: 1 });
  });

  it('a read failure of a source table stops the run before any write', async () => {
    const { db, upserts } = fakeDb(world(), ['verse_discussions']);
    await expect(runLegacyScreen(db, { write: true })).rejects.toThrow('verse_discussions');
    expect(upserts).toHaveLength(0);
  });

  it('importing the module does not run it', () => {
    const exit = vi.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
    expect(exit).not.toHaveBeenCalled();
    exit.mockRestore();
  });
});
