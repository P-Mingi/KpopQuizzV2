// CARDS-DESIGN-2 (C2): the five mini packs of Open 5 carry the printed pack of the single opening, not the old drawing.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { Pack3D } from './pack-3d';
import { groupInks, themeInks } from './pack-inks';
import { MINI_LOTS, miniPackBox, miniPackProps, miniPackShell } from './v7-mini-packs';

const html = (o: Parameters<typeof miniPackProps>[0]): string => renderToStaticMarkup(createElement(Pack3D, miniPackProps(o)));

describe('the shell of a mini pack slot', () => {
  it('holds a foot shadow and a host for the printed pack, and none of the old face', () => {
    const s = miniPackShell();
    expect(s).toContain('v7-mp-host');
    expect(s).toContain('v7-mpk-sh');
    for (const old of ['v7-pf', 'v7-word', 'v7-mp-body', 'v7-mp-flap', 'v7-mp-light', 'v7-holo']) expect(s).not.toContain(old);
  });
  it('keeps the ratio of the pack alone', () => {
    expect(miniPackBox(63)).toEqual({ w: 63, h: 105 });
    expect(miniPackBox(96.4).h).toBe(Math.round(96 / 0.6));
  });
});

describe('the printed mini pack', () => {
  it('is the regular film in the ink of the theme, with its own lot letter and no floor layer', () => {
    const p = miniPackProps({ k: 2, w: 63, golden: false, inks: themeInks('girls') });
    expect(p).toMatchObject({ kind: 'regular', w: 63, lot: 'C', floor: false, lite: true });
    const h = html({ k: 2, w: 63, golden: false, inks: themeInks('girls') });
    expect(h).toContain('kp regular nofloor');
    expect(h).toContain('--body:#DC4656');
    expect(h).toContain('Girl groups');
    expect(h).toContain('BV1 · SERIES 1 · LOT 2612 · C');
    expect(h).not.toContain('kpf-pearl"><i class="kp-m-pbase');
  });
  it('is the pearl Golden pack with the black obi when the opening is a Golden one', () => {
    const h = html({ k: 0, w: 63, golden: true, inks: null });
    expect(h).toContain('kp golden nofloor');
    expect(h).toContain('kpf-gold');
    expect(h).toContain('Golden pack');
    expect(h).toContain('kp-m-pbase');
  });
  it('takes the ink of a group pack and prints the group name in type, never a logo', () => {
    const h = html({ k: 1, w: 63, golden: false, inks: groupInks('LE SSERAFIM', '#3A6EA5', '#E5C100') });
    expect(h).toContain('LE SSERAFIM');
    expect(h).not.toContain('<img');
  });
  it('gives each of the five slots its own letter', () => {
    expect([0, 1, 2, 3, 4].map((k) => miniPackProps({ k, w: 63, golden: false, inks: null }).lot)).toEqual([...MINI_LOTS]);
  });
});
