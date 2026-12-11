// ADS-READY-1 (2026-12-07): the privacy sentence about the side ad test of kpopquiz.org (p7) is on the page, says the three things the owner asked for, and holds no dash.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { describe, expect, it } from 'vitest';

import { KPOP_ADS_PRIVACY } from './kpop-ads-privacy';

describe('kpopquiz.org privacy: the side ad test sentence', () => {
  const p7 = KPOP_ADS_PRIVACY.p7;

  it('says: a Google ad on a computer for part of the visitors, once per visit, a small note in the browser', () => {
    expect(p7).toContain('part of the visitors on a computer');
    expect(p7).toContain('one Google ad');
    expect(p7).toContain('once per visit');
    expect(p7).toContain('a small note is kept in your browser');
    expect(p7).toContain('local storage');
  });

  it('does not say that no ad runs today', () => {
    expect(Object.values(KPOP_ADS_PRIVACY).join(' ')).not.toMatch(/No ad runs on the site today/);
  });

  it('is on the privacy page, under Advertising, with no em dash, en dash or ellipsis', async () => {
    const Page = (await import('@/app/(site)/privacy/page')).default;
    const html = renderToStaticMarkup(createElement(Page));
    expect(html).toContain(p7);
    expect(html.indexOf(p7)).toBeGreaterThan(html.indexOf('>Advertising</h2>'));
    expect(html.indexOf(p7)).toBeLessThan(html.indexOf('4. Third-party services'));
    expect(p7).not.toMatch(new RegExp(`[${String.fromCharCode(0x2013, 0x2014, 0x2026)}]`));
  });
});

// Owner decision of 2026-12-08 (ADS-READY-1 point 2): the side ad test ships with this patch, so no page may still say that kpopquiz.org has no ads. The hub's
// KpopCards FAQ said "and kpopquiz.org has none" (components/cards/cards-faq.tsx); this patch removes it, so the PR builds the hub too ([deploy: kpop, hub]).
describe('no page says kpopquiz.org has no ads', () => {
  const SRC = fileURLToPath(new URL('../../', import.meta.url));
  const walk = (dir: string): string[] => readdirSync(dir).flatMap((n) => {
    const full = join(dir, n);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
  const code = walk(SRC).filter((f) => /\.(ts|tsx)$/.test(f) && !/\.test\.tsx?$/.test(f));

  it('the KpopCards FAQ answer about ads no longer names kpopquiz.org', () => {
    const faq = readFileSync(join(SRC, 'components/cards/cards-faq.tsx'), 'utf8');
    expect(faq).toContain('Ads never show in front of a pack.');
    expect(faq).not.toMatch(/kpopquiz\.org has none/);
  });

  it('no source file outside comments says it either', () => {
    const says = /kpopquiz\.org (?:has none|has no ads?\b|shows no ads?\b)/i;
    const hits = code.filter((f) => says.test(readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, ''))).map((f) => relative(SRC, f));
    expect(hits).toEqual([]);
  });
});
