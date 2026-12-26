// CARDS-DESIGN-3 (D1): the six faces of the prototype. Static renders (renderToStaticMarkup, as cards-ui.test.ts): the six editions with the flag on, the words
// that are on the card and the ones that are not, the percent from ODDS, the reading for a screen reader, the three sizes of the stylesheet, the flag off drawing
// the card of before the lot (a golden made from the code of before), and the budget of the committed frames.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/supabase/server', () => ({ createServiceRoleClient: () => ({}) }));

import { ODDS, RARITIES, RARITY_LABEL } from '@/lib/cards/rules';
import { design3On } from '@/lib/cards/design3-flag';

import { CardFront } from './card-art';
import { Design3Defs, fitSize, inksOf, oddsText, textWidth } from './card-design3';
import { Design3Provider } from './card-design3-ctx';
import { EDGE, SIX } from './card-design3-fixture';
import golden from './card-design3-flag-off.golden.json';

import type { SlimCard } from '@/lib/cards/ui-types';

const PUB = new URL('../../../public/cards-d3/', import.meta.url);
const read = (f: string): string => fs.readFileSync(new URL(f, PUB), 'utf8');
const size = (f: string): number => fs.statSync(new URL(f, PUB)).size;
type Props = Parameters<typeof CardFront>[0];
const wrap = (v: boolean, el: React.ReactElement): React.ReactElement => createElement(Design3Provider, { value: v, children: el });
const on = (card: SlimCard, props: Omit<Props, 'card'> = {}): string => renderToStaticMarkup(wrap(true, createElement(CardFront, { card, ...props })));
const text = (html: string): string => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
const svgOf = (html: string): string => /<svg class="kd3-type"[\s\S]*?<\/svg>/.exec(html)?.[0] ?? '';

describe('the flag', () => {
  it('is off unless 1 or true', () => {
    expect(design3On({})).toBe(false);
    expect(design3On({ NET_CARDS_DESIGN3: '' })).toBe(false);
    expect(design3On({ NET_CARDS_DESIGN3: '0' })).toBe(false);
    expect(design3On({ NET_CARDS_DESIGN3: 'false' })).toBe(false);
    expect(design3On({ NET_CARDS_DESIGN3: '1' })).toBe(true);
    expect(design3On({ NET_CARDS_DESIGN3: 'true' })).toBe(true);
  });
});

describe('the six editions, flag on', () => {
  for (const card of SIX) {
    const r = card.rarity;
    describe(`${RARITY_LABEL[r]} (${card.name})`, () => {
      const html = on(card);
      const svg = svgOf(html);
      it('draws the face of the prototype, the stylesheet linked once from its own file', () => {
        expect(html).toContain(`kd3 kd3-${r}`);
        expect(html).toContain('class="kd3-frame"');
        expect(html).toContain('href="/cards-d3/d3.css"');
        expect(html).not.toContain('kb-edl');
        expect(html).not.toContain('kb-meta');
      });
      it('prints the name, the group, the number, the edition and the percent', () => {
        const t = text(svg);
        expect(t).toContain(card.name);
        expect(t).toContain(card.group ?? '');
        expect(t).toContain(card.num);
        expect(t).toContain(`EDITION 0${RARITIES.indexOf(r) + 1}`);
        expect(t).toContain(RARITY_LABEL[r].toUpperCase());
        expect(svg).toContain(`>${ODDS[r]}%<`);
      });
      it('prints no role, no debut date and no sound wave', () => {
        expect(svg).not.toContain(String(card.debutYear));
        expect(text(svg)).not.toMatch(/debut|captain|leader|vocal|rapper|dancer|main |lead /i);
        expect(html).not.toMatch(/wave/i);
      });
      it('prints a year on Era only', () => {
        if (r === 'SR') {
          expect(svg).toContain('kd3-era');
          expect(svg).toContain('>2024<');
        } else {
          expect(svg).not.toContain('kd3-era');
          expect(svg).not.toMatch(/>(19|20)\d\d</);
        }
      });
      it('reads the share of pulls of the edition, not the chance of getting this idol', () => {
        const label = /aria-label="([^"]*)"/.exec(svg)?.[1] ?? '';
        expect(label).toBe(`${card.name}, ${card.group}, ${RARITY_LABEL[r]} edition, ${card.num}. ${ODDS[r]}% of pulls are ${RARITY_LABEL[r]} cards.`);
        expect(label).not.toMatch(/chance of (getting|pulling)/i);
      });
      it('keeps the photo whole in its window: the stored file, no zoom, no cut', () => {
        expect(html).toContain('class="c-photo"');
        expect(html).not.toContain('--zs');
        expect(html).toContain('src="/test/a.webp"');
      });
    });
  }

  it('takes the percent from ODDS, never from a typed number', () => {
    for (const r of RARITIES) expect(oddsText(r)).toBe(`${ODDS[r]}%`);
    const src = fs.readFileSync(new URL('./card-design3.tsx', import.meta.url), 'utf8');
    expect(src).not.toMatch(/\b(60|24|10|4\.5|1\.2|0\.3)%/);
    expect(src).toContain('ODDS[r]');
  });

  it('draws the edition in its own colours (inks of the prototype)', () => {
    expect(inksOf('C')['--ac']).toBe('#F4FF3A');
    expect(inksOf('UR')['--ac']).toBe('#FFD66B');
    expect(inksOf('UR')['--gl']).toBe('#FFA531');
    for (const r of RARITIES) expect(on(SIX[RARITIES.indexOf(r)]!)).toContain('--dk:');
  });

  it('has a gradient for every name, drawn once per page', () => {
    const d = renderToStaticMarkup(createElement(Design3Defs));
    for (const r of RARITIES) expect(d).toContain(`id="kd3-n-${r}"`);
    expect(on(SIX[0]!)).not.toContain('<linearGradient');
  });

  it('prints Missing in place of the number on a missing card', () => {
    const svg = svgOf(on(SIX[2]!, { missing: true }));
    expect(svg).toContain('>Missing<');
    expect(svg).not.toContain(SIX[2]!.num + '<');
  });
});

