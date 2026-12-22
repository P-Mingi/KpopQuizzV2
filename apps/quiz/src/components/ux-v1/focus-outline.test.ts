// UX-1 A6 (prototype D, WCAG 2.4.7): search and filter fields show a 2 px pink outline, 2 px out, while they have the focus.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const read = (p: string): string => readFileSync(fileURLToPath(new URL(p, import.meta.url)), 'utf8');
const a0 = read('../../styles/ux-v1/a0.css');

describe('focus outline on search and filters', () => {
  it('one grouped rule for the five kit fields, the overlay row inside its card', () => {
    expect(a0).toContain('.ux-sov-in:focus-within, .p3-filter:focus-within, .p5-gbox:focus-within, .p5-auto:focus-within, .p6-gsearch:focus-within { outline: 2px solid var(--ux-pink-fill); outline-offset: 2px; }');
    expect(a0).toContain('.ux-sov-in:focus-within { outline-offset: -3px; border-bottom-color: transparent; }');
    expect(a0).not.toContain('.ux-sov-in:has(input:focus-visible)');
  });

  it('the 3 px halos give way to the outline, the borders turn #D13A6E', () => {
    expect(read('../../styles/ux-v1/p3.css')).toContain('.p3-filter:focus-within { border-color: var(--ux-pink-fill); }');
    const p5 = read('../../styles/ux-v1/p5.css');
    expect(p5).toContain('.p5-gbox:focus-within { border-color: var(--ux-pink-fill); }');
    expect(p5).toContain('.p5-auto:focus-within { border-color: var(--ux-pink-fill); }');
    expect(read('../../styles/ux-v1/p6.css')).toContain('.p6-gsearch:focus-within { border-color: var(--ux-pink-fill); }');
  });

  it('/search has the same outline, flag on or off', () => {
    expect(read('../../styles/globals.css')).toContain('.kq-search-form:focus-within { outline: 2px solid var(--ux-pink-fill, #D13A6E); outline-offset: 2px; }');
  });
});
