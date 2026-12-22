// SOCIAL-1 S1c: the pure checks of the import (picture header, zip reader, draft rules). Every handle, sub, board and text is INVENTED.
import { deflateRawSync } from 'node:zlib';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { checkDraft, checkImport, checkLink, hashtagCount, mediaPath } from './draft';
import { imageInfo } from './image-size';
import { unzip, ZipRefused } from './zip';

import type { MediaFact } from './draft';

const NOW = new Date('2026-12-22T12:00:00Z');
const EM = String.fromCharCode(0x2014);
const EN = String.fromCharCode(0x2013);

/** A JPEG header: SOI, an APP0 of 16 bytes, then SOF0 with the size. Enough for imageInfo, not a viewable picture. */
function jpeg(width: number, height: number): Uint8Array {
  return new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, ...Array(14).fill(0), 0xff, 0xc0, 0x00, 0x11, 0x08, height >> 8, height & 255, width >> 8, width & 255, 0x03, ...Array(9).fill(0)]);
}
function png(width: number, height: number): Uint8Array {
  const b = new Uint8Array(33);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(b.buffer).setUint32(16, width);
  new DataView(b.buffer).setUint32(20, height);
  return b;
}

/** A zip of these files (deflated, or stored when store is true), as a desktop archiver writes it. */
function zip(files: Array<{ path: string; bytes: Uint8Array; store?: boolean }>): Uint8Array {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const f of files) {
    const name = Buffer.from(f.path);
    const data = f.store ? Buffer.from(f.bytes) : deflateRawSync(f.bytes);
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(20, 4); head.writeUInt16LE(f.store ? 0 : 8, 8);
    head.writeUInt32LE(data.length, 18); head.writeUInt32LE(f.bytes.length, 22); head.writeUInt16LE(name.length, 26);
    locals.push(head, name, data);
    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0); cd.writeUInt16LE(20, 6); cd.writeUInt16LE(f.store ? 0 : 8, 10);
    cd.writeUInt32LE(data.length, 20); cd.writeUInt32LE(f.bytes.length, 24); cd.writeUInt16LE(name.length, 28); cd.writeUInt32LE(offset, 42);
    centrals.push(cd, name);
    offset += 30 + name.length + data.length;
  }
  const cdBuf = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(cdBuf.length, 12); end.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...locals, cdBuf, end]));
}

describe('imageInfo', () => {
  it('reads a JPEG and a PNG, and nothing else', () => {
    expect(imageInfo(jpeg(1080, 1350))).toEqual({ mime: 'image/jpeg', width: 1080, height: 1350 });
    expect(imageInfo(png(1000, 1500))).toEqual({ mime: 'image/png', width: 1000, height: 1500 });
    expect(imageInfo(new TextEncoder().encode('GIF89a not a picture we take'))).toBeNull();
    expect(imageInfo(jpeg(1080, 1350).slice(0, 20))).toBeNull();
  });
});

describe('unzip', () => {
  it('reads deflated and stored files, drops folders, hidden files and __MACOSX', async () => {
    const json = new TextEncoder().encode('{"a":1}'.repeat(50));
    const out = await unzip(zip([
      { path: 'drafts/2026-12-28/post-1.json', bytes: json }, { path: 'drafts/2026-12-28/p1.jpg', bytes: jpeg(1080, 1350), store: true },
      { path: '__MACOSX/drafts/._p1.jpg', bytes: new Uint8Array([1]) }, { path: 'drafts/.DS_Store', bytes: new Uint8Array([1]) }, { path: 'drafts/', bytes: new Uint8Array() },
    ]));
    expect(out.map((e) => e.name)).toEqual(['post-1.json', 'p1.jpg']);
    expect(new TextDecoder().decode(out[0]!.bytes)).toBe('{"a":1}'.repeat(50));
    expect(imageInfo(out[1]!.bytes)?.width).toBe(1080);
  });
  it('refuses what is not a zip, and a zip that lies about its size', async () => {
    await expect(unzip(new TextEncoder().encode('hello'))).rejects.toBeInstanceOf(ZipRefused);
    const z = zip([{ path: 'a.json', bytes: new TextEncoder().encode('{"b":2}') }]);
    const lie = Buffer.from(z);
    const cd = lie.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
    lie.writeUInt32LE(999, cd + 24);
    await expect(unzip(new Uint8Array(lie))).rejects.toThrow(/taille/);
  });
});