describe('edge cases', () => {
  it('draws every one of them without a photo error, with the one stylesheet and its words', () => {
    for (const c of EDGE) {
      const html = on(c);
      expect(html, c.name).toContain('kd3-frame');
      expect(text(svgOf(html)), c.name).toContain(c.name);
    }
  });
  it('says Soloist for an idol with no group, Group for a group, the type for an event', () => {
    expect(text(svgOf(on(EDGE[1]!)))).toContain('Soloist');
    expect(text(svgOf(on(EDGE[3]!)))).toContain('Group');
    expect(text(svgOf(on(EDGE[4]!)))).toContain('Award show');
    expect(text(svgOf(on(EDGE[6]!)))).toContain('Group \u00B7 1/2');
  });
  it('keeps the drawn art for a card with no photo (no image tag)', () => {
    expect(on(EDGE[2]!)).not.toContain('class="c-photo"');
    expect(on(EDGE[2]!)).toContain('c-mono');
    expect(on(EDGE[5]!)).toContain('c-soon');
  });
  it('fits a long name and a long group in their plates', () => {
    const long = 'Manon Bannerman';
    expect(textWidth(long, 'name', fitSize(long, 'name', 560, 92))).toBeLessThanOrEqual(560.5);
    const g = 'A Group With A Very Long Name';
    expect(textWidth(g, 'tech', fitSize(g, 'tech', 334, 56, 0.035), 0.035)).toBeLessThanOrEqual(334.5);
    expect(fitSize('Yeji', 'name', 760, 96)).toBe(96);
  });
  it('counts a letter the table does not know as the widest one', () => {
    expect(textWidth('\u9EC4', 'name', 100)).toBeGreaterThan(textWidth('i', 'name', 100));
  });
});

