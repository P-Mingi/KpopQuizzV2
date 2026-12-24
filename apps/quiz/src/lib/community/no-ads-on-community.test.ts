import fs from 'node:fs';
import path from 'node:path';

import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import CommunityLayout from '@/app/cm-k/layout';

// The layout is a client tree under Next; here only the router hooks are given a community path.
vi.mock('next/navigation', () => ({
  usePathname: () => '/community',
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push() {}, replace() {}, prefetch() {}, back() {}, refresh() {} }),
  useParams: () => ({}),
  useSelectedLayoutSegment: () => null,
  useSelectedLayoutSegments: () => [],
}));

// CM-ADS: no ad script on a community page. Two proofs: (1) what the community layout renders carries no AdSense script or unit, (2) no file of
// the community route trees, nor the modules they wrap the page in, reaches an ad module (the only places that add the script to the head).

const SRC = path.resolve(__dirname, '../..');
const AD_MARKERS = /adsbygoogle|pagead2|googlesyndication/i;
const AD_MODULES = /@\/components\/ads\/|cards-bridge\/ads-client|@\/lib\/cards\/ads\b|@\/lib\/ads\//;

function files(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) files(p, out);
    else if (/\.(ts|tsx)$/.test(e.name) && !/\.test\.(ts|tsx)$/.test(e.name)) out.push(p);
  }
  return out;
}

describe('the community layout renders no ad script', () => {
  it('server render of the layout around a page', () => {
    const out = renderToStaticMarkup(h(CommunityLayout, null, h('p', null, 'community page')));
    expect(out).toContain('community page');
    expect(out).not.toMatch(AD_MARKERS);
    expect(out).not.toMatch(/<script[^>]*\ssrc=/i);
  });
});

describe('no community route file reaches an ad module', () => {
  const trees = [
    path.join(SRC, 'app/cm-k'),
    path.join(SRC, 'app/sites/[site]/cm'),
    path.join(SRC, 'components/community/cm'),
  ];
  for (const tree of trees) {
    it(path.relative(SRC, tree), () => {
      const bad: string[] = [];
      for (const f of files(tree)) {
        const text = fs.readFileSync(f, 'utf8');
        if (AD_MARKERS.test(text) || AD_MODULES.test(text)) bad.push(path.relative(SRC, f));
      }
      expect(bad).toEqual([]);
    });
  }
});
