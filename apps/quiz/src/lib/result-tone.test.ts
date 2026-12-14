// UX-1 Q10 (prototype A, owner thresholds 14/12): the end tone by tier. Good start (0-39 %, 화이팅!), Not bad! (40-69 %),
// So close! (70-99 %), Perfect! (100 %); normal case; the sad mascot only under 40 %.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { getResultLabel } from './korean-moments';
import { stampWords } from './ux-v1/p4/format';

const stamp = (score: number, max: number): string => {
  const s = stampWords(getResultLabel(score, max));
  return `${s.kr} ${s.en}`;
};

describe('getResultLabel, four tiers', () => {
  it('the prototype\'s four cards: 1/3, 2/4, 6/7, 3/3', () => {
    expect(stamp(1, 3)).toBe('화이팅! Good start');
    expect(stamp(2, 4)).toBe('괜찮아~ Not bad!');
    expect(stamp(6, 7)).toBe('아깝다! So close!');
    expect(stamp(3, 3)).toBe('올킬! Perfect!');
  });
  it('the edges: 39 % / 40 %, 69 % / 70 %, 99 % / 100 %', () => {
    expect(getResultLabel(39, 100).en).toBe('Good start');
    expect(getResultLabel(40, 100).en).toBe('Not bad!');
    expect(getResultLabel(69, 100).en).toBe('Not bad!');
    expect(getResultLabel(70, 100).en).toBe('So close!');
    expect(getResultLabel(99, 100).en).toBe('So close!');
    expect(getResultLabel(100, 100).en).toBe('Perfect!');
    expect(getResultLabel(0, 7).en).toBe('Good start');
  });
  it('no capitals that shout, no fan jargon in the words, no Keep trying', () => {
    for (let s = 0; s <= 10; s++) {
      const l = getResultLabel(s, 10);
      expect(l.en).not.toMatch(/^[A-Z !]+$/);
      expect(`${l.en} ${l.sub}`).not.toMatch(/All-kill|Keep trying|Try again/);
    }
  });
});

describe('the results screen', () => {
  const read = (rel: string) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');
  it('the sad mascot only under 40 %, on the stamp\'s own ratio; real mascot files', () => {
    const res = read('../components/quiz/ux-v1/results.tsx');
    expect(res).toContain('const lowTier = max > 0 && result.score / max < 0.4;');
    expect(res).toContain('src={lowTier ? `${BASE_PATH}/mascot/mascot-sad.png` : `${BASE_PATH}/mascot/mascot-celebrate.png`}');
    expect(res).not.toContain('pct >= 50 ?');
  });
  it('the stamp is in normal case', () => {
    const css = read('../styles/ux-v1/p4.css');
    const rule = css.slice(css.indexOf('.p4-stamp {'), css.indexOf('}', css.indexOf('.p4-stamp {')));
    expect(rule).not.toContain('text-transform: uppercase');
    expect(rule).toContain('letter-spacing: .02em');
  });
});
