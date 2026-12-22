// CARDS-DESIGN-2 (lane PACK): the booster and the hand of packs. Pure parts (the plan of the hand, the inks, the shape) and the server markup of a pack.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { THEMES } from '@/lib/cards/kc-themes';
import { Pack3D } from './pack-3d';
import { planHand } from './pack-hand';
import { colorwayOf, deriveColorway, groupInks, luminance, seriesName, themeInks } from './pack-inks';
import { GEM, NS, polyBody, polyStrip, polyWhole } from './pack-shape';

describe('the hand of packs', () => {
  it('draws one pack per ready pack, five at most, and one still pack when none is ready', () => {
    expect(planHand(0, null, 390).slots).toHaveLength(1);
    expect(planHand(1, null, 390).slots).toHaveLength(1);
    expect(planHand(3, null, 390).slots).toHaveLength(3);
    expect(planHand(9, null, 390).slots).toHaveLength(5);
  });
  it('puts the Golden pack apart on the right with its place in line, whole', () => {
    const p = planHand(5, 3, 390);
    const g = p.slots.find((s) => s.golden)!;
    expect(g.aside).toBe(true);
    expect(g.tag).toBe('Golden · 3rd in line');
    expect(p.slots).toHaveLength(5);
    const front = p.slots.find((s) => s.index === 0)!;
    expect(g.x).toBeGreaterThan(front.x);
    expect(g.x + g.w).toBeLessThanOrEqual(390);
  });
  it('makes the Golden pack the front pack when it is next', () => {
    const p = planHand(3, 1, 390);
    const front = p.slots.find((s) => s.index === 0)!;
    expect(front.golden).toBe(true);
    expect(front.tag).toBe('Golden · next');
    expect(p.slots.some((s) => s.aside)).toBe(false);
  });
  it('shows no Golden pack that is not in the hand yet, and none for a guest', () => {
    expect(planHand(3, 6, 390).slots.some((s) => s.golden)).toBe(false);
    expect(planHand(0, 1, 390).slots.some((s) => s.golden)).toBe(false);
    expect(planHand(1, null, 390).slots[0]!.tag).toBe('Next');
  });
  it('keeps the hand inside a 390 px box and its height small enough for the first screen', () => {
    for (const n of [1, 3, 5]) for (const g of [null, 1, 2, 4]) {
      const p = planHand(n, g, 390);
      expect(p.height).toBeLessThan(330);
      for (const s of p.slots) { expect(s.x).toBeGreaterThanOrEqual(0); expect(s.x + s.w).toBeLessThanOrEqual(390); }
    }
  });
  it('UX-1 T4: keeps one box height for a width, whatever the number of packs and the place of the Golden pack (the loading placeholder reserves it)', () => {
    for (const w of [300, 334, 390, 520]) {
      const hs = new Set<number>();
      for (const n of [0, 1, 3, 5]) for (const g of [null, 1, 2, 4]) hs.add(planHand(n, g, w).height);
      expect([...hs]).toEqual([Math.round(Math.round(Math.min(140, w * 0.36)) / 0.6) + 52]);
    }
    // with the Golden pack aside, the packs stand on the floor of the box: the bottom of the front pack is where it is without it
    const plain = planHand(3, null, 334).slots.find((s) => s.index === 0)!;
    const aside = planHand(3, 2, 334).slots.find((s) => s.index === 0)!;
    expect(aside.y + aside.h).toBe(plain.y + plain.h);
  });
});

describe('the inks', () => {
  it('has a hand-set colourway for every theme the code knows', () => {
    for (const t of THEMES) {
      const cw = colorwayOf(themeInks(t.id));
      expect(cw.body).toMatch(/^#[0-9A-F]{6}$/);
      expect(seriesName(themeInks(t.id)).length).toBeGreaterThan(2);
    }
    expect(colorwayOf(themeInks('solo')).type).toBe('#16131C');
  });
  it('derives a colourway for a group pack, with a readable type colour, and names the group in type', () => {
    for (const base of ['#FF3E86', '#FFE8A0', '#102030', '#4CC9FF']) {
      const cw = deriveColorway(base);
      const lum = luminance([parseInt(cw.body.slice(1, 3), 16), parseInt(cw.body.slice(3, 5), 16), parseInt(cw.body.slice(5, 7), 16)]);
      const lt = cw.type === '#FFFFFF' ? 1 : 0.01;
      expect((Math.max(lum, lt) + 0.05) / (Math.min(lum, lt) + 0.05)).toBeGreaterThan(4.5);
    }
    expect(seriesName(groupInks('aespa', '#FF3E86', '#4CC9FF'))).toBe('aespa');
  });
});

describe('the shape', () => {
  it('has a gem for each of the six editions and the Gold gem is the ingot (two bars, no crown)', () => {
    expect(Object.keys(GEM)).toHaveLength(6);
    expect(GEM.UR).toBe('M7.3 6.2h9.4l2.9 4.9H4.4zM3.9 12.4h16.2l1.9 6.2H2z');
  });
  it('makes a whole silhouette, a torn body and sixteen strips', () => {
    expect(polyWhole().startsWith('polygon(')).toBe(true);
    expect(polyBody()).not.toBe(polyWhole());
    for (let i = 0; i < NS; i++) expect(polyStrip(i).startsWith('polygon(')).toBe(true);
  });
});

describe('the pack on the server', () => {
  const html = (kind: 'regular' | 'golden'): string => renderToStaticMarkup(createElement(Pack3D, { kind, w: 140, theme: themeInks('girls'), lot: 'B' }));
  it('prints the regular pack with its code, odds and lot on the back seam', () => {
    const h = html('regular');
    expect(h).toContain('KPOPCARDS');
    expect(h).toContain('Girl groups');
    expect(h).toContain('1 in 333');
    expect(h).toContain('LOT 2612');
    expect(h).not.toContain('Golden pack');
  });
  it('prints the Golden pack as pearl with a black band, named Golden pack', () => {
    const h = html('golden');
    expect(h).toContain('kpf-gold');
    expect(h).toContain('Golden pack');
    expect(h).toContain('Card 5 is Holo or better');
  });
  it('uses no em dash, en dash, ellipsis or emoji in what it prints', () => {
    for (const k of ['regular', 'golden'] as const) expect(html(k)).not.toMatch(/[\u2014\u2013\u2026]|\p{Extended_Pictographic}/u);
  });
});
