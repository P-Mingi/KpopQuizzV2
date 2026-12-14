// AUTOMOD-1b R5: the time cap belongs to the call site. Each site passes the right `budgetMs` to filterText (spied; no wall time is read).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { fakeDriver, seedWorld } from '../contract-cases';
import { buildTermSet, FILTER_BUDGET_MS } from '../filters';
import { useFilterReader } from '../filters/load';

import { runFilters, runFiltersFull } from './guard';
import { screenText } from './chat-http';
import { screenBio } from './profile-screen';
import { useFakeCommunity } from './rpc';

const seen: Array<{ channel: string; budgetMs: number | undefined; length: number }> = [];
vi.mock('../filters', async (importActual) => {
  const real = await importActual<typeof import('../filters')>();
  return { ...real, filterText: (text: string, ctx: { channel: string; budgetMs?: number }) => { seen.push({ channel: ctx.channel, budgetMs: ctx.budgetMs, length: text.length }); return real.filterText(text, ctx as never); } };
});

const TERMS = buildTermSet([], undefined);
const setup = { ctx: { site: 'kpop', tier: 'member', terms: TERMS, names: [], titles: [] } } as never;
const long = (n: number): string => 'i love this song so much, the choreography is clean. '.repeat(Math.ceil(n / 50)).slice(0, n);

beforeEach(() => { seen.length = 0; });

describe('the budget is passed by the call site', () => {
  it('board and comment (guard.ts): 10 ms per started 1000 characters, never under 10', () => {
    runFilters('short post', 'board', setup);
    runFilters(long(1000), 'comment', setup);
    runFilters(long(1001), 'comment', setup);
    runFiltersFull(long(20000), 'board', setup);
    expect(seen.map((s) => [s.channel, s.budgetMs])).toEqual([['board', 10], ['comment', 10], ['comment', 20], ['board', 200]]);
  });

  it('chat and events (chat-http.ts): 10 ms flat, other channels scale', async () => {
    const user = { id: 'u1' } as never;
    const base = { site: 'kpop', tier: 'member', terms: TERMS, names: [], titles: [] };
    await screenText(user, long(900), { ...base, channel: 'chat' } as never, null);
    await screenText(user, long(900), { ...base, channel: 'event' } as never, null);
    await screenText(user, long(2500), { ...base, channel: 'gif_alt' } as never, null);
    await screenText(user, 'hello', { ...base, channel: 'chat', budgetMs: 77 } as never, null);
    expect(seen.map((s) => s.budgetMs)).toEqual([FILTER_BUDGET_MS, FILTER_BUDGET_MS, 30, 77]);
  });
});

describe('the bio (profile-screen.ts) is capped like a comment', () => {
  let d: ReturnType<typeof fakeDriver>;
  beforeEach(async () => {
    d = fakeDriver();
    await seedWorld(d);
    useFakeCommunity(d.store);
    useFilterReader({ data: async () => ({ terms: TERMS, linkAllow: [] }), space: async () => ({ names: [], titles: [] }) });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => { useFakeCommunity(null); useFilterReader(null); vi.restoreAllMocks(); });

  it('passes 10 ms per started 1000 characters on the comment channel', async () => {
    await screenBio(d.world.user.hanbyul!, 'Stay since 2019.');
    await screenBio(d.world.user.hanbyul!, long(1500));
    expect(seen.map((s) => [s.channel, s.budgetMs])).toEqual([['comment', 10], ['comment', 20]]);
  });
});
