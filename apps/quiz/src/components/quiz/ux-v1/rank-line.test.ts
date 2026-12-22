// UX-1 Q2 (prototype A): one base for the rank line and the card's "You beat N%"; three lines (signed in, guest, first play).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const read = (rel: string): string => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');

describe('the end screen rank line', () => {
  const results = read('./results.tsx');
  const run = read('./quiz-run.tsx');

  it('the card percentage comes from the rank line, not from the plays of POST /play', () => {
    expect(results).toContain('const beat = beatLine({ score: result.score, max, percentile: percentileShown(rankBeatPct(line), quiz), firstPlay: extras.firstPlay === true });');
    expect(results).not.toContain('percentile: result.percentile');
    // the share card reads the same value
    expect(run).toContain('percentile: percentileShown(rankBeatPct(rank), quiz)');
  });

  it('first play: "#1 of 1 player · you set the score to beat"', () => {
    expect(results).toContain('{extras.firstPlay === true && line.rank === 1 && line.total === 1 ? (');
    expect(results).toContain('<><b>#1</b> of 1 player · you set the score to beat</>');
  });

  it('signed in: "#16 of 42 players · your best 5/7"; a guest: "You\'d be #4 of 4. Sign in to take the spot"', () => {
    expect(results).toContain("{line.total === 1 ? 'player' : 'players'}");
    expect(results).toContain(' · your best <b>{standing.bestScore}/');
    expect(results).toContain("<>You&apos;d be <b>#{line.rank.toLocaleString('en-US')}</b> of {line.total.toLocaleString('en-US')}.{' '}<button type=\"button\" className=\"ux-lnk\" onClick={openSave}>Sign in to take the spot</button></>");
  });
});
