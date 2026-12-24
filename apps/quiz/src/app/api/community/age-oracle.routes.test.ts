// CM-PC01 (decision 24/12, section 4, second test): the age oracle on every public response of the community routes, on the fake store.
// Same account, same data, only its age band changes (u13, 13_14, 15_17, 18p): the status and the body of every response must be byte identical,
// read signed out, as a stranger (not in the space) and as a fellow member of the space (the fake store has no friend list: the closest viewer
// with more rights than a stranger). The SQL side of the card is tested in sql/pc01.test.ts; the DM gate is rewritten by CM-DM02 (SQL only for now:
// there is no DM route or fake store function yet, so nothing of it can be read here). The passport and the search are read from Supabase
// tables, not from the community store: they are covered by the source guard at the end (no age column anywhere on their read path).
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { fakeDriver, nonce, seedWorld } from '@/lib/community/contract-cases';
import { docFromParagraphs } from '@/lib/community/doc-schema';
import { useFilterLists } from '@/lib/community/server/guard';
import { setEffectSender } from '@/lib/community/server/effects';
import { useTestSession } from '@/lib/community/server/session';
import { useFakeCommunity } from '@/lib/community/server/rpc';

import type { CaseDriver } from '@/lib/community/contract-cases';
import type { FakeCommunity } from '@/lib/community/fake-store';

const session = vi.hoisted(() => ({ user: null as null | { id: string; aal: 'aal1' | 'aal2' } }));

import { GET as cardGET } from './people/[id]/card/route';
import { GET as membersGET } from './spaces/[id]/members/route';
import { GET as postsGET } from './spaces/[id]/posts/route';
import { GET as messagesGET } from './channels/[id]/messages/route';

const BANDS = ['u13', '13_14', '15_17', '18p'] as const;
const SUBJECT = 'hanbyul';
let d: CaseDriver & { store: FakeCommunity };

const req = (path: string): NextRequest => new NextRequest(`http://localhost${path}`, { method: 'GET' });
const P = (id: string | number): { params: Promise<Record<string, string>> } => ({ params: Promise.resolve({ id: String(id) }) });
function as(key: string | null): void { session.user = key ? { id: d.world.user[key]!, aal: 'aal2' } : null; }

/** Status, cache header and body text of every public read about the subject, for one viewer. */
async function snapshot(viewer: string | null): Promise<Record<string, string>> {
  as(viewer);
  const sp = d.world.space.stay; const ch = d.world.channel.stay_general; const id = d.world.user[SUBJECT]!;
  const out: Record<string, string> = {};
  const grab = async (k: string, r: Response): Promise<void> => { out[k] = `${r.status} ${r.headers.get('cache-control') ?? ''} ${await r.text()}`; };
  await grab('card', await cardGET(req(`/api/community/people/${id}/card`), P(id)));
  await grab('card+space', await cardGET(req(`/api/community/people/${id}/card?space=${sp}`), P(id)));
  await grab('members', await membersGET(req(`/api/community/spaces/${sp}/members?q=`), P(sp)));
  await grab('members-q', await membersGET(req(`/api/community/spaces/${sp}/members?q=han`), P(sp)));
  await grab('board', await postsGET(req(`/api/community/spaces/${sp}/posts?sort=new`), P(sp)));
  await grab('messages', await messagesGET(req(`/api/community/channels/${ch}/messages`), P(ch)));
  return out;
}

beforeEach(async () => {
  process.env.NET_COMMUNITY = '1'; process.env.NET_COMMUNITY_CHAT = '1';
  d = fakeDriver() as CaseDriver & { store: FakeCommunity };
  await seedWorld(d);
  useFakeCommunity(d.store);
  setEffectSender(async () => undefined);
  useTestSession(async () => (session.user ? { id: session.user.id, aal: session.user.aal } : null));
  useFilterLists({ abuse: [], linkAllow: [] });
  session.user = null;
  await d.setProfile(SUBJECT, { bio: 'I stan too many groups.', xp: 1200, bias: 'Stray Kids' });
  await d.call('service', 'cm_send', { p_actor: d.world.user[SUBJECT], p_channel: d.world.channel.stay_general, p_kind: 'text', p_body: 'hello from the subject', p_nonce: nonce() });
  const t = 'A post written by the subject about the comeback of the year and why it matters';
  await d.call('service', 'cm_post_create', { p_actor: d.world.user[SUBJECT], p_space: d.world.space.stay, p_flair: 'Discussion', p_title: 'A fine title for the subject', p_slug: 'a-fine-title-for-the-subject', p_body: docFromParagraphs([t]), p_body_text: t });
});
afterEach(() => { delete process.env.NET_COMMUNITY; delete process.env.NET_COMMUNITY_CHAT; useFakeCommunity(null); useTestSession(null); useFilterLists(null); });

