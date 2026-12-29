import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

// COUTS-1: IntentLink asks for nothing until the visitor shows intent, then it is the default next/link; its HTML is next/link's.

afterEach(() => { vi.doUnmock('react'); vi.resetModules(); });

describe('IntentLink', () => {
  it('serves the HTML of next/link', async () => {
    const { IntentLink } = await import('./intent-link');
    const { default: Link } = await import('next/link');
    const props = { href: '/quizzes', className: 'ux-tab', 'aria-current': 'page', 'data-nav': 'quizzes' } as never;
    expect(renderToStaticMarkup(h(IntentLink, props, 'Quizzes'))).toBe(renderToStaticMarkup(h(Link, props, 'Quizzes')));
  });

  it('has prefetch off until a hover, a touch or a focus, then the default, and still calls the handler it was given', async () => {
    // The component is called by hand with a one-cell useState: no DOM is needed to see the props it gives the link.
    let cell = false;
    vi.doMock('react', async (orig) => ({ ...(await orig<typeof import('react')>()), useState: () => [cell, (v: boolean) => { cell = v; }] }));
    const { IntentLink } = await import('./intent-link');
    for (const on of ['onMouseEnter', 'onTouchStart', 'onFocus'] as const) {
      cell = false;
      const given = vi.fn();
      const draw = (): Record<string, unknown> => IntentLink({ href: '/create', [on]: given } as never).props as Record<string, unknown>;
      const before = draw();
      expect(before.prefetch, on).toBe(false);
      (before[on] as (e: unknown) => void)({});
      expect(given, on).toHaveBeenCalledTimes(1);
      expect(draw().prefetch, on).toBeNull();
    }
  });
});
