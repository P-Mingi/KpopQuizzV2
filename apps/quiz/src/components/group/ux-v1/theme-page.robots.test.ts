// P5 (kq-seo-lead, 2026-12-20): a theme page is noindex when its category really lists too few quizzes, never because a read
// failed. Before, the empty list of a failed read made a full page "under the floor": robots noindex, served for the 60 s of
// the degraded render. How often a failed read is asked again is not this lot's subject: the counts below are the ones of
// lib/ux-v1/p3/reads.ts as it is (one more try after a failure), pinned so a change of them is seen here.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GENERAL_THEMES, THEME_MIN_LISTED } from '@/lib/hubs/general-themes';

type Mode = 'ok' | 'empty' | 'throw' | 'hang';
const h = vi.hoisted(() => ({ group: 'ok' as Mode, quizzes: 'ok' as Mode, list: [] as unknown[], calls: { group: 0, quizzes: 0 }, degraded: [] as string[][] }));
const answer = <T,>(mode: Mode, value: T, empty: T): Promise<T> => {
  if (mode === 'throw') return Promise.reject(new Error('fetch failed'));
  if (mode === 'hang') return new Promise<T>(() => {});
  return Promise.resolve(mode === 'empty' ? empty : value);
};
vi.mock('@/lib/db/queries/groups', () => ({
  getGroupBySlug: () => { h.calls.group += 1; return answer<unknown>(h.group, { id: 1, slug: 'general-kpop', name: 'General K-pop' }, null); },
}));
vi.mock('@/lib/ux-v1/p3/data', () => ({ getHubQuizzes: () => { h.calls.quizzes += 1; return answer<unknown[]>(h.quizzes, h.list, h.list.slice(0, THEME_MIN_LISTED - 1)); } }));
vi.mock('@/lib/ux-v1/p3/reads', async (orig) => ({ ...(await orig<object>()), failClosed: async (_where: string, failed: string[]) => { if (failed.length > 0) h.degraded.push(failed); } }));

const theme = GENERAL_THEMES.find((t) => t.sections.flatMap((s) => s.slugs).length >= THEME_MIN_LISTED + 2)!;
const NOINDEX = { index: false, follow: true };

async function robotsOf(group: Mode, quizzes: Mode): Promise<unknown> {
  h.group = group; h.quizzes = quizzes;
  const { themeMetadata } = await import('./theme-page');
  const meta = themeMetadata(theme.slug);
  await vi.advanceTimersByTimeAsync(30_000);
  return (await meta).robots;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  h.calls = { group: 0, quizzes: 0 }; h.degraded = [];
  h.list = theme.sections.flatMap((s) => s.slugs).map((slug, i) => ({
    slug, title: `Quiz ${i}`, quiz_type: 'true_false', difficulty: 'easy', play_count: 10, like_count: 0,
    total_score_sum: 10, total_completions: 2, question_count: 10, created_at: '2026-10-01T00:00:00Z',
  }));
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe('theme page robots', () => {
  it('a full category: no robots key (indexable), nothing degraded', async () => {
    expect(await robotsOf('ok', 'ok')).toBeUndefined();
    expect(h.degraded).toEqual([]);
  });

  it('a category that really lists too few quizzes: noindex,follow, as before', async () => {
    expect(await robotsOf('ok', 'empty')).toEqual(NOINDEX);
    expect(h.degraded).toEqual([]);
  });

  it('no General K-pop group at all (the read answered null): noindex,follow, as before', async () => {
    expect(await robotsOf('empty', 'ok')).toEqual(NOINDEX);
  });

  it('the list read times out, twice: served degraded, and NO noindex', async () => {
    expect(await robotsOf('ok', 'hang')).toBeUndefined();
    expect(h.calls.quizzes).toBe(2);
    expect(h.degraded).toEqual([['quizzes']]);
  });

  it('the list read fails fast twice: served degraded, and NO noindex', async () => {
    expect(await robotsOf('ok', 'throw')).toBeUndefined();
    expect(h.calls.quizzes).toBe(2);
    expect(h.degraded).toEqual([['quizzes']]);
  });

  it('the group read times out, twice: the list is not read, served degraded, and NO noindex', async () => {
    expect(await robotsOf('hang', 'ok')).toBeUndefined();
    expect(h.calls).toEqual({ group: 2, quizzes: 0 });
    expect(h.degraded).toEqual([['group']]);
  });

  it('title, description and canonical do not depend on the read', async () => {
    h.group = 'ok'; h.quizzes = 'hang';
    const { themeMetadata } = await import('./theme-page');
    const meta = themeMetadata(theme.slug);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(await meta).toMatchObject({ title: theme.title, description: theme.description, alternates: { canonical: `/${theme.slug}` } });
  });
});
