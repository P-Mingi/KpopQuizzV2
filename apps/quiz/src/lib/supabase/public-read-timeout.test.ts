// P2 (outage of 2026-12-20): a request of the public read client is cancelled after PUBLIC_READ_TIMEOUT_MS, and the client answers
// an error instead of waiting for a database that no longer answers. The other two clients are untouched.
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('next/headers', () => ({ cookies: async () => ({ getAll: () => [], set: () => {} }), headers: async () => new Headers() }));
// React's cache: one value per render. `render.scope` stands for the render in progress; null is "outside a render" (a new value on every call).
const render = vi.hoisted(() => ({ scope: null as object | null, kept: new WeakMap<object, unknown>() }));
vi.mock('react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react')>()),
  cache: (fn: () => unknown) => () => {
    if (!render.scope) return fn();
    if (!render.kept.has(render.scope)) render.kept.set(render.scope, fn());
    return render.kept.get(render.scope);
  },
}));

import { PUBLIC_READ_TIMEOUT_MS, createPublicReadClient, createServiceRoleClient, fetchWithTimeout } from './server';

const seen = { requests: 0, closedByClient: 0 };
let mode: 'answer' | 'hang' | 'big' | 'slow-body' | 'missing' | 'no-content' = 'answer';
const BIG = Array.from({ length: 12_000 }, (_, i) => ({ id: `q${i}`, title: 'x'.repeat(40) }));
const server = http.createServer((req, res) => {
  seen.requests++;
  if (mode === 'hang') { req.on('close', () => { if (!res.writableEnded) seen.closedByClient++; }); return; }
  if (mode === 'no-content') { res.writeHead(204); res.end(); return; }
  if (mode === 'missing') { res.writeHead(404, { 'content-type': 'application/json' }); res.end(JSON.stringify({ code: 'PGRST205', message: 'no such table' })); return; }
  // The headers and the start of the body arrive at once, the end never does.
  if (mode === 'slow-body') { req.on('close', () => { if (!res.writableEnded) seen.closedByClient++; }); res.writeHead(200, { 'content-type': 'application/json' }); res.write('[{"id":'); return; }
  res.writeHead(200, { 'content-type': 'application/json', 'content-range': '0-0/7' }); res.end(JSON.stringify(mode === 'big' ? BIG : [{ id: 'q1' }]));
});
let url = '';
beforeAll(async () => {
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  process.env.NEXT_PUBLIC_SUPABASE_URL = url; process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-test'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-test';
});
afterAll(async () => { server.closeAllConnections(); await new Promise((r) => server.close(r)); });
afterEach(() => { vi.restoreAllMocks(); mode = 'answer'; seen.requests = 0; seen.closedByClient = 0; render.scope = null; });

/** AbortSignal.timeout with a short delay, and the delays it was asked for. */
function shortTimeouts(ms: number): number[] {
  const asked: number[] = [];
  const real = AbortSignal.timeout.bind(AbortSignal);
  vi.spyOn(AbortSignal, 'timeout').mockImplementation((delay: number) => { asked.push(delay); return real(ms); });
  return asked;
}

describe('the public read client', () => {
  it('the limit is 8 s at request time', () => {
    expect(PUBLIC_READ_TIMEOUT_MS).toBe(8000);
  });

  it('a read the database answers is unchanged', async () => {
    const { data, error } = await createPublicReadClient().from('quizzes').select('id');
    expect(error).toBeNull();
    expect(data).toEqual([{ id: 'q1' }]);
  });

  it('a read the database does not answer is cancelled at the limit: an error, and the connection is closed', async () => {
    const asked = shortTimeouts(80);
    mode = 'hang';
    const t0 = Date.now();
    const { data, error } = await createPublicReadClient().from('quizzes').select('id');
    expect(Date.now() - t0).toBeLessThan(3000);
    expect(asked).toEqual([PUBLIC_READ_TIMEOUT_MS]);
    expect(data).toBeNull();
    expect(error?.message).toMatch(/timeout|aborted/i);
    await vi.waitFor(() => expect(seen.closedByClient).toBe(1));
  });

  it('a count (HEAD) and an rpc are cancelled the same way', async () => {
    shortTimeouts(80);
    mode = 'hang';
    const db = createPublicReadClient();
    const [count, rpc] = await Promise.all([db.from('songs').select('id', { count: 'exact', head: true }), db.rpc('dle_pool', { p_game: 'kpopdle' })]);
    expect(count.error).not.toBeNull();
    expect(rpc.error).not.toBeNull();
    await vi.waitFor(() => expect(seen.closedByClient).toBe(2));
  });

  it("a caller's own signal still cancels the request", async () => {
    mode = 'hang';
    const mine = new AbortController();
    const pending = fetchWithTimeout(`${url}/rest/v1/quizzes`, { signal: mine.signal });
    await vi.waitFor(() => expect(seen.requests).toBe(1));
    mine.abort();
    await expect(pending).rejects.toThrow();
    await vi.waitFor(() => expect(seen.closedByClient).toBe(1));
  });
});