describe('the three sizes of the stylesheet', () => {
  const css = read('d3.css');
  const frame = (ed: string, width: number): string => {
    let file = `${ed}-360.webp`;
    for (const [max, tag] of [[260, '170'], [130, '95']] as const) {
      const block = new RegExp(`@container kbc \\(max-width:${max}px\\)\\{([\\s\\S]*?)\\n\\}`).exec(css)?.[1] ?? '';
      if (width <= max) file = new RegExp(`\\.kd3-${ed} \\.kd3-frame\\{background-image:url\\("frames/(${ed}-${tag}\\.webp)"\\)`).exec(block)?.[1] ?? 'MISSING';
    }
    return file;
  };
  for (const r of RARITIES) {
    for (const [w, tag] of [[360, '360'], [170, '170'], [95, '95']] as const) {
      it(`${RARITY_LABEL[r]} at ${w} px loads its ${tag} frame, which exists`, () => {
        const f = frame(r, w);
        expect(f).toBe(`${r}-${tag}.webp`);
        expect(size(`frames/${f}`)).toBeGreaterThan(1000);
      });
    }
  }
  it('drops the micro print on a small card and keeps the name', () => {
    const small = /@container kbc \(max-width:120px\)\{([\s\S]*?)\n\}/.exec(css)?.[1] ?? '';
    expect(small).toContain('.kd3 .kd3-full{display:none}');
    expect(small).not.toMatch(/\.kd3-nmg\{display:none/);
  });
  it('uses no photo of a person and no ray', () => {
    expect(css).not.toMatch(/conic-gradient|repeating-conic|sunburst|rays/i);
  });
});

describe('the committed assets', () => {
  it('keeps every frame under the budgets: 120 kB at 360, 40 kB at 170, 20 kB at 95', () => {
    for (const r of RARITIES) {
      expect(size(`frames/${r}-360.webp`), `${r} 360`).toBeLessThanOrEqual(120_000);
      expect(size(`frames/${r}-170.webp`), `${r} 170`).toBeLessThanOrEqual(40_000);
      expect(size(`frames/${r}-95.webp`), `${r} 95`).toBeLessThanOrEqual(20_000);
    }
  });
  it('CARDS-V4: keeps the frame and the backdrop of a card TOGETHER under the same budgets', () => {
    for (const r of RARITIES) {
      for (const [tag, cap] of [['360', 120_000], ['170', 40_000], ['95', 20_000]] as const) {
        expect(size(`frames/${r}-${tag}.webp`) + size(`backdrops/${r}-${tag}.webp`), `${r} ${tag}`).toBeLessThanOrEqual(cap);
      }
    }
  });
  it('commits no photo of a person: only frames, backdrops, the two backs, fonts and the stylesheet', () => {
    const all = (d: string): string[] => fs.readdirSync(new URL(d, PUB), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? all(`${d}${e.name}/`) : [`${d}${e.name}`]));
    const files = all('');
    expect(files.filter((f) => f.startsWith('frames/')).every((f) => /^frames\/(C|U|R|SR|UR|L)-(360|170|95)\.webp$/.test(f))).toBe(true);
    // CARDS-V4: the WebGL foil and its maps are gone (brief point 4); the backdrop under the person and the back of the card come in, three and two sizes: still no photo.
    expect(files.filter((f) => f.startsWith('backdrops/')).every((f) => /^backdrops\/(C|U|R|SR|UR|L)-(360|170|95)\.webp$/.test(f))).toBe(true);
    expect(files.filter((f) => f.startsWith('backdrops/'))).toHaveLength(18);
    expect(files.filter((f) => !f.startsWith('frames/') && !f.startsWith('fonts/') && !f.startsWith('backdrops/')).sort()).toEqual(['back/back-170.webp', 'back/back-360.webp', 'd3.css']);
  });
  it('keeps the three OFL licences next to the fonts, and Saira unmodified', () => {
    for (const f of ['OFL-kumar-one.txt', 'OFL-genos.txt', 'OFL-saira-semi-condensed.txt']) expect(size(`fonts/${f}`)).toBeGreaterThan(1000);
    const h = createHash('sha256').update(fs.readFileSync(new URL('fonts/SairaSemiCondensed-SemiBold.woff2', PUB))).digest('hex');
    expect(h).toBe('2c55a397b6bf357e52d3ddb64d3815e6c4d47e3052d021e772b71d8bee3f3d6f');
  });
  it('writes no dash and no ellipsis character in the stylesheet or the component', () => {
    for (const s of [read('d3.css'), fs.readFileSync(new URL('./card-design3.tsx', import.meta.url), 'utf8')]) expect(s).not.toMatch(/[\u2013\u2014\u2026]/);
  });
});

describe('the flag off', () => {
  const g = golden as Record<string, string>;
  const render = (c: SlimCard, k: string, provider: boolean): string => {
    const props: Omit<Props, 'card'> = k === 'live' ? { live: true } : k === 'missing' ? { missing: true, numberLine: 'S1 \u00B7 042/1050', era: true } : {};
    const el = createElement(CardFront, { card: c, ...props });
    return renderToStaticMarkup(provider ? wrap(false, el) : el);
  };
  it('draws every card as before the lot, byte for byte (golden made from the code of before)', () => {
    let n = 0;
    for (const c of [...SIX, ...EDGE]) {
      for (const k of ['plain', 'live', 'missing']) {
        const want = g[`${c.n}:${k}`];
        expect(want, `${c.n}:${k}`).toBeTruthy();
        expect(render(c, k, false)).toBe(want);
        expect(render(c, k, true)).toBe(want);
        n++;
      }
    }
    expect(n).toBe(39);
  });
  it('adds no class, no link and no new element', () => {
    for (const c of SIX) {
      const html = render(c, 'plain', true);
      expect(html).not.toMatch(/kd3|cards-d3|<link/);
    }
  });
});
