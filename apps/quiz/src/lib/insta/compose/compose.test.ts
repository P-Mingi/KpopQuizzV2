import sharp from 'sharp';
import { describe, expect, it } from 'vitest';

import { lintCaption } from '../captions/captions';
import { assertRenderable } from '../render/render';
import { buildCanvaFiles, buildKitFiles } from './kit';
import { allowedPrinted, compose, composeCaption, hashtagsOf, nLines, twoLines } from './compose';
import { ComposeRefused } from './errors';
import { photoFromAsset, imageCreditOf } from './photo';
import { crc32, makeZip } from './zip';
import { ARTICLE, BIRTHDAY, DEBATE, EXPLAINER, KPOPDLE, QUIZ, like } from './fixtures';

import type { InstaAssetRow } from '../rows';
import type { ComposeCode } from './errors';

function codeOf(fn: () => unknown): ComposeCode | undefined {
  try { fn(); } catch (e) { return e instanceof ComposeRefused ? e.code : undefined; }
  return undefined;
}

const MODE = { mode: 'preview' } as const;

describe('compose: every post type gives slides lane B accepts', () => {
  it.each([
    ['quiz', like('quiz', QUIZ, 'carousel'), 6],
    ['kpopdle post', like('kpopdle', KPOPDLE), 1],
    ['kpopdle story', like('kpopdle', KPOPDLE, 'story'), 1],
    ['article', like('article', ARTICLE), 1],
    ['explainer', like('explainer', EXPLAINER, 'carousel'), 3],
    ['birthday', like('birthday', BIRTHDAY, 'story'), 1],
    ['debate', like('debate', DEBATE, 'story'), 1],
  ] as const)('%s', (_n, post, count) => {
    const { slides } = compose(post, MODE);
    expect(slides).toHaveLength(count);
    for (const s of slides) expect(() => assertRenderable(s.spec)).not.toThrow();
  });
});

describe('compose: quiz', () => {
  it('uses the colour of the post over the payload, keeps the group hub path', () => {
    const { slides } = compose(like('quiz', QUIZ, 'carousel', { color: 'teal' }), MODE);
    const cover = slides[0]!.spec;
    expect(cover.template).toBe('quiz-cover');
    if (cover.template === 'quiz-cover') {
      expect(cover.input.colourway).toBe('teal');
      expect(cover.input.path).toBe('kpopquiz.org/illit-quiz');
      expect(cover.input.questionCount).toBe(4);
    }
  });
  it('the player percentage comes from the payload, null drops the line', () => {
    const last = compose(like('quiz', QUIZ, 'carousel'), MODE).slides.at(-1)!.spec;
    if (last.template === 'quiz-answers') expect(last.input.playerPct).toEqual({ printed: '63%', questionNo: 3 });
    const none = { ...QUIZ, answers: QUIZ.answers.map((a) => ({ ...a, playerPercent: null })) };
    const last2 = compose(like('quiz', none, 'carousel'), MODE).slides.at(-1)!.spec;
    if (last2.template === 'quiz-answers') expect(last2.input.playerPct).toBeNull();
  });
  it('refuses a question with 3 options', () => {
    const bad = { ...QUIZ, questions: [{ ...QUIZ.questions[0]!, options: ['a', 'b', 'c'] }] };
    expect(codeOf(() => compose(like('quiz', bad, 'carousel'), MODE))).toBe('options_count');
  });
  it('refuses a payload of another type', () => {
    expect(codeOf(() => compose(like('quiz', ARTICLE, 'carousel'), MODE))).toBe('payload_mismatch');
  });
});

describe('compose: kpopdle', () => {
  it('refuses a missing hint, an unknown age and a minor', () => {
    expect(codeOf(() => compose(like('kpopdle', { ...KPOPDLE, hints: { ...KPOPDLE.hints, agency: null } }), MODE))).toBe('hint_missing');
    expect(codeOf(() => compose(like('kpopdle', { ...KPOPDLE, idolIsMinor: null }), MODE))).toBe('idol_age_unknown');
    expect(codeOf(() => compose(like('kpopdle', { ...KPOPDLE, idolIsMinor: true }), MODE))).toBe('idol_age_unknown');
    const { idolIsMinor: _drop, ...noAge } = KPOPDLE;
    expect(codeOf(() => compose(like('kpopdle', noAge), MODE))).toBe('idol_age_unknown');
  });
  it('passes only the five allowed hints', () => {
    const s = compose(like('kpopdle', KPOPDLE), MODE).slides[0]!.spec;
    if (s.template === 'dle-hints') expect(Object.keys(s.input.hints).sort()).toEqual(['agency', 'debutYear', 'generation', 'groupSize', 'position']);
  });
});

