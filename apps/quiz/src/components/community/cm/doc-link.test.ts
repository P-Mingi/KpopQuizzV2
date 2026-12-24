import Link from 'next/link';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CmLink } from './doc-link';

afterEach(() => { vi.unstubAllEnvs(); });

const on = (): void => { vi.stubEnv('NEXT_PUBLIC_NET_COMMUNITY', '1'); };
const off = (): void => { vi.stubEnv('NEXT_PUBLIC_NET_COMMUNITY', ''); };
const html = (el: React.ReactElement): string => renderToStaticMarkup(el);

describe('CmLink with the community flag on', () => {
  it('a community href is a plain anchor with the same attributes, none of next/link\'s own props', () => {
    on();
    const out = html(h(CmLink, { href: '/community', className: 'kqc-row', 'aria-current': 'page', 'data-nav': 'community', prefetch: false, scroll: false, replace: true } as never, 'Community'));
    expect(out).toBe('<a class="kqc-row" aria-current="page" data-nav="community" href="/community">Community</a>');
  });
  it('a community subpath with a query stays a plain anchor', () => {
    on();
    expect(html(h(CmLink, { href: '/community/lounge?x=1' }, 'Lounge'))).toBe('<a href="/community/lounge?x=1">Lounge</a>');
  });
  it('a non community href renders what next/link renders', () => {
    on();
    for (const href of ['/', '/quizzes', '/verse/community', '/#community']) {
      expect(html(h(CmLink, { href, className: 'x' }, 'T'))).toBe(html(h(Link, { href, className: 'x' }, 'T')));
    }
  });
});

describe('CmLink with the community flag off (page HTML must not change)', () => {
  it('a community href renders exactly what next/link renders', () => {
    off();
    for (const href of ['/community', '/community/lounge', '/community?compose=thread']) {
      const props = { href, className: 'ux-lnk', 'aria-current': 'page', 'data-nav': 'community' } as never;
      expect(html(h(CmLink, props, 'Community'))).toBe(html(h(Link, props, 'Community')));
    }
  });
  it('the anchor of the flag on case has the same attributes as next/link (same HTML either way on kpop)', () => {
    const props = { href: '/community', className: 'ux-lnk', 'aria-current': 'page', 'data-nav': 'community' } as never;
    off();
    const flagOff = html(h(CmLink, props, 'Community'));
    on();
    const flagOn = html(h(CmLink, props, 'Community'));
    expect(flagOn).toBe(flagOff);
  });
});
