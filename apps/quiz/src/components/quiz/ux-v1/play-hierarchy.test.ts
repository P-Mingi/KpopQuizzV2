// UX-1 T10 (prototype A, V1): the question is the first thing read. The ring goes from 76 px above the question to
// 40 px at the end of the progress line (4 px segments); the question is 26/32 px 700 at every width; the photos stay
// 2 x 2 (gap 12, radius 16) and lose their captions when the captions do not tell them apart.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const read = (rel: string): string => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');
const game = read('./game.tsx');
const css = read('../../../styles/ux-v1/p4.css');

describe('the game bar', () => {
  it('quit | progress | "N correct" | the 40 px ring | sound, in that order, in a 56 px bar', () => {
    const bar = game.slice(game.indexOf('<div className="ux-stage p4-gbar-in">'), game.indexOf('<div className="ux-stage p4-play-in">'));
    const at = (s: string): number => bar.indexOf(s);
    expect(at('aria-label="Quit quiz"')).toBeGreaterThan(-1);
    expect(at('className="p4-segs"')).toBeGreaterThan(at('aria-label="Quit quiz"'));
    expect(at('<small>correct</small>')).toBeGreaterThan(at('className="p4-segs"'));
    expect(at('data-testid="p4-ring"')).toBeGreaterThan(at('<small>correct</small>'));
    expect(at('onClick={toggleSound}')).toBeGreaterThan(at('data-testid="p4-ring"'));
    expect(game.slice(game.indexOf('<div className="ux-stage p4-play-in">'))).not.toContain('data-testid="p4-ring"');
    expect(css).toContain('.p4-gbar-in { height: 56px; display: flex; align-items: center; gap: 8px; }');
    expect(css).toContain('.p4-gbar-in > .ux-ib:last-child { width: 32px; }');
    expect(css).toContain('.p4-segs span { flex: 1; height: 4px; border-radius: 999px;');
    expect(css).toContain('.p4-segs span.is-cur { background: var(--ux-pink-fill); }');
  });
  it('the ring: 40 px, a 3 px stroke, the number 14/700; the danger pulse stays; captions hang under it', () => {
    expect(css).toContain('.p4-tring { width: 40px; height: 40px; position: relative; margin: 0; border-radius: 50%; }');
    expect(css).toContain('.p4-tring .p4-fg { fill: none; stroke: var(--ux-pink); stroke-width: 5.4;');
    expect(css).toMatch(/\.p4-tring \.p4-n \{[^}]*font-size: 14px; line-height: 1; font-weight: 700;/);
    expect(css).toContain('.p4-tring.is-danger { animation: p4-ringp 1s ease-out infinite; }');
    expect(css).toMatch(/\.p4-ringcap \{ position: absolute; top: calc\(100% \+ 10px\);/);
  });
});

describe('the question and the photos', () => {
  it('26/32 px 700 everywhere, the phone override gone; 14 px from the bar to "Question 1 of 3"', () => {
    expect(css).toContain('.p4-qq { font-size: 26px; line-height: 32px; font-weight: 700; letter-spacing: -0.02em; text-align: center; max-width: 26ch; margin: 4px auto 20px; }');
    expect(css).not.toContain('.p4-qq { font-size: 22px;');
    expect(css).toContain('.p4-qn { text-align: center; font-size: 14px; font-weight: 500; line-height: 1.5; color: var(--ux-muted); margin-bottom: 8px; }');
    expect(css).toContain('.p4-play-in { padding-top: 14px; padding-bottom: 96px; }');
    expect(css).toContain('.p4-igrid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }');
  });
  it('captions that do not tell the photos apart: the letter alone in a pill; Correct / Your pick take the pill', () => {
    expect(game).toContain('const plainTiles = isIntruder && !labelsTellApart(');
    expect(game).toContain('{labelOf(i) ?? <span className="p4-k" aria-hidden="true">');
    expect(game).toContain('<span className="ux-sr">{o.label}</span>');
    expect(css).toContain('.p4-ians .p4-pk { position: absolute; left: 8px; bottom: 8px; z-index: 1; display: inline-flex; align-items: center; justify-content: center; gap: 4px; height: 24px; min-width: 24px; padding: 0 7px; border-radius: 999px; background: rgba(255, 255, 255, .9); color: var(--ux-ink); font-size: 12px; font-weight: 700;');
    expect(css).toContain('.p4-ians.is-ok .p4-pk { background: var(--ux-ok); color: #fff; }');
    expect(css).toContain('.p4-ians.is-no .p4-pk { background: var(--ux-no); color: #fff; }');
    expect(css).toContain('html[data-kq-nokeys] .p4-ians .p4-pk .p4-k .p4-t { display: inline; }');
  });
});
