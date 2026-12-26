// CARDS-V4 (lot V4-A): the six smoothed cards of the kit (docs/chantier/cards-v4). Static renders, as card-design3.test.ts: the order of the layers, the live
// words at the places of type.cjs (never the kit's `type` image, which holds the names of the six examples), the photo clipped to the window outline, the
// sparkles of Gold and Full Art redrawn apart, the long names, the soloist and the Era without a year, the Full Art hair zone of a cut-out, and the new back.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import fs from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/supabase/server', () => ({ createServiceRoleClient: () => ({}) }));

import { RARITIES } from '@/lib/cards/rules';

import { CardBack, CardFront } from './card-art';
import { CARD_H, Design3Face, HAIR, hairStyle, sparkPath, textWidth, windowStyle } from './card-design3';
import { Design3Provider } from './card-design3-ctx';
import { HOLE, WIN } from './card-design3-metrics';
import { EDGE, SIX } from './card-design3-fixture';

import type { SlimCard } from '@/lib/cards/ui-types';

const PUB = new URL('../../../public/cards-d3/', import.meta.url);
const wrap = (v: boolean, el: React.ReactElement): React.ReactElement => createElement(Design3Provider, { value: v, children: el });
const on = (card: SlimCard): string => renderToStaticMarkup(wrap(true, createElement(CardFront, { card })));
const svgOf = (html: string): string => /<svg class="kd3-type"[\s\S]*?<\/svg>/.exec(html)?.[0] ?? '';
const attr = (tag: string, name: string): string | null => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1] ?? null;
const textTag = (svg: string, cls: string, inner?: string): string => new RegExp(`<text class="${cls}"[^>]*>${inner ?? '[^<]*'}<`).exec(svg)?.[0] ?? '';

describe('the layers, in the order of the kit: backdrop, person, frame, words', () => {
  for (const card of SIX) {
    it(`${card.rarity}`, () => {
      const html = on(card);
      const at = ['class="kd3-bd"', 'kb-win kd3-win', 'class="kd3-frame"', 'class="kd3-type"'].map((s) => html.indexOf(s));
      expect(at.every((i) => i > 0)).toBe(true);
      expect([...at].sort((a, b) => a - b)).toEqual(at);
    });
  }
  it('names no layer of the kit\'s type image anywhere: the words are live text', () => {
    const src = fs.readFileSync(new URL('./card-design3.tsx', import.meta.url), 'utf8') + fs.readFileSync(new URL('d3.css', PUB), 'utf8');
    expect(src).not.toMatch(/-type\.(webp|png)/);
    for (const card of SIX) expect(svgOf(on(card))).toContain(`>${card.name}<`);
  });
});

describe('the words at the places of type.cjs', () => {
  const html = Object.fromEntries(SIX.map((c) => [c.rarity, svgOf(on(c))]));
  it('draws the name at its place and size, its edge under its fill', () => {
    const want = { C: [80, 1340, 104], U: [84, 1328, 96], R: [322, 1338, 108], SR: [98, 1343, 96], UR: [500, 1336, 104], L: [500, 1361, 104] } as const;
    for (const r of RARITIES) {
      const fill = textTag(html[r]!, 'kd3-nm', SIX[RARITIES.indexOf(r)]!.name), edge = textTag(html[r]!, 'kd3-key', SIX[RARITIES.indexOf(r)]!.name);
      const [x, y, s] = want[r];
      for (const t of [fill, edge]) expect([attr(t, 'x'), attr(t, 'y'), attr(t, 'font-size')], r).toEqual([String(x), String(y), String(s)]);
      expect(attr(edge, 'stroke-width'), r).toBe(String(Math.round(s * 0.085 * 10) / 10));
      expect(html[r]!.indexOf(edge)).toBeLessThan(html[r]!.indexOf(fill));
      expect(attr(fill, 'fill')).toContain(`url(#kd3-n-${r})`);
    }
  });
  it('centres the name of Gold and Full Art, and every line of Gold', () => {
    expect(attr(textTag(html.UR!, 'kd3-nm', 'Yeji'), 'text-anchor')).toBe('middle');
    expect(attr(textTag(html.L!, 'kd3-nm', 'Bang Chan'), 'text-anchor')).toBe('middle');
    for (const c of ['kd3-tt', 'kd3-nu', 'kd3-px']) expect(attr(textTag(html.UR!, c), 'text-anchor'), c).toBe('middle');
    expect(attr(textTag(html.L!, 'kd3-tt'), 'text-anchor')).toBeNull();
  });
  it('writes the Stage label and word up the left plate', () => {
    expect(html.U!).toContain('<g transform="translate(109 1040) rotate(-90)">');
  });
  it('spaces the letters as type.cjs: 2.6 on the label, 2 on the group, 1.3 on the number', () => {
    expect(attr(textTag(html.C!, 'kd3-lab kd3-full'), 'letter-spacing')).toBe('2.6');
    expect(attr(textTag(html.C!, 'kd3-tt'), 'letter-spacing')).toBe('2');
    expect(attr(textTag(html.C!, 'kd3-nu'), 'letter-spacing')).toBe('1.3');
  });
  it('sizes the percent to its badge (cap height / .46, or narrower), centred on it', () => {
    const t = textTag(html.C!, 'kd3-od');
    const s = Number(attr(t, 'font-size'));
    expect(s).toBeCloseTo(Math.min(50 / 0.46, (100 * 236) / textWidth('60%', 'tech', 100)), 0);
    expect(Number(attr(t, 'y'))).toBeCloseTo(1422 + 0.23 * s, 0);
  });
  it('draws the sparkles of Gold (one) and Full Art (two) apart from any image, and none elsewhere', () => {
    const n = (r: string): number => (html[r]!.match(/class="kd3-spk"/g) ?? []).length;
    expect([n('C'), n('U'), n('R'), n('SR'), n('UR'), n('L')]).toEqual([0, 0, 0, 0, 1, 2]);
    expect(html.UR!).toContain(`d="${sparkPath(166, 330, 30)}"`);
    expect(sparkPath(0, 0, 10)).toMatch(/^M10 0L/);
  });
});