describe('identical reads of one render are still shared (as React shares a fetch without a signal)', () => {
  it('two identical GETs of one render make one request, and each reader gets the whole answer', async () => {
    render.scope = {};
    const db = createPublicReadClient();
    const [a, b] = await Promise.all([db.from('quizzes').select('id'), db.from('quizzes').select('id')]);
    expect(seen.requests).toBe(1);
    expect(a.data).toEqual([{ id: 'q1' }]);
    expect(b.data).toEqual([{ id: 'q1' }]);
    await createPublicReadClient().from('quizzes').select('id');
    expect(seen.requests).toBe(1);
  });

  it('another URL, another header or another method is another request', async () => {
    render.scope = {};
    const db = createPublicReadClient();
    await db.from('quizzes').select('id');
    await db.from('quizzes').select('id,slug');
    await db.from('quizzes').select('id', { count: 'exact' });
    await db.from('quizzes').select('id', { count: 'exact', head: true });
    expect(seen.requests).toBe(4);
  });

  it('an rpc (POST) is never shared', async () => {
    render.scope = {};
    const db = createPublicReadClient();
    await Promise.all([db.rpc('dle_pool', { p_game: 'kpopdle' }), db.rpc('dle_pool', { p_game: 'kpopdle' })]);
    expect(seen.requests).toBe(2);
  });

  it('the next render asks again, and outside a render nothing is shared', async () => {
    render.scope = {};
    await createPublicReadClient().from('quizzes').select('id');
    render.scope = {};
    await createPublicReadClient().from('quizzes').select('id');
    expect(seen.requests).toBe(2);
    render.scope = null;
    await createPublicReadClient().from('quizzes').select('id');
    await createPublicReadClient().from('quizzes').select('id');
    expect(seen.requests).toBe(4);
  });

  it('a shared request that is cancelled gives every reader the error', async () => {
    shortTimeouts(80);
    mode = 'hang';
    render.scope = {};
    const db = createPublicReadClient();
    const [a, b] = await Promise.all([db.from('quizzes').select('id'), db.from('quizzes').select('id')]);
    expect(a.error).not.toBeNull();
    expect(b.error).not.toBeNull();
    expect(seen.requests).toBe(1);
  });
});

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('a read the database answered stays answered for the whole render', () => {
  it.each(['answer', 'big'] as const)('asked again after the limit has passed (%s body): the data, no error, no second request', async (body) => {
    shortTimeouts(120);
    mode = body;
    const want = body === 'big' ? BIG : [{ id: 'q1' }];
    render.scope = {};
    const first = await createPublicReadClient().from('quizzes').select('id');
    expect(first.error).toBeNull();
    await sleep(350); // the render goes on, longer than the limit
    const late = await createPublicReadClient().from('quizzes').select('id');
    expect(late.error).toBeNull();
    expect(late.data).toEqual(want);
    expect(first.data).toEqual(want);
    expect(seen.requests).toBe(1);
  });

  it('a count read late keeps its number (status and headers are kept with the body)', async () => {
    shortTimeouts(120);
    render.scope = {};
    const first = await createPublicReadClient().from('quizzes').select('id', { count: 'exact', head: true });
    await sleep(350);
    const late = await createPublicReadClient().from('quizzes').select('id', { count: 'exact', head: true });
    expect(first.count).toBe(7);
    expect(late.count).toBe(7);
    expect(late.error).toBeNull();
    expect(seen.requests).toBe(1);
  });

  it('an error answer of the database is kept as it is for the late reader (status and message)', async () => {
    shortTimeouts(120);
    mode = 'missing';
    render.scope = {};
    const first = await createPublicReadClient().from('quizzes').select('id');
    await sleep(350);
    const late = await createPublicReadClient().from('quizzes').select('id');
    expect(first.status).toBe(404);
    expect(late.status).toBe(404);
    expect(late.error?.code).toBe('PGRST205');
    expect(seen.requests).toBe(1);
  });

  it('a body that never ends is cut at the limit too: every reader gets the error, the connection is closed', async () => {
    shortTimeouts(120);
    mode = 'slow-body';
    render.scope = {};
    const db = createPublicReadClient();
    const t0 = Date.now();
    const [a, b] = await Promise.all([db.from('quizzes').select('id'), db.from('quizzes').select('id')]);
    expect(Date.now() - t0).toBeLessThan(3000);
    expect(a.error).not.toBeNull();
    expect(b.error).not.toBeNull();
    expect(a.data).toBeNull();
    expect(seen.requests).toBe(1);
    await vi.waitFor(() => expect(seen.closedByClient).toBe(1));
  });
});

