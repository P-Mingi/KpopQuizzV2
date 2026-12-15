// ADS-READY-1 part B: the controller end to end with injected dependencies (the clock, the dice, the storage, the route, the events).
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@vercel/analytics', () => ({ track: () => undefined }));

import { SIDE_AD, sideAdConfig } from './quiz-side-ad';
import { createSideAdController } from './quiz-side-ad-client';
import { getRail, getRailMeta, setRail } from './quiz-side-ad-store';

import type { SideAdArm, SideAdRegion, SideAdStep } from '@/lib/analytics';
import type { ControllerDeps } from './quiz-side-ad-client';
import type { SideEligibility } from './quiz-side-ad';

const CFG = sideAdConfig({ NEXT_PUBLIC_NET_QUIZ_SIDE_AD: '1', NEXT_PUBLIC_QUIZ_SIDE_AD_SLOT: '1234567890', NEXT_PUBLIC_ADSENSE_PUB_ID: 'ca-pub-1234567890123456' });
const T0 = 1_800_000_000_000;
const MIN = 60_000;

function setup(all: Omit<Partial<ControllerDeps>, 'rand'> & { el?: SideEligibility | null; rand?: number } = {}) {
  const { el, rand, ...over } = all;
  const m = new Map<string, string>();
  const clock = { t: T0 };
  const storage = { getItem: (k: string) => m.get(k) ?? null, setItem: vi.fn((k: string, v: string) => { m.set(k, v); }) };
  const events: Array<[SideAdStep, SideAdArm, SideAdRegion]> = [];
  const fetchEligibility = vi.fn(async () => (el === undefined ? { eligible: true, region: 'other' as const } : el));
  const deps: ControllerDeps = {
    cfg: CFG, site: 'kpop', now: () => clock.t, rand: () => rand ?? 0.1, storage: () => storage, width: () => 1440, robot: () => false,
    fetchEligibility, report: (s, a, r) => { events.push([s, a, r]); }, ...over,
  };
  return { c: createSideAdController(deps), m, clock, storage, events, fetchEligibility };
}
const play = async (s: ReturnType<typeof setup>, id: string, mode = 'classic', gap = MIN) => { s.clock.t += gap; await s.c.start({ quizId: id, mode }); };

beforeEach(() => setRail(null));

describe('the flow of a visit in the ad arm', () => {
  it('1st quiz: a visit is written, nothing else. 2nd: assigned and the rail. 3rd: q3_start and its own rail (ADS-3). 4th: nothing', async () => {
    const s = setup();
    await play(s, 'a');
    expect(JSON.parse(s.m.get('kq_visit')!)).toMatchObject({ v: 1, quizzes: ['a'], arm: null, shown: false });
    expect(s.events).toEqual([]);
    expect(getRail()).toBeNull();
    await play(s, 'b');
    expect(s.events).toEqual([['assigned', 'ad', 'other']]);
    expect(getRail()).toEqual({ quizId: 'b', arm: 'ad', region: 'other' });
    expect(s.c.claimRequest()).toBe(true);
    expect(s.c.claimRequest()).toBe(false);
    expect(JSON.parse(s.m.get('kq_visit')!).shown).toBe(true);
    setRail(null);
    await play(s, 'c');
    expect(s.events.at(-1)).toEqual(['q3_start', 'ad', 'other']);
    expect(getRail()).toEqual({ quizId: 'c', arm: 'ad', region: 'other' });
    expect(s.c.claimRequest()).toBe(true);
    expect(s.c.claimRequest()).toBe(false);
    expect(JSON.parse(s.m.get('kq_visit')!)).toMatchObject({ shown: true, shown3: true });
    setRail(null);
    await play(s, 'd');
    expect(getRail()).toBeNull();
    expect(s.c.claimRequest()).toBe(false);
    // Back to the 2nd or the 3rd quiz: each already had its ad.
    await play(s, 'b');
    expect(getRail()).toBeNull();
    await play(s, 'c');
    expect(getRail()).toBeNull();
  });
  it('asks the route once for the whole tab', async () => {
    const s = setup();
    for (const id of ['a', 'b', 'c', 'd']) await play(s, id);
    expect(s.fetchEligibility).toHaveBeenCalledTimes(1);
  });
  it('q2_done only for the 2nd quiz of the visit, once', async () => {
    const s = setup();
    await play(s, 'a');
    s.c.complete({ quizId: 'a' });
    expect(s.events).toEqual([]);
    await play(s, 'b');
    s.c.complete({ quizId: 'b' });
    s.c.complete({ quizId: 'b' });
    expect(s.events.filter((e) => e[0] === 'q2_done')).toEqual([['q2_done', 'ad', 'other']]);
  });
  it('replaying the same quiz is not a new quiz', async () => {
    const s = setup();
    await play(s, 'a');
    await play(s, 'a');
    await play(s, 'a');
    expect(JSON.parse(s.m.get('kq_visit')!).quizzes).toEqual(['a']);
    expect(s.events).toEqual([]);
  });
  it('the steps of the ad itself are reported with the arm of the visit', async () => {
    const s = setup();
    await play(s, 'a'); await play(s, 'b');
    s.c.report('ad_shown'); s.c.report('ad_unfilled'); s.c.report('ad_blocked');
    expect(s.events.map((e) => e[0])).toEqual(['assigned', 'ad_shown', 'ad_unfilled', 'ad_blocked']);
  });
  it('q5_start at the 5th distinct quiz', async () => {
    const s = setup();
    for (const id of ['a', 'b', 'c', 'd', 'e']) await play(s, id);
    expect(s.events.map((e) => e[0])).toEqual(['assigned', 'q3_start', 'q5_start']);
  });
});

