// The course on the home and a group page, rendered with the switch off and on. That "off" is the tree of the base commit
// is held by the frozen tests (home.site, o1-kpop-tree, ux-footer); here: the switch alone adds the two blocks.
import { createElement as h } from 'react';
import { renderToStaticMarkup, renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/image', () => ({ default: (p: Record<string, unknown>) => h('img', { src: p.src as string, alt: p.alt as string }) }));
vi.mock('@/components/ux-v1/use-ux-me', () => ({ useUxMe: () => null }));
vi.mock('@/components/home/activity-ticker', () => ({ ActivityTicker: () => null }));
vi.mock('@/components/home/ux-v1/islands', () => ({ HomeHeader: () => null, ContinuePlaying: () => null, BlindtestBand: () => null, QotdNote: () => null, HomeStatus: () => null, LocalDate: () => null, TodayCount: () => null, TodayEffects: () => null, GuestLine: () => null, GroupPick: () => null, GroupCorner: () => null }));
vi.mock('@/lib/ux-v1/p1/home-data', () => ({
  getHomeQotd: async () => null,
  getHomeGroups: async () => ({ groups: [], visibleGroups: 0 }),
  getHomeCommunity: async () => ({ rows: [], verse: null }),
  getHomeBand: async () => ({ date: '2026-10-20', fans: 5 }),
  getHomeLists: async () => ({ trending: [], best: [], fresh: [] }),
}));

afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

async function home(course: string): Promise<string> {
  vi.resetModules();
  vi.stubEnv('NEXT_PUBLIC_KOREAN_COURSE', course);
  vi.stubEnv('NEXT_PUBLIC_UX_V1', '1');
  const { UxHome } = await import('@/components/home/ux-v1/ux-home');
  return renderToString(await UxHome({}));
}

describe('the home', () => {
  it('has the two course lines only with the switch on', async () => {
    const off = await home('');
    expect(off).not.toMatch(/learn-hangul|kq_korean|data-kq-course/);
    const on = await home('1');
    expect(on).toContain('href="/learn-hangul"');
    expect(on).toContain('data-kq-course');
    expect(on.indexOf('Can you read this name?')).toBeGreaterThan(on.indexOf('kqh-t-grid'));
  });
});

describe('the group page', () => {
  it('adds its block through the switch, the closed list and no other site slot', async () => {
    const { readFileSync } = await import('node:fs');
    const hub = readFileSync(new URL('../group/ux-v1/hub.tsx', import.meta.url), 'utf8');
    expect(hub).toContain('!slots && !category && isKoreanCourseOn() && COURSE_GROUP_SLUGS.includes(g.slug)');
    const results = readFileSync(new URL('../quiz/ux-v1/results.tsx', import.meta.url), 'utf8');
    // After Keep playing, never before the score.
    expect(results.indexOf('<QuizEndQuestion ')).toBeGreaterThan(results.indexOf('p4-keep-h'));
    expect(results).toContain('{COURSE ? <><QuizEndQuestion groupSlug={quiz.groupSlug} quizId={quiz.id} />{debateBlock}</> : debateBlock}');
    const { GroupKoreanBlock } = await import('./group-korean');
    expect(renderToStaticMarkup(h(GroupKoreanBlock, { slug: 'twice' }))).toContain('트와이스');
  });
});
