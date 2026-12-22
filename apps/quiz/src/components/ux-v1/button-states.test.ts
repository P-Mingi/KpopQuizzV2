// UX-1 Q15 (prototype D, V9): a kit button has two states instead of one 55 % fade. Loading (disabled + aria-busy) keeps
// its fill and label behind a 16 px spinner; disabled is #6B655E on #ECE9E4 with no global opacity.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { UxButton } from './button';

const css = readFileSync(fileURLToPath(new URL('../../styles/ux-v1/a0.css', import.meta.url)), 'utf8');
const rule = (sel: string): string => {
  const at = css.indexOf(`${sel} {`);
  expect(at, sel).toBeGreaterThan(-1);
  return css.slice(at, css.indexOf('}', at));
};

describe('kit button states', () => {
  it('no 55 % fade left on a disabled kit button', () => {
    expect(css).not.toMatch(/\.ux-btn:disabled[^{]*\{[^}]*opacity:\s*\.55/);
  });

  it('disabled: #6B655E on #ECE9E4, loading buttons excluded', () => {
    const d = rule('.ux-btn:disabled:not([aria-busy="true"]), .ux-btn[aria-disabled="true"]:not([aria-busy="true"])');
    for (const v of ['background: var(--ux-hair)', 'color: var(--ux-muted)', 'cursor: default']) expect(d).toContain(v);
    expect(d).not.toContain('opacity');
  });

  it('loading: the primary fill stays, a 16 px ring turns in 700 ms, the cursor says progress', () => {
    expect(rule('.ux-btn:disabled[aria-busy="true"]')).toContain('cursor: progress');
    expect(rule('.ux-btn-primary:disabled[aria-busy="true"]')).toContain('background: var(--ux-pink-fill)');
    const spin = rule('.ux-btn:disabled[aria-busy="true"]::before');
    for (const v of ['width: 16px', 'height: 16px', 'border-radius: 50%', 'border: 2px solid color-mix(in srgb, currentColor 35%, transparent)', 'border-top-color: currentColor', 'animation: ux-spin .7s linear infinite']) expect(spin).toContain(v);
    expect(rule('.ux-btn:disabled[aria-busy="true"] > .ux-ico:first-child')).toContain('display: none');
    expect(css).toContain('@keyframes ux-spin { to { transform: rotate(360deg); } }');
  });

  it('the Start button of the quiz intro is disabled and aria-busy while it loads', () => {
    const html = renderToStaticMarkup(h(UxButton, { variant: 'primary', size: 'lg', icon: 'play', disabled: true, 'aria-busy': true }, 'Loading...'));
    expect(html).toMatch(/^<button type="button" class="ux-btn ux-btn-primary ux-btn-lg" disabled="" aria-busy="true"><svg class="ux-ico"/);
    const src = readFileSync(fileURLToPath(new URL('../quiz/ux-v1/intro-islands.tsx', import.meta.url)), 'utf8');
    expect(src).toContain("disabled={loading} aria-busy={loading || undefined}>\n          {loading ? 'Loading...' : 'Start quiz'}");
  });
});
