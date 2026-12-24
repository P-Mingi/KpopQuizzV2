import Link from 'next/link';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { isCommunityHref } from '@/lib/community/doc-load';

// CM-ADS: UxLink (the "Open community" / "All posts" links of the home and the hub) declares its own copy of the community test, because its module sits in
// the frozen module graph of the kpop page fixtures. This file holds that copy equal to lib/community/doc-load.ts and the page HTML unchanged with the flag off.

afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

async function uxLink(flag: string, base = ''): Promise<(typeof import('./button'))['UxLink']> {
  vi.resetModules();
  vi.stubEnv('NEXT_PUBLIC_NET_COMMUNITY', flag);
  vi.stubEnv('__NEXT_ROUTER_BASEPATH', base);
  return (await import('./button')).UxLink;
}
const html = (el: React.ReactElement): string => renderToStaticMarkup(el);
const HREFS = ['/community', '/community/', '/community/lounge', '/community?compose=thread', '/community#x', '/communityx', '/community-rules', '/verse/community', '/', '/quizzes', '/#community', '/q/community'];

describe('UxLink and the community document load', () => {
  it('flag on: a plain anchor exactly for the paths isCommunityHref names, next/link for the rest', async () => {
    const UxLink = await uxLink('1');
    for (const href of HREFS) {
      const out = html(h(UxLink, { href }, 'T'));
      expect(out, href).toBe(isCommunityHref(href) ? `<a class="ux-lnk" href="${href}">T</a>` : html(h(Link, { href, className: 'ux-lnk' }, 'T')));
    }
  });
  it('flag on, anime build: the anchor carries the base path, as next/link does', async () => {
    const UxLink = await uxLink('1', '/anime');
    expect(html(h(UxLink, { href: '/community' }, 'T'))).toBe('<a class="ux-lnk" href="/anime/community">T</a>');
  });
  it('flag off: every href renders what next/link renders (page HTML unchanged)', async () => {
    const UxLink = await uxLink('');
    for (const href of HREFS) expect(html(h(UxLink, { href }, 'T')), href).toBe(html(h(Link, { href, className: 'ux-lnk' }, 'T')));
  });
});
