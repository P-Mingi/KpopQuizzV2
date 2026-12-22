// UX-1 T9: back on /me signed in, "Keep these N quizzes" ends with the existing claim (POST /api/claim-runs).
import { afterEach, describe, expect, it, vi } from 'vitest';

import { keepDeviceRuns } from './keep-runs';

const ID = '00000000-0000-4000-8000-000000000009';
const answer = (status: number, body: unknown = {}): Response => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

afterEach(() => { vi.unstubAllGlobals(); });

describe('keepDeviceRuns', () => {
  it('posts the claim with this browser id (never a new one) and reports the runs moved', async () => {
    vi.stubGlobal('window', { localStorage: { getItem: (k: string) => (k === 'nq_anon_id' ? ID : null), setItem: () => { throw new Error('no id is created'); } } });
    const doFetch = vi.fn(async () => answer(200, { claimed: { plays: 2, battles: 0, games: 0 } }));
    expect(await keepDeviceRuns(doFetch as unknown as typeof fetch)).toEqual({ kind: 'kept', moved: 2 });
    expect(doFetch).toHaveBeenCalledTimes(1);
    const [url, init] = doFetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/claim-runs');
    expect(init).toMatchObject({ method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' } });
    expect(JSON.parse(String(init.body))).toEqual({ anonId: ID });
  });

  it('without an id in this browser the body is empty (the cookie alone is the proof)', async () => {
    vi.stubGlobal('window', { localStorage: { getItem: () => null } });
    const doFetch = vi.fn(async () => answer(200, { claimed: { plays: 0, battles: 0 }, reason: 'no_browser_id' }));
    expect(await keepDeviceRuns(doFetch as unknown as typeof fetch)).toEqual({ kind: 'refused', reason: 'no_browser_id' });
    expect(JSON.parse(String((doFetch.mock.calls[0] as unknown as [string, RequestInit])[1].body))).toEqual({});
  });

  it('nothing moved, signed out, a mismatch, a server error, a network failure: a fixed refusal code each', async () => {
    const run = (res: Response | Error): Promise<unknown> => keepDeviceRuns((async () => { if (res instanceof Error) throw res; return res; }) as unknown as typeof fetch);
    expect(await run(answer(200, { claimed: { plays: 0, battles: 1 } }))).toEqual({ kind: 'refused', reason: 'nothing_to_claim' });
    expect(await run(answer(200, { claimed: { plays: 'two' } }))).toEqual({ kind: 'refused', reason: 'nothing_to_claim' });
    expect(await run(answer(401, { error: 'sign_in_required' }))).toEqual({ kind: 'refused', reason: 'sign_in_required' });
    expect(await run(answer(403, { error: 'anon_id_mismatch' }))).toEqual({ kind: 'refused', reason: 'anon_id_mismatch' });
    expect(await run(answer(500, { error: 'claim_failed' }))).toEqual({ kind: 'refused', reason: 'error' });
    expect(await run(new Error('offline'))).toEqual({ kind: 'refused', reason: 'error' });
  });
});
