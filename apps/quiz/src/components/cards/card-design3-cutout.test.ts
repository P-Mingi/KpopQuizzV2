// Mingi 2026-12-26: the hair of a Full Art passes in front of the frame only when that card's cut-out is validated (ORCH checked its sheet, Mingi gave a
// go). The input is per card, it has no default yes, and nothing else can make a face use a cut-out.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { Design3Card, Design3Face, cutoutOf } from './card-design3';
import { SIX } from './card-design3-fixture';

import type { CardCutout } from './card-design3';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const face = (r: 'L' | 'UR', cutout?: CardCutout | null): string =>
  renderToStaticMarkup(createElement(Design3Face, { rarity: r, art: { photo: () => createElement('i', { className: 'c-photo' }) }, name: 'N', group: 'G', num: 'BV1-0001', year: null, missing: false, ...(cutout !== undefined ? { cutout } : {}) }));

describe('a cut-out is used only when validated', () => {
  it('none, not validated, validated but empty, or a validated flag that is not exactly true: the whole photo, the hair behind the frame', () => {
    for (const c of [undefined, null, { src: '/c.webp', validated: false }, { src: '', validated: true }, { src: '/c.webp', validated: 'yes' as unknown as boolean }]) {
      const h = face('L', c);
      expect(h, JSON.stringify(c)).toContain('class="c-photo"');
      expect(h, JSON.stringify(c)).not.toMatch(/kd3-cut|kd3-hair|c-cut/);
      expect(cutoutOf(c)).toBeNull();
    }
  });
  it('validated: the person is the cut-out, and on Full Art only the hair passes in front of the frame', () => {
    const ok = { src: '/c.webp', validated: true };
    const l = face('L', ok);
    expect(l).toMatch(/kd3-win[^"]* kd3-cut/);
    expect(l).not.toContain('class="c-photo"');
    expect(l.indexOf('kd3-hair')).toBeGreaterThan(l.indexOf('class="kd3-frame"'));
    const u = face('UR', ok);
    expect(u).toContain('kd3-cut');
    expect(u).not.toContain('kd3-hair');
  });
  it('the per-card input reaches the face through Design3Card, and defaults to none', () => {
    const card = SIX[5]!;
    const base = { card, art: { photo: () => createElement('i', { className: 'c-photo' }) }, chip: null, tag: null };
    expect(renderToStaticMarkup(createElement(Design3Card, base))).not.toMatch(/kd3-hair|c-cut/);
    expect(renderToStaticMarkup(createElement(Design3Card, { ...base, cutout: { src: '/c.webp', validated: false } }))).not.toMatch(/kd3-hair|c-cut/);
    expect(renderToStaticMarkup(createElement(Design3Card, { ...base, cutout: { src: '/c.webp', validated: true } }))).toMatch(/kd3-hair/);
  });
  it('no other module hands a face a cut-out: card-art passes none, and the face takes data (src, validated), never a ready node', () => {
    const src = fs.readFileSync(path.join(HERE, 'card-design3.tsx'), 'utf8');
    expect(src).toMatch(/cutout\?: CardCutout \| null \| undefined;/);
    expect(src).not.toMatch(/cutout\?: React\.ReactNode/);
    expect(fs.readFileSync(path.join(HERE, 'card-art.tsx'), 'utf8')).not.toMatch(/cutout/);
  });
});
