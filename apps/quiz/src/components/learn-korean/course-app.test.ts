import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { LESSONS } from '@/lib/learn/korean/lessons';

import { COURSE_ANSWER, CourseApp } from './course-app';
import { LessonPlayer } from './lesson-player';

const read = (f: string): string => readFileSync(fileURLToPath(new URL(f, import.meta.url)), 'utf8');
const SOURCES = ['./course-app.tsx', './lesson-player.tsx', './course.module.css', './korean-text.tsx', '../../app/(site)/learn-hangul/page.tsx', '../../lib/learn/korean/lesson-steps.ts', '../../lib/learn/korean/progress.ts'];
const noop = (): void => {};

afterEach(() => { vi.unstubAllEnvs(); });

describe('the course page, as the server renders it', () => {
  const html = renderToStaticMarkup(h(CourseApp));

  it('has one H1, the answer block of 40 to 60 words and a button per lesson', () => {
    expect(html.match(/<h1/g)).toHaveLength(1);
    const words = COURSE_ANSWER.split(/\s+/).length;
    expect(words >= 40 && words <= 60, String(words)).toBe(true);
    for (const l of LESSONS) {
      expect(html).toContain(`Read &quot;${l.name}&quot;`);
      expect(html).toContain(`<b lang="ko">${l.k}</b>`);
    }
  });

  it('shows no progress before the browser gives it, and no lesson address', () => {
    expect(html).toContain('Start lesson 1');
    expect(html).not.toContain('Your progress');
    expect(html).not.toContain('<table');
    expect([...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1])).toEqual(['/']);
  });
});

describe('a lesson', () => {
  it('opens with a way out, a progress bar and a heading', () => {
    const html = renderToStaticMarkup(h(LessonPlayer, { lesson: 0, onDone: noop, onNext: noop, onLeave: noop }));
    expect(html).toContain('aria-label="Leave the lesson"');
    expect(html).toContain('role="progressbar"');
    expect(html).toContain('role="status"');
    expect(html).toContain('New letter');
  });
});

describe('what the course never does', () => {
  it('has no lives, timer, account, streak, badge, XP, database or network call', () => {
    for (const f of SOURCES) {
      const src = read(f).replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, '');
      expect(src, f).not.toMatch(/setInterval|setTimeout|fetch\(|supabase|lib\/db|streak|badge|\bxp\b|leaderboard|sign ?in|\blives?\b(?!\.)(?=[^.]*\bleft)/i);
      expect(src, f).not.toMatch(/[\u2013\u2014\u2026]/);
    }
  });

  it('keeps the touch targets at 44 px or more', () => {
    const css = read('./course.module.css');
    for (const rule of ['.track {', '.option {', '.bar button {']) {
      const body = css.slice(css.indexOf(rule), css.indexOf('}', css.indexOf(rule)));
      expect(Number(/min-height: (\d+)px/.exec(body)?.[1]), rule).toBeGreaterThanOrEqual(44);
    }
  });

  it('marks right and wrong with an icon, words and a border style, not colour alone', () => {
    expect(read('./lesson-player.tsx')).toContain('Right answer');
    expect(read('./course.module.css')).toMatch(/data-state="wrong"\] \{ border: 3px dashed/);
  });
});

describe('the switch', () => {
  it('off: the address is unknown, so a real 404; on: it is known', async () => {
    for (const [course, v1, known] of [['', '1', false], ['1', '', false], ['1', '1', true]] as const) {
      vi.resetModules();
      vi.stubEnv('NEXT_PUBLIC_KOREAN_COURSE', course);
      vi.stubEnv('NEXT_PUBLIC_UX_V1', v1);
      const { isKnownRoute } = await import('@/lib/route-allowlist');
      expect(isKnownRoute('/learn-hangul'), `course=${course} v1=${v1}`).toBe(known);
      expect(isKnownRoute('/learn-hangul/anything')).toBe(false);
    }
  });

  it('off: the page calls notFound, the sitemap and the footer are gated by the same switch', () => {
    expect(read('../../app/(site)/learn-hangul/page.tsx')).toContain('if (!isKoreanCourseOn()) notFound();');
    expect(read('../../app/sitemap.ts')).toContain('...(isKoreanCourseOn() ? [{ url: `${SITE_URL}/learn-hangul`');
    expect(read('../layout/ux-v1/ux-footer.tsx')).toContain("...(COURSE ? [{ label: 'Learn Hangul', href: '/learn-hangul' }] : [])");
  });
});