describe('the control arm: events but never a rail', () => {
  it('assigned, q2_done, q3_start, q5_start with arm control', async () => {
    const s = setup({ rand: 0.99 });
    await play(s, 'a'); await play(s, 'b');
    expect(getRail()).toBeNull();
    s.c.complete({ quizId: 'b' });
    for (const id of ['c', 'd', 'e']) await play(s, id);
    expect(s.events).toEqual([['assigned', 'control', 'other'], ['q2_done', 'control', 'other'], ['q3_start', 'control', 'other'], ['q5_start', 'control', 'other']]);
    expect(s.c.claimRequest()).toBe(false);
  });
});

describe('who gets nothing at all: no storage write, no event, no rail', () => {
  const quiet = async (s: ReturnType<typeof setup>) => {
    await play(s, 'a'); await play(s, 'b'); s.c.complete({ quizId: 'b' }); await play(s, 'c');
    expect(s.storage.setItem).not.toHaveBeenCalled();
    expect(s.events).toEqual([]);
    expect(getRail()).toBeNull();
  };
  it('a route that says not eligible (admin, Team, consent region, flag off)', async () => quiet(setup({ el: { eligible: false, region: 'consent' } })));
  it('a route that fails or answers 404', async () => quiet(setup({ el: null })));
  it('a robot', async () => { const s = setup({ robot: () => true }); await quiet(s); expect(s.fetchEligibility).not.toHaveBeenCalled(); });
  it('ADS-3: every window width is asked, and the format follows it (300 x 600, 160 x 600, 320 x 100) on the rail and in the events', async () => {
    for (const [w, f] of [[SIDE_AD.TIER, '300x600'], [SIDE_AD.TIER - 1, '160x600'], [SIDE_AD.NARROW_TIER, '160x600'], [SIDE_AD.NARROW_TIER - 1, '320x100'], [390, '320x100']] as const) {
      setRail(null);
      const got: unknown[] = [];
      const s = setup({ width: () => w, report: (st, _a, _r, x) => { got.push([st, x]); } });
      await play(s, 'a'); await play(s, 'b');
      expect(s.fetchEligibility, String(w)).toHaveBeenCalledTimes(1);
      expect(getRail()?.quizId, String(w)).toBe('b');
      expect(getRailMeta(), String(w)).toEqual({ format: f, preview: false });
      expect(got, String(w)).toEqual([['assigned', { format: f, quiz: 2 }]]);
    }
  });
  it('the other modes: daily, challenge, embed, resume', async () => {
    for (const mode of ['daily', 'challenge', 'embed', 'resume']) {
      const s = setup();
      s.clock.t += MIN; await s.c.start({ quizId: 'a', mode }); s.clock.t += MIN; await s.c.start({ quizId: 'b', mode });
      expect(s.storage.setItem, mode).not.toHaveBeenCalled();
      expect(s.events, mode).toEqual([]);
    }
  });
  it('the flags off (not active)', async () => {
    const s = setup({ cfg: sideAdConfig({}) });
    await quiet(s);
    expect(s.fetchEligibility).not.toHaveBeenCalled();
  });
  it('the hub and the anime sites', async () => {
    for (const site of ['hub', 'anime']) { const s = setup({ site }); await quiet(s); expect(s.fetchEligibility).not.toHaveBeenCalled(); }
  });
  it('a storage that throws on read: no ad and no event', async () => {
    const s = setup({ storage: () => ({ getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } }) });
    await play(s, 'a'); await play(s, 'b'); s.c.complete({ quizId: 'b' }); await play(s, 'c');
    expect(s.events).toEqual([]);
    expect(getRail()).toBeNull();
    expect(s.c.claimRequest()).toBe(false);
  });
  it('a storage that reads but refuses to write: no ad and no event', async () => {
    const s = setup({ storage: () => ({ getItem: () => null, setItem: () => { throw new Error('quota'); } }) });
    await play(s, 'a'); await play(s, 'b'); s.c.complete({ quizId: 'b' });
    expect(s.events).toEqual([]);
    expect(getRail()).toBeNull();
  });
  it('no storage object at all', async () => {
    const s = setup({ storage: () => null });
    await play(s, 'a'); await play(s, 'b');
    expect(s.events).toEqual([]);
    expect(getRail()).toBeNull();
  });
  it('a failing event sink never breaks the quiz', async () => {
    const s = setup({ report: () => { throw new Error('beacon'); } });
    await play(s, 'a');
    await expect(play(s, 'b')).resolves.toBeUndefined();
  });
});

