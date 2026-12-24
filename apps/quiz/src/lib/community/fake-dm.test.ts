// CM-6: the shared direct message cases of dm-cases.ts on the fake store (sql/dm-cases.test.ts runs them on the SQL and compares the traces).
import { describe, expect, it } from 'vitest';

import { DM_CASES, fakeDmDriver, runDmCase } from './dm-cases';
import { dmCardOk } from './fake-dm';

describe('fake store: the direct message cases', () => {
  for (const k of DM_CASES) {
    it(`${k.id}: ${k.title}`, async () => {
      const { trace } = await runDmCase(fakeDmDriver(), k);
      expect(trace.length).toBeGreaterThan(3);
      // No answer of any case names an age band.
      expect(JSON.stringify(trace)).not.toMatch(/15_17|18p|age_band|minor|adult/);
    });
  }

  it('a card is a closed shape: known keys of a strict type only', () => {
    expect(dmCardOk({ t: 'quiz', quiz: '00000000-0000-4000-8000-000000000001' })).toBe(true);
    expect(dmCardOk({ t: 'quiz', quiz: 'not a uuid' })).toBe(false);
    expect(dmCardOk({ t: 'post', post: 3, note: 'free text' })).toBe(false);
    expect(dmCardOk({ t: 'link', url: 'https://example.com' })).toBe(false);
    expect(dmCardOk({ t: 'beat', game: 'quiz', ref: 'abc', score: 7, n: 10 })).toBe(true);
    expect(dmCardOk({ t: 'beat', game: 'photo', ref: 'abc', score: 7, n: 10 })).toBe(false);
  });
});
