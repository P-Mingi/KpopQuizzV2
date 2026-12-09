// ADS-READY-1 lane E (owner decision 2026-12-08, point 1): the real Google banner of the binder shows the visible word "Advertisement" (real text in the DOM,
// not only an aria-label) and sits at least 48 px from the page buttons. The measured proof is in e2e/o1/CARDS/kpopcards/ads-shards.kc.ts (1280 and 390).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const BAD = new RegExp(`[${String.fromCharCode(0x2013, 0x2014, 0x2026)}]`);
const SRC = (p: string): string => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const css = SRC('styles/cards/kpopcards.css');
const photoCss = SRC('styles/cards/cards-photo.css');
const client = SRC('components/cards-bridge/ads-client.tsx');
const binder = SRC('components/cards/binder-view.tsx');
const banner = client.slice(client.indexOf('export function BinderBanner'));
const rule = (sel: string): string => {
  const m = css.match(new RegExp(`^${sel.replace(/[.]/g, '\\.')}\\{([^}]*)\\}`, 'm'));
  expect(m, sel).not.toBeNull();
  return m![1]!;
};

describe('the binder banner label and spacing', () => {
  it('the label is real text "Advertisement" inside the aside, before the ad unit', () => {
    expect(banner).toMatch(/<aside className="ad-banner" aria-label="Advertisement"/);
    expect(banner).toMatch(/<span className="ad-banner-lbl"[^>]*>Advertisement<\/span>/);
    expect(banner.indexOf('ad-banner-lbl')).toBeLessThan(banner.indexOf('<ins '));
  });
  it('the label is shown and readable: not hidden, not a pseudo element, at least 12 px, the binder grey', () => {
    const r = rule('.bvc .ad-banner-lbl');
    expect(r).not.toMatch(/display:\s*none|visibility:\s*hidden|opacity|clip|font-size:\s*0|text-indent|text-transform|height:\s*0/);
    expect(Number(r.match(/font-size:(\d+)px/)?.[1])).toBeGreaterThanOrEqual(12);
    expect(r).toContain('color:var(--txt2)');
    expect(css).not.toMatch(/\.ad-banner[^{]*::(before|after)/);
  });
  it('the box sits at least 48 px under the page buttons (the aside follows the .b-nav row, which adds no margin below)', () => {
    expect(Number(rule('.bvc .ad-banner').match(/margin-top:(\d+)px/)?.[1])).toBeGreaterThanOrEqual(48);
    // No other sheet may set the margin of the banner again (a 28 px rule in cards-photo.css was the cause of the 28 px gap).
    for (const sheet of [css, photoCss]) expect(sheet.match(/^[^{\n]*cards-banner[^{]*\{[^}]*margin/gm) ?? []).toEqual([]);
    expect(rule('.bvc .b-nav')).not.toMatch(/margin-bottom|padding-bottom/);
    const nav = binder.indexOf('<div className="b-nav">');
    const mount = binder.indexOf('<BinderBanner ctx={ads} />');
    expect(nav).toBeGreaterThan(0);
    expect(binder.slice(nav, mount)).toMatch(/id="pg-next"[\s\S]*<\/div>\s*\{c\.fixture && !ads\.enabled \?/);
  });
  it('the banner is mounted once, in the binder only, never in a pack or lobby file (never next to an Open button)', () => {
    expect(binder.match(/<BinderBanner /g)).toHaveLength(1);
    for (const f of ['lobby-view', 'pack-opening', 'opening-mount']) expect(SRC(`components/cards/${f}.tsx`), f).not.toContain('BinderBanner');
  });
  it('no dash or ellipsis character in the label rules', () => {
    for (const s of [banner, rule('.bvc .ad-banner'), rule('.bvc .ad-banner-lbl')]) expect(s).not.toMatch(BAD);
  });
});