describe('the visit across time and pages', () => {
  it('a visit older than 30 minutes starts over: the next quiz is the 1st again, nothing shown', async () => {
    const s = setup();
    await play(s, 'a'); await play(s, 'b');
    s.c.claimRequest();
    setRail(null);
    await play(s, 'c', 'classic', SIDE_AD.VISIT_GAP_MS + 1);
    expect(JSON.parse(s.m.get('kq_visit')!)).toMatchObject({ quizzes: ['c'], arm: null, shown: false });
    expect(getRail()).toBeNull();
    expect(s.events.map((e) => e[0])).toEqual(['assigned']);
  });
  it('a reload keeps the visit: a new controller on the same storage continues it', async () => {
    const s = setup();
    await play(s, 'a');
    const s2 = setup();
    s2.m.set('kq_visit', s.m.get('kq_visit')!);
    s2.clock.t = s.clock.t;
    await play(s2, 'b');
    expect(s2.events).toEqual([['assigned', 'ad', 'other']]);
    expect(getRail()?.quizId).toBe('b');
  });
  it('after the ad of the 2nd quiz was requested, reloading the 2nd quiz shows nothing more', async () => {
    const s = setup();
    await play(s, 'a'); await play(s, 'b');
    s.c.claimRequest();
    setRail(null);
    await play(s, 'b');
    expect(getRail()).toBeNull();
  });
  it('nothing is stored for anyone it does not apply to, and only the key kq_visit is ever written', async () => {
    const s = setup();
    await play(s, 'a'); await play(s, 'b'); await play(s, 'c');
    expect(new Set(s.storage.setItem.mock.calls.map((c) => c[0]))).toEqual(new Set(['kq_visit']));
  });
});

describe('a consent region keeps the visit in the tab until Google\'s message says yes (NET_QUIZ_SIDE_AD_CONSENT_REGIONS on)', () => {
  it('writes nothing before consent, counts in memory, reports with region consent, and writes once consent is granted', async () => {
    const s = setup({ el: { eligible: true, region: 'consent' } });
    await play(s, 'a'); await play(s, 'b');
    expect(s.storage.setItem).not.toHaveBeenCalled();
    expect(s.events).toEqual([['assigned', 'ad', 'consent']]);
    expect(getRail()).toEqual({ quizId: 'b', arm: 'ad', region: 'consent' });
    s.c.consentGranted();
    expect(JSON.parse(s.m.get('kq_visit')!)).toMatchObject({ quizzes: ['a', 'b'], arm: 'ad' });
    expect(s.c.claimRequest()).toBe(true);
    expect(JSON.parse(s.m.get('kq_visit')!).shown).toBe(true);
  });
  it('the rail may claim its request before the answer, and a message never answered leaves nothing stored, not even a read of the stored visit', async () => {
    const getItem = vi.fn(() => null);
    const s = setup({ el: { eligible: true, region: 'consent' }, storage: () => ({ getItem, setItem: vi.fn() }) });
    await play(s, 'a'); await play(s, 'b');
    expect(s.c.claimRequest()).toBe(true);
    expect(s.c.claimRequest()).toBe(false);
    s.c.complete({ quizId: 'b' });
    expect(getItem).not.toHaveBeenCalled();
  });
  it('outside a consent region the visit is written at once and consentGranted changes nothing', async () => {
    const s = setup();
    await play(s, 'a');
    expect(s.storage.setItem).toHaveBeenCalled();
    const calls = s.storage.setItem.mock.calls.length;
    s.c.consentGranted();
    expect(s.storage.setItem.mock.calls.length).toBe(calls);
  });
});

