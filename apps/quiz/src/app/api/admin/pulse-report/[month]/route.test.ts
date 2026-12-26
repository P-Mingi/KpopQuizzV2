import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fakeDb } from '@/lib/pulse/fake-db.test-support';
import { emptyHeadline, headlineCandidates } from '@/lib/pulse/headline';

import type { NextRequest } from 'next/server';

import type { PulsePayload } from '@/lib/pulse/compute';

const speed = [{ title: 'BAD', artist: 'ATEEZ', groupSlug: null, ms: 1700, rate: 0.9, listens: 300 }];
const headline = emptyHeadline(headlineCandidates(speed, null));
let store = fakeDb({ pulse_reports: [] });
let admin = true;
const changed = vi.fn();
vi.mock('@/lib/supabase/server', () => ({ createServiceRoleClient: () => store.db, createPublicReadClient: () => store.db }));
vi.mock('@/lib/admin/guard', () => ({
  requireAdmin: async () => (admin ? { ok: true, user: { id: 'admin-test' } } : { ok: false, res: new Response(null, { status: 404 }) }),
  adminNotFound: () => new Response(null, { status: 404 }),
}));
vi.mock('@/lib/pulse/publish', () => ({ announceChange: changed }));
const journal = vi.fn();
vi.mock('@/lib/admin/journal', () => ({ journaled: async (res: Response, adminId: string | null, entry: { action: string }) => { if (res.status < 400) journal(adminId, entry.action); return res; } }));

// The admin page posts JSON from its own origin; `headers` lets a test send what another site would.
const SAME = { origin: 'https://x.test', host: 'x.test', 'content-type': 'application/json' };
const post = async (body: unknown, month = '2026-12', headers: Record<string, string> = SAME): Promise<Response> => {
  const { POST } = await import('./route');
  return POST(new Request('https://x.test', { method: 'POST', headers, body: JSON.stringify(body) }) as unknown as NextRequest, { params: Promise.resolve({ month }) });
};
const stored = (): PulsePayload => store.tables.pulse_reports![0]!.payload as PulsePayload;

describe('POST /api/admin/pulse-report/[month]', () => {
  beforeEach(() => {
    admin = true;
    changed.mockClear();
    journal.mockClear();
    store = fakeDb({ pulse_reports: [{ month: '2026-12', payload: { headline: structuredClone(headline) } }] });
  });

  it('is the admin 404 to anyone else, and writes nothing', async () => {
    admin = false;
    expect((await post({ candidateId: headline.candidates[0]!.id })).status).toBe(404);
    expect(store.writes).toEqual([]);
  });

  it('refuses a write from another site or without a JSON body, and writes nothing', async () => {
    const id = headline.candidates[0]!.id;
    expect((await post({ candidateId: id }, '2026-12', { origin: 'https://evil.test', host: 'x.test', 'content-type': 'application/json' })).status).toBe(404);
    expect((await post({ candidateId: id }, '2026-12', { origin: 'https://x.test', host: 'x.test', 'content-type': 'text/plain' })).status).toBe(404);
    expect((await post({ candidateId: id }, '2026-12', { host: 'x.test', 'content-type': 'application/json' })).status).toBe(404);
    expect(store.writes).toEqual([]);
  });

  it('refuses a title over 60 characters with the site name, and writes nothing', async () => {
    const long = emptyHeadline(headlineCandidates([{ ...speed[0]!, title: 'A song title far too long to fit in a page title' }], null));
    store = fakeDb({ pulse_reports: [{ month: '2026-12', payload: { headline: long } }] });
    const res = await post({ candidateId: long.candidates[0]!.id });
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toContain('Title too long');
    expect(store.writes).toEqual([]);
  });

  it('approves a generated candidate only, then takes it back', async () => {
    expect((await post({ candidateId: 'my own title' })).status).toBe(400);
    expect((await post({ text: 'x' })).status).toBe(400);
    expect(store.writes).toEqual([]);
    expect((await post({ candidateId: headline.candidates[0]!.id })).status).toBe(200);
    expect(stored().headline?.approvedText).toBe('Players name BAD in 1.7 seconds');
    expect(changed).toHaveBeenCalledWith('2026-12');
    await post({ candidateId: null });
    expect(stored().headline?.approvedId).toBeNull();
    expect(journal.mock.calls).toEqual([['admin-test', 'pulse.headline.approve'], ['admin-test', 'pulse.headline.clear']]);
  });
});
