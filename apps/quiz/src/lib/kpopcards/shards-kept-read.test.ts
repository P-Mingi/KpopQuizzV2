// ADS-READY-1 review fix 5: a failed read of cards_wallets.shards_kept is "unknown" (no craft offered), a database without file 127 is 0 kept.
import { describe, expect, it } from 'vitest';

import { loadShardsKept } from './server';

import type { Ctx } from './server';

const ctx = (res: { data?: unknown; error?: { code?: string; message?: string } | null } | 'throw'): Ctx => ({
  userId: 'u', now: 0,
  db: { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => { if (res === 'throw') throw new Error('network'); return { data: res.data ?? null, error: res.error ?? null }; } }) }) }) },
}) as unknown as Ctx;

describe('loadShardsKept', () => {
  it('reads the number; a wallet with none kept is 0', async () => {
    expect(await loadShardsKept(ctx({ data: { shards_kept: 150 } }))).toBe(150);
    expect(await loadShardsKept(ctx({ data: { shards_kept: 0 } }))).toBe(0);
    expect(await loadShardsKept(ctx({ data: null }))).toBe(0);
  });
  it('a database without file 127 (no such column) is 0 kept', async () => {
    expect(await loadShardsKept(ctx({ error: { code: '42703', message: 'column cards_wallets.shards_kept does not exist' } }))).toBe(0);
  });
  it('any other failed read, or a throw, is unknown (null): the craft is not offered', async () => {
    expect(await loadShardsKept(ctx({ error: { code: '57014', message: 'canceling statement due to statement timeout' } }))).toBeNull();
    expect(await loadShardsKept(ctx('throw'))).toBeNull();
  });
});

describe('what the unknown does', () => {
  it('loadPlayer marks it, the lobby craft and the legacy wallet offer no craft while it is unknown', async () => {
    const { readFileSync } = await import('node:fs');
    const rd = (f: string): string => readFileSync(new URL(f, import.meta.url), 'utf8');
    expect(rd('./server.ts')).toContain('if (kept === null) p.keptUnknown = true; else p.shardsKept = kept;');
    expect(rd('./model.ts')).toContain('canAfford: p.keptUnknown !== true &&');
    expect(rd('../cards/api.ts')).toContain('kept === null ? { keptUnknown: true }');
    expect(rd('../../components/cards/craft-button.tsx')).toContain('state.keptUnknown === true');
  });
});
