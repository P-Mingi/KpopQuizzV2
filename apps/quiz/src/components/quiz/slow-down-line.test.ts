// KQ1-05: a refused play (429) tells the player in one line that the score was not saved, in both players.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { SLOW_DOWN_LINE, isSlowDown } from '@/lib/quiz/play-feedback';
import { SlowDownLine } from './slow-down-line';

const read = (rel: string): string => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');

describe('the 429 line', () => {
  it('is the agreed sentence: plain text, no dash, no emoji', () => {
    expect(SLOW_DOWN_LINE).toBe('Slow down a little, your score was not saved');
    expect(SLOW_DOWN_LINE).toMatch(/^[A-Za-z, ]+$/);
  });

  it('only a 429 is a refused play', () => {
    expect(isSlowDown(429)).toBe(true);
    for (const s of [200, 400, 403, 404, 500, 503]) expect(isSlowDown(s), String(s)).toBe(false);
  });

  it('renders as one status line', () => {
    const html = renderToStaticMarkup(h(SlowDownLine));
    expect(html).toContain(SLOW_DOWN_LINE);
    expect(html).toContain('role="status"');
  });

  it('ux-v1: the run marks a 429 and the results show the line instead of the saved line', () => {
    const run = read('./ux-v1/quiz-run.tsx');
    expect(run).toMatch(/else if \(isSlowDown\(res\.status\)\) \{\s*refused = true;/);
    expect(run).toContain('refused?: boolean;');
    expect(read('./ux-v1/results.tsx')).toContain('{extras.refused ? <SlowDownLine /> :');
  });

  it('legacy player: a 429 toasts the line, nothing else changes for a network error', () => {
    const src = read('./quiz-player.tsx');
    expect(src).toMatch(/else if \(isSlowDown\(res\.status\)\) \{\s*showToast\(SLOW_DOWN_LINE, 'info'\);/);
    expect(src).toContain("Couldn't save your score. Your result is still valid!");
  });
});
