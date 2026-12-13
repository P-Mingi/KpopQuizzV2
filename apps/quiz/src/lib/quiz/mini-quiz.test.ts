import { describe, expect, it } from 'vitest';
import { HUB_TOP_MIN_QUESTIONS, MINI_QUIZ_UNDER, hubTopSlug, isMiniQuiz, miniRank } from './mini-quiz';

describe('KQ-FIX-1 P4, mini quizzes', () => {
  it('a mini quiz has 1 to 4 questions; unknown is never mini', () => {
    expect(MINI_QUIZ_UNDER).toBe(5);
    expect([1, 3, 4].map(isMiniQuiz)).toEqual([true, true, true]);
    expect([5, 10, 0, null, undefined, Number.NaN].map(isMiniQuiz)).toEqual([false, false, false, false, false, false]);
    expect(miniRank(3)).toBe(1);
    expect(miniRank(10)).toBe(0);
    expect(miniRank(null)).toBe(0);
  });

  it('the hub top quiz is the most played with 7 or more questions', () => {
    expect(HUB_TOP_MIN_QUESTIONS).toBe(7);
    const list = [
      { slug: 'three-questions', question_count: 3 },
      { slug: 'six-questions', question_count: 6 },
      { slug: 'ten-questions', question_count: 10 },
      { slug: 'twenty-questions', question_count: 20 },
    ];
    expect(hubTopSlug(list)).toBe('ten-questions');
  });

  it('falls back to the most played quiz, then to null', () => {
    expect(hubTopSlug([{ slug: 'a', question_count: 3 }, { slug: 'b', question_count: 6 }])).toBe('a');
    expect(hubTopSlug([{ slug: 'a' }, { slug: 'b', question_count: null }])).toBe('a');
    expect(hubTopSlug([])).toBeNull();
  });
});