describe('the photo in its window', () => {
  it('covers the box of the window and is clipped to its outline, measured on the kit', () => {
    for (const r of RARITIES) {
      const st = windowStyle(r);
      expect(st.clipPath).toBe(`polygon(${WIN[r]})`);
      expect(WIN[r].split(',').length).toBeGreaterThanOrEqual(8);
      const [x0, y0, x1, y1] = HOLE[r];
      expect(x0).toBeGreaterThan(40); expect(x1).toBeLessThan(960); expect(y0).toBeGreaterThan(40); expect(y1).toBeLessThan(1260);
      expect(st.width).toBe(`${Math.round(((x1 - x0) / 1000) * 1000) / 10}%`);
      expect(parseFloat(String(st.height))).toBeCloseTo(((y1 - y0) / CARD_H) * 100, 0);
    }
  });
  it('fills the window with the whole photo, never a cut-out, until the owner approves the cut-outs', () => {
    const html = on(SIX[5]!);
    expect(html).toContain('class="c-photo"');
    expect(html).not.toContain('kd3-cut');
    expect(html).not.toContain('kd3-hair');
  });
  it('lets the hair of a Full Art cut-out pass in front of the rail, in the zone of the kit only', () => {
    // Mingi 2026-12-26: the hair passes in front only for a validated cut-out (card-design3-cutout.test.ts has the cases without)
    const cut = { src: '/test/cut.webp', validated: true };
    const face = (r: 'L' | 'UR'): string => renderToStaticMarkup(createElement(Design3Face, { rarity: r, art: { photo: () => null }, name: 'N', group: 'G', num: 'BV1-0001', year: null, missing: false, cutout: cut }));
    const l = face('L');
    expect(l.indexOf('kd3-hair')).toBeGreaterThan(l.indexOf('class="kd3-frame"'));
    expect(l.indexOf('kd3-hair')).toBeLessThan(l.indexOf('class="kd3-type"'));
    expect(face('UR')).not.toContain('kd3-hair');
    const h = hairStyle();
    const [x0, y0, x1, y1] = HOLE.L;
    expect(h.clipPath).toBe(`inset(0 ${Math.round(((x1 - HAIR.x) / (x1 - x0)) * 1000) / 10}% ${Math.round(((y1 - HAIR.y) / (y1 - y0)) * 1000) / 10}% 0)`);
    expect(String(h.maskImage)).toContain('transparent');
  });
});

describe('the edge cases', () => {
  it('fits a long name inside its plate and a long group inside its line', () => {
    const html = svgOf(on(EDGE[0]!));
    const nm = textTag(html, 'kd3-nm', EDGE[0]!.name);
    expect(textWidth(EDGE[0]!.name, 'name', Number(attr(nm, 'font-size')))).toBeLessThanOrEqual(840.5);
    const g = textTag(html, 'kd3-tt');
    expect(Number(attr(g, 'font-size'))).toBeLessThan(56);
  });
  it('prints Soloist for an idol with no group', () => {
    expect(svgOf(on(EDGE[1]!))).toContain('>Soloist<');
  });
  it('prints no year on an Era card without a photo year, and never falls back to the debut year', () => {
    const card: SlimCard = { ...SIX[3]!, photoYear: null };
    expect(card.debutYear).toBe(2018);
    expect(svgOf(on(card))).not.toContain('kd3-era');
  });
});

describe('the back (cards/out/back.webp)', () => {
  it('draws the kit back with the flag on, and the back of before with it off', () => {
    const d3 = renderToStaticMarkup(wrap(true, createElement(CardBack)));
    expect(d3).toContain('kd3-back');
    expect(d3).toContain('class="kd3-bk"');
    expect(d3).not.toContain('bk-rays');
    const off = renderToStaticMarkup(createElement(CardBack));
    expect(renderToStaticMarkup(wrap(false, createElement(CardBack)))).toBe(off);
    expect(off).not.toContain('kd3');
  });
  it('ships the back in two sizes, light enough for a grid', () => {
    expect(fs.statSync(new URL('back/back-360.webp', PUB)).size).toBeLessThanOrEqual(40_000);
    expect(fs.statSync(new URL('back/back-170.webp', PUB)).size).toBeLessThanOrEqual(15_000);
  });
});
