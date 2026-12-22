// UX-2 4.9 (performance of the kpopquiz.org home): one priority image (today's quiz cover), the holographic cover paused off screen and under reduced motion.
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

const css = readFileSync(new URL('../../../styles/kpop/home-ux2.css', import.meta.url), 'utf8');
const seen: Array<Record<string, unknown>> = [];

vi.mock('next/image', () => ({ default: (p: Record<string, unknown>) => { seen.push(p); return h('img', { src: p.src as string, alt: p.alt as string }); } }));
vi.mock('./islands', () => ({ TodayCount: () => null, TodayEffects: () => null, GuestLine: () => null, HomeStatus: () => null, LocalDate: () => null }));

describe('the one priority image', () => {
  it("is today's quiz cover: priority, fetchPriority high, sizes for one card on a phone and for a third of the grid; no other card image is a priority", async () => {
    const { TodayBlock } = await import('./today-block');
    const qotd = { id: 'q', slug: 'the-quiz', title: 'The quiz', quizType: 'classic', difficulty: 'easy', questionCount: 10, averagePct: null, time: null, featuredDate: '2026-12-14', servedDate: '2026-12-14', coverUrl: 'https://rdkgouofytwfdpbxbzio.supabase.co/storage/v1/object/public/quiz-images/c.jpg', groupSlug: 'itzy', groupName: 'ITZY' };
    renderToStaticMarkup(h(TodayBlock, { qotd, song: true, kpopdle: null, games: ['quiz', 'song'] }));
    const prio = seen.filter((p) => p.priority === true);
    expect(prio).toHaveLength(1);
    expect(prio[0]).toMatchObject({ fetchPriority: 'high', sizes: '(max-width: 760px) calc(100vw - 32px), 357px' });
  });
});

describe('the holographic cover', () => {
  it('stops under prefers-reduced-motion for both of its rules, and is paused off screen by the class the island sets', () => {
    const rm = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
    expect(rm).toContain('.kqh-cv-idol');
    expect(rm).toContain('html[data-kq-hero="idol"] .kqh-g-idol .kqh-cv');
    expect(css).toContain('.kqh-g-idol .kqh-cv.kqh-paused { animation-play-state: paused !important; }');
    const effects = readFileSync(new URL('./today-progress.tsx', import.meta.url), 'utf8');
    expect(effects).toContain('IntersectionObserver');
    expect(effects).toContain("classList.toggle('kqh-paused'");
  });
});
