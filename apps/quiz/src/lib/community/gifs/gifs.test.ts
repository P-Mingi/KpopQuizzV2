// COMMUNITY-1 lane B: the GIF unit tests of 17.14 that are lane B's: fixture and KLIPY to GifItem, alt cleaning, the strict
// payload, the media host allowlist, autoplay, excerpts, the constant customer id, the copy scan.

import { describe, expect, it } from 'vitest';

import { altHasMentionOrLink, cleanAlt, cleanUserAlt } from './alt';
import { shouldAutoplay } from './autoplay';
import { CUSTOMER_ID, mediaPath } from './config';
import { gifExcerpt, pinText } from './excerpt';
import { FIXTURE_CATALOG, fixtureAdapter, fixtureMedia } from './providers/fixture';
import { KLIPY_MEDIA_HOSTS, klipyAdapter, mediaUrlAllowed, normaliseKlipy } from './providers/klipy';
import { parseGifInput } from './schema';
import { keepItem } from './service';
import { buildTermSet, compileNames } from '../filters';

const ctx = { site: 'kpop' as const, terms: buildTermSet([]), names: compileNames(['Stray Kids', 'Felix']) };

const RAW = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: 'abc123', title: 'Happy dance GIF by Someone #happy', rating: 'G', tags: ['happy', 'dance'],
  file: {
    hd: { mp4: { url: 'https://static.klipy.com/a/hd.mp4', width: 640, height: 360, size: 800_000 } },
    md: { mp4: { url: 'https://static.klipy.com/a/md.mp4', width: 480, height: 270, size: 500_000 }, webm: { url: 'https://static.klipy.com/a/md.webm', width: 480, height: 270 }, webp: { url: 'https://static.klipy.com/a/md.webp', width: 480, height: 270 } },
    sm: { webp: { url: 'https://static.klipy.com/a/sm.webp', width: 240, height: 135 }, mp4: { url: 'https://static.klipy.com/a/sm.mp4', width: 240, height: 135 } },
    xs: { mp4: { url: 'https://static.klipy.com/a/xs.mp4', width: 120, height: 68 } },
  },
  ...over,
});

describe('KLIPY fixture JSON to a provider item', () => {
  it('picks the renditions of the plan and keeps the stored box', () => {
    const g = normaliseKlipy(RAW())!;
    expect(g).toMatchObject({ id: 'abc123', w: 480, h: 270, rating: 'g', loop_url: 'https://static.klipy.com/a/md.mp4', webm_url: 'https://static.klipy.com/a/md.webm', still_url: 'https://static.klipy.com/a/md.webp', thumb_url: 'https://static.klipy.com/a/sm.webp', thumb_loop_url: 'https://static.klipy.com/a/xs.mp4', loop_bytes: 500_000 });
  });
  it('drops an item it cannot understand or whose host is not KLIPY', () => {
    expect(normaliseKlipy(null)).toBeNull();
    expect(normaliseKlipy(RAW({ id: '../x' }))).toBeNull();
    expect(normaliseKlipy(RAW({ file: {} }))).toBeNull();
    expect(normaliseKlipy(RAW({ file: { md: { mp4: { url: 'https://evil.example/a.mp4', width: 4, height: 4 }, webp: { url: 'https://static.klipy.com/a.webp', width: 4, height: 4 } } } }))).toBeNull();
  });
  it('turns a page of raw items into ours, with the next page', async () => {
    const calls: string[] = [];
    const a = klipyAdapter({ key: 'k-test', fetch: (async (u: string) => { calls.push(u); return new Response(JSON.stringify({ result: true, data: { data: [RAW(), { nope: 1 }], current_page: 2, has_next: true } })); }) as never });
    const p = await a.search('happy', { site: 'anime', locale: 'en', rating: 'g', perPage: 24 });
    expect(p.items).toHaveLength(1);
    expect(p.next).toBe('3');
    expect(calls[0]).toContain('/gifs/search?');
    expect(calls[0]).toContain('rating=g');
    expect(calls[0]).toContain('customer_id=bunnyverse-anime');
    expect(calls[0]).not.toMatch(/user|email|ip=/);
  });
});

