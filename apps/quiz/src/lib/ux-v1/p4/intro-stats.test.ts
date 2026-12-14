// UX-1 Q7 (prototype A): the intro's plays and average in one line, the Hall of fame's fastest time without impossible runs.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { averageText } from '@/lib/quiz/quiz-average';

import { fastestLabel, introStatLine } from './format';

describe('fastestLabel', () => {
  it('hides a time under 1 s per question (P6 floor): 2.9 s for 3 questions, 0 s', () => {
    expect(fastestLabel(2.9, 3)).toBeNull();
    expect(fastestLabel(0, 3)).toBeNull();
    expect(fastestLabel(0.4, 0)).toBeNull();
    expect(fastestLabel(null, 3)).toBeNull();
  });
  it('under 10 s: "4.2 s" (and "3 s" for a round number); from 10 s: "0:17", "1:05"', () => {
    expect(fastestLabel(4.2, 3)).toBe('4.2 s');
    expect(fastestLabel(3, 3)).toBe('3 s');
    expect(fastestLabel(9.96, 3)).toBe('0:10');
    expect(fastestLabel(17, 7)).toBe('0:17');
    expect(fastestLabel(65.4, 10)).toBe('1:05');
  });
});

describe('introStatLine', () => {
  const avg = averageText({ pct: 81, completions: 5217 });
  it('plays and completed plays the same: the number once, in the rulebook wording (4.3)', () => {
    expect(introStatLine(5217, avg, 5217)).toBe('81% average of 5,217 completed plays');
  });
  it('different numbers: both, one line', () => {
    expect(introStatLine(5300, avg, 5217)).toBe('5,300 plays · 81% average of 5,217 completed plays');
  });
  it('no average (under 30 completed plays or not scored per question): the plays alone', () => {
    expect(introStatLine(12, null, null)).toBe('12 plays');
    expect(introStatLine(1, null, null)).toBe('1 play');
  });
  it('the quiz page reads them: the meta row no longer holds the plays', () => {
    const page = readFileSync(fileURLToPath(new URL('../../../components/quiz/ux-v1/quiz-page.tsx', import.meta.url)), 'utf8');
    expect(page).toContain('<p className="p4-statl">{introStatLine(q.playCount, ');
    expect(page).toContain('const fastest = p.perQuestionScore ? fastestLabel(p.extra.fastestTimeSeconds, q.questionCount) : null;');
    expect(page).not.toContain('plays</span>');
  });
});