describe('compose: the image slot by mode', () => {
  const art = like('article', ARTICLE);
  const slotOf = (mode: 'preview' | 'kit' | 'canva', photo?: { dataUri: string; credit: string }) => {
    const s = compose(art, { mode, photo: photo ?? null }).slides[0]!.spec;
    return s.template === 'news-cover' ? s.input.slot.mode : 'x';
  };
  it('preview shows the placeholder, canva a transparent slot, the kit needs a photo', () => {
    expect(slotOf('preview')).toBe('placeholder');
    expect(slotOf('canva')).toBe('transparent');
    expect(codeOf(() => compose(art, { mode: 'kit' }))).toBe('image_missing');
    expect(slotOf('kit', { dataUri: 'data:image/jpeg;base64,AAAA', credit: 'Photo: A' })).toBe('photo');
  });
  it('a birthday without photo is the text version, never the placeholder', () => {
    const b = like('birthday', BIRTHDAY, 'story');
    for (const mode of ['preview', 'kit'] as const) {
      const s = compose(b, { mode }).slides[0]!.spec;
      if (s.template === 'birthday') expect(s.input.slot.mode).toBe('none');
    }
  });
  it('an article with an empty title is refused', () => {
    expect(codeOf(() => compose(like('article', { ...ARTICLE, title: '' }), MODE))).toBe('empty_text');
  });
});

describe('compose: birthday carries a day and a month only', () => {
  it('prints a day-month label and warns about the unfinished boards', () => {
    const r = compose(like('birthday', BIRTHDAY, 'story', { template: 'bday-3-neon' }), MODE);
    const s = r.slides[0]!.spec;
    if (s.template === 'birthday') expect(s.input.dayMonth).toBe('7 December');
    expect(r.warnings).toHaveLength(1);
    expect(JSON.stringify(r.slides)).not.toMatch(/\b(19|20)\d\d\b/);
  });
});

describe('helpers', () => {
  it('twoLines balances, nLines gives exactly n lines', () => {
    expect(twoLines('Pre-release single')).toBe('Pre-release\nsingle');
    expect(twoLines('Album')).toBe('Album');
    expect(nLines('What is a K-pop comeback', 3)).toHaveLength(3);
    expect(nLines('Comeback', 3)).toEqual(['Comeback', '', '']);
  });
});

describe('captions', () => {
  it.each([
    ['quiz', like('quiz', QUIZ, 'carousel')],
    ['kpopdle', like('kpopdle', KPOPDLE)],
    ['article', like('article', ARTICLE)],
    ['explainer', like('explainer', EXPLAINER, 'carousel')],
    ['birthday', like('birthday', BIRTHDAY, 'story')],
    ['debate', like('debate', DEBATE, 'story')],
  ] as const)('%s default caption passes the lint with the payload figures', (_n, post) => {
    const c = composeCaption(post);
    expect(() => lintCaption(c.text, allowedPrinted(post))).not.toThrow();
    expect(hashtagsOf(c.text).length).toBeLessThanOrEqual(5);
  });
  it('a figure in the owner\'s own title is accepted, a figure typed from nowhere is refused', () => {
    const post = like('article', { ...ARTICLE, title: 'MIRA takes her 3rd trophy' });
    const c = composeCaption(post);
    expect(c.text).toContain('3rd');
    expect(() => lintCaption(c.text, allowedPrinted(post))).not.toThrow();
    expect(() => lintCaption(`${c.text}\n\n777 fans`, allowedPrinted(post))).toThrow();
  });
  it('the birthday caption names the day and month, never a year', () => {
    const c = composeCaption(like('birthday', BIRTHDAY, 'story'));
    expect(c.text).toContain('7 December');
    expect(c.text).not.toMatch(/\b(19|20)\d\d\b/);
  });
});

describe('zip', () => {
  it('writes a readable archive with the right checksums', () => {
    const zip = makeZip([{ name: 'a.txt', bytes: Buffer.from('hello') }, { name: 'b.bin', bytes: Buffer.from([1, 2, 3]) }]);
    expect(zip.readUInt32LE(0)).toBe(0x04034b50);
    expect(zip.readUInt16LE(zip.length - 12)).toBe(2);
    expect(crc32(Buffer.from('hello'))).toBe(0x3610a686);
    expect(zip.readUInt32LE(14)).toBe(0x3610a686);
    expect(() => makeZip([{ name: '../x', bytes: Buffer.alloc(0) }])).toThrow();
  });
});

