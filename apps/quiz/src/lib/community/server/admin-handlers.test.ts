import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useFilterReader } from '../filters/load';
import { CAST, fakeDriver, nonce, seedWorld, uniqueText } from '../contract-cases';

import { adminDispatch, useGroupsReader } from './admin-handlers';
import { adminGifs, adminGifStill } from './admin-gifs';
import { useFakeCommunity } from './rpc';

type D = ReturnType<typeof fakeDriver>;
let d: D;

function req(method: string, body?: unknown, headers: Record<string, string> = {}, path = '/api/admin/community/x'): NextRequest {
  return new NextRequest(`http://localhost${path}`, { method, headers: { host: 'localhost', origin: 'http://localhost', 'content-type': 'application/json', ...headers }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
}
const go = async (method: string, path: string, body?: unknown, who = 'mingi', headers: Record<string, string> = {}): Promise<{ status: number; body: any }> => {
  const [p, qs] = path.split('?');
  const r = await adminDispatch(method, req(method, body, headers, `/api/admin/community/${path}`), p!.split('/'), d.world.user[who]!);
  void qs;
  return { status: r.status, body: await r.json() };
};

beforeEach(async () => {
  vi.stubEnv('NET_COMMUNITY', '1');
  vi.stubEnv('NET_COMMUNITY_GIFS', '1');
  vi.stubEnv('NET_COMMUNITY_GIF_PROVIDER', 'fixture');
  d = fakeDriver();
  await seedWorld(d);
  useFakeCommunity(d.store);
  useFilterReader({ data: async () => ({ terms: { abuse: [{ term: 'bitch', action: 'block' }], rows: [{ term: 'dating', lang: 'EN', category: 'private_life', action: 'hold', nearName: true }, { term: 'hotel', lang: 'EN', category: 'sasaeng', action: 'hold', nearName: true }] }, linkAllow: [{ domain: 'kpopquiz.org', site: 'all' }] }), space: async () => ({ names: ['Felix', 'Stray Kids'], titles: ['Hotel Del Luna'] }) });
});
afterEach(() => {
  useFakeCommunity(null);
  useFilterReader(null);
  useGroupsReader(null);
  vi.unstubAllEnvs();
});

describe('the owner console API', () => {
  it('flag off: 404, a write from another origin: 403, an unknown path: 404', async () => {
    expect((await go('GET', 'spaces')).status).toBe(200);
    expect((await go('POST', 'filters/test', {}, 'mingi', { origin: 'https://evil.example' })).status).toBe(403);
    expect((await go('GET', 'nothing-here')).status).toBe(404);
    vi.stubEnv('NET_COMMUNITY', '');
    expect((await go('GET', 'spaces')).status).toBe(404);
  });

  it('spaces: list, create, move through the legal states, approve space rules', async () => {
    const list = await go('GET', 'spaces');
    expect(list.body.spaces.length).toBe(4);
    const grp = d.store.addGroup({ slug: 'bts-x', name: 'BTS X', site_id: 'kpop' });
    const c = await go('POST', 'spaces', { site: 'kpop', kind: 'fandom', slug: 'bts-x', name: 'BTS X', group_id: grp });
    expect(c.status).toBe(200);
    const id = c.body.space.id as number;
    expect((await go('POST', 'spaces', { site: 'kpop', kind: 'fandom', slug: 'bts-x', name: 'BTS X', group_id: grp })).status).toBeGreaterThanOrEqual(409);
    const open = await go('PATCH', `spaces/${id}`, { status: 'open' });
    expect(open.body.error).toBe('unlock_incomplete');
    expect(open.status).toBe(409);
    expect((await go('PATCH', `spaces/${id}`, { status: 'closed' })).status).toBe(200);
    // the owner is the only one: a fan is refused by the RPC
    expect((await go('PATCH', `spaces/${id}`, { status: 'open' }, 'sol')).status).toBe(403);
    const upd = await d.call('service', 'cm_space_update', { p_actor: d.world.user.dawoon, p_space: d.world.space.stay, p_patch: { rules_extra: ['Keep stream party links in the pinned post.'] } });
    expect((upd as { space: { rules_extra_pending: string[] } }).space.rules_extra_pending).toHaveLength(1);
    const ok = await go('POST', `spaces/${d.world.space.stay}/rules`, { approve: true });
    expect(ok.body.space.rules_extra).toEqual(['Keep stream party links in the pinned post.']);
  });

  it('site facts with the unlock gates, requests, staff, applications', async () => {
    const f = await go('GET', 'site-facts?site=kpop');
    expect(f.body.facts.site_id).toBe('kpop');
    expect(Array.isArray(f.body.gates)).toBe(true);
    for (const g of f.body.gates) expect(g.gates.map((x: { id: string }) => x.id)).toEqual(['D', 'T', 'S', 'C']);
    expect((await go('GET', 'requests')).status).toBe(200);
    expect((await go('GET', 'staff')).body.staff.length).toBeGreaterThan(3);
    const set = await go('POST', 'staff', { user: d.world.user.dawoon, role: 'global_admin' });
    expect(set.status).toBe(200);
    expect((await go('POST', 'staff', { user: d.world.user.sol, role: 'global_admin' }, 'lucie')).status).toBe(403);
    await d.call('service', 'cm_apply', { p_actor: d.world.user.mira, p_space_target: 'stray-kids', p_site: 'kpop', p_answers: {}, p_adult: true, p_code_accepted: true });
    const apps = await go('GET', 'applications');
    expect(apps.body.applications).toHaveLength(1);
    const dec = await go('PATCH', `applications/${apps.body.applications[0].id}`, { status: 'interview', note: 'Call on Friday.' });
    expect(dec.body.application.status).toBe('interview');
  });

  it('filters: list, add, remove, and the tester runs the write-route engine', async () => {
    expect((await go('GET', 'filters')).body.terms).toBeDefined();
    const add = { term: 'airport photos', lang: 'en', category: 'sasaeng', action: 'hold', near_name: true };
    expect((await go('POST', 'filters', add)).status).toBe(200);
    expect((await go('GET', 'filters')).body.terms.some((t: { term: string }) => t.term === 'airport photos')).toBe(true);
    expect((await go('DELETE', 'filters', add)).status).toBe(200);
    expect((await go('POST', 'filters', { ...add, term: '' })).status).toBe(400);
    const test = (s: string) => go('POST', 'filters/test', { sentence: s, space: d.world.space.stay });
    expect((await test('Is Felix dating someone?')).body.result).toMatchObject({ verdict: 'hold', category: 'private_life', rule: 'R2', priority: 'P2' });
    expect((await test('This dating sim quiz is hard')).body.result.verdict).toBe('pass');
    expect((await test('Hotel Del Luna with Felix')).body.result.verdict).toBe('pass');
    expect((await test('add me on insta')).body.result).toMatchObject({ verdict: 'block', category: 'contact' });
    expect((await test('https://example-shop.com/sale')).body.result).toMatchObject({ verdict: 'block', category: 'link' });
  });

  it('links: add and remove a domain', async () => {
    expect((await go('POST', 'links', { domain: 'namu.wiki', site: 'kpop', note: 'Korean wiki for discography facts.' })).status).toBe(200);
    expect((await go('GET', 'filters')).body.links.some((l: { domain: string }) => l.domain === 'namu.wiki')).toBe(true);
    expect((await go('DELETE', 'links', { domain: 'namu.wiki', site: 'kpop' })).status).toBe(200);
    expect((await go('POST', 'links', { domain: 'x' })).status).toBe(400);
  });

  it('escalations and appeals older than 7 days, and resolve', async () => {
    const id = ((await d.call('service', 'cm_send', { p_actor: d.world.user.sol, p_channel: d.world.channel.stay_general, p_kind: 'text', p_body: uniqueText('s'), p_nonce: nonce() })) as { message: { id: number } }).message.id;
    await d.call('service', 'cm_report', { p_actor: d.world.user.yuna, p_site: 'kpop', p_space: d.world.space.stay, p_target_type: 'message', p_target_id: String(id), p_reason: 'sasaeng' });
    const q = (await d.call('service', 'cm_queue', { p_actor: d.world.user.lucie, p_space: d.world.space.stay })) as { items: Array<{ key: string; report_ids: number[] }> };
    await d.call('service', 'cm_mod_act', { p_actor: d.world.user.lucie, p_space: d.world.space.stay, p_target_type: 'message', p_target_id: String(id), p_actions: [{ action: 'escalate' }], p_report: q.items[0]!.report_ids[0] });
    const esc = await go('GET', 'escalations?site=kpop');
    expect(esc.body.items).toHaveLength(1);
    const res = await go('POST', 'escalations/resolve', { key: esc.body.items[0].key, outcome: 'no_action', note: 'Message hidden by @lucie_stay at 18:53. No location was shared.' });
    expect([res.status, res.body.ok]).toEqual([200, true]);
    expect((await go('GET', 'escalations?site=kpop')).body.items).toHaveLength(0);
    expect((await go('GET', 'appeals')).body.items).toEqual([]);
  });

  it('sanctions, stats, invites (the code is shown once and only its hash is stored)', async () => {
    expect((await go('GET', 'sanctions')).body.sanctions).toEqual([]);
    expect((await go('GET', 'stats?site=kpop')).body.rows).toBeDefined();
    const inv = await go('POST', 'invites', { space: d.world.space.stay, max_uses: 5, days: 7 });
    expect(inv.body.code).toMatch(/^[A-Za-z0-9_-]{12}$/);
    expect(d.store.invites.at(-1)!.code_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(d.store.invites)).not.toContain(inv.body.code);
  });
});

describe('contract items of round D (U3)', () => {
  it('a global admin by handle, with or without the @', async () => {
    expect((await go('POST', 'staff', { handle: '@sol_moa', role: 'global_admin' })).status).toBe(200);
    expect((await go('GET', 'staff')).body.staff.some((s: { user: { handle: string } }) => s.user.handle === 'sol_moa')).toBe(true);
    expect((await go('POST', 'staff', { handle: 'nobody_here', role: 'global_admin' })).status).toBe(404);
    expect((await go('POST', 'staff', { role: 'global_admin' })).status).toBe(400);
  });
  it('probation: confirm, extend once, remind', async () => {
    const teo = d.world.user.teo;
    const staff = (await go('GET', `staff?space=${d.world.space.stay}`)).body.staff.find((s: { user: { handle: string } }) => s.user.handle === 'teo_army');
    expect(staff.two_step === null || typeof staff.two_step === 'boolean').toBe(true);
    expect(staff.probation_extended).toBe(false);
    const ext = await go('POST', 'staff/probation', { space: d.world.space.stay, user: teo, action: 'extend' });
    expect([ext.status, ext.body.ok]).toEqual([200, true]);
    expect((await go('POST', 'staff/probation', { space: d.world.space.stay, user: teo, action: 'extend' })).status).toBeGreaterThanOrEqual(409);
    expect((await go('POST', 'staff/probation', { space: d.world.space.stay, user: teo, action: 'confirm' })).status).toBe(200);
    expect((await go('POST', 'staff/probation', { space: d.world.space.stay, user: teo, action: 'nope' })).status).toBe(400);
  });
  it('set access alone keeps the status', async () => {
    const r = await go('PATCH', `spaces/${d.world.space.stay}`, { status: 'open', access: 'invite' });
    expect([r.status, r.body.space.status, r.body.space.access]).toEqual([200, 'open', 'invite']);
  });
  it('the groups for the wizard are the groups without a space', async () => {
    useGroupsReader(async () => [{ id: d.world.group.bts, slug: 'bts', name: 'BTS' }, { id: d.world.group['stray-kids'], slug: 'stray-kids', name: 'Stray Kids' }]);
    const g = await go('GET', 'groups?site=kpop');
    expect(g.body.groups.map((x: { slug: string }) => x.slug)).toEqual(['bts']);
  });
  it('plays and clean_90d on applications, plays90 on the gates', async () => {
    await d.call('service', 'cm_apply', { p_actor: d.world.user.mira, p_space_target: 'stray-kids', p_site: 'kpop', p_answers: {}, p_adult: true, p_code_accepted: true });
    const a = (await go('GET', 'applications')).body.applications[0];
    expect(typeof a.plays).toBe('number');
    expect(typeof a.clean_90d).toBe('boolean');
    const f = await go('GET', 'site-facts?site=kpop');
    for (const g of f.body.gates) expect(g.gates[1].text).toMatch(/^Plays in 90 days/);
  });
  it('the tester replaces [member] with a stage name of the space, on the server', async () => {
    const r = await go('POST', 'filters/test', { sentence: 'Is [member] dating someone?', space: d.world.space.stay });
    expect(r.body.result).toMatchObject({ verdict: 'hold', category: 'private_life' });
  });
});

describe('round D8: proposals and rest dismissal', () => {
  it('a space staff member proposes, global staff approve (the term goes live) or decline', async () => {
    const { postPropose, getProposals } = await import('./handlers');
    const { useTestSession } = await import('./session');
    useTestSession(async () => ({ id: d.world.user.dawoon!, aal: 'aal2' }));
    const mk = (body: unknown): NextRequest => new NextRequest('http://localhost/api/community/mod/filters/propose', { method: 'POST', headers: { host: 'localhost', origin: 'http://localhost', 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const a = await postPropose(mk({ kind: 'term', term: 'airport photos', lang: 'en', category: 'sasaeng', action: 'hold', near_name: true }));
    const b = await postPropose(mk({ kind: 'link', domain: 'Namu.wiki', site: 'kpop', note: 'Korean wiki for discography facts.' }));
    expect([a.status, b.status]).toEqual([200, 200]);
    expect((await postPropose(mk({ kind: 'term', extra: 1 }))).status).toBe(400);
    const list = (await go('GET', 'proposals')).body.proposals;
    expect(list).toHaveLength(2);
    const { proposalLine } = await import('../console-view');
    expect(list.map(proposalLine)).toEqual(['@dawoon proposes "airport photos" for Sasaeng, hold, only near a name', '@dawoon proposes namu.wiki for kpopquiz.org: "Korean wiki for discography facts."']);
    expect((await go('POST', `proposals/${list[0].id}`, { approve: true })).status).toBe(200);
    expect((await go('POST', `proposals/${list[1].id}`, { approve: false })).status).toBe(200);
    expect((await go('GET', 'proposals')).body.proposals).toEqual([]);
    expect((await go('GET', 'filters')).body.terms.some((x: { term: string }) => x.term === 'airport photos')).toBe(true);
    useTestSession(async () => ({ id: d.world.user.sol!, aal: 'aal2' }));
    expect((await getProposals(new NextRequest('http://localhost/x', { headers: { host: 'localhost' } }))).status).toBe(404);
    useTestSession(null);
  });
  it('the rest proposal stays hidden until the next quiet window, from the server', async () => {
    const r = await go('POST', `spaces/${d.world.space.stay}/rest-dismiss`, { on: true });
    expect(r.status).toBe(200);
    expect(Date.parse(r.body.until)).toBeGreaterThan(d.store.now());
    const list = (await go('GET', 'spaces')).body.spaces.find((s: { id: number }) => s.id === d.world.space.stay);
    expect(list.rest_dismissed_until).toBe(r.body.until);
    expect((await go('POST', `spaces/${d.world.space.stay}/rest-dismiss`, { on: false })).body.until).toBeNull();
    expect((await go('POST', `spaces/${d.world.space.stay}/rest-dismiss`, { on: true }, 'sol')).status).toBe(403);
  });
});

describe('CM-9: the owner names a moderator by handle', () => {
  const handleOf = (k: string): string => CAST[k]!.handle;
  const plannedSpace = async (slug: string): Promise<number> => {
    const grp = d.store.addGroup({ slug, name: slug, site_id: 'kpop' });
    return ((await go('POST', 'spaces', { site: 'kpop', kind: 'fandom', slug, name: slug, group_id: grp })).body.space.id as number);
  };

  it('appoints a moderator of a planned space with no volunteer yet; the staff count moves from 0 to 1 and the answer is just ok', async () => {
    const id = await plannedSpace('ateez');
    expect((await go('GET', 'spaces')).body.spaces.find((s: { id: number }) => s.id === id).staff).toBe(0);
    const r = await go('POST', `spaces/${id}/moderator`, { handle: `@${handleOf('mira')}` });
    expect([r.status, r.body]).toEqual([200, { ok: true }]);
    expect((await go('GET', 'spaces')).body.spaces.find((s: { id: number }) => s.id === id).staff).toBe(1);
    const row = (await go('GET', `staff?space=${id}`)).body.staff.find((x: { user: { handle: string } }) => x.user.handle === handleOf('mira'));
    expect(row.role).toBe('probation'); // a new moderator starts on a 30 day probation
    expect(row.probation_until).not.toBeNull();
  });

  it('refuses: a fan or a global admin who is not the owner, an unknown handle, a Team account, a bad shape, a foreign origin, the flag off', async () => {
    const id = await plannedSpace('txt');
    expect((await go('POST', `spaces/${id}/moderator`, { handle: handleOf('mira') }, 'sol')).status).toBe(403);
    const nobody = await go('POST', `spaces/${id}/moderator`, { handle: 'nobody_here_xx' });
    expect([nobody.status, nobody.body.error]).toEqual([404, 'not_found']);
    expect((await go('POST', `spaces/${id}/moderator`, { handle: handleOf('mira') }, 'mingi', { origin: 'https://evil.example' })).status).toBe(403);
    expect((await go('POST', `spaces/${id}/moderator`, { handle: 'x' })).status).toBe(400);
    expect((await go('POST', `spaces/${id}/moderator`, {})).status).toBe(400);
    expect((await go('POST', 'spaces/moderator', { handle: handleOf('mira') })).status).toBe(404);
    expect((await go('GET', `spaces/${id}/moderator`)).status).toBe(404);
    expect((await go('GET', 'spaces')).body.spaces.find((s: { id: number }) => s.id === id).staff).toBe(0);
    vi.stubEnv('NET_COMMUNITY', '');
    expect((await go('POST', `spaces/${id}/moderator`, { handle: handleOf('mira') })).status).toBe(404);
  });

  it('a fan who cannot hold the role gets a plain refusal that carries no reason field (no age leaves the server); a Team account reads the same', async () => {
    const id = await plannedSpace('seventeen');
    const kai = await go('POST', `spaces/${id}/moderator`, { handle: handleOf('kai') }); // under 18 in the cast: the age rule, answered as a bare not_eligible
    expect([kai.status, kai.body]).toEqual([403, { error: 'not_eligible' }]);
    const team = await go('POST', `spaces/${id}/moderator`, { handle: handleOf('team') });
    expect([team.status, team.body]).toEqual([403, { error: 'not_eligible' }]); // the same body as the age refusal: nothing tells the two apart
    expect((await go('GET', 'spaces')).body.spaces.find((s: { id: number }) => s.id === id).staff).toBe(0);
  });
});

describe('AM08: the appointment answers one generic refusal, and a non-owner appoints from an approved application', () => {
  const apply = async (who: string, target: string): Promise<number> => {
    const r = (await d.call('service', 'cm_apply', { p_actor: d.world.user[who], p_space_target: target, p_site: 'kpop', p_answers: {}, p_adult: true, p_code_accepted: true })) as { application_id: number };
    return r.application_id;
  };
  const approve = (id: number): Promise<unknown> => d.call('service', 'cm_application_decide', { p_actor: d.world.user.mingi, p_application: id, p_status: 'accepted' });
  const handleOf = (k: string): string => CAST[k]!.handle;

  it('GET me: the owner is the owner, a global admin who is not the owner is not, a fan is not', async () => {
    expect((await go('GET', 'me')).body).toEqual({ owner: true });
    await go('POST', 'staff', { user: d.world.user.dawoon, role: 'global_admin' });
    expect((await go('GET', 'me', undefined, 'dawoon')).body).toEqual({ owner: false });
    expect((await go('GET', 'me', undefined, 'sol')).body).toEqual({ owner: false });
  });

  it('a global admin who is not the owner: an adult with no approved application, a 16 year old and a Team account all get the same 403 body; an approved application opens the door', async () => {
    await go('POST', 'staff', { user: d.world.user.dawoon, role: 'global_admin' });
    const path = `spaces/${d.world.space.stay}/moderator`;
    const adult = await go('POST', path, { handle: handleOf('noor') }, 'dawoon');
    const kai = await go('POST', path, { handle: handleOf('kai') }, 'dawoon');
    const team = await go('POST', path, { handle: handleOf('team') }, 'dawoon');
    expect([adult.status, adult.body]).toEqual([403, { error: 'not_eligible' }]);
    expect(kai).toEqual(adult);
    expect(team).toEqual(adult);
    await approve(await apply('noor', 'stray-kids'));
    const ok = await go('POST', path, { handle: handleOf('noor') }, 'dawoon');
    expect([ok.status, ok.body]).toEqual([200, { ok: true }]);
  });
});

describe('F11: the console escalation resolve mails the notifier its decision', () => {
  it('after a resolve of a public notice', async () => {
    vi.stubEnv('NET_COMMUNITY_EMAIL', '1');
    const { useMailPort } = await import('./email');
    const sent: string[] = [];
    useMailPort({ emailOf: async () => null, staffEmails: async () => [], send: async (to, m) => { sent.push(`${to}|${m.text}`); return true; } });
    await d.call('service', 'cm_report', { p_actor: null, p_site: 'kpop', p_space: d.world.space.stay, p_target_type: 'url', p_target_id: 'https://kpopquiz.org/community/stray-kids/posts/9', p_reason: 'illegal', p_notifier: { email: 'notifier@example.test', explanation: 'x', good_faith: true }, p_ip_hash: 'abc' });
    const q = (await d.call('service', 'cm_queue', { p_actor: d.world.user.lucie, p_space: d.world.space.stay })) as { items: Array<{ key: string; report_ids: number[]; target: { type: string } }> };
    const it = q.items.find((i) => i.target.type === 'url')!;
    await d.call('service', 'cm_mod_act', { p_actor: d.world.user.lucie, p_space: d.world.space.stay, p_target_type: 'report', p_target_id: String(it.report_ids[0]), p_actions: [{ action: 'escalate' }], p_report: it.report_ids[0] });
    const esc = await go('GET', 'escalations?site=kpop');
    expect(esc.body.items.length).toBe(1);
    const r = await go('POST', 'escalations/resolve', { key: esc.body.items[0].key, outcome: 'no_action', note: 'Nothing illegal on this page.' });
    expect(r.status).toBe(200);
    await new Promise((x) => setTimeout(x, 20));
    expect(sent).toHaveLength(1);
    expect(sent[0]).toContain('notifier@example.test|');
    expect(sent[0]).toContain('did not find a reason to act');
    useMailPort(null);
  });
});

describe('the GIFs tab', () => {
  const row = { provider: 'fixture', gif_id: 'gif1', title: 'Happy dance', tags: ['happy'], rating: 'g', w: 480, h: 270, thumb_url: 'https://media.fixture.test/g/t.webp', thumb_loop_url: 'https://media.fixture.test/g/t.mp4', still_url: 'https://media.fixture.test/g/s.webp', loop_url: 'https://media.fixture.test/g/l.mp4', webm_url: 'https://media.fixture.test/g/l.webm', resolved_at: '' };
  const call = async (m: string, body?: unknown, who = 'mingi'): Promise<{ status: number; body: any }> => {
    const r = await adminGifs(m, req(m, body, {}, '/api/admin/community/gifs'), d.world.user[who]!);
    return { status: r.status, body: await r.json() };
  };

  it('lists blocked GIFs and words, unblocks, adds and lifts a word, tests a search', async () => {
    await d.call('service', 'cm_gif_media_upsert', { p_rows: [{ ...row, resolved_at: new Date(d.store.now()).toISOString() }] });
    await d.call('service', 'cm_gif_block', { p_actor: d.world.user.lucie, p_provider: 'fixture', p_gif_id: 'gif1', p_rule: 'R4', p_reason: 'Not fine for 15.' });
    const l = await call('GET');
    expect(l.body.gifs).toHaveLength(1);
    expect(l.body.gifs[0]).toMatchObject({ gif_id: 'gif1', alt: 'Happy dance', rule: 'R4', blocked_by: 'lucie_stay', has_still: true });
    expect((await call('POST', { term: 'cringe edit' })).status).toBe(200);
    expect((await call('GET')).body.terms.map((t: { term: string }) => t.term)).toEqual(['cringe edit']);
    const t = await call('POST', { test: true, q: 'best cringe edit' });
    expect(t.body.result.verdict).toBe('block');
    expect((await call('DELETE', { term: 'cringe edit' })).status).toBe(200);
    expect((await call('DELETE', { block: l.body.gifs[0].id })).status).toBe(200);
    expect((await call('GET')).body.gifs).toEqual([]);
    expect((await call('DELETE', {})).status).toBe(400);
  });
  it('F14: the owner still is webp, jpeg or png only, with nosniff and the sandbox CSP', async () => {
    await d.call('service', 'cm_gif_media_upsert', { p_rows: [{ ...row, resolved_at: new Date(d.store.now()).toISOString() }] });
    const b = (await d.call('service', 'cm_gif_block', { p_actor: d.world.user.lucie, p_provider: 'fixture', p_gif_id: 'gif1', p_rule: 'R4', p_reason: 'x' })) as { block_id: number };
    const serve = (type: string): void => void vi.stubGlobal('fetch', async () => new Response('bytes', { status: 200, headers: { 'content-type': type } }));
    serve('image/svg+xml');
    expect((await adminGifStill(String(b.block_id), d.world.user.mingi!)).status).toBe(404);
    serve('text/html');
    expect((await adminGifStill(String(b.block_id), d.world.user.mingi!)).status).toBe(404);
    for (const ok of ['image/webp', 'image/jpeg', 'image/png; charset=binary']) {
      serve(ok);
      const r = await adminGifStill(String(b.block_id), d.world.user.mingi!);
      expect([ok, r.status]).toEqual([ok, 200]);
      expect(r.headers.get('x-content-type-options')).toBe('nosniff');
      expect(r.headers.get('content-security-policy')).toBe("default-src 'none'; sandbox");
      expect(r.headers.get('cache-control')).toBe('no-store');
    }
    vi.unstubAllGlobals();
  });
  it('a moderator cannot unblock; flag off is 404; the still of an unknown block is 404, never an unsafe host', async () => {
    await d.call('service', 'cm_gif_media_upsert', { p_rows: [{ ...row, resolved_at: new Date(d.store.now()).toISOString() }] });
    const b = (await d.call('service', 'cm_gif_block', { p_actor: d.world.user.lucie, p_provider: 'fixture', p_gif_id: 'gif1', p_rule: 'R4', p_reason: 'x' })) as { block_id: number };
    expect((await call('DELETE', { block: b.block_id }, 'lucie')).status).toBe(403);
    expect((await adminGifStill('99999', d.world.user.mingi!)).status).toBe(404);
    vi.stubEnv('NET_COMMUNITY_GIFS', '');
    expect((await call('GET')).status).toBe(404);
    expect((await adminGifStill(String(b.block_id), d.world.user.mingi!)).status).toBe(404);
  });
});
