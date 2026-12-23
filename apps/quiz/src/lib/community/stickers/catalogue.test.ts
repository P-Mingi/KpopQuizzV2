// COMMUNITY-V2 CM-3b: the sticker catalogue, the reading of the server's answers and the unlock logic.

import { describe, expect, it } from 'vitest';

import {
  STICKERS, STICKER_COUNT, STICKER_IDS, STICKER_RULES, UNLOCK_LINE, applySync, groupStates, isEarned, isFree, isStickerId, parseStickerList, parseStickerSync, progressPct, progressText,
  stickerDef, stickerEmbed, stickerIdOf, stickerSrc,
} from './catalogue';

describe('the closed list', () => {
  it('holds 16 stickers, 8 free and 8 to earn, each rule used once, ids unique and well formed', () => {
    expect(STICKER_COUNT).toBe(16);
    expect(new Set(STICKER_IDS).size).toBe(16);
    expect(STICKERS.filter((s) => s.rule === null)).toHaveLength(8);
    const earned = STICKERS.filter((s) => s.rule !== null);
    expect(earned.map((s) => s.rule).sort()).toEqual([...STICKER_RULES].sort());
    for (const s of STICKERS) expect(s.id).toMatch(/^[a-z][a-z0-9-]{1,39}$/);
  });
  it('a rule has a threshold of at least 1 and a free sticker has none (as the table constraint says)', () => {
    for (const s of STICKERS) { expect(s.rule === null).toBe(s.threshold === null); if (s.threshold !== null) expect(s.threshold).toBeGreaterThanOrEqual(1); }
  });
  it('keeps the unlock values of the rules', () => {
    const t = Object.fromEntries(STICKERS.map((s) => [s.id, s.threshold]));
    expect(t).toMatchObject({ 'so-close': 1, fighting: 5, 'lightstick-wave': 3, jamming: 3, sleepy: 3, shocked: 1, 'side-eye': 1, champion: 10 });
  });
  it('every sticker to earn has a label and a line for the unlock moment', () => {
    for (const s of STICKERS) { expect(s.label.length).toBeGreaterThan(0); if (s.rule) expect(UNLOCK_LINE[s.id]).toBeTruthy(); }
  });
  it('alt texts are plain: no character name, no Bunny, no dash, no ellipsis, no emoji, 100 characters at most', () => {
    const bad = new RegExp(`[${String.fromCharCode(0x2013)}${String.fromCharCode(0x2014)}${String.fromCharCode(0x2026)}]|\\p{Extended_Pictographic}`, 'u');
    for (const s of STICKERS) {
      expect(s.alt, s.id).not.toMatch(/bunny|solmi|rewi|lumi|nimbo|notabi|rewindo|glowbi|mopuff/i);
      expect(bad.test(s.alt + s.name + s.label), s.id).toBe(false);
      expect(s.alt.length).toBeGreaterThan(5); expect(s.alt.length).toBeLessThanOrEqual(100);
    }
    expect(new Set(STICKERS.map((s) => s.alt)).size).toBe(16);
  });
  it('the source of a sticker is a static WebP under /community/stickers', () => {
    expect(stickerSrc('gg')).toMatch(/\/community\/stickers\/gg\.webp$/);
  });
});

describe('the sticker message', () => {
  it('the embed is the id and nothing else', () => { expect(stickerEmbed('gg')).toEqual({ kind: 'sticker', id: 'gg' }); });
  it('reads the id of a sticker message and nothing from anything else', () => {
    expect(stickerIdOf({ kind: 'sticker', embed: { kind: 'sticker', id: 'hi' } })).toBe('hi');
    expect(stickerIdOf({ kind: 'text', embed: { kind: 'sticker', id: 'hi' } })).toBeNull();
    expect(stickerIdOf({ kind: 'sticker', embed: null })).toBeNull();
    expect(stickerIdOf({ kind: 'sticker' })).toBeNull();
    expect(stickerIdOf({ kind: 'sticker', embed: { kind: 'quiz', id: 'hi' } })).toBeNull();
    expect(stickerIdOf({ kind: 'sticker', embed: { kind: 'sticker', id: '../x' } })).toBeNull();
    expect(stickerIdOf({ kind: 'sticker', embed: ['sticker'] })).toBeNull();
    expect(isStickerId('constructor')).toBe(false);
  });
});

