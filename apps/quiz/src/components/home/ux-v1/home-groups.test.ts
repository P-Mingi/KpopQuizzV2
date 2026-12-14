// UX-2 E: Pick your group, the server markup.
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import type { RailGroup } from '@/lib/ux-v1/p1/home-data';

vi.mock('next/image', () => ({ default: (p: Record<string, unknown>) => h('img', { src: p.src as string, alt: p.alt as string }) }));
vi.mock('./islands', () => ({ GroupPick: () => null }));

const mk = (n: number): RailGroup[] => Array.from({ length: n }, (_, i) => ({ slug: `g${i}`, name: `G${i}`, photo: i % 2 ? `https://x.test/g${i}.jpg` : null, initials: `G${i}`, quizzes: i + 1, isNew: i === 0 }));

describe('HomeGroups', () => {
  it('29 groups: one link each in the HTML, 8 in the rail, the 21 others inside a closed details, the button counts them', async () => {
    const { HomeGroups } = await import('./home-groups');
    const html = renderToStaticMarkup(h(HomeGroups, { groups: mk(29), visibleGroups: 104 }));
    expect(html.match(/href="\/g\d+-quiz"/g)).toHaveLength(29);
    expect(html).toContain('Show 21 more groups');
    expect(html).toContain('Show fewer');
    expect(html).not.toMatch(/<details[^>]* open/);
    expect(html).toMatch(/<form class="kqh-gsearch"[^>]*action="\/search"/);
    expect(html).toContain('All 104 groups');
    expect(html).toContain('Pick your group');
    expect(html).not.toMatch(new RegExp('[\\u2013\\u2014\\u2026]'));
  });

  it('8 groups or fewer: no button and no details; none: no section', async () => {
    const { HomeGroups } = await import('./home-groups');
    expect(renderToStaticMarkup(h(HomeGroups, { groups: mk(8), visibleGroups: 8 }))).not.toContain('<details');
    expect(renderToStaticMarkup(h(HomeGroups, { groups: mk(3), visibleGroups: 0 }))).toContain('All groups');
    expect(renderToStaticMarkup(h(HomeGroups, { groups: [], visibleGroups: 0 }))).toBe('');
  });
});
