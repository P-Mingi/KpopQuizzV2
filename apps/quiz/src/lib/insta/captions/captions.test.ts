import { describe, expect, it } from 'vitest';

import { articleCaption, birthdayCaption, CaptionRefused, debateCaption, dleCaption, formatDayMonth, lintCaption, quizCaption } from './captions';

const FORBIDDEN = /[\u2014\u2013\u2026]|\.\.\.|\p{Extended_Pictographic}|@/u;

describe('captions', () => {
  it('formats day and month only', () => {
    expect(formatDayMonth(12, 7)).toBe('7 December');
    expect(() => formatDayMonth(13, 1)).toThrow(RangeError);
  });
  it('quiz caption: numbers come from the arguments, the player line disappears without a value', () => {
    const base = { title: 'ILLIT quiz', group: 'ILLIT', path: 'kpopquiz.org/illit-quiz' };
    const full = quizCaption({ ...base, questionCount: '8', plays: '1,200+', playerPct: { printed: '63%', questionNo: '3' } });
    expect(full.text).toContain('8 questions');
    expect(full.text).toContain('63% of players got question 3 right.');
    const none = quizCaption({ ...base, questionCount: null, plays: null, playerPct: null });
    expect(none.text).not.toMatch(/of players|plays so far|questions on/);
    expect(none.text.replace('kpopquiz.org/illit-quiz', '')).not.toMatch(/\d/);
    for (const c of [full, none]) {
      expect(c.hashtags.length).toBeLessThanOrEqual(5);
      expect(c.text).not.toMatch(FORBIDDEN);
    }
  });
  it('kpopdle caption without number', () => {
    const c = dleCaption({ gameNo: null, tries: null, url: 'bunnyverse.org/kpopdle' });
    expect(c.text).toContain('Who is today\'s idol?');
    expect(c.text.replace('bunnyverse.org/kpopdle', '')).not.toMatch(/\d/);
    expect(c.text).not.toMatch(/born|birth/i);
  });
  it('article, birthday and debate captions pass the lint', () => {
    expect(articleCaption({ headline: 'MIRA wins her first trophy', summary: 'Our own words.', source: 'Seoul Beat, 6 Dec 2026', creditLine: 'Photo: A (CC BY 4.0) via Wikimedia Commons', quizPlays: null, path: 'kpopquiz.org/mira-quiz' }).text).toContain('Photo: A');
    const b = birthdayCaption({ name: 'MIRA', group: 'LUMINA', dayMonth: formatDayMonth(12, 7), creditLine: null, path: 'kpopquiz.org/lumina' });
    expect(b.text).toContain('7 December');
    expect(b.text).not.toMatch(/\b(19|20)\d\d\b/);
    expect(debateCaption({ optionA: 'Debut\nera', optionB: 'Latest\nera', path: 'kpopquiz.org/debates' }).text).toContain('Debut era or Latest era?');
  });
  it('lint refuses the forbidden things', () => {
    const code = (t: string): string | undefined => {
      try { lintCaption(t, []); } catch (e) { return (e as CaptionRefused).code; }
      return undefined;
    };
    expect(code('a \u2014 b')).toBe('caption_forbidden_text');
    expect(code('a \u2013 b')).toBe('caption_forbidden_text');
    expect(code('wait...')).toBe('caption_forbidden_text');
    expect(code('hi \u{1F600}')).toBe('caption_forbidden_text');
    expect(code('#a #b #c #d #e #f')).toBe('caption_hashtags');
    expect(code('thanks @someone')).toBe('caption_mention');
    expect(code('x'.repeat(2201))).toBe('caption_too_long');
    expect(code('63% of players')).toBe('caption_number');
  });
});
