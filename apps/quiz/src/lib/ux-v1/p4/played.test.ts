// UX-1 Q8 (prototype A): "Next quiz" and Keep playing never offer a quiz this browser finished in the last 24 hours.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PLAYED_WINDOW_MS, markPlayed, pickNext, playedWithin } from './played';

const HOUR = 3600 * 1000;
let store: Map<string, string>;

beforeEach(() => {
  store = new Map();
  vi.stubGlobal('window', { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); } } });
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('markPlayed / playedWithin', () => {
  it('keeps the finished quizzes for 24 hours, then lets them come back', () => {
    const t = 1_800_000_000_000;
    markPlayed('how-well-do-you-know-ive', t);
    markPlayed('ive-fan-quiz', t + HOUR);
    expect([...playedWithin(PLAYED_WINDOW_MS, t + 2 * HOUR)].sort()).toEqual(['how-well-do-you-know-ive', 'ive-fan-quiz']);
    expect([...playedWithin(PLAYED_WINDOW_MS, t + 24 * HOUR + 1)]).toEqual(['ive-fan-quiz']);
  });
  it('one entry per quiz (the latest), 50 at most, newest first', () => {
    for (let i = 0; i < 60; i++) markPlayed(`quiz-${i}`, 1000 + i);
    markPlayed('quiz-59', 5000);
    const list = JSON.parse(store.get('ux:played:v1')!) as Array<{ slug: string; at: number }>;
    expect(list).toHaveLength(50);
    expect(list[0]).toEqual({ slug: 'quiz-59', at: 5000 });
    expect(list.filter((e) => e.slug === 'quiz-59')).toHaveLength(1);
    expect(list.some((e) => e.slug === 'quiz-0')).toBe(false);
  });
  it('a broken or blocked storage filters nothing and throws nothing', () => {
    store.set('ux:played:v1', '{not json');
    expect(playedWithin().size).toBe(0);
    vi.stubGlobal('window', { localStorage: { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } } });
    expect(() => markPlayed('ive-fan-quiz')).not.toThrow();
    expect(playedWithin().size).toBe(0);
  });
});

describe('pickNext', () => {
  const group = ['how-well-do-you-know-ive', 'only-ive-fans', 'ive-true-or-false', 'ive-members-quiz'].map((slug) => ({ slug }));
  const also = [{ slug: 'newjeans-fan-quiz', groupName: 'NewJeans' }, { slug: 'le-sserafim-quiz', groupName: 'LE SSERAFIM' }];
  it('UT1: after "How well do you know IVE?" then "IVE quiz", the next card skips the first one', () => {
    const r = pickNext(group, also, new Set(['how-well-do-you-know-ive', 'ive-fan-quiz']));
    expect(r.first?.slug).toBe('only-ive-fans');
    expect(r.rest.map((q) => q.slug)).toEqual(['ive-true-or-false', 'ive-members-quiz']);
    expect(r.other).toBeNull();
  });
  it('nothing played: the related order, the next one then 2 rows', () => {
    const r = pickNext(group, also, new Set());
    expect(r.first?.slug).toBe('how-well-do-you-know-ive');
    expect(r.rest).toHaveLength(2);
  });
  it('the group played out: the first Fans also play quiz not played, flagged', () => {
    const r = pickNext(group, also, new Set([...group.map((q) => q.slug), 'newjeans-fan-quiz']));
    expect(r.first?.slug).toBe('le-sserafim-quiz');
    expect(r.other?.groupName).toBe('LE SSERAFIM');
    expect(r.rest).toEqual([]);
  });
  it('everything played: no card rather than a played quiz', () => {
    const r = pickNext(group, also, new Set([...group, ...also].map((q) => q.slug)));
    expect(r.first).toBeNull();
  });
});

describe('the run and the results use it', () => {
  const read = (rel: string) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');
  it('finish() marks the quiz before SHOW_RESULT; the results pick from the 24-hour list', () => {
    const run = read('../../../components/quiz/ux-v1/quiz-run.tsx');
    expect(run.indexOf('markPlayed(quiz.slug);')).toBeGreaterThan(-1);
    expect(run.indexOf('markPlayed(quiz.slug);')).toBeLessThan(run.indexOf("dispatch({ type: 'SHOW_RESULT'"));
    const res = read('../../../components/quiz/ux-v1/results.tsx');
    expect(res).toContain('const [played] = useState(() => playedWithin());');
    expect(res).toContain('pickNext(quiz.keepPlaying, quiz.alsoPlay ?? [], played)');
    expect(res).toContain('You played every {quiz.groupName} quiz today. Try {other.groupName}.');
    expect(res).not.toContain('const [first, ...rest] = quiz.keepPlaying;');
  });
  it('the quiz page gives the run up to 12 quizzes of the group and the Fans also play top quizzes', () => {
    const page = read('../../../app/(site)/q/[slug]/ux-page.tsx');
    expect(page).toContain('const NEXT_POOL = 12;');
    expect(page).toContain('keepPlaying: [...a.related, ...(a.moreSameGroup ?? [])]');
    const route = read('../../../app/(site)/q/[slug]/page.tsx');
    expect(route).toContain('moreSameGroup: [...sameGroup, ...newestInGroup],');
    expect(route).toContain('getRelatedQuizzes(RELATED_GROUPS[quiz.group_slug]!)');
  });
});
