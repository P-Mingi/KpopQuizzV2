import { describe, expect, it } from 'vitest';

import { DAILY_HUB_DESCRIPTION, DAILY_HUB_H1, DAILY_HUB_NAME, DAILY_HUB_TITLE, countWord, dailyHubAnswer, dailyHubOn, todayQuizStatus } from './daily-hub';

const words = (s: string): number => s.split(/\s+/).filter(Boolean).length;

describe('daily hub copy (kpopquiz-seo)', () => {
  it('title fits 60 with the suffix, description 120 to 160, no dash', () => {
    expect(DAILY_HUB_TITLE.length + ' | KpopQuiz'.length).toBeLessThanOrEqual(60);
    expect(DAILY_HUB_DESCRIPTION.length).toBeGreaterThanOrEqual(120);
    expect(DAILY_HUB_DESCRIPTION.length).toBeLessThanOrEqual(160);
    expect(DAILY_HUB_TITLE + DAILY_HUB_DESCRIPTION).not.toMatch(/[\u2013\u2014]/);
  });
  it('the answer block is 40 to 60 words, with the dated number only when it is real', () => {
    // UX-1 T7: the prototype's sentence, "On December 14, 2026, it has 10 questions." (it was "... the daily K-pop quiz has 10 questions.").
    const a = dailyHubAnswer({ date: '2026-11-09', questions: 10 });
    expect(words(a)).toBeGreaterThanOrEqual(40);
    expect(words(a)).toBeLessThanOrEqual(60);
    expect(a).toContain('On November 9, 2026, it has 10 questions.');
    const b = dailyHubAnswer({ date: '2026-11-09', questions: null });
    expect(b).not.toMatch(/\d/);
    expect(words(b)).toBeGreaterThanOrEqual(35);
  });
  it('the flag is off by default', () => {
    expect(dailyHubOn({})).toBe(false);
    expect(dailyHubOn({ DAILY_HUB: '1' })).toBe(true);
  });
});

describe('UX-1 T7: the page "Today" (prototype C)', () => {
  it('title and H1 "Daily K-pop quiz and blind test", 42 characters with the suffix; "Today" is the crumb and the eyebrow, never the H1', () => {
    expect(DAILY_HUB_TITLE).toBe('Daily K-pop quiz and blind test');
    expect(DAILY_HUB_H1).toBe(DAILY_HUB_TITLE);
    expect(`${DAILY_HUB_TITLE} | KpopQuiz`).toHaveLength(42);
    expect(DAILY_HUB_NAME).toBe('Today');
  });
  it('one primary phrase in the title, the H1 and the description; no "Kpopdle" in them (TARGETS.md, SEO-LAUNCH-1)', () => {
    for (const s of [DAILY_HUB_TITLE, DAILY_HUB_H1, DAILY_HUB_DESCRIPTION]) expect(s.toLowerCase()).toContain('daily k-pop quiz');
    expect(DAILY_HUB_TITLE + DAILY_HUB_H1 + DAILY_HUB_DESCRIPTION).not.toMatch(/kpopdle/i);
    expect(DAILY_HUB_TITLE + DAILY_HUB_DESCRIPTION).not.toMatch(/blindtest/i);
  });
  it('the 56 words of the prototype with the three games', () => {
    const a = dailyHubAnswer({ date: '2026-12-14', questions: 10, songs: 10, kpopdle: true });
    expect(a).toBe('The daily K-pop quiz is one quiz that every fan plays on the same day. On December 14, 2026, it has 10 questions. Today also brings the daily blind test, ten song clips to name, and Kpopdle, a guess-the-idol game on Bunnyverse. All three change at midnight UTC. Keep your streak by playing one a day.');
    expect(words(a)).toBe(56);
  });
  it('names only the games the page lists, and stays 40 to 60 words with the dated number', () => {
    const bt = dailyHubAnswer({ date: '2026-12-14', questions: 10, songs: 10, kpopdle: false });
    expect(bt).toContain('Today also brings the daily blind test, ten song clips to name. Both change at midnight UTC.');
    expect(bt).not.toMatch(/Kpopdle/);
    const dle = dailyHubAnswer({ date: '2026-12-14', questions: 10, songs: null, kpopdle: true });
    expect(dle).toContain('Today also brings Kpopdle, a guess-the-idol game on Bunnyverse. Both change at midnight UTC.');
    expect(dle).not.toMatch(/blind test/);
    const alone = dailyHubAnswer({ date: '2026-12-14', questions: 10, songs: null });
    expect(alone).toContain('It changes at midnight UTC.');
    for (const s of [bt, dle]) {
      expect(words(s)).toBeGreaterThanOrEqual(40);
      expect(words(s)).toBeLessThanOrEqual(60);
    }
    expect(bt + dle + alone).not.toMatch(/[\u2013\u2014\u2026\u2018\u2019\u201C\u201D]/);
  });
  it('counts in words from the games modules, digits past twelve', () => {
    expect(countWord(10)).toBe('ten');
    expect(countWord(8)).toBe('eight');
    expect(countWord(20)).toBe('20');
  });
  it('the quiz row status: the real mean time, else the questions, else nothing', () => {
    expect(todayQuizStatus('about 1 min', 10)).toBe('1 min');
    expect(todayQuizStatus('about 12 min', 30)).toBe('12 min');
    expect(todayQuizStatus(null, 10)).toBe('10 questions');
    expect(todayQuizStatus(null, 1)).toBe('1 question');
    expect(todayQuizStatus(null, 0)).toBeNull();
  });
});
