import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { SiteSwitch } from '@/components/site-switch/site-switch';

// POLISH-1, owner's decision 9.7 of 2026-12-09: the menu label of the site switcher (.ux-sw-lab, drawn on kpopquiz.org, OtakuQuiz, the hub and the
// KpopCards bar through this one inline sheet) was 11 px; it is 12.5 px, and never under that.
describe('the label of the site switcher\'s menu', () => {
  const html = renderToStaticMarkup(createElement(SiteSwitch, { model: { current: 'kpop', items: [{ id: 'kpop', label: 'KpopQuiz', href: null }] } as never }));
  const rule = /\.ux-sw-lab\{([^}]*)\}/.exec(html)?.[1] ?? '';

  it('has its rule in the inline sheet', () => {
    expect(rule).not.toBe('');
  });

  it('is at least 12.5 px (it was 11 px)', () => {
    const size = /font-size:([0-9.]+)px/.exec(rule)?.[1];
    expect(Number(size)).toBeGreaterThanOrEqual(12.5);
    expect(rule).toContain('font-size:12.5px');
  });

  it('changes nothing else of the rule', () => {
    expect(rule).toBe('margin:0;padding:8px 12px 6px;font-family:var(--font-dm-mono),"DM Mono",ui-monospace,monospace;font-size:12.5px;font-weight:500;letter-spacing:.08em;text-transform:uppercase;color:var(--ux-muted)');
  });
});
