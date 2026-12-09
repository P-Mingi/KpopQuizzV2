import sharp from 'sharp';
import { describe, expect, it } from 'vitest';

import { pngSize, renderCanvaPng, renderJpeg, renderPng, RenderRefused } from './render';
import { SAMPLES } from './samples';
import { SLOT_HOLES } from './slots';
import { TEMPLATE_SIZE, type TemplateInput } from './types';

const ALL = Object.entries(SAMPLES) as [string, TemplateInput][];

async function code(p: Promise<unknown>): Promise<string | undefined> {
  try {
    await p;
  } catch (e) {
    return e instanceof RenderRefused ? e.code : `other: ${String(e)}`;
  }
  return undefined;
}

describe('every template renders at its own size', () => {
  it.each(ALL)('%s', async (_name, spec) => {
    const png = await renderPng(spec);
    expect(pngSize(png)).toEqual(TEMPLATE_SIZE[spec.template]);
    const jpg = await renderJpeg(spec);
    expect(jpg[0]).toBe(0xff);
    expect(jpg[1]).toBe(0xd8);
    const meta = await sharp(jpg).metadata();
    expect({ width: meta.width, height: meta.height }).toEqual(TEMPLATE_SIZE[spec.template]);
    expect(meta.hasAlpha).toBe(false);
  }, 30000);
});

describe('refusals', () => {
  it('a birth field, at any depth', async () => {
    const bad = { ...SAMPLES.dleHints, input: { ...SAMPLES.dleHints.input, hints: { ...SAMPLES.dleHints.input.hints, birthYear: 'x' } } } as never;
    expect(await code(renderPng(bad))).toBe('forbidden_field');
    const bad2 = { ...SAMPLES.birthday, input: { ...SAMPLES.birthday.input, born: 'x' } } as never;
    expect(await code(renderPng(bad2))).toBe('forbidden_field');
  });
  it('the answer of the day', async () => {
    const bad = { ...SAMPLES.dleHints, input: { ...SAMPLES.dleHints.input, answerOfDay: 'x' } } as never;
    expect(await code(renderPng(bad))).toBe('forbidden_field');
  });
  it('no Kpopdle post when the idol is a minor or the age is unknown', async () => {
    for (const idolIsMinor of [true, null]) {
      const bad = { ...SAMPLES.dleHints, input: { ...SAMPLES.dleHints.input, idolIsMinor } } as never;
      expect(await code(renderPng(bad))).toBe('dle_minor_day');
      const bad2 = { ...SAMPLES.dleStory, input: { ...SAMPLES.dleStory.input, idolIsMinor } } as never;
      expect(await code(renderPng(bad2))).toBe('dle_minor_day');
    }
  });
  it('a photo given as a link', async () => {
    const bad = { ...SAMPLES.newsCover, input: { ...SAMPLES.newsCover.input, slot: { mode: 'photo', photo: { dataUri: 'https://example.org/a.jpg', credit: 'x' } } } } as never;
    expect(await code(renderPng(bad))).toBe('render_input_url');
  });
  it('a photo without its credit', async () => {
    const png = await sharp({ create: { width: 4, height: 4, channels: 3, background: '#888' } }).png().toBuffer();
    const bad = { ...SAMPLES.birthday, input: { ...SAMPLES.birthday.input, slot: { mode: 'photo', photo: { dataUri: `data:image/png;base64,${png.toString('base64')}`, credit: null } } } } as never;
    expect(await code(renderPng(bad))).toBe('credit_missing');
  });
  it('an em dash, en dash, ellipsis or emoji in a card text', async () => {
    for (const t of ['a \u2014 b', 'a \u2013 b', 'wait\u2026', 'wait...', 'hi \u{1F600}']) {
      const bad = { ...SAMPLES.newsCover, input: { ...SAMPLES.newsCover.input, headline: t } } as never;
      expect(await code(renderPng(bad))).toBe('forbidden_text');
    }
  });
});

describe('Canva export: the image slot is transparent', () => {
  it.each(['newsCover', 'explainerCover', 'birthday'] as const)('%s', async (key) => {
    const base = SAMPLES[key] as TemplateInput & { input: { slot: unknown } };
    const spec = { ...base, input: { ...base.input, slot: { mode: 'transparent' } } } as TemplateInput;
    const out = await renderCanvaPng(spec);
    const { data, info } = await sharp(out).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    expect({ width: info.width, height: info.height }).toEqual(TEMPLATE_SIZE[spec.template]);
    const h = SLOT_HOLES[spec.template]!;
    const alphaAt = (x: number, y: number): number => data[(Math.round(y) * info.width + Math.round(x)) * 4 + 3]!;
    // the middle of the hole is fully transparent
    expect(alphaAt(h.cx ?? h.x + h.width / 2, h.cy ?? h.y + h.height / 2)).toBe(0);
    // a point of the card outside the hole is opaque
    expect(alphaAt(2, 2)).toBe(255);
  }, 30000);
});