// Four cases the first proofs left open (reviewer, 2026-12-20): each one is a line of fetchWithTimeout a change could break in silence.
describe('the edges of the limit and of the sharing', () => {
  it("a caller's signal that never fires does not lift the limit", async () => {
    const asked = shortTimeouts(80);
    mode = 'hang';
    const t0 = Date.now();
    await expect(fetchWithTimeout(`${url}/rest/v1/quizzes`, { signal: new AbortController().signal })).rejects.toThrow(/timeout|aborted/i);
    expect(Date.now() - t0).toBeLessThan(3000);
    expect(asked).toEqual([PUBLIC_READ_TIMEOUT_MS]);
    await vi.waitFor(() => expect(seen.closedByClient).toBe(1));
  });

  it('a GET that carries a signal is never shared, even inside one render', async () => {
    render.scope = {};
    const a = await fetchWithTimeout(`${url}/rest/v1/quizzes`, { signal: new AbortController().signal });
    const b = await fetchWithTimeout(`${url}/rest/v1/quizzes`, { signal: new AbortController().signal });
    expect([await a.json(), await b.json()]).toEqual([[{ id: 'q1' }], [{ id: 'q1' }]]);
    expect(seen.requests).toBe(2);
  });

  it('a read cancelled at the limit is kept for the render: a later reader gets the same error and no second request leaves', async () => {
    shortTimeouts(80);
    mode = 'hang';
    render.scope = {};
    await expect(fetchWithTimeout(`${url}/rest/v1/quizzes`)).rejects.toThrow(/timeout|aborted/i);
    await expect(fetchWithTimeout(`${url}/rest/v1/quizzes`)).rejects.toThrow(/timeout|aborted/i);
    expect(seen.requests).toBe(1);
  });

  it('an answer with no body (204) reaches every reader of the render as it is', async () => {
    mode = 'no-content';
    render.scope = {};
    const first = await fetchWithTimeout(`${url}/rest/v1/quizzes`);
    const late = await fetchWithTimeout(`${url}/rest/v1/quizzes`);
    expect([first.status, late.status]).toEqual([204, 204]);
    expect([await first.text(), await late.text()]).toEqual(['', '']);
    expect(seen.requests).toBe(1);
  });
});

describe('the limit at build', () => {
  it('is 25 s while the production build runs', async () => {
    const before = process.env.NEXT_PHASE;
    process.env.NEXT_PHASE = 'phase-production-build';
    vi.resetModules();
    try {
      const built = await import('./server');
      expect(built.PUBLIC_READ_TIMEOUT_MS).toBe(25_000);
    } finally {
      if (before === undefined) delete process.env.NEXT_PHASE; else process.env.NEXT_PHASE = before;
      vi.resetModules();
    }
  });
});

describe('the other clients keep no limit', () => {
  it('the service role client does not go through fetchWithTimeout', async () => {
    const asked = shortTimeouts(80);
    const { error } = await createServiceRoleClient().from('quizzes').select('id');
    expect(error).toBeNull();
    expect(asked).toEqual([]);
  });
});
