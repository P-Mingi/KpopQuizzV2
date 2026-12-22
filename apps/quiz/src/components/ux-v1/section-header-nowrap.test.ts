// UX-1 P1-sec-h (prototype 0, P1): the section header never wraps its title, and the home community link reads "See all".
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { SectionHeader } from './section-header';

const read = (rel: string): string => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');

describe('the kit section header', () => {
  const css = read('../../styles/ux-v1/a0.css');

  it('one row: gap 12, no wrap; the title keeps one line with an ellipsis; the link keeps its width', () => {
    expect(css).toContain('.ux-sec-h { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; margin-bottom: 20px; flex-wrap: nowrap; }');
    expect(css).toContain('.ux-sec-h h2 { display: flex; align-items: center; gap: 10px; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }');
    expect(css).toContain('.ux-sec-h > a, .ux-sec-h > .ux-lnk { white-space: nowrap; flex: none; }');
    expect(css).toContain('.ux-sec-h h2, .ux-h2 { font-size: 20px; line-height: 1.3; font-weight: 600; letter-spacing: -0.01em; }');
  });

  it('a header with a sub line still wraps (the line goes under the title)', () => {
    expect(css).toContain('.ux-sec-h:has(> p) { flex-wrap: wrap; }');
  });

  it('the link is a direct child of the header, so the rule reaches it', () => {
    const html = renderToStaticMarkup(h(SectionHeader, { id: 'p1-comm-h', icon: 'msg', title: 'From the community', action: { href: '/community', label: 'See all' } }));
    expect(html).toMatch(/^<div class="ux-sec-h"><h2 id="p1-comm-h">.*From the community<\/h2><a class="ux-lnk" href="\/community">See all<\/a><\/div>$/);
  });

  it('the home community header says "See all"', () => {
    expect(read('../home/ux-v1/ux-home.tsx')).toContain("<SectionHeader id=\"p1-comm-h\" icon=\"msg\" title=\"From the community\" action={{ href: '/community', label: 'See all' }} />");
  });
});
