import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { COURSE_ANSWER, COURSE_DESCRIPTION } from '@/lib/learn/korean/course-text';
import { LESSONS } from '@/lib/learn/korean/lessons';
import { NUMBER_LESSONS, nat, sino } from '@/lib/learn/korean/numbers';
import { knownDone } from '@/lib/learn/korean/part-steps';
import { WORD_LESSONS } from '@/lib/learn/korean/words';

import { CourseApp } from './course-app';
import { LessonPlayer } from './lesson-player';

const read = (f: string): string => readFileSync(fileURLToPath(new URL(f, import.meta.url)), 'utf8');
const SOURCES = ['./course-app.tsx', './lesson-player.tsx', './course.module.css', './korean-text.tsx', './course-parts.tsx', './number-pad.tsx', '../../lib/learn/korean/part-steps.ts', '../../lib/learn/korean/course-text.ts', '../../app/(site)/learn-hangul/page.tsx', '../../lib/learn/korean/lesson-steps.ts', '../../lib/learn/korean/progress.ts'];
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

  it('draws no empty Korean label', () => {
    expect(html).not.toContain('<b lang="ko"></b>');
  });

  it('counts only the lessons that exist', () => {
    expect(knownDone(['l0', 'l0', 'l99', 'w0', 'w10', 'n12', 'n13', 'l01'])).toEqual(['l0', 'w0', 'n12']);
    expect(read('./course-app.tsx')).toContain('{finished.length}/{LESSON_TOTAL}');
  });

  it('takes its counts from the data', () => {
    expect(COURSE_ANSWER).toContain(`has ${LESSONS.length + WORD_LESSONS.length + NUMBER_LESSONS.length} short lessons`);
    expect(COURSE_ANSWER).toContain(`The first ${LESSONS.length} teach you`);
    expect(COURSE_DESCRIPTION).toContain('numbers from 0 to 100');
    expect(COURSE_DESCRIPTION.length).toBeLessThanOrEqual(160);
  });

  it('announces words and numbers only while those parts are there', () => {
    const announced = `${COURSE_ANSWER} ${COURSE_DESCRIPTION}`;
    expect(announced).toMatch(/words and numbers/);
    for (const w of WORD_LESSONS.flatMap((l) => l.words)) expect(html).toContain(`<b lang="ko">${w.ko}</b> ${w.roman}`);
    for (let n = 0; n <= 100; n++) expect(html).toContain(`<b>${n}</b><span lang="ko">${sino(n)}</span>`);
    for (let n = 1; n <= 99; n++) expect(html).toContain(`<b>${n}</b><span lang="ko">${nat(n)}</span>`);
    for (const l of NUMBER_LESSONS) expect(html).toContain(`<span>${l.title}</span>`);
    expect(html).toContain('See every number');
  });

  it('marks lesson 1 "Up next" before anything is done, as the prototype does', () => {
    expect(html.match(/· Up next/g)).toHaveLength(1);
    expect(html.indexOf('· Up next')).toBeLessThan(html.indexOf('Read &quot;Sana&quot;'));
  });

  it('keeps the dimmed answers above 4.5:1 in both themes', () => {
    const tokens = read('../../styles/ux-v1/a0.css');
    const all = (name: string): string[] => [...tokens.matchAll(new RegExp(`--ux-${name}: (#[0-9A-Fa-f]{6})`, 'g'))].map((m) => m[1]!);
    const rgb = (hex: string): number[] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    const light = (c: number[]): number => c.map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i]!, 0);
    const alpha = Number(/\.option:disabled \{[^}]*opacity: (\.\d+)/.exec(read('./course.module.css'))![1]);
    for (const theme of [0, 1]) {
      const [ink, page, raised] = ['ink', 'page', 'raised'].map((n) => rgb(all(n)[theme]!)) as [number[], number[], number[]];
      const over = (c: number[]): number[] => c.map((v, i) => alpha * v + (1 - alpha) * page[i]!);
      const [a, b] = [light(over(ink)), light(over(raised))].sort((x, y) => y - x) as [number, number];
      expect((a + 0.05) / (b + 0.05), `theme ${theme}`).toBeGreaterThanOrEqual(4.5);
    }
    expect(read('./course.module.css')).not.toMatch(/\.option small \{[^}]*color/);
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
    const html = renderToStaticMarkup(h(LessonPlayer, { id: 'l0', onDone: noop, onNext: noop, onLeave: noop }));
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
    for (const rule of ['.track {', '.option {', '.bar button {', '.fold summary {', '.sets button {']) {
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
      expect(isKnownRoute('/learn-hangul/an-article'), `course=${course} v1=${v1}`).toBe(known);
      expect(isKnownRoute('/learn-hangul/an-article/more')).toBe(false);
    }
  });

  it('off: the page calls notFound, the sitemap and the footer are gated by the same switch', () => {
    expect(read('../../app/(site)/learn-hangul/page.tsx')).toContain('if (!isKoreanCourseOn()) notFound();');
    expect(read('../../app/sitemap.ts')).toContain('...(isKoreanCourseOn() ? [{ url: `${SITE_URL}/learn-hangul`');
    expect(read('../layout/ux-v1/ux-footer.tsx')).toContain("...(COURSE ? [{ label: 'Learn Hangul', href: '/learn-hangul' }] : [])");
  });
});