describe('review fixes: the rail and the visit of one tab', () => {
  it('a rail left by an earlier run never survives a new start, even one that exits early (resume, daily, challenge, ineligible)', async () => {
    const s = setup();
    await play(s, 'a'); await play(s, 'b');
    expect(getRail()).toEqual({ quizId: 'b', arm: 'ad', region: 'other' });
    // Back to b by a resume start: no rail, and nothing can be claimed any more
    await play(s, 'b', 'resume');
    expect(getRail()).toBeNull();
    expect(s.c.claimRequest()).toBe(false);
    // the same for a start the route refuses
    const t = setup({ el: { eligible: false, region: 'other' } });
    setRail({ quizId: 'z', arm: 'ad', region: 'other' });
    await play(t, 'z');
    expect(getRail()).toBeNull();
  });
  it('a start in daily mode takes the early exit and leaves no rail and no claim', async () => {
    const s = setup();
    await play(s, 'a'); await play(s, 'b');
    await play(s, 'b', 'daily');
    expect(getRail()).toBeNull();
    expect(s.c.claimRequest()).toBe(false);
  });
  it('a tab open more than 30 minutes starts a new visit that can ask for its own ad, and sends its own q2_done', async () => {
    const s = setup();
    await play(s, 'a'); await play(s, 'b');
    expect(s.c.claimRequest()).toBe(true);
    s.c.complete({ quizId: 'b' });
    await play(s, 'c', 'classic', 31 * MIN);
    expect(getRail()).toBeNull();
    await play(s, 'd');
    expect(getRail()).toEqual({ quizId: 'd', arm: 'ad', region: 'other' });
    expect(s.c.claimRequest()).toBe(true);
    s.c.complete({ quizId: 'd' });
    expect(s.events.filter((e) => e[0] === 'assigned')).toHaveLength(2);
    expect(s.events.filter((e) => e[0] === 'q2_done')).toHaveLength(2);
  });
  it('two tabs: the record written by the other tab between our read and our write keeps its arm', async () => {
    const m = new Map<string, string>();
    let reads = 0;
    const other = { v: 1, quizzes: ['x', 'y'], arm: 'control', shown: false, last: T0 + MIN };
    const storage = {
      getItem: (k: string) => { if (k === 'kq_visit') { reads += 1; if (reads === 2) m.set(k, JSON.stringify(other)); } return m.get(k) ?? null; },
      setItem: (k: string, v: string) => { m.set(k, v); },
    };
    const s = setup({ storage: () => storage });
    await play(s, 'a');
    const saved = JSON.parse(m.get('kq_visit')!);
    expect(saved.arm).toBe('control');
    expect(saved.quizzes).toEqual(['x', 'y', 'a']);
    expect(s.events.some((e) => e[0] === 'assigned')).toBe(false);
    expect(getRail()).toBeNull();
  });
  it('two tabs send q2_done once for the visit (the record carries it)', async () => {
    const m = new Map<string, string>();
    const storage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } };
    const t1 = setup({ storage: () => storage });
    const t2 = setup({ storage: () => storage });
    await play(t1, 'a'); await play(t1, 'b');
    t2.clock.t = t1.clock.t;
    await t2.c.start({ quizId: 'b', mode: 'classic' });
    t1.c.complete({ quizId: 'b' });
    t2.c.complete({ quizId: 'b' });
    expect(t1.events.filter((e) => e[0] === 'q2_done').length + t2.events.filter((e) => e[0] === 'q2_done').length).toBe(1);
    expect(JSON.parse(m.get('kq_visit')!).done).toBe(true);
  });
});

describe('ADS-3: the owner preview (?adpreview=1)', () => {
  it('forces eligible and the ad arm, keeps the real region (a failed read counts as consent), stores nothing and reports nothing', async () => {
    for (const [el, region] of [[{ eligible: true, region: 'other' }, 'other'], [{ eligible: false, region: 'consent' }, 'consent'], [null, 'consent']] as const) {
      setRail(null);
      const s = setup({ el, rand: 0.99, robot: () => true, preview: () => true });
      await play(s, 'a'); await play(s, 'b');
      expect(getRail(), String(region)).toEqual({ quizId: 'b', arm: 'ad', region });
      expect(getRailMeta().preview).toBe(true);
      expect(s.fetchEligibility).toHaveBeenCalledTimes(1);
      expect(s.c.claimRequest()).toBe(true);
      s.c.consentGranted();
      expect(s.storage.setItem).not.toHaveBeenCalled();
      expect(s.events).toEqual([]);
    }
  });
});
