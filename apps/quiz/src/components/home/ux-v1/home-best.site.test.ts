// UX-2 "All time best" (kpopquiz.org): its own section after Trending, the quiz card on a rail, no rank number, "Most liked" link; New quizzes stays after it.
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const quiz = (id: string, slug: string) => ({ id, slug, title: `Quiz ${id}`, group_name: 'Stray Kids', group_slug: null, difficulty: 'easy', play_count: 900, quiz_type: 'multiple_choice', question_count: 10, cover_image_url: null });

describe('All time best on the kpop home', () => {
  beforeEach(() => {
    vi.doMock('next/image', () => ({ default: (p: Record<string, unknown>) => h('img', { src: p.src as string, alt: p.alt as string }) }));
    vi.doMock('@/components/home/ux-v1/islands', () => ({ HomeHeader: () => null, ContinuePlaying: () => null, BlindtestBand: () => null, QotdNote: () => null, HomeStatus: () => null, LocalDate: () => null, TodayCount: () => null, TodayEffects: () => null, GuestLine: () => null, GroupPick: () => null, GroupCorner: () => null }));
    vi.doMock('@/lib/ux-v1/p1/home-data', () => ({
      getHomeQotd: async () => null,
      getHomeGroups: async () => ({ groups: [], visibleGroups: 0 }),
      getHomeCommunity: async () => ({ rows: [], verse: null }),
      getHomeBand: async () => ({ date: '2026-12-14', fans: 0 }),
      getHomeLists: async () => ({ trending: [quiz('t1', 't-one')], best: [quiz('b1', 'b-one'), quiz('b2', 'b-two')], fresh: [] }),
    }));
  });
  afterEach(() => { for (const m of ['next/image', '@/components/home/ux-v1/islands', '@/lib/ux-v1/p1/home-data']) vi.doUnmock(m); vi.resetModules(); });

  it('a section of its own after Trending: cards with the group chip, no rank, no rows, the Most liked link', async () => {
    vi.resetModules();
    const { UxHome } = await import('./ux-home');
    const html = renderToStaticMarkup(await UxHome({}));
    const best = html.slice(html.indexOf('id="p1-best-h"'), html.indexOf('kqh-two'));
    expect(html.indexOf('id="p1-trend-h"')).toBeLessThan(html.indexOf('id="p1-best-h"'));
    expect(best).toContain('href="/most-liked"');
    expect(best.match(/class="ux-qcard"/g)).toHaveLength(2);
    expect(best).toContain('ux-qtag');
    expect(best).not.toContain('ux-qrank');
    expect(best).not.toContain('ux-rows');
    // Trending carries the rank, from 1.
    const trend = html.slice(html.indexOf('id="p1-trend-h"'), html.indexOf('id="p1-best-h"'));
    expect(trend).toContain('class="ux-qrank" aria-hidden="true">1<');
  });
});
