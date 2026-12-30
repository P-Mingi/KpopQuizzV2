import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { AWAITING_OWNER, COURSE_ARTICLES, awaitsOwner, MIN_WORDS, bodyWords, isPublishable, publishedArticles, type CourseArticle } from '@/lib/learn/korean/articles';
import { lessonFromHash, lessonHash } from '@/lib/learn/korean/part-steps';
import { NAME_ALL_GROUPS } from '@/lib/name-all/spellings';

import { ArticleView, practised } from './article-view';

const long = (n: number): string => Array.from({ length: n }, () => 'word').join(' ');
const source = { label: 'A page', url: 'https://en.wikipedia.org/wiki/Hangul' };
const full: CourseArticle = { ...COURSE_ARTICLES[0]!, answer: long(45), updated: '2026-12-29', sources: [source, { ...source, url: `${source.url}#2` }], body: [{ p: long(MIN_WORDS) }] };

describe('the bar for an article page', () => {
  it('asks 350 words, a 40 to 60 word answer, two sources and a date', () => {
    expect(isPublishable(full)).toBe(true);
    for (const thin of [{ answer: long(39) }, { answer: long(61) }, { updated: undefined }, { sources: [source] }, { body: [{ p: long(MIN_WORDS - 1) }] }]) {
      expect(isPublishable({ ...full, ...thin }), Object.keys(thin)[0]).toBe(false);
    }
  });

  it('publishes the ten sourced and expanded articles whose Korean the owner has read, and nothing else', () => {
    expect(publishedArticles().map((a) => a.slug)).toEqual([
      'how-to-read-idol-names-in-hangul', 'oppa-hyung-noona-unnie', 'korean-words-in-kpop', 'why-jisoo-is-written-jisu',
      'how-korean-names-work', 'kpop-group-names-in-hangul', 'korean-for-kpop-concerts', 'count-to-ten-in-korean',
      'hello-and-thank-you-in-korean', 'korean-final-consonants',
    ]);
    expect(isPublishable(COURSE_ARTICLES.find((a) => a.slug === 'learn-hangul-in-7-days')!)).toBe(false);
    expect(isPublishable(COURSE_ARTICLES.find((a) => a.slug === 'fan-words-in-korean')!)).toBe(false);
    for (const a of publishedArticles()) expect(bodyWords(a), a.slug).toBeGreaterThanOrEqual(MIN_WORDS);
  });

  it('puts an allowed source next to the facts, never a fan wiki, and keeps the description short', () => {
    for (const a of publishedArticles()) {
      const used = new Set(a.body.flatMap((b) => b.cite ?? []));
      expect(used.size, a.slug).toBeGreaterThanOrEqual(2);
      for (const n of used) expect(a.sources![n - 1], `${a.slug} ${n}`).toBeDefined();
      expect(a.description!.length >= 120 && a.description!.length <= 160, `${a.slug} ${a.description!.length}`).toBe(true);
      expect(JSON.stringify(a), a.slug).not.toMatch(/[\u2013\u2014\u2026]/);
    }
    for (const a of COURSE_ARTICLES) for (const s of a.sources ?? []) expect(s.url).toMatch(/^https:\/\/(en\.wikipedia\.org\/wiki\/|www\.koreaherald\.com\/|kdict\.korean\.go\.kr\/standard\/)/);
  });

  it('links quizzes of groups that have a page, and writes the BTS member as Wikipedia and the BTS hub do', () => {
    for (const a of COURSE_ARTICLES) for (const g of a.groupQuizzes ?? []) expect(NAME_ALL_GROUPS as readonly string[]).toContain(g);
    expect(JSON.stringify(COURSE_ARTICLES)).not.toMatch(/Jungkook/);
    // Owner, 29/12: stage names only, never the birth name of a real idol; the example of a full name is made up.
    expect(JSON.stringify(COURSE_ARTICLES)).not.toMatch(/김지수|김제니|전정국|Jeon Je|Gim Jisu|Kim Ji-?soo/);
  });

  // The Korean of the articles is the reread one: a new word goes to docs/chantier/hangul/CORENNE-A-RELIRE.md first.
  it('holds no Korean the owner has not read', () => {
    const reread = 'ㄱ ㄲ ㄴ ㄷ ㄹ ㅁ ㅂ ㅅ ㅆ ㅇ ㅈ ㅊ ㅋ ㅌ ㅍ ㅓ ㅔ ㅜ ㅡ ㅣ 가세요 감사합니다 고마워 구 국 김 김지수 꽃 꿈 나 내일 너 네 넷 노래 누나 눈 뉴진스 니 다섯 다시 대상 동생 둘 떼창 르세라핌 마음 미안해 바람 박 받침 밤 방탄소년단 베이비몬스터 별 보고 블랙핑크 비 빛 사 사랑 사랑해 살 삼 세븐틴 세상 셋 손 수 슬 시간 십 싶었어 아니 아니요 아이브 아홉 안녕 안녕하세요 안녕히 앙코르 언니 에스파 엔하이픈 씨 한국말 김영수 영수 여덟 여섯 연습생 열 오 오늘 오빠 요 우리 육 응 응원봉 이 이름 이십삼 일 일곱 있 있지 정 정국 제 제니 죄송합니다 지 지금 지수 직캠 진 최고 최애 춤 칠 컴백 파이팅 팔 팬미팅 포토카드 하나 하늘 함께 형 홉'.split(' ');
    for (const a of COURSE_ARTICLES) {
      for (const word of JSON.stringify(a).match(/[\u3131-\u318e\uac00-\ud7a3]+/g) ?? []) {
        if (!AWAITING_OWNER.includes(word)) expect(reread, a.slug).toContain(word);
      }
    }
  });

  it('gives no page to an article whose Korean awaits the owner, however complete it is', () => {
    const names = COURSE_ARTICLES.find((a) => a.slug === 'how-korean-names-work')!;
    // The owner said yes on 30/12: nothing waits now, and the bar still refuses a word that would.
    expect(AWAITING_OWNER).toEqual([]);
    expect(awaitsOwner(names, ['영수'])).toBe(true);
    expect(isPublishable(names, ['영수'])).toBe(false);
    expect(isPublishable(names)).toBe(true);
    for (const a of publishedArticles()) expect(awaitsOwner(a), a.slug).toBe(false);
  });

  it('cites the dictionary next to each word of the vocabulary articles', () => {
    for (const slug of ['korean-words-in-kpop', 'korean-for-kpop-concerts', 'hello-and-thank-you-in-korean']) {
      const a = COURSE_ARTICLES.find((x) => x.slug === slug)!;
      const table = a.body.find((b) => 'table' in b)!;
      if (!('table' in table)) throw new Error(slug);
      expect(table.dict, slug).toHaveLength(table.table.length - 1);
      for (const row of table.dict!) expect(row.length, slug).toBeGreaterThanOrEqual(1);
      const html = renderToStaticMarkup(h(ArticleView, { article: a, next: [] }));
      for (const [, wordNo] of table.dict!.flat()) expect(html).toContain(`wordNo=${wordNo}&amp;searchKeywordTo=3`);
    }
  });
});

describe('an article page', () => {
  const html = renderToStaticMarkup(h(ArticleView, { article: COURSE_ARTICLES[0]!, next: [COURSE_ARTICLES[1]!] }));

  it('has one H1, its sources, its lesson and one "Learn Hangul" link outside the breadcrumb', () => {
    expect(html.match(/<h1/g)).toHaveLength(1);
    for (const { url } of COURSE_ARTICLES[0]!.sources!) expect(html.split(`href="${url}"`).length, url).toBeGreaterThan(2);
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
