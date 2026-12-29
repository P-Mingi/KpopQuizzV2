import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { COURSE_ARTICLES, MIN_WORDS, bodyWords, isPublishable, publishedArticles, type CourseArticle } from '@/lib/learn/korean/articles';
import { lessonFromHash, lessonHash } from '@/lib/learn/korean/part-steps';

import { ArticleView, practised } from './article-view';

const long = (n: number): string => Array.from({ length: n }, () => 'word').join(' ');
const source = { label: 'A page', url: 'https://en.wikipedia.org/wiki/Hangul' };
const full: CourseArticle = { ...COURSE_ARTICLES[0]!, answer: long(45), updated: '2026-12-29', sources: [source, { ...source, url: `${source.url}#2` }], body: [...COURSE_ARTICLES[0]!.body, { p: long(MIN_WORDS) }] };

describe('the bar for an article page', () => {
  it('asks 350 words, a 40 to 60 word answer, two sources and a date', () => {
    expect(isPublishable(full)).toBe(true);
    for (const thin of [{ answer: long(39) }, { answer: long(61) }, { updated: undefined }, { sources: [source] }, { body: [{ p: long(MIN_WORDS - 1) }] }]) {
      expect(isPublishable({ ...full, ...thin }), Object.keys(thin)[0]).toBe(false);
    }
  });

  it('publishes none of the prototype texts: they are all far under the bar', () => {
    expect(publishedArticles()).toEqual([]);
    for (const a of COURSE_ARTICLES) expect(bodyWords(a), a.slug).toBeLessThan(MIN_WORDS);
    expect(isPublishable(COURSE_ARTICLES.find((a) => a.slug === 'learn-hangul-in-7-days')!)).toBe(false);
  });

  it('cites only Wikipedia so far, never a fan wiki', () => {
    for (const a of COURSE_ARTICLES) for (const s of a.sources ?? []) expect(s.url).toMatch(/^https:\/\/en\.wikipedia\.org\/wiki\//);
  });
});

describe('an article page', () => {
  const html = renderToStaticMarkup(h(ArticleView, { article: full, next: [COURSE_ARTICLES[1]!] }));

  it('has one H1, its sources, its lesson and one "Learn Hangul" link outside the breadcrumb', () => {
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toContain(`href="${source.url}"`);
    expect(html).toContain('href="/learn-hangul#lesson-l0"');
    const rest = html.slice(html.indexOf('</nav>'));
    expect(rest.match(/href="\/learn-hangul">Learn Hangul</g)).toHaveLength(1);
    expect(html).toContain(`href="/learn-hangul/${COURSE_ARTICLES[1]!.slug}"`);
  });

  it('marks the Korean and renders <b> and tables as elements', () => {
    const all = COURSE_ARTICLES.map((a) => renderToStaticMarkup(h(ArticleView, { article: a, next: [] }))).join('');
    expect(all).not.toContain('&lt;b&gt;');
    expect(all).toContain('<b><span lang="ko">지</span></b>');
    expect(all).toContain('<th scope="col">');
  });

  it('points at a lesson that exists, and the course opens it from the fragment', () => {
    for (const a of COURSE_ARTICLES) {
      const { id, label } = practised(a.practise);
      expect(lessonFromHash(lessonHash(id)), a.slug).toBe(id);
      expect(label).not.toContain('undefined');
    }
    expect(lessonFromHash('#lesson-l99')).toBeNull();
    expect(lessonFromHash('')).toBeNull();
  });
});
