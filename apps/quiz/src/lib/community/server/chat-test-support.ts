// COMMUNITY-1 lane B: the world the route and handler tests run in (the fake store, the fixture provider, a spy on Realtime).
// Not imported by any page or route. Tests only.

import { netOrigin } from '@/lib/site/registry';
import { fakeDriver, seedWorld } from '../contract-cases';
import { buildTermSet } from '../filters';
import { fakeMediaStore } from '../gifs/media-store';
import { fixtureAdapter } from '../gifs/providers/fixture';
import { GifPageCache, resetBlocklistCache } from '../gifs/service';
import { resetChatCaches } from './chat-http';
import { useChatKit } from './chat-kit';
import { useBroadcaster } from './send';
import { useFakeCommunity } from './rpc';

import type { BroadcastMessage } from './send';
import type { CaseDriver } from '../contract-cases';
import type { FakeCommunity } from '../fake-store';
import type { GifAdapter } from '../gifs/provider';
import type { QuizCardData, PlayRow, QuizReader } from './cards';
import type { FilterBase, VerifiedUser } from './chat-kit';

export const ORIGIN = netOrigin('kpop', {});

export interface ChatWorld {
  d: CaseDriver & { store: FakeCommunity };
  store: FakeCommunity;
  sent: BroadcastMessage[];
  /** Acts as this cast member (key of CAST) from now on; null signs out. */
  as(who: string | null, aal?: 'aal1' | 'aal2'): void;
  quizzes: QuizCardData[];
  plays: PlayRow[];
  adapter: GifAdapter;
  uid(who: string): string;
  /** Resets everything the tests changed. */
  done(): void;
}

export async function chatWorld(opts: { adapter?: GifAdapter; filterBase?: FilterBase } = {}): Promise<ChatWorld> {
  const d = fakeDriver();
  await seedWorld(d);
  useFakeCommunity(d.store);
  resetChatCaches();
  resetBlocklistCache();
  process.env.NET_COMMUNITY = '1'; process.env.NET_COMMUNITY_CHAT = '1'; process.env.NET_COMMUNITY_GIFS = '1'; process.env.NET_COMMUNITY_GIF_PROVIDER = 'fixture';
  const sent: BroadcastMessage[] = [];
  useBroadcaster(async (m) => { sent.push(...m); return true; });
  let current: VerifiedUser | null = null;
  const adapter = opts.adapter ?? fixtureAdapter();
  const quizzes: QuizCardData[] = [
    { id: 'q-titles', site: 'kpop', slug: 'stray-kids-title-tracks', title: 'Stray Kids title tracks', subject: 'Stray Kids', questions: 10, href: `${netOrigin('kpop', {})}/q/stray-kids-title-tracks` },
    { id: 'q-frieren', site: 'anime', slug: 'frieren-basics', title: "Journey's Beginning: Frieren Basics", subject: 'Frieren', questions: 10, href: `${netOrigin('anime', {})}/q/frieren-basics` },
  ];
  const plays: PlayRow[] = [];
  const reader: QuizReader = {
    async bySlug(site, slug) { return quizzes.find((q) => q.site === site && q.slug === slug) ?? null; },
    async byId(id, sites) { return quizzes.find((q) => q.id === id && sites.includes(q.site)) ?? null; },
    async play(id) { return plays.find((p) => p.id === id) ?? null; },
  };
  useChatKit({
    site: 'kpop',
    originEnv: () => ({}),
    user: async () => current,
    now: () => d.store.now(),
    // The filter's 10 ms cap reads this clock: fixed, so a loaded machine never turns a plain text into a held one (the cap itself is tested in the engine tests).
    filterClock: () => 0,
    adapter: () => adapter,
    media: async () => fakeMediaStore(d.store),
    quizzes: async () => reader,
    filterBase: async () => opts.filterBase ?? ({ terms: buildTermSet([{ term: 'idiotface', action: 'block' }]), linkAllow: undefined }),
    names: async (s) => [s.name, 'Felix', 'Hyunjin', 'Bang Chan'],
    gifCache: new GifPageCache(),
  });
  return {
    d, store: d.store, sent, quizzes, plays, adapter,
    as(who, aal = 'aal1') { current = who === null ? null : { id: d.world.user[who]!, aal }; },
    uid: (who) => d.world.user[who]!,
    done() { useChatKit(null); useBroadcaster(null); useFakeCommunity(null); resetChatCaches(); },
  };
}

let n = 0;
/** A fresh nonce for a request body. */
export const freshNonce = (): string => `bbbbbbbb-0000-4000-8000-${String(++n).padStart(12, '0')}`;

const ctx = (params: Record<string, string>): { params: Promise<Record<string, string>> } => ({ params: Promise.resolve(params) });
export { ctx };

export function post(url: string, body: unknown, headers: Record<string, string> = { origin: ORIGIN }): Request {
  return new Request(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
}
export const patch = (url: string, body: unknown, headers: Record<string, string> = { origin: ORIGIN }): Request => new Request(url, { method: 'PATCH', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
export const del = (url: string, headers: Record<string, string> = { origin: ORIGIN }): Request => new Request(url, { method: 'DELETE', headers });
export const get = (url: string): Request => new Request(url, { method: 'GET' });
