// CM-7: the staff side of Request a space on the owner console API. The route file runs the admin lock first (404 for a non admin and for aal1), the dispatcher then answers the flag (404),
// the Origin (403), the body (400) and the database function (the owner and global admins only). The database is the in-memory twin of the SQL (fake-proposals.ts).
import { NextRequest, NextResponse } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const gate = vi.hoisted(() => ({ fn: vi.fn() }));
vi.mock('@/lib/admin/guard', () => ({ requireAdmin: (...a: unknown[]) => gate.fn(...a) }));

import { GET as ROUTE_GET, PATCH as ROUTE_PATCH } from '../../../app/api/admin/community/[...path]/route';

import { adminDispatch } from './admin-handlers';
import { FakeProposals } from './fake-proposals';
import { useProposalRpc } from './space-proposals';

const OWNER = '00000000-0000-4000-8000-000000000001';
const ADMIN = '00000000-0000-4000-8000-000000000002';
const MOD = '00000000-0000-4000-8000-000000000003';
const FAN = '00000000-0000-4000-8000-000000000004';
let fake: FakeProposals;

const req = (method: string, path: string, body?: unknown, headers: Record<string, string> = {}): NextRequest =>
  new NextRequest(`http://localhost/api/admin/community/${path}`, { method, headers: { host: 'localhost', origin: 'http://localhost', 'content-type': 'application/json', ...headers }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
const go = async (method: string, path: string, body?: unknown, who = OWNER, headers: Record<string, string> = {}): Promise<{ status: number; body: any }> => {
  const [p] = path.split('?');
  const r = await adminDispatch(method, req(method, path, body, headers), p!.split('/'), who);
  return { status: r.status, body: await r.json() };
};
const ask = (name: string, o: { site?: string; flagged?: boolean } = {}) => fake.rpc('cm_space_propose', { p_actor: FAN, p_site: o.site ?? 'kpop', p_name: name, p_why: 'We want a place for this and we will keep it kind', p_rules: ['Be kind'], p_flagged: o.flagged ?? false }) as Promise<{ id: number }>;

beforeEach(() => {
  vi.stubEnv('NET_COMMUNITY', '1');
  fake = new FakeProposals({ staff: new Set([OWNER, ADMIN]), eligible: new Set([FAN]), handles: { [FAN]: 'mira_reads' }, groups: { kpop: ['ILLIT'] }, openSpaces: {} });
  useProposalRpc((n, a) => fake.rpc(n, a));
});
afterEach(() => { useProposalRpc(null); vi.unstubAllEnvs(); gate.fn.mockReset(); });

describe('GET and PATCH space-proposals on the console API', () => {
  it('the owner and a global admin read the pending queue, oldest first, with a handle and no age; a moderator or a fan is forbidden', async () => {
    await ask('ILLIT'); await ask('Ticket swap', { flagged: true });
    for (const who of [OWNER, ADMIN]) {
      const r = await go('GET', 'space-proposals?site=kpop', undefined, who);
      expect(r.status).toBe(200);
      expect(r.body.proposals.map((p: { name: string }) => p.name)).toEqual(['ILLIT', 'Ticket swap']);
      expect(r.body.proposals[0]).toMatchObject({ author: 'mira_reads', known: true, flagged: false, status: 'pending' });
      expect(r.body.proposals[1].flagged).toBe(true);
      expect(JSON.stringify(r.body)).not.toMatch(/birth|born|age|adult|minor/i);
    }
    for (const who of [MOD, FAN]) expect((await go('GET', 'space-proposals?site=kpop', undefined, who)).body.error).toBe('forbidden');
    expect((await go('GET', 'space-proposals?site=anime')).body.proposals).toEqual([]);
  });

  it('approve marks it opened, decline needs one code of the list, a decision is final', async () => {
    const a = await ask('ILLIT'); const b = await ask('Ticket swap');
    expect((await go('PATCH', `space-proposals/${a.id}`, { status: 'opened' })).body).toEqual({ id: a.id, status: 'opened', decline_code: null });
    expect((await go('PATCH', `space-proposals/${b.id}`, { status: 'declined' })).status).toBe(400);
    expect((await go('PATCH', `space-proposals/${b.id}`, { status: 'declined', reason: 'free words' })).status).toBe(400);
    expect((await go('PATCH', `space-proposals/${b.id}`, { status: 'pending' })).status).toBe(400);
    expect((await go('PATCH', `space-proposals/${b.id}`, { status: 'declined', reason: 'not_allowed', extra: 1 })).status).toBe(400);
    expect((await go('PATCH', `space-proposals/${b.id}`, { status: 'declined', reason: 'not_allowed' }, ADMIN)).body).toEqual({ id: b.id, status: 'declined', decline_code: 'not_allowed' });
    expect((await go('PATCH', `space-proposals/${a.id}`, { status: 'declined', reason: 'other' })).body.error).toBe('action_invalid');
    expect((await go('PATCH', 'space-proposals/999', { status: 'opened' })).body.error).toBe('not_found');
    expect((await go('PATCH', `space-proposals/${b.id}`, { status: 'opened' }, MOD)).body.error).toBe('forbidden');
    expect((await go('GET', 'space-proposals')).body.proposals).toEqual([]);
    expect((await go('GET', 'space-proposals?status=declined')).body.proposals[0]).toMatchObject({ name: 'Ticket swap', decline_code: 'not_allowed' });
    const mine = (await fake.rpc('cm_space_proposals_mine', { p_user: FAN, p_site: 'kpop' })) as Array<{ status: string }>;
    expect(mine.map((m) => m.status).sort()).toEqual(['declined', 'opened']);
  });

  it('flag off is a 404 and nothing is asked; a write from another origin is a 403', async () => {
    const a = await ask('ILLIT');
    expect((await go('PATCH', `space-proposals/${a.id}`, { status: 'opened' }, OWNER, { origin: 'https://evil.example' })).status).toBe(403);
    expect(fake.rows[0]!.status).toBe('pending');
    vi.stubEnv('NET_COMMUNITY', '');
    expect((await go('GET', 'space-proposals')).status).toBe(404);
    expect((await go('PATCH', `space-proposals/${a.id}`, { status: 'opened' })).status).toBe(404);
    expect(fake.rows[0]!.status).toBe('pending');
  });

  it('a database without the functions (file not applied) is an error, not an empty queue', async () => {
    useProposalRpc(async () => { const { CmError } = await import('../types'); throw new CmError('not_live'); });
    const r = await go('GET', 'space-proposals');
    expect(r.status).toBe(503);
  });
});

describe('the route file runs the admin lock first', () => {
  const ctx = (path: string[]) => ({ params: Promise.resolve({ path }) });
  it('a non admin, and an admin at aal1, get the 404 of the lock and the database is never asked', async () => {
    const spy = vi.fn(async () => []); useProposalRpc(spy);
    gate.fn.mockResolvedValue({ ok: false, res: NextResponse.json({ error: 'not_found' }, { status: 404 }) });
    expect((await ROUTE_GET(req('GET', 'space-proposals'), ctx(['space-proposals']))).status).toBe(404);
    expect((await ROUTE_PATCH(req('PATCH', 'space-proposals/1', { status: 'opened' }), ctx(['space-proposals', '1']))).status).toBe(404);
    expect(spy).not.toHaveBeenCalled();
  });
  it('a verified admin at aal2 reaches the dispatcher with their own id', async () => {
    await ask('ILLIT');
    gate.fn.mockResolvedValue({ ok: true, user: { id: OWNER } });
    const r = await ROUTE_GET(req('GET', 'space-proposals'), ctx(['space-proposals']));
    expect(r.status).toBe(200);
    expect((await r.json()).proposals.length).toBe(1);
  });
});
