// CM-2 (D5): the engine's "night" follows moderator presence. Pure: the server passes the state in.
import { describe, expect, it } from 'vitest';

import { filterText } from './index';
import { buildTermSet } from './index';
import { parseCoverage, unstaffed } from './coverage';

describe('parseCoverage', () => {
  it('reads the answer of cm_coverage', () => {
    expect(parseCoverage({ staffed: true, mode: 'presence', last_seen_at: '2026-12-23T10:00:00Z' })).toEqual({ staffed: true, mode: 'presence', last_seen_at: '2026-12-23T10:00:00Z' });
    expect(parseCoverage({ staffed: false, mode: 'clock', last_seen_at: null })).toEqual({ staffed: false, mode: 'clock', last_seen_at: null });
  });
  it('fills a missing mode and time, and refuses anything that is not a clear staffed boolean', () => {
    expect(parseCoverage({ staffed: false })).toEqual({ staffed: false, mode: 'presence', last_seen_at: null });
    for (const bad of [null, undefined, 'true', 1, [], {}, { staffed: 'yes' }, { staffed: 1 }, { mode: 'presence' }]) expect(parseCoverage(bad), JSON.stringify(bad)).toBeNull();
  });
});

describe('unstaffed', () => {
  it('is false only when a moderator is clearly on duty', () => {
    expect(unstaffed({ staffed: true, mode: 'presence', last_seen_at: null })).toBe(false);
    expect(unstaffed({ staffed: false, mode: 'presence', last_seen_at: null })).toBe(true);
  });
  it('an unreadable state is unstaffed', () => {
    expect(unstaffed(null)).toBe(true);
    expect(unstaffed(parseCoverage({ staffed: 'maybe' }))).toBe(true);
  });
});

describe('the engine reads it as `night`', () => {
  const ctx = { site: 'kpop' as const, channel: 'chat' as const, tier: 'member' as const, terms: buildTermSet([]), names: [] };
  it('the same text gives the same verdict whatever the clock says: only the flag changes it', () => {
    const text = 'the teaser was so good';
    expect(filterText(text, { ...ctx, night: unstaffed({ staffed: true, mode: 'presence', last_seen_at: null }) }).verdict).toBe('pass');
    expect(filterText(text, { ...ctx, night: unstaffed(null) }).verdict).toBe('pass');
  });
});