describe('the media host allowlist (17.6)', () => {
  it('accepts https on a listed host only', () => {
    expect(mediaUrlAllowed('https://static.klipy.com/a.mp4', KLIPY_MEDIA_HOSTS)).toBe(true);
    for (const bad of ['http://static.klipy.com/a.mp4', 'https://evil.example/a.mp4', 'https://static.klipy.com.evil.example/a', 'https://127.0.0.1/a', 'https://[::1]/a', 'https://static.klipy.com:444/a', 'https://u:p@static.klipy.com/a', 'ftp://static.klipy.com/a', '//static.klipy.com/a', 'not a url']) {
      expect(mediaUrlAllowed(bad, KLIPY_MEDIA_HOSTS), bad).toBe(false);
    }
  });
  it('the customer id is one constant per site and never a user value', () => {
    expect(CUSTOMER_ID).toEqual({ kpop: 'bunnyverse-kpop', anime: 'bunnyverse-anime', hub: 'bunnyverse-hub' });
  });
  it('a media path is ours', () => { expect(mediaPath('klipy', 'abc', 'thumb-loop')).toBe('/api/community/gifs/m/klipy/abc/thumb-loop'); });
});

describe('the fixture provider', () => {
  it('serves pages, searches by title and tag, and never a network call', async () => {
    const a = fixtureAdapter();
    const t = await a.trending({ site: 'kpop', locale: 'en', rating: 'g', perPage: 10 });
    expect(t.items).toHaveLength(10);
    expect(t.next).toBe('10');
    const h = await a.search('Happy', { site: 'kpop', locale: 'en', rating: 'g', perPage: 24 });
    expect(h.items.map((i) => i.id)).toContain('fx-happy-dance');
    expect((await a.search('zzqx', { site: 'kpop', locale: 'en', rating: 'g', perPage: 24 })).items).toEqual([]);
    expect(await a.byId('nope', 'kpop')).toBeNull();
    const png = fixtureMedia('fx-happy-dance', 'still')!;
    expect([...png.bytes.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    expect(fixtureMedia('nope', 'still')).toBeNull();
    expect(FIXTURE_CATALOG.length).toBeGreaterThanOrEqual(24);
  });
  it('every fixture URL is on the fixture host (a row the upsert accepts)', async () => {
    for (const i of (await fixtureAdapter().trending({ site: 'kpop', locale: 'en', rating: 'g', perPage: 50 })).items) {
      for (const u of [i.thumb_url, i.still_url, i.loop_url, i.thumb_loop_url, i.webm_url!]) expect(u.startsWith('https://media.fixture.test/')).toBe(true);
    }
  });
});

describe('the result filter (17.4 step 7)', () => {
  it('keeps a clean item and drops a rude tag, a rating above g and a loop over 2 MB', async () => {
    const all = (await fixtureAdapter().trending({ site: 'kpop', locale: 'en', rating: 'g', perPage: 50 })).items;
    const kept = all.filter((g) => keepItem(g, ctx).keep).map((g) => g.id);
    expect(kept).toContain('fx-happy-dance');
    for (const bad of ['fx-trap-nsfw', 'fx-trap-rating', 'fx-trap-heavy']) expect(kept).not.toContain(bad);
  });
});

describe('alt text', () => {
  it('cleans a provider title', () => {
    expect(cleanAlt('Happy dance GIF by Fixture')).toBe('Happy dance');
    expect(cleanAlt('Jumping crowd #hype #kpop')).toBe('Jumping crowd');
    expect(cleanAlt('<b>Clap</b> https://x.example/a @someone')).toBe('Clap');
    expect(cleanAlt('GIF')).toBe('GIF');
    expect(cleanAlt('')).toBe('GIF');
    expect(cleanAlt(null)).toBe('GIF');
    expect(cleanAlt('word '.repeat(60)).length).toBeLessThanOrEqual(100);
  });
  it('cleans what the sender typed and spots a link or a mention', () => {
    expect(cleanUserAlt('  Jumping   crowd \n')).toBe('Jumping crowd');
    expect(cleanUserAlt('x'.repeat(300)).length).toBe(100);
    expect(altHasMentionOrLink('hi @sol')).toBe(true);
    expect(altHasMentionOrLink('see example.com')).toBe(true);
    expect(altHasMentionOrLink('see https://x.example')).toBe(true);
    expect(altHasMentionOrLink('Jumping crowd')).toBe(false);
  });
});

describe('the strict payload (17.4)', () => {
  it('accepts p, id, alt, spoiler and nothing else', () => {
    expect(parseGifInput({ p: 'klipy', id: 'abc_1-2' })).toEqual({ p: 'klipy', id: 'abc_1-2' });
    expect(parseGifInput({ p: 'fixture', id: 'a', alt: ' Happy  dance ', spoiler: true })).toEqual({ p: 'fixture', id: 'a', alt: 'Happy dance', spoiler: true });
    expect(parseGifInput({ p: 'fixture', id: 'a', spoiler: false })).toEqual({ p: 'fixture', id: 'a' });
  });
  it('refuses every other key and every wrong type', () => {
    for (const bad of [null, [], 'x', { p: 'giphy', id: 'a' }, { p: 'klipy' }, { p: 'klipy', id: '../a' }, { p: 'klipy', id: 'a'.repeat(65) }, { p: 'klipy', id: 'a', url: 'https://x.example' }, { p: 'klipy', id: 'a', src: 'x' }, { p: 'klipy', id: 'a', w: 100 }, { p: 'klipy', id: 'a', h: 100 }, { p: 'klipy', id: 'a', alt: 5 }, { p: 'klipy', id: 'a', spoiler: 'yes' }, { p: 'klipy', id: 'a', alt: 'ping @sol' }, { p: 'klipy', id: 'a', alt: 'x'.repeat(401) }]) {
      expect(parseGifInput(bad), JSON.stringify(bad)).toBeNull();
    }
  });
});

describe('shouldAutoplay: every combination of the five inputs', () => {
  it('plays only when everything allows it', () => {
    let n = 0;
    for (const setting of [true, false]) for (const reducedMotion of [true, false]) for (const saveData of [true, false]) for (const visibleRatio of [0.2, 0.5, 1]) for (const playing of [0, 2, 3, 5]) {
      const want = setting && !reducedMotion && !saveData && visibleRatio >= 0.5 && playing < 3;
      expect(shouldAutoplay({ setting, reducedMotion, saveData, visibleRatio, playing })).toBe(want);
      n += 1;
    }
    expect(n).toBe(96);
    expect(shouldAutoplay({ setting: true, reducedMotion: false, saveData: false, visibleRatio: 1, playing: 0, hidden: true })).toBe(false);
    expect(shouldAutoplay({ setting: true, reducedMotion: false, saveData: false, visibleRatio: 1, playing: 0, coveredSpoiler: true })).toBe(false);
  });
});

describe('excerpts', () => {
  it('GIF only, text only, both, removed', () => {
    const gif = { p: 'klipy' as const, id: 'a', w: 480, h: 270, alt: 'Happy dance' };
    expect(gifExcerpt({ handle: 'sol_moa', gif })).toBe('@sol_moa sent a GIF');
    expect(gifExcerpt({ handle: 'hanbyul_skz', text: 'Same energy after the hard mode.', gif })).toBe('Same energy after the hard mode. · GIF');
    expect(gifExcerpt({ text: 'just text' })).toBe('just text');
    expect(gifExcerpt({ gif: { removed: true, p: 'klipy', id: 'a' } })).toBeNull();
    expect(gifExcerpt({ handle: 'x', gif: { removed: true, p: 'klipy', id: 'a' }, text: 'kept' })).toBe('kept');
    expect(pinText({ gif, alt: 'Happy dance' })).toBe('GIF · Happy dance');
    expect(pinText({ text: 'Welcome to STAY space.', gif })).toBe('Welcome to STAY space.');
    expect(pinText({ gif: { removed: true, p: 'klipy', id: 'a' } })).toBe('GIF removed');
  });
});

describe('the anime build (base path /anime)', () => {
  it('our own media paths carry the base path, the kpop and hub builds do not', async () => {
    const { vi } = await import('vitest');
    vi.resetModules(); vi.stubEnv('__NEXT_ROUTER_BASEPATH', '/anime');
    const anime = await import('./config');
    expect(anime.mediaPath('klipy', 'abc', 'still')).toBe('/anime/api/community/gifs/m/klipy/abc/still');
    vi.resetModules(); vi.unstubAllEnvs();
    expect((await import('./config')).mediaPath('klipy', 'abc', 'still')).toBe('/api/community/gifs/m/klipy/abc/still');
  });
});