describe('the age oracle: every public response is the same for every age band of the same account', () => {
  for (const [name, viewer] of [['signed out', null], ['a stranger', 'emi'], ['a fellow member', 'mira']] as const) {
    it(`read ${name}: status and body are byte identical across ${BANDS.join(', ')}`, async () => {
      const row = d.store.cmProfiles.get(d.world.user[SUBJECT]!)!;
      row.age_band = '18p';
      const base = await snapshot(viewer);
      // the reads are real: the card and the lists answer 200 and hold the subject
      expect(base.card!.startsWith('200')).toBe(true);
      expect(base.board!).toContain('A fine title for the subject');
      if (viewer === 'mira') expect(base.messages!).toContain('hello from the subject'); else expect(base.messages!).toMatch(/^(401|403) /);
      for (const band of BANDS) {
        row.age_band = band;
        expect(await snapshot(viewer), `${band} as ${name}`).toEqual(base);
      }
    });
  }

  it('the card never holds the bio, whatever the band, and has the same keys', async () => {
    const row = d.store.cmProfiles.get(d.world.user[SUBJECT]!)!;
    for (const band of BANDS) {
      row.age_band = band;
      const c = (await (await (async () => { as(null); return cardGET(req(`/api/community/people/${d.world.user[SUBJECT]}/card`), P(d.world.user[SUBJECT]!)); })()).json()) as { card: Record<string, unknown> };
      expect(Object.keys(c.card).sort()).toEqual(['author', 'badges', 'bias', 'bio', 'level', 'since']);
      expect(c.card.bio).toBeNull();
    }
  });

  it('the route drops the bio even when the database still returns it (the card SQL before CM-PC01)', async () => {
    const orig = d.store.rpc_cm_profile_card.bind(d.store);
    const spy = vi.spyOn(d.store, 'rpc_cm_profile_card').mockImplementation((a) => { const r = orig(a); return r ? { ...r, bio: 'ARMY and STAY' } : r; });
    as(null);
    const c = (await (await cardGET(req(`/api/community/people/${d.world.user[SUBJECT]}/card`), P(d.world.user[SUBJECT]!))).json()) as { card: Record<string, unknown> };
    expect(spy).toHaveBeenCalled();
    expect(c.card.bio).toBeNull();
    expect(Object.keys(c.card).sort()).toEqual(['author', 'badges', 'bias', 'bio', 'level', 'since']);
  });
});

describe('the read path of the passport, the search and the member lists holds no age column', () => {
  const ROOT = join(__dirname, '../../..');
  const files = (dir: string): string[] => readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(n) && !/\.test\./.test(n) ? [p] : []; });
  const AGE = /age_band|cm_profiles|cm_age\b|birth_ym|ageBand|publicAgeKind|adsAgeOf|adsKnownMinor/;
  it('app/api/search, the public passport page, passport-view and the people routes never read the age', () => {
    const targets = [
      ...files(join(ROOT, 'app/api/search')), ...files(join(ROOT, 'app/(site)/u')), ...files(join(ROOT, 'app/api/community/people')),
      ...files(join(ROOT, 'app/api/community/spaces')), ...files(join(ROOT, 'app/api/community/fans')),
      join(ROOT, 'components/profile/passport-view.tsx'), join(ROOT, 'components/community/cm/people/profile-card.tsx'),
    ];
    expect(targets.length).toBeGreaterThan(5);
    const hits = targets.filter((f) => AGE.test(readFileSync(f, 'utf8'))).map((f) => f.slice(ROOT.length));
    expect(hits).toEqual([]);
  });
  it('the update-profile bio check does not read the age either: one refusal for everybody', () => {
    expect(readFileSync(join(ROOT, 'app/api/auth/update-profile/route.ts'), 'utf8')).not.toMatch(AGE);
    expect(readFileSync(join(ROOT, 'lib/community/server/profile-screen.ts'), 'utf8')).not.toMatch(AGE);
  });
});
