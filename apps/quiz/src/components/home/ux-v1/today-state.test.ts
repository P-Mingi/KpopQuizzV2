// UX-2 B: the played state of the three daily games and the head script that sets it before the first paint.
import { afterEach, describe, expect, it, vi } from 'vitest';

import { heroOf, markIdolOpened, readPlayedToday, TODAY_KEYS, utcToday } from './today-state';
import { todayHeadScript } from './today-head-script';

const NOW = Date.parse('2026-12-14T23:30:00Z');

function fakeStorage(init: Record<string, string>): void {
  const store = { ...init };
  vi.stubGlobal('window', {
    localStorage: { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; } },
    dispatchEvent: () => true,
  });
}

describe('today-state', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('a game counts as played only when its key holds today (UTC day)', () => {
    fakeStorage({ [TODAY_KEYS.quiz]: '2026-12-14', [TODAY_KEYS.song]: '2026-12-13' });
    expect(readPlayedToday(['quiz', 'song', 'idol'], NOW)).toEqual(['quiz']);
  });

  it('opening Kpopdle writes the idol key with the UTC day and counts from then on', () => {
    fakeStorage({});
    markIdolOpened(NOW);
    expect(readPlayedToday(['quiz', 'song', 'idol'], NOW)).toEqual(['idol']);
    expect(utcToday(NOW)).toBe('2026-12-14');
  });

  it('the hero is the first game not played, null when all are', () => {
    expect(heroOf(['quiz', 'song', 'idol'], [])).toBe('quiz');
    expect(heroOf(['quiz', 'song', 'idol'], ['quiz'])).toBe('song');
    expect(heroOf(['quiz', 'song'], ['quiz', 'song'])).toBeNull();
  });

  it('blocked storage reads as nothing played', () => {
    vi.stubGlobal('window', { localStorage: { getItem: () => { throw new Error('denied'); } } });
    expect(readPlayedToday(['quiz'], NOW)).toEqual([]);
  });

  it('the head script sets data-kq-cont only for a started, unfinished, unexpired run saved on this device (the rules of readContinueRuns)', () => {
    const js = todayHeadScript(['quiz']);
    const now = Date.now();
    const e = (o: Record<string, unknown> = {}) => ({ quizId: 'q', slug: 's', savedAt: now, run: { questions: [] }, total: 10, answered: 3, ...o });
    const attrs = (list: unknown): Record<string, string> => {
      const a: Record<string, string> = {};
      vi.stubGlobal('document', { documentElement: { setAttribute: (k: string, v: string) => { a[k] = v; } } });
      vi.stubGlobal('localStorage', { getItem: (k: string) => (k === 'ux:continue:v1' ? JSON.stringify(list) : null) });
      new Function(js)();
      return a;
    };
    expect(attrs([e()])['data-kq-cont']).toBe('1');
    expect(attrs([e({ answered: 10 })])['data-kq-cont']).toBeUndefined();
    expect(attrs([e({ answered: 0 })])['data-kq-cont']).toBeUndefined();
    expect(attrs([e({ savedAt: now - 15 * 24 * 3600 * 1000 })])['data-kq-cont']).toBeUndefined();
    expect(attrs([e({ run: null })])['data-kq-cont']).toBeUndefined();
    expect(attrs('nope')['data-kq-cont']).toBeUndefined();
  });

  it('the head script names the keys of the games offered and sets both attributes, and never throws on blocked storage', () => {
    const js = todayHeadScript(['quiz', 'song']);
    expect(js).toContain('kq_daily_quiz_played');
    expect(js).toContain('kq_daily_blindtest_played');
    expect(js).not.toContain('kq_daily_idol_open');
    expect(js).toContain('data-kq-played');
    expect(js).toContain('data-kq-hero');
    expect(js).not.toMatch(new RegExp('[\\u2013\\u2014\\u2026]'));
    const attrs: Record<string, string> = {};
    vi.stubGlobal('document', { documentElement: { setAttribute: (k: string, v: string) => { attrs[k] = v; } } });
    vi.stubGlobal('localStorage', { getItem: (k: string) => (k === TODAY_KEYS.quiz ? new Date().toISOString().slice(0, 10) : null) });
    new Function(js)();
    expect(attrs['data-kq-played']).toBe('quiz');
    expect(attrs['data-kq-hero']).toBe('song');
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('denied'); } });
    new Function(js)();
    expect(attrs['data-kq-hero']).toBe('quiz');
  });
});
