// UX-1 Q18 (prototype D, A5): with "reduce motion" on, an answer neither shakes nor bounces and the timer ring does not
// sweep; without it the motion stays.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const css = readFileSync(fileURLToPath(new URL('../../../styles/ux-v1/p4.css', import.meta.url)), 'utf8');

describe('quiz answers under prefers-reduced-motion', () => {
  const at = css.indexOf('@media (prefers-reduced-motion: reduce) {');
  const block = css.slice(at, css.indexOf('\n}', at));

  it('the block keeps its two old lines and gains the two of the prototype', () => {
    expect(at).toBeGreaterThan(-1);
    expect(block).toContain('.p4-confetti { display: none; }');
    expect(block).toContain('.p4-msc.is-bob, .p4-tring.is-danger { animation: none; }');
    expect(block).toContain('.p4-ans, .p4-ians { animation: none !important; }');
    expect(block).toContain('.p4-tring .p4-fg { transition: none; }');
  });

  it('outside the block the shake and the bounce are still there', () => {
    expect(css).toContain('.p4-ans.is-no { border-color: var(--ux-no); background: var(--ux-no-soft); animation: p4-shake .42s');
    expect(css).toContain('.p4-ans.is-ok { border-color: var(--ux-ok); background: var(--ux-ok-soft); animation: p4-okp .5s');
  });
});
