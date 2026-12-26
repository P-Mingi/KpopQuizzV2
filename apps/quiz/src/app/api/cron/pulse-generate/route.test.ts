import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fakeDb } from '@/lib/pulse/fake-db.test-support';
import { emptyHeadline, headlineCandidates } from '@/lib/pulse/headline';

import type { PulsePayload } from '@/lib/pulse/compute';
import type { NextRequest } from 'next/server';

const speed = [{ title: 'BAD', artist: 'ATEEZ', groupSlug: null, ms: 1700, rate: 0.9, listens: 300 }];
const computed = (): PulsePayload => ({
  month: '2026-12', monthLabel: 'December 2026', windowStart: '', windowEnd: '', generatedAt: new Date().toISOString(),
  fandom: null, mostPlayed: [], duel: null, debate: null, community: { plays: 1, quizzesCreated: 0, newFans: 0 }, recognition: null, citations: [],
  version: 2, speed, headline: emptyHeadline(headlineCandidates(speed, null)),
});

let store = fakeDb({ pulse_reports: [] });
const announce = vi.fn(async () => ({ ok: true }));
const changed = vi.fn();
vi.mock('@/lib/supabase/server', () => ({ createServiceRoleClient: () => store.db }));
vi.mock('@/lib/cron-auth', () => ({ isCronAuthorized: () => true }));
vi.mock('@/lib/admin/guard', () => ({ requireAdmin: async () => ({ ok: false }), adminNotFound: () => new Response(null, { status: 404 }) }));
vi.mock('@/lib/pulse/compute', () => ({ computePulse: async () => computed() }));
vi.mock('@/lib/pulse/announce', () => ({ announcePulse: announce }));
vi.mock('@/lib/pulse/publish', async (orig) => ({ ...(await orig<object>()), announceChange: changed }));

const call = async (query = ''): Promise<Record<string, unknown>> => {
  const { GET } = await import('./route');
  const res = await GET({ nextUrl: new URL(`https://x.test/api/cron/pulse-generate?month=2026-12${query}`) } as unknown as NextRequest);
  return (await res.json()) as Record<string, unknown>;
};

describe('pulse-generate', () => {
  beforeEach(() => {
    store = fakeDb({ pulse_reports: [] });
    announce.mockClear();
    changed.mockClear();
  });

  it('posts once on the first generation, then writes nothing when nothing changed', async () => {
    await call();
    expect(announce).toHaveBeenCalledTimes(1);
    expect(store.writes).toHaveLength(1);
    const again = await call();
    expect(again.changed).toBe(false);
    expect(announce).toHaveBeenCalledTimes(1);
    expect(store.writes).toHaveLength(1);
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it('refuses a forced post without an approved headline', async () => {
    await call('&announce=0');
    expect((await call('&announce=1')).announced).toMatchObject({ ok: false, skipped: 'no_approved_headline' });
    expect(announce).not.toHaveBeenCalled();
    const stored = store.tables.pulse_reports![0]!.payload as PulsePayload;
    const c = stored.headline!.candidates[0]!;
    stored.headline = { ...stored.headline!, approvedId: c.id, approvedText: c.text };
    await call('&announce=1');
    expect(announce).toHaveBeenCalledTimes(1);
  });
});
