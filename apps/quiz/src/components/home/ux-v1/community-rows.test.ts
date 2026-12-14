// UX-2 G: From the community on kpopquiz.org, one list of rows: the debate with "Vote", then the Discord row.
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/image', () => ({ default: (p: Record<string, unknown>) => h('img', { src: p.src as string, alt: p.alt as string }) }));

const debate = { kind: 'debate' as const, title: 'Korean or Japanese version', href: '/community/debate/x', sub: '12 votes', at: '', avatar: { name: 'KQ', photo: null, initials: 'KQ' } };

describe('CommunityRows, kpopList', () => {
  it('the debate row carries the Vote button and the Discord row is one external link; the old two-link line is gone', async () => {
    const { CommunityRows } = await import('./community-rows');
    const html = renderToStaticMarkup(h(CommunityRows, { rows: [debate], kpopList: true }));
    expect(html).toContain('Debate of the day');
    expect(html).toContain('>Vote<');
    expect(html).toContain('Pick a side');
    expect(html.match(/discord\.gg/g)).toHaveLength(1);
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).not.toContain('On Discord:');
    expect(html).not.toMatch(new RegExp('[\\u2013\\u2014\\u2026]'));
  });

  it('no debate: the Discord row is still there', async () => {
    const { CommunityRows } = await import('./community-rows');
    const html = renderToStaticMarkup(h(CommunityRows, { rows: [], kpopList: true }));
    expect(html).toContain('Kpop Quiz on Discord');
    expect(html).not.toContain('Vote');
  });
});
