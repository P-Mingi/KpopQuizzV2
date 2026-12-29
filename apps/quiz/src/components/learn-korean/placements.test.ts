import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { COURSE_GROUP_SLUGS, END_QUESTION_KEY, endQuestion, groupInKorean } from '@/lib/learn/korean/placements';
import { lessonFromHash } from '@/lib/learn/korean/part-steps';
import { resumeLine } from '@/lib/learn/korean/resume';
import { RELATED_GROUP_NAMES } from '@/lib/related-groups';

import { listenLessonHash } from './course-app';
import { ResumeRow } from './course-resume';
import { GroupKoreanBlock } from './group-korean';
import { CourseContinueSlot, CourseHomeRow } from './home-rows';
import { EndQuestionCard, takeTodaysTurn } from './quiz-end-question';

const source = readFileSync(new URL('../../lib/learn/korean/lessons.ts', import.meta.url), 'utf8');
const html = (node: React.ReactElement): string => renderToStaticMarkup(node);
const hangul = (s: string): string[] => s.match(/[\u3131-\u318e\uac00-\ud7a3]+/g) ?? [];

describe('the closed list of groups', () => {
  it('names groups that exist, with the words and lessons read from the lessons', () => {
    expect(COURSE_GROUP_SLUGS).toHaveLength(11);
    for (const slug of COURSE_GROUP_SLUGS) {
      const g = groupInKorean(slug)!;
      expect(RELATED_GROUP_NAMES[slug], slug).toBe(g.name);
      for (const word of [g.ko, ...g.members.map((m) => m.ko)]) expect(source, `${slug} ${word}`).toContain(`'${word}'`);
      expect(g.lessons.every((n) => n >= 1 && n <= 20)).toBe(true);
      expect(lessonFromHash(g.href.slice(g.href.indexOf('#'))), slug).not.toBeNull();
    }
    expect(groupInKorean('newjeans')).toBeNull();
  });

  it('gives ILLIT the block of the prototype, and BTS the spelling of the articles', () => {
    expect(groupInKorean('illit')).toEqual({ name: 'ILLIT', ko: '아일릿', roman: 'a-il-lit', members: [{ ko: '원희', name: 'Wonhee' }], lessons: [16, 19], href: '/learn-hangul#lesson-l15' });
    expect(html(h(GroupKoreanBlock, { slug: 'illit' }))).toContain('>ILLIT in Korean</h2>');
    expect(html(h(GroupKoreanBlock, { slug: 'illit' }))).toContain('Lessons 16 and 19.');
    // Not a roster: the partial list is labelled, and a group with no taught member has neither list nor label.
    for (const slug of COURSE_GROUP_SLUGS) {
      const block = html(h(GroupKoreanBlock, { slug }));
      const listed = groupInKorean(slug)!.members.length > 0;
      expect(block.includes('Names you can read in the lessons:</p><ul'), slug).toBe(listed);
      expect(block.includes('<ul'), slug).toBe(listed);
      expect(block).toContain(`>Learn to read ${groupInKorean(slug)!.name} in Hangul</a>`);
    }
    expect(html(h(GroupKoreanBlock, { slug: 'bts' }))).toContain('Jung Kook');
    expect(html(h(GroupKoreanBlock, { slug: 'shinee' }))).toContain('Lesson 6.');
    expect(html(h(GroupKoreanBlock, { slug: 'newjeans' }))).toBe('');
  });
});

describe('the end of quiz question', () => {
  it('asks the BTS question of the prototype', () => {
    expect(endQuestion('bts')).toEqual({ question: 'Which one says BTS?', answer: '방탄소년단', options: ['블랙핑크', '방탄소년단', '세븐틴'], after: 'Bang-tan-so-nyeon-dan. You can learn to read it.' });
  });

  it('gives every group three different options, one of them right, all from the lessons', () => {
    for (const slug of [...Object.keys(RELATED_GROUP_NAMES), 'general-kpop', 'shinee']) {
      const q = endQuestion(slug);
      expect(new Set(q.options).size, slug).toBe(3);
      expect(q.options).toContain(q.answer);
      for (const word of q.options.flatMap(hangul)) expect(source, `${slug} ${word}`).toContain(word);
    }
  });

  it('comes once a day per device, and never with a closed storage', () => {
    const kept = new Map<string, string>();
    const store = (): Pick<Storage, 'getItem' | 'setItem'> => ({ getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, v) });
    expect(takeTodaysTurn('day 1', store)).toBe(true);
    expect(kept.get(END_QUESTION_KEY)).toBe('day 1');
    expect(takeTodaysTurn('day 1', store)).toBe(false);
    expect(takeTodaysTurn('day 2', store)).toBe(true);
    expect(takeTodaysTurn('day 3', () => { throw new Error('closed'); })).toBe(false);
  });

  it('marks the answers once one is picked, and then links lesson 1', () => {
    const q = endQuestion('bts');
    const before = html(h(EndQuestionCard, { q, picked: null, onPick: () => undefined }));
    expect(before).not.toContain('Start lesson 1');
    expect(before).not.toContain('disabled');
    const after = html(h(EndQuestionCard, { q, picked: '세븐틴', onPick: () => undefined }));
    expect(after).toContain('Not this time.');
    expect(after).toContain('data-state="ok"');
    expect(after).toContain('data-state="no"');
    expect(after).toContain('href="/learn-hangul#lesson-l0"');
  });
});

