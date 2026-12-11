// KpopCards CARDS-UPGRADE-1 lane E: /api/cards/types/quiz against a recording stand-in for Supabase. Flag off: 404 and no database client. Flag on: the list of quiz cards (question,
// never the answer), one try (the database decides), the keyed write, the guards.
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  user: null as { id: string } | null,
  serviceMade: 0,
  rpcCalls: [] as Array<{ fn: string; args: Record<string, unknown> }>,
  rpcResult: {} as Record<string, { data?: unknown; error?: { message: string } | null }>,
  tables: {} as Record<string, unknown[]>,
}));
vi.mock('@/lib/site/registry', async (orig) => ({ ...(await orig<typeof import('@/lib/site/registry')>()), get SITE_ID() { return 'hub'; } }));
vi.mock('@/lib/editorial/accounts', () => ({ isEditorialUser: async () => false }));

function builder(table: string): unknown {
  const b: Record<string, unknown> = {};
  const self = (): unknown => b;
  for (const m of ['select', 'eq', 'in', 'order', 'gt', 'limit']) b[m] = self;
  b.maybeSingle = async () => ({ data: null, error: null });
  b.then = (res: (v: unknown) => unknown) => res({ data: h.tables[table] ?? [], error: null });
  b.range = async (from: number, to: number) => ({ data: (h.tables[table] ?? []).slice(from, to + 1), error: null });
  return b;
}
const db = {
  from: (t: string) => builder(t),
  rpc: async (fn: string, args: Record<string, unknown>) => {
    h.rpcCalls.push({ fn, args });
    const r = h.rpcResult[fn];
    return { data: r?.data ?? null, error: r?.error ?? null };
  },
};
vi.mock('@/lib/supabase/server', () => ({
  createServerClient: async () => ({ auth: { getUser: async () => ({ data: { user: h.user } }) } }),
  createServiceRoleClient: () => {
    h.serviceMade += 1;
    return db;
  },
}));

import { resetCatalogCache } from '@/lib/cards/catalog';
import { ERROR_STATUS } from '@/lib/kpopcards/contract';
import { resetRateLimits } from '@/lib/kpopcards/rate-limit';
import { resetWorldCache } from '@/lib/kpopcards/server';

import { GET, POST } from './quiz/route';

const ORIGIN = 'http://localhost:3021';
const K = '11111111-2222-3333-4444-555555555555';
const req = (body?: unknown, headers: Record<string, string> = {}): NextRequest =>
  new NextRequest(`${ORIGIN}/api/cards/types/quiz`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { host: 'localhost:3021', origin: ORIGIN, 'content-type': 'application/json', ...headers },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

const ENTITIES = [{ id: 'group:aespa', kind: 'group', name: 'Invented Group', group_id: null, debut_year: 2020, sort_key: 'a', lock_reasons: {} }];
const ROWS = [
  { card_no: 1, num: 'BV1-0001', entity_id: 'group:aespa', rarity: 'C', edition: 'std', photo_id: null },
  { card_no: 7, num: 'BV1-0007', entity_id: 'group:aespa', rarity: 'U', edition: 'stage', photo_id: null, variant: 'quiz' },
];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-12T10:30:00Z'));
  h.user = { id: 'u1' };
  h.serviceMade = 0;
  h.rpcCalls = [];
  h.rpcResult = {};
  h.tables = { cards_catalog: ROWS, cards_entities: ENTITIES, cards_photos: [], cards_group_types: [{ entity_id: 'group:aespa', gender: 'girl' }], cards_owned: [], cards_quiz_tries: [] };
  vi.stubEnv('NET_CARDS', '1');
  vi.stubEnv('NET_CARDS_BRIDGES', '1');
  resetCatalogCache();
  resetWorldCache();
  resetRateLimits();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe('flag off (the default)', () => {
  it('GET and POST answer 404 and touch no database client', async () => {
    const g = await GET(req());
    const p = await POST(req({ card: 7, answer: 'x' }, { 'idempotency-key': K }));
    expect(g.status).toBe(404);
    expect(p.status).toBe(404);
    expect(h.serviceMade).toBe(0);
    expect(h.rpcCalls).toEqual([]);
  });
});

describe('flag on', () => {
  beforeEach(() => { vi.stubEnv('NET_CARDS_NEW_TYPES', '1'); });

  it('GET lists the quiz card with its question and the tries left, never an answer', async () => {
    const r = await GET(req());
    expect(r.status).toBe(200);
    const j = (await r.json()) as { cards: Array<Record<string, unknown>> };
    expect(j.cards).toHaveLength(1);
    expect(j.cards[0]).toMatchObject({ n: 7, entity: 'group:aespa', unlocked: false, triesLeft: 3 });
    expect(String(j.cards[0]!.question)).toMatch(/\?$/);
    expect(JSON.stringify(j)).not.toMatch(/supernova/i);
  });
  it('GET without a session is 401', async () => {
    h.user = null;
    expect((await GET(req())).status).toBe(401);
  });
  it('POST needs the idempotency key', async () => {
    expect((await POST(req({ card: 7, answer: 'x' }))).status).toBe(400);
    expect(h.rpcCalls.filter((c) => c.fn === 'cards_quiz_unlock')).toEqual([]);
  });
  it('POST with a bad body is 400 and never reaches the database', async () => {
    for (const body of [{ card: 'x', answer: 'a' }, { card: 7 }, { card: 0, answer: 'a' }, { card: 7, answer: 'a'.repeat(200) }]) {
      expect((await POST(req(body, { 'idempotency-key': K }))).status).toBe(400);
    }
    expect(h.rpcCalls.filter((c) => c.fn === 'cards_quiz_unlock')).toEqual([]);
  });
  it('a wrong answer counts a try and adds nothing', async () => {
    h.rpcResult.cards_quiz_unlock = { data: { ok: false, owned: false, tries_left: 2 } };
    const r = await POST(req({ card: 7, answer: 'no' }, { 'idempotency-key': K }));
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ok: false, owned: false, card: 7, triesLeft: 2 });
    const call = h.rpcCalls.find((c) => c.fn === 'cards_quiz_unlock')!;
    expect(call.args).toMatchObject({ p_user: 'u1', p_key: K, p_card: 7, p_answer: 'no' });
  });
  it('a right answer unlocks and hands back the sentence and its source', async () => {
    h.rpcResult.cards_quiz_unlock = { data: { ok: true, owned: true, tries_left: 3 } };
    const r = await POST(req({ card: 7, answer: 'yes' }, { 'idempotency-key': K }));
    const j = (await r.json()) as Record<string, unknown>;
    expect(j).toMatchObject({ ok: true, owned: true, card: 7, triesLeft: 3 });
    expect(String(j.text).length).toBeGreaterThan(10);
    expect(j.source).toMatchObject({ label: 'Wikipedia' });
  });
  it('a database refusal maps to its code', async () => {
    h.rpcResult.cards_quiz_unlock = { error: { message: 'cards: locked' } };
    const r = await POST(req({ card: 7, answer: 'x' }, { 'idempotency-key': K }));
    expect(r.status).toBe(ERROR_STATUS.locked);
  });
  it('a cross-site POST is refused', async () => {
    const r = await POST(req({ card: 7, answer: 'x' }, { 'idempotency-key': K, origin: 'http://evil.example' }));
    expect(r.status).toBe(403);
    expect(h.rpcCalls.filter((c) => c.fn === 'cards_quiz_unlock')).toEqual([]);
  });
});
