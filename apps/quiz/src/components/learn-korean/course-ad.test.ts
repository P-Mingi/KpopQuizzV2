import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { COURSE_AD_COPY, COURSE_AD_HIDE_KEY, COURSE_AD_HIDE_MS, COURSE_AD_URL, courseAdAfter, hideCourseAd, isCourseAdHidden, isCourseAdUrl, type CourseAdPlace } from '@/lib/learn/korean/course-ad';
import { ALBUMS } from '@/lib/learn/korean/lessons';

import { CourseAd, CourseAdCard } from './course-ad';

const here = dirname(fileURLToPath(import.meta.url));
const url = 'https://example.test/course';

describe('the 90 Day Korean card', () => {
  it('is off: no link given yet, so nothing is drawn', () => {
    expect(COURSE_AD_URL).toBe('');
    for (const place of Object.keys(COURSE_AD_COPY) as CourseAdPlace[]) expect(renderToStaticMarkup(h(CourseAd, { place }))).toBe('');
    expect(isCourseAdUrl('http://example.test/a')).toBe(false);
    expect(isCourseAdUrl('javascript:alert(1)')).toBe(false);
  });

  it('is never in the server HTML, even with a link: the age is only known in the browser', () => {
    expect(renderToStaticMarkup(h(CourseAd, { place: 'art', url }))).toBe('');
  });

  it('says it is paid, tells an under 18 to ask, marks the link and shows the name in text, no image', () => {
    const html = renderToStaticMarkup(h(CourseAdCard, { place: 'home', url }));
    expect(html).toContain('Paid course, paid link: we get a commission if you buy. Under 18? Ask a parent first.');
    expect(html).toContain('rel="sponsored nofollow noopener"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('>90 Day Korean<');
    expect(html).not.toMatch(/<img|<svg|[\u2013\u2014\u2026]/);
  });

  it('has a close button, and stays away for 30 days after a click or a close', () => {
    expect(renderToStaticMarkup(h(CourseAdCard, { place: 'home', url }))).toContain('aria-label="Close this ad"');
    const kept = new Map<string, string>();
    const store = () => ({ getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
    const at = Date.UTC(2027, 0, 1);
    expect(isCourseAdHidden(at, store)).toBe(false);
    hideCourseAd(at, store);
    expect(kept.get(COURSE_AD_HIDE_KEY)).toBe(String(at));
    expect(COURSE_AD_HIDE_MS).toBe(30 * 86_400_000);
    expect(isCourseAdHidden(at + COURSE_AD_HIDE_MS - 1, store)).toBe(true);
    expect(isCourseAdHidden(at + COURSE_AD_HIDE_MS, store)).toBe(false);
    const closed = () => { throw new Error('closed'); };
    expect(isCourseAdHidden(at, closed)).toBe(false);
    expect(() => hideCourseAd(at, closed)).not.toThrow();
  });

  it('comes after a finished album, a words lesson or a number series, never after another lesson', () => {
    expect([courseAdAfter('l0'), courseAdAfter('n0'), courseAdAfter('w0')]).toEqual([null, null, 'word']);
    expect([courseAdAfter('n5'), courseAdAfter('n10'), courseAdAfter('n12')]).toEqual(['num', 'num', 'num']);
    const letters = Array.from({ length: 20 }, (_, i) => courseAdAfter(`l${i}`)).filter((x) => x !== null);
    expect(letters).toEqual(ALBUMS.map(() => 'alb'));
  });

  it('is drawn by the course page, the end of a lesson and an article only, once each', () => {
    const users = readdirSync(here).filter((f) => f.endsWith('.tsx') && readFileSync(join(here, f), 'utf8').includes('<CourseAd '));
    expect(users.sort()).toEqual(['article-view.tsx', 'course-app.tsx', 'lesson-player.tsx']);
    for (const f of users) expect(readFileSync(join(here, f), 'utf8').split('<CourseAd ').length, f).toBe(2);
  });
});
