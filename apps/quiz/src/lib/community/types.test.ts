// COMMUNITY-1: the constants of types.ts that SQL and lane D mirror, checked against the plan's numbers.

import { describe, expect, it } from 'vitest';

import { bandOf, FAKE_START } from './fake-store';
import {
  ACTIONS, AUTOHIDE_RULE, BAN_SECONDS, FILTER_TO_REPORT, FLAIRS, LIMITS, MIN_ROLE, MOD_ACT_ACTIONS, MUTE_SECONDS, REPORT_PRIORITY, REPORT_REASONS, RESERVED_SLUGS, RESTRICTING_ACTIONS,
  ROLE_RANK, SIZES, SLA_SECONDS, spaceTypeOf, SPACE_SLUG_RE, TOPIC_RE, topicChannel, topicUser,
} from './types';

describe('bands (7.3): month and year, the birthday month opens the next band', () => {
  const at = (iso: string): number => Date.parse(iso);
  it('is computed from whole months', () => {
    expect(bandOf('2013-11-01', at('2026-11-24T00:00:00Z'))).toBe('13_14'); // 13 this month
    expect(bandOf('2013-12-01', at('2026-11-24T00:00:00Z'))).toBe('u13'); // still 12
    expect(bandOf('2011-11-01', at('2026-11-24T00:00:00Z'))).toBe('15_17'); // 15 this month
    expect(bandOf('2011-12-01', at('2026-11-24T00:00:00Z'))).toBe('13_14');
    expect(bandOf('2008-11-01', at('2026-11-24T00:00:00Z'))).toBe('18p');
    expect(bandOf('2008-12-01', at('2026-11-24T00:00:00Z'))).toBe('15_17');
    expect(bandOf('1900-01-01', FAKE_START)).toBe('18p');
  });
});

describe('closed lists and tables', () => {
  it('every report reason has a priority, a restricting action is an action, the lists are consistent', () => {
    for (const r of REPORT_REASONS) expect([0, 1, 2, 3]).toContain(REPORT_PRIORITY[r]);
    expect(REPORT_PRIORITY).toMatchObject({ minor_risk: 0, sasaeng: 0, self_harm: 0, hate: 1, sexual: 1, private_life: 2, spam: 2, lyrics: 3, other: 3 });
    expect(SLA_SECONDS).toEqual([3600, 43200, 86400, 259200]);
    for (const a of [...RESTRICTING_ACTIONS, ...MOD_ACT_ACTIONS]) expect(ACTIONS).toContain(a);
    expect(new Set(ACTIONS).size).toBe(ACTIONS.length);
    for (const [k, v] of Object.entries(AUTOHIDE_RULE)) { expect(REPORT_REASONS).toContain(k); expect(v).toMatch(/^(R\d+|LAW)$/); }
    expect(Object.keys(FILTER_TO_REPORT).every((k) => ['private_life', 'sasaeng', 'contact', 'self_harm', 'lyrics', 'spam'].includes(k))).toBe(true);
  });
  it('the matrix of MIN_ROLE follows 6.2', () => {
    expect(MIN_ROLE).toMatchObject({ hide: 'probation', mute_short: 'probation', mute_long: 'moderator', ban_timed: 'moderator', ban_permanent: 'space_admin', community_ban: 'global_admin', feature: 'space_admin', pin: 'moderator' });
    for (const v of Object.values(MIN_ROLE)) expect(ROLE_RANK).toHaveProperty(v);
    expect([...MUTE_SECONDS]).toEqual([3600, 86400, 604800]);
    expect([...BAN_SECONDS]).toEqual([604800, 2592000]);
  });
  it('the limits of 6.3 and 17.3', () => {
    expect(LIMITS.chat.new).toEqual([{ seconds: 15, max: 1 }, { seconds: 3600, max: 20 }]);
    expect(LIMITS.chat.member).toEqual([{ seconds: 10, max: 5 }, { seconds: 600, max: 60 }]);
    expect(LIMITS.gif.member).toEqual([{ seconds: 30, max: 1 }, { seconds: 3600, max: 20 }]);
    expect(LIMITS.gif.trusted).toEqual([{ seconds: 15, max: 1 }, { seconds: 3600, max: 40 }]);
    expect(LIMITS.postsPerDay).toMatchObject({ new: 1, member: 3, trusted: 6 });
    expect(SIZES).toMatchObject({ chatBody: 1000, chatLines: 12, commentBody: 2000, postBodyChars: 20000, gifPerPost: 3, pins: 5, boardPins: 3 });
  });
  it('slugs: the reserved words, the patterns, the space types and the topics', () => {
    expect(RESERVED_SLUGS.length).toBe(22);
    expect(SPACE_SLUG_RE.test('stray-kids')).toBe(true);
    expect(SPACE_SLUG_RE.test('Stray Kids')).toBe(false);
    expect(spaceTypeOf('kpop', 'lounge')).toBe('kpop_lounge');
    expect(spaceTypeOf('anime', 'fandom')).toBe('anime_series');
    expect(spaceTypeOf('hub', 'lounge')).toBe('hub_lounge');
    expect(FLAIRS.hub_lounge).not.toContain('Blog');
    expect(TOPIC_RE.test(topicChannel(412))).toBe(true);
    expect(TOPIC_RE.test(topicUser('00000000-0000-4000-8000-000000000001'))).toBe(true);
    expect(TOPIC_RE.test('live:ABCD')).toBe(false);
  });
});
