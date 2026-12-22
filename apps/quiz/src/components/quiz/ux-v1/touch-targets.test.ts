// UX-1 Q14 (prototype D, A4 and MO11, WCAG 2.5.8): the four small links of the quiz intro get a 44 px touch zone.
// Measured before: Follow 43x22, "Play without a timer" 132x22, "Embed this quiz" 129x22, "Report this quiz" 127x22.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/components/ux-v1/sign-in-sheet', () => ({ useSignIn: () => () => {} }));
vi.mock('@/components/ux-v1/toast', () => ({ useUxToast: () => () => {} }));
vi.mock('@/components/ux-v1/use-ux-me', () => ({ useUxMe: () => null }));
vi.mock('@/components/ux-v1/use-is-client', () => ({ useIsClient: () => false }));
vi.mock('./run-context', () => ({ useP4Run: () => ({}) }));

const css = readFileSync(fileURLToPath(new URL('../../../styles/ux-v1/p4.css', import.meta.url)), 'utf8');
const rule = (sel: string): string => {
  const at = css.indexOf(`${sel} {`);
  expect(at, sel).toBeGreaterThan(-1);
  return css.slice(at, css.indexOf('}', at));
};

describe('the quiz intro touch targets', () => {
  it('Follow is the p4-follow pill with its plus, aria-pressed kept', async () => {
    const { P4Follow } = await import('./intro-islands');
    const html = renderToStaticMarkup(h(P4Follow, { username: 'fan_mina' }));
    expect(html).toMatch(/^<button type="button" class="p4-follow" aria-pressed="false"/);
    expect(html).toContain('<path d="M12 5v14M5 12h14"/></svg>Follow</button>');
  });

  it('Embed this quiz shows the code brackets of the mockup', async () => {
    const { P4EmbedButton } = await import('./embed');
    const html = renderToStaticMarkup(h(P4EmbedButton, { slug: 'a-quiz', title: 'A quiz' }));
    expect(html).toContain('<path d="M8 7l-5 5 5 5M16 7l5 5-5 5"/></svg>Embed this quiz</button>');
    expect(html).toContain('class="p4-report"');
  });

  it('draws the mockup values: a 32 px pill with a 44 px ::before, 44 px tall links that keep their text size', () => {
    const pill = rule('.p4-follow');
    for (const d of ['position: relative', 'display: inline-flex', 'gap: 4px', 'height: 32px', 'padding: 0 12px', 'border: 1px solid var(--ux-pink-line)', 'border-radius: 999px', 'color: var(--ux-pink-ink)', 'font-size: 14px', 'font-weight: 600']) expect(pill).toContain(d);
    expect(rule('.p4-follow::before')).toContain('inset: -6px -4px');
    expect(rule('.p4-follow .ux-ico')).toContain('width: 14px; height: 14px');
    const timer = rule('.p4-timerline .ux-lnk');
    for (const d of ['display: inline-flex', 'align-items: center', 'min-height: 44px', 'padding: 0 4px', 'font-size: 14px', 'font-weight: 500', 'vertical-align: middle']) expect(timer).toContain(d);
    const link = rule('.p4-report');
    for (const d of ['display: inline-flex', 'align-items: center', 'gap: 6px', 'min-height: 44px', 'padding: 0 4px', 'font-size: 14px']) expect(link).toContain(d);
    expect(rule('.p4-madeby-acts')).toContain('gap: 4px 16px');
  });
});
