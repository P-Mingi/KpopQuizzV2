// CM-7: the route of Request a space. Flag off 404, no session 401, a foreign Origin 403, the actor is the session's, every text goes through the filter (a block stores nothing and
// rings nothing), a held text only marks the proposal, a missing SQL file is a plain error and never a made-up answer, one Discord alert per NEW proposal with no fan text in it.
import { NextResponse } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const guard = vi.hoisted(() => ({ fn: vi.fn() }));
vi.mock('./writes', () => ({ guardText: (...a: unknown[]) => guard.fn(...a) }));

import { CmError } from '../types';

import { useDiscord } from './discord';
import { route } from './route';
import { listMine, proposalBody, sendProposal, useProposalRpc } from './space-proposals';

import type { NextRequest } from 'next/server';
import type { VerifiedUser } from './session';

const ME = '11111111-1111-4111-8111-111111111111';
const URL0 = 'https://kpopquiz.org/api/community/space-proposals';
const user = (id: string): VerifiedUser => ({ id, aal: 'aal1' } as VerifiedUser);
const POST = (u: VerifiedUser | null) => route({ auth: 'user', body: proposalBody, site: 'kpop', env: {} as never, getUser: async () => u }, sendProposal);
const GET = (u: VerifiedUser | null) => route({ auth: 'user', site: 'kpop', env: {} as never, getUser: async () => u }, listMine);
const post = (b: unknown, headers: Record<string, string> = { origin: 'https://kpopquiz.org' }): NextRequest =>
  new Request(URL0, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(b) }) as unknown as NextRequest;
const BODY = { name: 'Dance covers', why: 'We like to share our own covers here', rules: ['Be kind', '', 'Credit the original'] };
const SENT = { id: 5, status: 'pending', created: true, created_at: '2026-12-24T10:00:00Z', known_name: null };
const HOOK = { DISCORD_MOD_QUEUE_WEBHOOK_URL: 'https://discord.com/api/webhooks/987654321098765432/BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB' };

let sent: Array<{ url: string; body: string }>;
beforeEach(() => {
  process.env.NET_COMMUNITY = '1';
  guard.fn.mockReset(); guard.fn.mockResolvedValue({ hold: null, flag: null, care: false });
  sent = [];
  useDiscord({ env: HOOK, fetch: (async (url: string, init: { body: string }) => { sent.push({ url, body: init.body }); return { status: 204, headers: { get: () => null } }; }) as never });
});
afterEach(() => { delete process.env.NET_COMMUNITY; useProposalRpc(null); useDiscord(null); vi.restoreAllMocks(); });