describe('unlock logic', () => {
  it('a rule is earned exactly at its threshold', () => {
    for (const s of STICKERS) {
      if (s.threshold === null) { expect(isFree(s.id)).toBe(true); expect(isEarned(s.id, 0)).toBe(true); continue; }
      expect(isEarned(s.id, s.threshold - 1), s.id).toBe(false);
      expect(isEarned(s.id, s.threshold), s.id).toBe(true);
      expect(isEarned(s.id, s.threshold + 7), s.id).toBe(true);
    }
  });
  const listOf = (open: string[], news: string[] = []): unknown => ({ stickers: STICKERS.map((s) => ({ id: s.id, unlocked: s.rule === null || open.includes(s.id), is_new: news.includes(s.id) })) });
  it('a guest or a new member has the 8 free ones open and the 8 others locked', () => {
    const st = parseStickerList(listOf([]))!;
    expect(st).toHaveLength(16);
    expect(groupStates(st).open).toHaveLength(8);
    expect(groupStates(st).locked.map((s) => s.id)).toEqual(['so-close', 'fighting', 'lightstick-wave', 'jamming', 'sleepy', 'shocked', 'side-eye', 'champion']);
  });
  it('a free sticker is open even if the server says nothing about it, a locked one needs the server to say so', () => {
    const st = parseStickerList({ stickers: [{ id: 'fighting', unlocked: true, is_new: true }, { id: 'jamming', unlocked: 'yes' }, { id: 'nope', unlocked: true }] })!;
    const by = Object.fromEntries(st.map((s) => [s.id, s]));
    expect(by.hi!.unlocked).toBe(true);
    expect(by.fighting).toMatchObject({ unlocked: true, isNew: true });
    expect(by.jamming!.unlocked).toBe(false);
    expect(st).toHaveLength(16);
  });
  it('refuses an answer that is not a list', () => {
    for (const bad of [null, 3, 'x', [], {}, { stickers: 'x' }]) expect(parseStickerList(bad)).toBeNull();
  });
  it('reads the sync: new ids from the list only, never a free one, progress clamped to the threshold, an unknown id dropped', () => {
    const s = parseStickerSync({ unlocked: ['fighting', 'fighting', 'hi', 'zzz', 3], progress: { jamming: { have: 2, need: 99 }, sleepy: { have: 40, need: 3 }, champion: { have: -2 }, hi: { have: 1 }, zzz: { have: 1 }, shocked: { have: 'x' } } })!;
    expect(s.unlocked).toEqual(['fighting']);
    expect(s.progress).toEqual({ jamming: { have: 2, need: 3 }, sleepy: { have: 3, need: 3 }, champion: { have: 0, need: 10 } });
    expect(parseStickerSync(null)).toBeNull();
    expect(parseStickerSync({})).toEqual({ unlocked: [], progress: {} });
  });
  it('a sync opens the new ids and marks them new, and never takes an unlock back', () => {
    const st = parseStickerList(listOf(['jamming']))!;
    const after = applySync(st, { unlocked: ['fighting'], progress: {} });
    const by = Object.fromEntries(after.map((s) => [s.id, s]));
    expect(by.fighting).toMatchObject({ unlocked: true, isNew: true });
    expect(by.jamming!.unlocked).toBe(true);
    expect(applySync(after, { unlocked: [], progress: {} }).filter((s) => s.unlocked)).toHaveLength(10);
    expect(stickerDef('fighting').threshold).toBe(5);
  });
  it('progress shows only a real number: no number, no bar', () => {
    expect(progressPct(undefined)).toBeNull();
    expect(progressText(undefined)).toBeNull();
    expect(progressPct({ have: 0, need: 3 })).toBe(0);
    expect(progressPct({ have: 2, need: 3 })).toBe(66);
    expect(progressPct({ have: 3, need: 3 })).toBe(99);
    expect(progressText({ have: 2, need: 3 })).toBe('2 of 3');
  });
});
