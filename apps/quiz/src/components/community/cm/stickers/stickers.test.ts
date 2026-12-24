// COMMUNITY-V2 CM-3b: server-rendered checks of the picker, the unlock moment, the message and the files (no DOM library here: renderToStaticMarkup).

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { STICKERS, STICKER_IDS, applySync, parseStickerList } from '@/lib/community/stickers/catalogue';
import { StickerImage } from './sticker-image';
import { StickerMessage } from './sticker-message';
import { StickerPickerBody } from './sticker-picker';
import { StickerSlot } from './sticker-slot';

import type { StickerProgress, StickerState } from '@/lib/community/stickers/catalogue';

const html = (el: React.ReactElement): string => renderToStaticMarkup(el);
const noop = (): void => {};
const base = { onPick: () => ({ ok: true as const }), onClose: noop };
const states = (open: string[] = []): StickerState[] => parseStickerList({ stickers: STICKERS.map((s) => ({ id: s.id, unlocked: s.rule === null || open.includes(s.id), is_new: false })) })!;

describe('StickerPickerBody', () => {
  it('lists Yours then Locked, with a real count, a lock on each locked tile and no bar without a number', () => {
    const out = html(h(StickerPickerBody, { ...base, states: states(['jamming']) }));
    expect(out).toContain('Yours \u00b7 9 of 16');
    expect(out).toContain('Locked \u00b7 play to unlock');
    expect((out.match(/class="cms-tile"/g) ?? []).length).toBe(9);
    expect((out.match(/cms-tile is-locked/g) ?? []).length).toBe(7);
    expect((out.match(/class="cms-lock"/g) ?? []).length).toBe(7);
    expect(out).not.toContain('cms-prog');
    expect(out).not.toContain(' of 3<');
    expect(out).toContain('Earned by playing, kept forever, never sold.');
    expect(out).toContain('aria-label="Fighting!, locked"');
    expect(out).toContain('aria-label="Hi"');
  });
  it('draws a bar and "2 of 3" for a locked sticker only when the server gave the number', () => {
    const progress: Partial<Record<string, StickerProgress>> = { 'lightstick-wave': { have: 2, need: 3 } };
    const out = html(h(StickerPickerBody, { ...base, states: states(), progress }));
    expect(out).toContain('2 of 3');
    expect(out).toContain('style="width:66%"');
    expect((out.match(/cms-prog/g) ?? []).length).toBe(1);
  });
  it('a locked tile, once tapped, says how to get it', () => {
    const out = html(h(StickerPickerBody, { ...base, states: states(), initialInfo: 'fighting' }));
    expect(out).toContain('Finish 5 different quizzes.');
    expect(out).toContain('aria-pressed="true"');
  });
  it('after a sync every sticker is open and the Locked group is gone', () => {
    const all = applySync(states(), { unlocked: STICKERS.filter((s) => s.rule).map((s) => s.id), progress: {} });
    const out = html(h(StickerPickerBody, { ...base, states: all }));
    expect(out).toContain('Yours \u00b7 16 of 16');
    expect(out).not.toContain('Locked');
  });
  it('loading, and failed with Try again', () => {
    expect(html(h(StickerPickerBody, { ...base, states: null }))).toContain('Loading stickers');
    const f = html(h(StickerPickerBody, { ...base, states: null, failed: true, onRetry: noop }));
    expect(f).toContain('Stickers did not load.');
    expect(f).toContain('Try again');
    expect(f).not.toContain('Loading stickers');
  });
  it('the pictures are the static WebP, decorative in the tiles, never an inline payload', () => {
    const out = html(h(StickerPickerBody, { ...base, states: states() }));
    expect((out.match(/\/community\/stickers\/[a-z-]+\.webp/g) ?? []).length).toBe(16);
    expect(out).toContain('alt=""');
    expect(out).not.toContain('dangerouslySetInnerHTML');
  });
});

describe('StickerMessage', () => {
  it('draws the picture alone with a plain alt text: no bubble, no text', () => {
    const out = html(h(StickerMessage, { message: { kind: 'sticker', embed: { kind: 'sticker', id: 'champion' } } }));
    expect(out).toContain('champion.webp');
    expect(out).toContain('alt="Sticker: Black rabbit wearing a crown and holding a golden trophy"');
    expect(out).toContain('width="120"');
    expect(out).not.toContain('cmc-bub');
  });
  it('draws nothing for an id outside the list, a wrong kind or a missing embed', () => {
    for (const m of [{ kind: 'sticker', embed: { kind: 'sticker', id: 'zzz' } }, { kind: 'text', embed: { kind: 'sticker', id: 'hi' } }, { kind: 'sticker', embed: null }]) expect(html(h(StickerMessage, { message: m }))).toBe('');
  });
  it('StickerImage escapes nothing it was not given: the alt comes from the closed list', () => {
    expect(html(h(StickerImage, { id: 'hi' }))).toContain('alt="Sticker: Black rabbit waving hello"');
  });
});

describe('StickerSlot', () => {
  it('is one labelled button, closed by default, and draws no picker until opened', () => {
    const out = html(h(StickerSlot, { transport: { list: async () => [], sync: async () => ({ unlocked: [], progress: {} }), seen: async () => {} }, send: () => ({ ok: true as const }) }));
    expect(out).toContain('aria-label="Stickers"');
    expect(out).toContain('aria-expanded="false"');
    expect(out).not.toContain('sticker-picker');
  });
});

describe('files and laws', () => {
  const pub = join(__dirname, '../../../../../public/community/stickers');
  const dir = __dirname;
  it('one WebP per sticker, 120 px, with alpha, and the whole set is small', () => {
    const files = readdirSync(pub).sort();
    expect(files).toEqual([...STICKER_IDS].map((i) => `${i}.webp`).sort());
    let total = 0;
    for (const f of files) {
      const b = readFileSync(join(pub, f));
      total += b.length;
      expect(b.subarray(0, 4).toString()).toBe('RIFF');
      expect(b.subarray(8, 12).toString()).toBe('WEBP');
      expect(b.subarray(12, 16).toString(), f).toBe('VP8X');
      expect(b[20]! & 0x10, `${f} alpha flag`).toBe(0x10);
      expect(1 + b.readUIntLE(24, 3), f).toBe(120);
      expect(1 + b.readUIntLE(27, 3), f).toBe(120);
      expect(statSync(join(pub, f)).size).toBeLessThan(12_000);
    }
    expect(total).toBeLessThan(160_000);
  });
  it('no dash, ellipsis, emoji, innerHTML or character name in the sticker code', () => {
    const bad = new RegExp(`[${String.fromCharCode(0x2013)}${String.fromCharCode(0x2014)}${String.fromCharCode(0x2026)}]|\\p{Extended_Pictographic}`, 'u');
    const files = [...readdirSync(dir).filter((f) => /\.tsx?$/.test(f) && !f.endsWith('.test.ts')).map((f) => join(dir, f)), join(__dirname, '../../../../lib/community/stickers/catalogue.ts'), join(__dirname, '../../../../lib/community/stickers/transport.ts'), join(__dirname, '../../../../styles/community/stickers.css')];
    for (const f of files) {
      const src = readFileSync(f, 'utf8');
      expect(bad.test(src), f).toBe(false);
      expect(src, f).not.toContain('dangerouslySetInnerHTML');
      expect(src, f).not.toMatch(/\b(Solmi|Rewi|Lumi|Nimbo|Notabi|Rewindo|Glowbi|Mopuff)\b/);
    }
  });
});