describe('POST /api/community/space-proposals', () => {
  it('flag off is a 404 and nothing is asked; no session is a 401; a foreign Origin is a 403', async () => {
    const fn = vi.fn(async () => SENT); useProposalRpc(fn);
    delete process.env.NET_COMMUNITY;
    expect((await POST(user(ME))(post(BODY))).status).toBe(404);
    process.env.NET_COMMUNITY = '1';
    expect((await POST(null)(post(BODY))).status).toBe(401);
    expect((await POST(user(ME))(post(BODY, { origin: 'https://evil.example' }))).status).toBe(403);
    expect(fn).not.toHaveBeenCalled();
    expect(guard.fn).not.toHaveBeenCalled();
  });

  it('a bad body (unknown key, short text, 4 rules, text too long) is a 400 and nothing is asked', async () => {
    const fn = vi.fn(async () => SENT); useProposalRpc(fn);
    for (const b of [{ ...BODY, user_id: ME }, { ...BODY, name: 'x' }, { ...BODY, why: 'short' }, { ...BODY, why: 'x'.repeat(141) }, { ...BODY, rules: ['a', 'b', 'c', 'd'] }, { ...BODY, rules: [] }, { ...BODY, rules: ['x'.repeat(81)] }, {}]) {
      expect((await POST(user(ME))(post(b))).status, JSON.stringify(b).slice(0, 40)).toBe(400);
    }
    expect(fn).not.toHaveBeenCalled();
  });

  it('the actor and the site come from the session and the route, the empty rule is dropped, the answer carries no known_name', async () => {
    const fn = vi.fn(async (_n: string, _a: Record<string, unknown>) => SENT); useProposalRpc(fn);
    const res = await POST(user(ME))(post({ ...BODY }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ id: 5, status: 'pending', created: true, created_at: '2026-12-24T10:00:00Z' });
    expect(fn.mock.calls[0]).toEqual(['cm_space_propose', { p_actor: ME, p_site: 'kpop', p_name: 'Dance covers', p_why: BODY.why, p_rules: ['Be kind', 'Credit the original'], p_flagged: false }]);
  });

  it('every text goes through the filter as a comment with no space; a block stores nothing and rings nothing', async () => {
    const fn = vi.fn(async () => SENT); useProposalRpc(fn);
    await POST(user(ME))(post(BODY));
    expect(guard.fn.mock.calls.map((c) => (c[1] as { text: string }).text)).toEqual(['Dance covers', BODY.why, 'Be kind', 'Credit the original']);
    for (const c of guard.fn.mock.calls) expect(c[1]).toMatchObject({ spaceId: null, channel: 'comment' });
    guard.fn.mockReset();
    guard.fn.mockResolvedValueOnce({ hold: null, flag: null, care: false }).mockResolvedValueOnce({ response: NextResponse.json({ error: 'filtered' }, { status: 422 }) });
    await vi.waitFor(() => expect(sent.length).toBe(1));
    sent.length = 0; fn.mockClear();
    const res = await POST(user(ME))(post(BODY));
    expect(res.status).toBe(422);
    expect(fn).not.toHaveBeenCalled();
    await new Promise((r) => setTimeout(r, 20));
    expect(sent.length).toBe(0);
  });

  it('a held or flagged text does not stop the proposal: it is marked flagged for the team', async () => {
    const fn = vi.fn(async (_n: string, _a: Record<string, unknown>) => SENT); useProposalRpc(fn);
    guard.fn.mockResolvedValueOnce({ hold: null, flag: null, care: false }).mockResolvedValueOnce({ hold: 'x', flag: null, care: false });
    expect((await POST(user(ME))(post(BODY))).status).toBe(200);
    expect(fn.mock.calls[0]![1]!.p_flagged).toBe(true);
  });

  it('the database refusal reaches the fan as its own code, with no age detail: not_eligible, rate_limited, has_open_space', async () => {
    for (const code of ['not_eligible', 'rate_limited', 'has_open_space'] as const) {
      useProposalRpc(async () => { throw new CmError(code); });
      const res = await POST(user(ME))(post(BODY));
      const j = await res.json();
      expect(j.error).toBe(code);
      expect(JSON.stringify(j)).not.toMatch(/age|adult|minor|18|teen|born/i);
    }
  });

  it('a database without the function (file not applied) is an error, never a made-up success', async () => {
    useProposalRpc(async () => { throw new CmError('not_live'); });
    const res = await POST(user(ME))(post(BODY));
    expect(res.status).toBeGreaterThanOrEqual(500);
    useProposalRpc(async () => ({ nonsense: true }));
    expect((await POST(user(ME))(post(BODY))).status).toBeGreaterThanOrEqual(500);
  });

  it('a new proposal rings Discord once after the answer: the name of our group or "custom name", never the typed text', async () => {
    useProposalRpc(async () => ({ ...SENT, known_name: null }));
    await POST(user(ME))(post({ ...BODY, name: 'My secret fan club', why: 'SECRETWHY is a reason that is long enough' }));
    await vi.waitFor(() => expect(sent.length).toBe(1));
    const b = JSON.parse(sent[0]!.body).content as string;
    expect(b).toContain('New request: custom name');
    for (const bad of ['secret', 'SECRETWHY', 'fan club', ME]) expect(b).not.toContain(bad);
    useDiscord({ env: HOOK, fetch: (async (url: string, init: { body: string }) => { sent.push({ url, body: init.body }); return { status: 204, headers: { get: () => null } }; }) as never });
    sent.length = 0;
    useProposalRpc(async () => ({ ...SENT, known_name: 'Stray Kids' }));
    await POST(user(ME))(post({ ...BODY, name: 'stray kids' }));
    await vi.waitFor(() => expect(sent.length).toBe(1));
    expect(JSON.parse(sent[0]!.body).content).toContain('New request: Stray Kids');
  });

  it('the same proposal sent again (created false) rings nothing; a webhook down never changes the answer', async () => {
    useProposalRpc(async () => ({ ...SENT, created: false }));
    expect((await POST(user(ME))(post(BODY))).status).toBe(200);
    await new Promise((r) => setTimeout(r, 20));
    expect(sent.length).toBe(0);
    useDiscord({ env: HOOK, fetch: (async () => { throw new Error('down'); }) as never });
    useProposalRpc(async () => SENT);
    expect((await POST(user(ME))(post(BODY))).status).toBe(200);
  });
});

describe('GET /api/community/space-proposals', () => {
  const MINE = [{ id: 2, name: 'Dance covers', status: 'declined', decline_code: 'meetups', created_at: '2026-12-20T10:00:00Z' }];
  it('lists the own proposals of the session only, and drops a malformed row', async () => {
    const fn = vi.fn(async (_n: string, _a: Record<string, unknown>) => [...MINE, { nope: 1 }, null]); useProposalRpc(fn);
    const res = await GET(user(ME))(new Request(`${URL0}?p_user=22222222-2222-4222-8222-222222222222`) as unknown as NextRequest);
    expect(await res.json()).toEqual({ proposals: MINE });
    expect(fn.mock.calls[0]).toEqual(['cm_space_proposals_mine', { p_user: ME, p_site: 'kpop' }]);
  });
  it('no session is 401, flag off is 404, a failing database is an error', async () => {
    useProposalRpc(async () => MINE);
    expect((await GET(null)(new Request(URL0) as unknown as NextRequest)).status).toBe(401);
    useProposalRpc(async () => { throw new CmError('not_live'); });
    expect((await GET(user(ME))(new Request(URL0) as unknown as NextRequest)).status).toBeGreaterThanOrEqual(500);
    delete process.env.NET_COMMUNITY;
    expect((await GET(user(ME))(new Request(URL0) as unknown as NextRequest)).status).toBe(404);
  });
});
