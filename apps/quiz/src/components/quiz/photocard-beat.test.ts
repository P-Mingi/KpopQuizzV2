// KQ1-04: the legacy player (/embed/q/[slug]) shows the same results line as ux-v1.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { percentileFloor } from '@/lib/quiz/beat-line';
import { PhotocardBeat } from './photocard-beat';

const html = (p: { score: number; max: number; percentile: number | null; firstPlay: boolean }): string => renderToStaticMarkup(h(PhotocardBeat, p));

describe('PhotocardBeat', () => {
  it('a perfect score says so, whatever the percentile', () => {
    expect(html({ score: 10, max: 10, percentile: 99, firstPlay: false })).toBe('<div class="photocard-beat"><strong>Perfect score</strong></div>');
    expect(html({ score: 30, max: 30, percentile: null, firstPlay: true })).toContain('Perfect score');
  });
  it('the first play of a quiz says so', () => {
    expect(html({ score: 4, max: 10, percentile: null, firstPlay: true })).toBe('<div class="photocard-beat">First play of this quiz</div>');
  });
  it('a percentile shows only when given (the floor of 30 plays decides that), never a 0% on a young quiz', () => {
    expect(html({ score: 7, max: 10, percentile: 88, firstPlay: false })).toBe('<div class="photocard-beat">You beat <strong>88%</strong> of players</div>');
    expect(html({ score: 7, max: 10, percentile: null, firstPlay: false })).toBe('');
  });
  it('the player feeds it through the same 30-play floor', () => {
    expect(percentileFloor(0, 5)).toBeNull();
    expect(percentileFloor(0, 29)).toBeNull();
    expect(percentileFloor(0, 30)).toBe(0);
    expect(percentileFloor(null, 500)).toBeNull();
    const src = readFileSync(fileURLToPath(new URL('./quiz-player.tsx', import.meta.url)), 'utf8');
    expect(src).toContain('percentileFloor(data.percentile, data.plays)');
    expect(src).toContain('isFirstPlay(data.plays)');
    expect(src).toContain('<PhotocardBeat');
    expect(src).not.toContain('You beat <strong>');
  });
});
