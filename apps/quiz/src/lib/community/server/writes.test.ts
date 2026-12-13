// AUTOMOD-1: the post and comment path (guardText) writes the journal after its decision and escalates a grooming block, with the night
// flag and the rule modes of the loaded lists in the filter context. The engine answer is scripted so lane CMB's rules are not in play.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { fakeDriver, seedWorld } from '../contract-cases';
import { ENGINE_VERSION } from '../filters/rules';
import { useFilterReader } from '../filters/load';
import { useFilterLists } from './guard';
import { guardText } from './writes';
import { useFakeCommunity } from './rpc';

import type { FilterContext, FilterResult } from '../filters';
import type { RouteCtx } from './route';

const seen: FilterContext[] = [];
let next: FilterResult | null = null;
vi.mock('../filters', async (orig) => {
  const real = await orig<typeof import('../filters')>();
  return { ...real, filterText: (t: string, c: FilterContext) => { seen.push(c); return next ?? real.filterText(t, c); } };
});

const hit = (over: Record<string, unknown> = {}): FilterResult['hits'][number] => ({
  verdict: 'block', category: 'contact', rule: 'R6', priority: null, spans: [{ start: 2, end: 6, role: 'pattern' }], term: null, reason: 'contact_handle', message: 'No contact details.', repeat: null, ...over,
}) as never;
const res = (over: Partial<FilterResult> = {}): FilterResult => ({ verdict: 'block', category: 'contact', rule: 'R6', priority: null, spans: [{ start: 2, end: 6, role: 'pattern' }], term: null, reason: 'contact_handle', message: 'No contact details.', repeat: null, care: false, hits: [hit()], ...over });

let d: ReturnType<typeof fakeDriver>;
let c: RouteCtx<unknown>;
beforeEach(async () => {
  d = fakeDriver();
  await seedWorld(d);
  useFakeCommunity(d.store);
  seen.length = 0;
  next = null;
  useFilterLists({ abuse: [{ term: 'idiotface', action: 'block' }], linkAllow: [] });
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  c = { req: null as never, site: 'kpop', user: { id: d.world.user.hanbyul!, aal: 'aal1' }, body: null, params: {}, svc: d.store.asService(), read: d.store.as(d.world.user.hanbyul!) };
});
afterEach(() => { useFakeCommunity(null); useFilterLists(null); useFilterReader(null); vi.restoreAllMocks(); });

describe('guardText', () => {
  it('writes nothing to the journal for a plain pass', async () => {
    const g = await guardText(c, { spaceId: d.world.space.stay, text: 'a fine post', channel: 'board' });
    expect('response' in g).toBe(false);
    expect(d.store.automodDecisions).toHaveLength(0);
  });

  it('puts night in the filter context', async () => {
    await guardText(c, { spaceId: d.world.space.stay, text: 'a fine post', channel: 'comment' });
    expect(typeof seen[0]!.night).toBe('boolean');
  });

  it('journals a hold, with the board surface, and lets the write through', async () => {
    next = res({ verdict: 'hold', category: 'sasaeng', priority: 'P0', hits: [hit({ verdict: 'hold', category: 'sasaeng', priority: 'P0', reason: 'sasaeng_pattern' })] });
    const g = await guardText(c, { spaceId: d.world.space.stay, text: 'their flight is at 9', channel: 'board' });
    expect(g).toMatchObject({ hold: 'sasaeng' });
    expect(d.store.automodDecisions[0]).toMatchObject({ surface: 'board', verdict: 'hold', effect: 'held', space_id: d.world.space.stay, author_id: d.world.user.hanbyul, engine_version: ENGINE_VERSION, legal_hold: true });
  });

  it('a block answers 422 and journals; an escalation is filed first, with the text, under legal hold', async () => {
    next = res({ escalate: { priority: 'P0', category: 'grooming', reason: 'grooming_contact' } });
    const g = await guardText(c, { spaceId: d.world.space.stay, text: 'how old are you? add my snap', channel: 'comment' });
    expect('response' in g && g.response.status).toBe(422);
    expect(d.store.reports.at(-1)).toMatchObject({ priority: 0, legal_hold: true, snapshot: expect.objectContaining({ text: 'how old are you? add my snap', surface: 'comment' }) });
    expect(d.store.automodDecisions[0]).toMatchObject({ verdict: 'block', effect: 'blocked', surface: 'comment' });
  });

  it('a failing escalation or journal does not change the 422', async () => {
    next = res({ escalate: { priority: 'P0', category: 'grooming', reason: 'grooming_contact' } });
    vi.spyOn(d.store, 'rpc_cm_automod_escalate').mockImplementation(() => { throw new Error('down'); });
    vi.spyOn(d.store, 'rpc_cm_automod_log').mockImplementation(() => { throw new Error('down'); });
    const g = await guardText(c, { spaceId: d.world.space.stay, text: 'x', channel: 'board' });
    expect('response' in g && g.response.status).toBe(422);
  });

  it('a shadow hit on a pass is journalled and the post goes through', async () => {
    next = { ...res({ verdict: 'pass', category: null, hits: [] }), shadow: [hit({ mode: 'shadow', verdict: 'flag', category: 'scam', priority: 'P2', reason: 'scam_term' })] } as FilterResult;
    const g = await guardText(c, { spaceId: d.world.space.stay, text: 'wts photocard', channel: 'board' });
    expect(g).toMatchObject({ hold: null, flag: null });
    expect(d.store.automodDecisions[0]).toMatchObject({ verdict: 'pass', effect: 'shadow' });
  });

  it('with the loaded lists, the rule modes and the night window of the database are in the context', async () => {
    useFilterLists(null);
    useFilterReader({
      data: async () => ({ terms: { abuse: [{ term: 'idiotface', action: 'block' }], rows: [] }, linkAllow: [], ruleModes: { scam_term: 'on' }, night: { day_start: '00:00', day_end: '00:01', tz: 'Europe/Paris' } }),
      space: async () => ({ names: [], titles: [] }),
    });
    await guardText(c, { spaceId: d.world.space.stay, text: 'hello', channel: 'board' });
    expect(seen.at(-1)!.ruleModes).toEqual({ scam_term: 'on' });
    expect(seen.at(-1)!.night).toBe(true);
  });
});