describe('the home lines', () => {
  it('is one link to the course, with no typed duration', () => {
    const row = html(h(CourseHomeRow));
    expect(row).toContain('href="/learn-hangul"');
    expect(row).toContain('Can you read this name?');
    expect(row).not.toMatch(/\bmin\b/);
  });

  it('resumes at the next lesson, and says nothing before the first one', () => {
    expect(resumeLine([])).toBeNull();
    expect(resumeLine(['l0', 'l1', 'l2'])).toEqual({ text: 'Lesson 4 of 20: read "Jisoo"', href: '/learn-hangul#lesson-l3' });
    const letters = Array.from({ length: 20 }, (_, i) => `l${i}`);
    expect(resumeLine(letters)!.text).toBe('Words, lesson 1 of 10');
    expect(html(h(ResumeRow, { line: resumeLine(['l0'])!, heading: true }))).toContain('>Continue playing</h2>');
    expect(html(h(ResumeRow, { line: resumeLine(['l0'])!, heading: false }))).not.toContain('<h2>');
  });

  it('keeps the room of the Continue line from the first paint only when a lesson was finished', () => {
    const script = /<script>(.*?)<\/script>/.exec(html(h(CourseContinueSlot)))![1]!;
    const run = (stored: string | null): boolean => {
      let set = false;
      new Function('localStorage', 'document', script)({ getItem: () => stored }, { documentElement: { setAttribute: () => { set = true; } } });
      return set;
    };
    expect(run(null)).toBe(false);
    expect(run('[]')).toBe(false);
    expect(run('["l0"]')).toBe(true);
  });
});

describe('a lesson link on the course page itself', () => {
  it('opens on load and on a later fragment change, then drops the fragment', () => {
    let onChange = (): void => undefined;
    const location = { hash: '#lesson-l2', pathname: '/learn-hangul' };
    const replaceState = vi.fn(() => { location.hash = ''; });
    const removeEventListener = vi.fn();
    const win = { location, history: { state: null, replaceState }, addEventListener: (_: string, f: () => void) => { onChange = f; }, removeEventListener };
    const open = vi.fn();
    const stop = listenLessonHash(win as unknown as Window, open);
    location.hash = '#lesson-w0';
    onChange();
    location.hash = '#kc-read';
    onChange();
    expect(open.mock.calls).toEqual([['l2'], ['w0']]);
    expect(replaceState).toHaveBeenCalledTimes(2);
    stop();
    expect(removeEventListener).toHaveBeenCalled();
  });
});

describe('the footer and the switch', () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });
  const footer = async (course: string, site = 'kpop'): Promise<string> => {
    vi.resetModules();
    vi.stubEnv('NEXT_PUBLIC_KOREAN_COURSE', course);
    vi.stubEnv('NEXT_PUBLIC_UX_V1', '1');
    vi.stubEnv('NEXT_PUBLIC_SITE_ID', site);
    const { UxFooter } = await import('@/components/layout/ux-v1/ux-footer');
    return html(h(UxFooter, { showFandoms: true, year: 2026 }));
  };

  it('adds one Learn column with its four links, only with the switch on, on kpopquiz.org', async () => {
    const on = await footer('1');
    for (const href of ['/learn-hangul', '/learn-hangul#lesson-w0', '/learn-hangul#lesson-n0', '/learn-hangul#kc-read']) expect(on).toContain(`href="${href}"`);
    expect(on).toContain('>Learn</p>');
    expect(on).toContain('ux-fgrid ux-fgrid-learn');
    for (const off of [await footer(''), await footer('1', 'anime'), await footer('1', 'hub')]) {
      expect(off).not.toContain('learn-hangul');
      expect(off).not.toContain('>Learn</p>');
      expect(off).not.toContain('ux-fgrid-learn');
    }
  });
});

describe('the ad banner of the end screen', () => {
  it('counts for its own quiz only, and tells a question already on screen when it comes', async () => {
    const { setRail, subscribeRail } = await import('@/lib/ads/quiz-side-ad-store');
    // The same module graph as the store above (the footer tests reset it).
    const { bannerFor } = await import('./quiz-end-question');
    const heard = vi.fn();
    const stop = subscribeRail(heard);
    expect(bannerFor('q1')).toBe(false);
    setRail({ quizId: 'q1', arm: 'ad', region: 'other' }, { format: '320x100', preview: false });
    expect(heard).toHaveBeenCalledTimes(1);
    expect(bannerFor('q1')).toBe(true);
    expect(bannerFor('q2')).toBe(false);
    setRail(null, { format: '300x600', preview: false });
    stop();
  });
});
