// UX-1 Q6 (prototype A): feedback from the first touch on text answers and photo tiles (pressed, pop, shake, "+1", bump),
// and none of the motion under prefers-reduced-motion.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const read = (rel: string): string => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');
const css = read('../../../styles/ux-v1/p4.css');
const game = read('./game.tsx');

describe('answer feedback', () => {
  it('pressed: .97 in 60 ms with a pink edge, from the first contact; no grey tap flash, no double-tap zoom', () => {
    expect(css).toContain('.p4-ans:active:not(:disabled) { transform: scale(.97); border-color: var(--ux-pink); box-shadow: inset 0 0 0 1px var(--ux-pink); transition-duration: 60ms; }');
    expect(css).toContain('.p4-ians:active:not(:disabled) { transform: scale(.97); transition-duration: 60ms; }');
    expect(css).toContain('.p4-ians:active:not(:disabled)::after { box-shadow: inset 0 0 0 3px var(--ux-pink); }');
    expect(css.match(/touch-action: manipulation; -webkit-tap-highlight-color: transparent;/g)).toHaveLength(2);
    expect(css).toContain('@media (hover: hover) { .p4-ans:hover:not(:disabled)');
  });

  it('right pick: 1.06 in 280 ms with a green halo of 400 ms; wrong pick: 6 px in 300 ms; tiles too', () => {
    expect(css).toContain('@keyframes p4-okpop { 0% { transform: scale(1); } 45% { transform: scale(1.06); } 100% { transform: scale(1); } }');
    expect(css).toContain('@keyframes p4-halo { 0% { box-shadow: 0 0 0 0 rgba(37, 117, 71, .4); } 35% { box-shadow: 0 0 0 6px rgba(37, 117, 71, .25); } 100% { box-shadow: 0 0 0 6px rgba(37, 117, 71, 0); } }');
    expect(css).toContain('@keyframes p4-shake6 { 0%, 100% { transform: translateX(0); } 20% { transform: translateX(-6px); } 40% { transform: translateX(6px); } 60% { transform: translateX(-4px); } 80% { transform: translateX(4px); } }');
    expect(css).toContain('.p4-ians.is-ok.is-pick { animation: p4-okpop .28s cubic-bezier(.34, 1.56, .64, 1), p4-halo .4s ease-out; }');
    expect(css).toContain('.p4-ians.is-no { animation: p4-shake6 .3s var(--ux-ease); }');
    expect(css).toContain('.p4-ians.is-rest { opacity: .4; filter: grayscale(.6); animation: none; }');
    // only the player's own right answer pops
    expect(game).toContain("if (i === correctIdx) return i === selected ? ' is-ok is-pick' : ' is-ok';");
  });

  it('"+1" rises 24 px in 600 ms from the counter, which swells to 1.15 in 180 ms', () => {
    expect(game).toContain('{answered && state.isCorrect ? <span className="p4-plus1" aria-hidden="true">+1</span> : null}');
    expect(game).toContain("<span className={`p4-gn${answered && state.isCorrect ? ' is-bump' : ''}`}>{state.score}</span>");
    expect(css).toContain('@keyframes p4-rise { 0% { opacity: 0; transform: translateY(0); } 15% { opacity: 1; } 100% { opacity: 0; transform: translateY(-24px); } }');
    expect(css).toContain('@keyframes p4-bump { 50% { transform: scale(1.15); } }');
  });

  it('reduced motion: no scale, no swell, the "+1" shows without moving', () => {
    const at = css.indexOf('@media (prefers-reduced-motion: reduce) {');
    const block = css.slice(at, css.indexOf('\n}', at));
    expect(block).toContain('.p4-ans, .p4-ians { transition: none !important; }');
    expect(block).toContain('.p4-ans:active:not(:disabled), .p4-ians:active:not(:disabled) { transform: none; }');
    expect(block).toContain('.p4-gscore .p4-gn.is-bump { animation: none; }');
    expect(block).toContain('.p4-plus1 { animation: none; opacity: 1; transform: none; }');
  });
});
