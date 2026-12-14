// UX-2 A: the header of the kpopquiz.org home. One H1 that keeps "K-pop quiz", the sub line, the first-visit status (what a crawler reads),
// no chip, no ticker.
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('./islands', () => ({ HomeStatus: ({ total }: { total: number }) => h('div', { className: 'kqh-status', 'data-total': total }), LocalDate: () => h('span', null, 'Today') }));

describe('KpopHomeHeader', () => {
  it('has the one H1 "Play today\'s K-pop quiz", the phone and desktop sub lines, and the status island', async () => {
    const { KpopHomeHeader } = await import('./home-header-kpop');
    const html = renderToStaticMarkup(h(KpopHomeHeader, { games: ['quiz', 'song', 'idol'] }));
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(html).toContain('Play today&#x27;s <em>K-pop quiz</em>');
    expect(html).toContain('Three free games every day, no account needed.');
    expect(html).toContain('How well do you know your faves? Three new games every day, the same for every fan.');
    expect(html).toContain('kqh-status');
    expect(html).not.toContain('p1-dchip');
    expect(html).not.toMatch(new RegExp("[\\u2013\\u2014\\u2026]"));
  });
});