const asset = (over: Partial<InstaAssetRow> = {}): InstaAssetRow => ({
  id: 7, kind: 'owner_upload', file_path: 'uploads/a.jpg', author: 'The Owner', licence: 'owner', source_url: null, commons_title: null, subject_adult: true, width: 10, height: 10, sha256: null,
  verified: true, verified_by: null, verified_at: null, created_by: null, created_at: '2026-12-01T00:00:00Z', ...over,
});
const tiny = (): Promise<Buffer> => sharp({ create: { width: 8, height: 8, channels: 3, background: '#888' } }).jpeg().toBuffer();

describe('photo slot: rights guard', () => {
  it('passes a verified owner photo and a verified CC BY Commons photo, with a version-free credit', async () => {
    const own = await photoFromAsset(asset(), await tiny());
    expect(own.credit).toBe('Photo: The Owner');
    expect(own.dataUri).toMatch(/^data:image\/jpeg;base64,/);
    const cc = asset({ kind: 'commons', licence: 'cc_by', author: 'Some Author', source_url: 'https://commons.wikimedia.org/wiki/File:x.jpg', commons_title: 'File:x.jpg' });
    expect((await photoFromAsset(cc, await tiny())).credit).toBe('Photo: Some Author, CC BY, via Wikimedia Commons');
    expect(imageCreditOf(cc)).toMatchObject({ assetId: 7, kind: 'commons', licence: 'cc_by' });
  });
  it('refuses unverified, minor box unticked, CC BY-SA overlay, owner without author', async () => {
    const bytes = await tiny();
    await expect(photoFromAsset(asset({ verified: false }), bytes)).rejects.toMatchObject({ code: 'asset_unverified' });
    await expect(photoFromAsset(asset({ subject_adult: false }), bytes)).rejects.toMatchObject({ code: 'rights' });
    const sa = asset({ kind: 'commons', licence: 'cc_by_sa', author: 'A', source_url: 'https://commons.wikimedia.org/wiki/File:y.jpg', commons_title: 'File:y.jpg' });
    await expect(photoFromAsset(sa, bytes)).rejects.toMatchObject({ code: 'overlay_not_allowed' });
    await expect(photoFromAsset(asset({ author: ' ' }), bytes)).rejects.toMatchObject({ code: 'rights' });
    await expect(photoFromAsset(asset({ file_path: 'public/idols/x.jpg' }), bytes)).rejects.toMatchObject({ code: 'rights' });
    await expect(photoFromAsset(asset({ kind: 'commons', licence: 'cc_by', author: 'A', source_url: null, commons_title: 'File:z.jpg' }), bytes)).rejects.toMatchObject({ code: 'rights' });
  });
});

describe('photo slot: decode bomb', () => {
  it('refuses a small flat PNG that would decode to more than 40 million pixels', async () => {
    const bomb = await sharp({ create: { width: 7000, height: 7000, channels: 3, background: '#ffffff' } }).png({ compressionLevel: 9 }).toBuffer();
    expect(bomb.length).toBeLessThan(1_000_000);
    await expect(photoFromAsset(asset(), bomb)).rejects.toThrow(/pixel/i);
  }, 30_000);
});

describe('kit and Canva export (real renderer, one cheap card)', () => {
  it('the kit holds a JPEG per slide and the caption; the Canva export PNGs with the caption', async () => {
    const post = like('debate', DEBATE, 'story');
    const slides = compose(post, { mode: 'kit' }).slides;
    const kit = await buildKitFiles({ slides, caption: 'hello #kpop', sticker: 'A / B' });
    expect(kit.map((f) => f.name)).toEqual(['slide-01.jpg', 'caption.txt', 'sticker.txt']);
    expect(kit[0]!.bytes[0]).toBe(0xff);
    const canva = await buildCanvaFiles({ slides: compose(like('birthday', BIRTHDAY, 'story'), { mode: 'canva' }).slides, caption: 'x' });
    expect(canva.map((f) => f.name)).toEqual(['slide-01.png', 'caption.txt']);
    const png = await sharp(Buffer.from(canva[0]!.bytes)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const at = (x: number, y: number): number => png.data[(y * png.info.width + x) * 4 + 3]!;
    expect(at(540, 500)).toBe(0);
    expect(at(10, 10)).toBe(255);
  }, 60000);
});
