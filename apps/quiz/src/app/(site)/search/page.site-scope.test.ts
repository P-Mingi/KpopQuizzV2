// Run O1, lane O1: the kpop /search page reads groups and quizzes through forSite (the group list, the title match and the
// group-members match), so a search on kpopquiz.org with SITE_SCOPE on never lists another site's quiz or group, and with it off
// the requests are today's.
// UX-1 T1 (lane UXC): the group match moved from an ILIKE request per search to the shared matcher over the cached group list
// (lib/search/group-search.ts: getAllGroups, the groups index of the hub counts, and the aliases); the zero state lists the most
// played groups of that list instead of reading popular quizzes. The scope rule is the same: every groups and quizzes request
// carries site_id; group_aliases has no site column (an alias hangs on a group id of the scoped list).
import { afterEach, describe, expect, it, vi } from 'vitest';

const net = vi.hoisted(() => {
  const sent: string[] = [];
  const state = { groupMatches: true };
  const record = async (input: unknown, init?: { method?: string }): Promise<Response> => {
    const href = typeof input === 'string' ? input : input instanceof URL ? input.href : (input as { url: string }).url;
    const u = new URL(href);
    sent.push(decodeURIComponent(u.pathname + u.search));
    const table = u.pathname.split('/').pop();
    if (init?.method === 'HEAD') return new Response(null, { status: 200, headers: { 'content-range': '*/0' } });
    // A group may match (the group-members query then runs); the other tables answer empty (with no match at all, the zero state shows).
    const body = table === 'groups' && state.groupMatches ? [{ id: 1, name: 'Death Note', slug: 'death-note', fandom_name: null, display_color: '#000', text_color: '#fff', quiz_count: 1 }] : [];
    return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json', 'content-range': '*/0' } });
  };
  return { sent, state, record };
});

vi.mock('next/cache', () => ({ unstable_cache: <T extends (...a: never[]) => unknown>(fn: T) => fn }));
vi.mock('@/lib/editorial/accounts', () => ({ getTeamIds: async () => new Set<string>() }));
vi.mock('@/lib/supabase/server', async () => {
  const { createClient } = await import('@supabase/supabase-js');
  const client = createClient('http://127.0.0.1:9', 'o1-fake-anon-key', {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: net.record as unknown as typeof fetch },
  });
  return { createPublicReadClient: () => client, createServiceRoleClient: () => client, createServerClient: async () => client };
});

const tableOf = (u: string): string => u.split('?')[0]!.split('/').pop()!;

async function requests(scope: boolean, q: string, groupMatches = true): Promise<string[]> {
  net.state.groupMatches = groupMatches;
  vi.resetModules();
  delete process.env.SITE_SCOPE;
  if (scope) process.env.SITE_SCOPE = '1';
  net.sent.length = 0;
  const { default: SearchPage } = await import('./page');
  await SearchPage({ searchParams: Promise.resolve({ q }) });
  return [...net.sent];
}

afterEach(() => { delete process.env.SITE_SCOPE; vi.resetModules(); });

describe('app/(site)/search/page.tsx', () => {
  it('with SITE_SCOPE on, the group list, the title match and the group-members match carry site_id=eq.kpop', async () => {
    const all = await requests(true, 'death note', true);
    const sent = all.filter((u) => ['groups', 'quizzes'].includes(tableOf(u)));
    expect(sent.filter((u) => tableOf(u) === 'groups'), 'getAllGroups and the groups index').toHaveLength(2);
    const quizzes = sent.filter((u) => tableOf(u) === 'quizzes');
    expect(quizzes, 'the published counts of the index, the title match and the group-members match').toHaveLength(3);
    expect(quizzes.some((u) => u.includes('title=ilike.%death+note%'))).toBe(true);
    expect(quizzes.some((u) => u.includes('group_id=in.(1)'))).toBe(true);
    for (const u of sent) expect(u, u.slice(0, 40)).toContain('site_id=eq.kpop');
    const aliases = all.filter((u) => tableOf(u) === 'group_aliases');
    expect(aliases).toHaveLength(1);
    expect(aliases[0]).not.toContain('site_id');
  });

  it('with SITE_SCOPE on and no group answer, no quiz request runs beyond the title match and the index (no popular fallback read)', async () => {
    const sent = (await requests(true, 'death note', false)).filter((u) => ['groups', 'quizzes'].includes(tableOf(u)));
    expect(sent.filter((u) => tableOf(u) === 'quizzes'), 'the index counts and the title match').toHaveLength(2);
    expect(sent.some((u) => u.includes('group_id=in.'))).toBe(false);
    for (const u of sent) expect(u, u.slice(0, 40)).toContain('site_id=eq.kpop');
  });

  it('with SITE_SCOPE off, no request names site_id (today\'s requests)', async () => {
    for (const [groupMatches, quizReads] of [[true, 3], [false, 2]] as const) {
      const sent = await requests(false, 'death note', groupMatches);
      expect(sent.filter((u) => tableOf(u) === 'quizzes')).toHaveLength(quizReads);
      expect(sent.filter((u) => u.includes('site_id'))).toEqual([]);
    }
  });
});