const PASS = { verdict: 'PASS', at: '2026-12-22', notes: 'ok' };
const ig = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  idempotency_key: '2026-12-28-ig-invented-1', platform: 'instagram', account: 'invented_handle', format: 'carousel', pillar: 'p1', autopilot_level: 1,
  scheduled_at: '2026-12-28T19:00:00+01:00', caption: 'Invented caption #kpop #quiz',
  media: [{ file: 'a.jpg', alt: 'Slide one' }, { file: 'b.jpg', alt: 'Slide two' }],
  link_url: 'https://kpopquiz.org/q/invented-quiz?utm_source=instagram&utm_medium=social&utm_campaign=week-52', guardian_verdict: PASS, ...over,
});
const factsOf = (m: Record<string, Uint8Array>) => (f: string): MediaFact | undefined => (m[f] ? { bytes: m[f]!.length, info: imageInfo(m[f]!) } : undefined);
const FACTS = factsOf({ 'a.jpg': jpeg(1080, 1350), 'b.jpg': jpeg(1080, 1080), 'p.png': png(1080, 1350), 'pin.jpg': jpeg(1000, 1500), 'story.jpg': jpeg(1080, 1920) });

describe('checkDraft', () => {
  it('takes a clean Instagram carousel, with the UTC time and the PASS', () => {
    const c = checkDraft(ig(), 'post-1.json', FACTS, NOW);
    expect(c.reasons).toEqual([]);
    expect(c.post?.scheduled_at).toBe('2026-12-28T18:00:00.000Z');
    expect(c.post?.guardian_verdict).toEqual({ verdict: 'PASS', at: '2026-12-22', notes: 'ok' });
  });
  it.each([
    ['a FAIL of the guardian', { guardian_verdict: { verdict: 'FAIL', notes: 'claim without source' } }, /Pas de PASS du gardien \(claim without source\)/],
    ['no verdict', { guardian_verdict: undefined }, /Pas de PASS/],
    ['an em dash', { caption: `a ${EM} b` }, /Tiret long/],
    ['an en dash in the title', { title: `0${EN}5` }, /Tiret long/],
    ['an em dash in an alt', { media: [{ file: 'a.jpg', alt: `x ${EM} y` }, { file: 'b.jpg', alt: 'ok' }] }, /tiret long ou moyen dans l'alt/],
    ['6 hashtags', { caption: '#a #b #c #d #e #f' }, /6 hashtags, 5 au plus/],
    ['a PNG on Instagram', { media: [{ file: 'p.png', alt: 'x' }, { file: 'b.jpg', alt: 'y' }] }, /Instagram demande du JPEG/],
    ['a story picture in a carousel', { media: [{ file: 'story.jpg', alt: 'x' }, { file: 'b.jpg', alt: 'y' }] }, /hors des proportions du feed/],
    ['one picture in a carousel', { media: [{ file: 'a.jpg', alt: 'x' }] }, /2 à 10 images/],
    ['a missing file', { media: [{ file: 'a.jpg', alt: 'x' }, { file: 'zz.jpg', alt: 'y' }] }, /zz.jpg : fichier absent/],
    ['a missing alt', { media: [{ file: 'a.jpg', alt: '' }, { file: 'b.jpg', alt: 'y' }] }, /alt manque/],
    ['a past time', { scheduled_at: '2026-12-01T10:00:00Z' }, /déjà passé/],
    ['a time without its offset', { scheduled_at: '2026-12-28T19:00:00' }, /avec son fuseau/],
    ['a reel', { format: 'reel' }, /pas de vidéo/],
    ['level 2', { autopilot_level: 2 }, /SOCIAL-4/],
    ['a bad key', { idempotency_key: 'short' }, /idempotency_key/],
    ['a wrong utm_source', { link_url: 'https://kpopquiz.org/q/x?utm_source=reddit&utm_medium=social&utm_campaign=w' }, /utm_source doit valoir instagram/],
    ['www', { link_url: 'https://www.kpopquiz.org/q/x?utm_source=instagram&utm_medium=social&utm_campaign=w' }, /sans www/],
    ['another site', { link_url: 'https://example.com/?utm_source=instagram&utm_medium=social&utm_campaign=w' }, /doit pointer vers/],
  ])('refuses %s', (_name, over, reason) => {
    const c = checkDraft(ig(over as Record<string, unknown>), 'x.json', FACTS, NOW);
    expect(c.post).toBeNull();
    expect(c.reasons.join('\n')).toMatch(reason);
  });
  it('Reddit is level 0, needs a title for a text post, and takes no picture there', () => {
    const r = { idempotency_key: 'reddit-invented-0001', platform: 'reddit', account: 'r/invented_sub', format: 'text_post', pillar: 'p4', scheduled_at: '2026-12-29T17:00:00Z',
      caption: 'Invented body', title: 'Invented title', rule_reminder: 'No link in the title.', guardian_verdict: PASS };
    const ok = checkDraft(r, 'r.json', FACTS, NOW);
    expect(ok.reasons).toEqual([]);
    expect(ok.post).toMatchObject({ account: 'invented_sub', autopilot_level: 0, guardian_verdict: { rule_reminder: 'No link in the title.' } });
    expect(checkDraft({ ...r, autopilot_level: 1 }, 'r.json', FACTS, NOW).reasons.join()).toMatch(/toujours à la main/);
    expect(checkDraft({ ...r, title: '' }, 'r.json', FACTS, NOW).reasons.join()).toMatch(/title manque/);
    expect(checkDraft({ ...r, media: [{ file: 'a.jpg', alt: 'x' }] }, 'r.json', FACTS, NOW).reasons.join()).toMatch(/0 image/);
  });
  it('a Pin is refused while no board has a feed (closed list empty)', () => {
    const pin = { idempotency_key: 'pin-invented-0001', platform: 'pinterest', account: 'invented-board', format: 'pin', pillar: 'p1', scheduled_at: '2026-12-29T17:00:00Z',
      caption: 'Invented description', title: 'Invented pin', media: [{ file: 'pin.jpg', alt: 'x' }],
      link_url: 'https://kpopquiz.org/q/x?utm_source=pinterest&utm_medium=social&utm_campaign=invented-board', guardian_verdict: PASS };
    expect(checkDraft(pin, 'p.json', FACTS, NOW).reasons).toEqual(['account : ce tableau Pinterest n\'a pas de flux (liste fermée de lib/social/boards.ts).']);
  });
});

describe('checkLink', () => {
  it('a Pin needs its link on kpopquiz.org, with the board as campaign', () => {
    expect(checkLink('pinterest', 'b', undefined).reason).toMatch(/doit avoir un lien/);
    expect(checkLink('pinterest', 'b', 'https://bunnyverse.org/x?utm_source=pinterest&utm_medium=social&utm_campaign=b').reason).toMatch(/kpopquiz.org/);
    expect(checkLink('pinterest', 'b', 'https://kpopquiz.org/q/x?utm_source=pinterest&utm_medium=social&utm_campaign=c').reason).toMatch(/nom du tableau/);
    expect(checkLink('pinterest', 'b', 'https://kpopquiz.org/q/x?utm_source=pinterest&utm_medium=social&utm_campaign=b').url).toBe('https://kpopquiz.org/q/x?utm_source=pinterest&utm_medium=social&utm_campaign=b');
    expect(checkLink('reddit', 'x', 'https://kpopquiz.org/q/x/?utm_source=reddit&utm_medium=social&utm_campaign=b').reason).toMatch(/barre oblique/);
    expect(checkLink('reddit', 'x', 'https://kpopquiz.org/q/x?utm_source=reddit&utm_medium=social&utm_campaign=b&ref=1').reason).toMatch(/seuls utm_source/);
  });
});

describe('checkImport', () => {
  afterEach(() => vi.useRealTimers());
  it('refuses a key twice and a file shared by two drafts, keeps the rest', () => {
    const { checked, problem } = checkImport([
      { source: '1.json', json: ig() }, { source: '2.json', json: ig() },
      { source: '3.json', json: ig({ idempotency_key: '2026-12-28-ig-invented-3' }) },
    ], FACTS, 1000, NOW);
    expect(problem).toBeNull();
    expect(checked.every((c) => c.post === null)).toBe(true);
    expect(checked[0]!.reasons.join()).toMatch(/deux brouillons/);
  });
  it('refuses an import over 25 MB or with no draft', () => {
    expect(checkImport([{ source: '1.json', json: ig() }], FACTS, 26 * 1024 * 1024, NOW).problem).toMatch(/25 Mo/);
    expect(checkImport([], FACTS, 0, NOW).problem).toMatch(/Aucun brouillon/);
  });
  it('names the bucket path from the key, never from the file name', () => {
    expect(mediaPath('2026-12-28-ig-invented-1', 0, 'a.jpeg')).toBe('2026-12-28-ig-invented-1/1.jpg');
    expect(mediaPath('k', 1, 'b.PNG')).toBe('k/2.png');
    expect(hashtagCount('#kpop #케이팝 no#')).toBe(2);
  });
});
