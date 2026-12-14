// COMMUNITY-1 lane B, GIFs (plan 17.15): the fixture provider. It serves every test, the e2e specs and local development:
// no network, no key. Items are drawn placeholders (a soft colour box), never a real GIF and never a provider logo (14.1).
// Server only (it builds PNG bytes with node:zlib).

import { deflateSync } from 'node:zlib';

import { ProviderError } from '../provider';

import type { GifAdapter, ProviderGif, ProviderPage, ProviderQuery } from '../provider';
import type { Rendition } from '../config';

export const FIXTURE_HOST = 'media.fixture.test';

interface Seed { id: string; title: string; tags: string[]; w: number; h: number; rating?: string; loopBytes?: number }

/** 24 items: enough for one page. A few are traps the pipeline must drop (a rude tag, a high rating, an oversized loop). */
export const FIXTURE_CATALOG: readonly Seed[] = [
  { id: 'fx-happy-dance', title: 'Happy dance GIF by Fixture', tags: ['happy', 'dance'], w: 480, h: 270 },
  { id: 'fx-cheering-crowd', title: 'Cheering crowd', tags: ['hype', 'cheer', 'happy'], w: 480, h: 360 },
  { id: 'fx-clapping', title: 'Clapping', tags: ['thank you', 'applause'], w: 480, h: 300 },
  { id: 'fx-thumbs-up', title: 'Thumbs up', tags: ['thank you', 'wow'], w: 400, h: 400 },
  { id: 'fx-confetti', title: 'Confetti', tags: ['hype', 'happy'], w: 480, h: 240 },
  { id: 'fx-jumping-cat', title: 'Jumping cat', tags: ['lol', 'happy'], w: 360, h: 480 },
  { id: 'fx-waving-hello', title: 'Waving hello', tags: ['love', 'thank you'], w: 480, h: 270 },
  { id: 'fx-spinning-star', title: 'Spinning star', tags: ['wow', 'hype'], w: 320, h: 320 },
  { id: 'fx-jumping-crowd', title: 'Jumping crowd', tags: ['hype', 'dance'], w: 640, h: 360 },
  { id: 'fx-heart-hands', title: 'Heart hands', tags: ['love'], w: 400, h: 300 },
  { id: 'fx-sad-rain', title: 'Sad rain', tags: ['sad'], w: 480, h: 270 },
  { id: 'fx-laughing', title: 'Laughing out loud', tags: ['lol', 'haha'], w: 480, h: 270 },
  { id: 'fx-dance-floor', title: 'Dance floor', tags: ['dance', 'hype'], w: 480, h: 360 },
  { id: 'fx-wow-face', title: 'Wow face', tags: ['wow', 'shook'], w: 360, h: 360 },
  { id: 'fx-quiz-night', title: 'Quiz night', tags: ['happy', 'quiz'], w: 480, h: 270 },
  { id: 'fx-thank-you-bow', title: 'Thank you bow', tags: ['thank you'], w: 400, h: 400 },
  { id: 'fx-love-letter', title: 'Love letter', tags: ['love'], w: 480, h: 270 },
  { id: 'fx-hype-train', title: 'Hype train', tags: ['hype'], w: 600, h: 300 },
  { id: 'fx-sad-puppy', title: 'Sad puppy', tags: ['sad'], w: 400, h: 320 },
  { id: 'fx-lol-seal', title: 'LOL seal', tags: ['lol'], w: 480, h: 270 },
  { id: 'fx-mocking-laugh', title: 'Mocking laugh', tags: ['laugh', 'mock'], w: 480, h: 270 },
  // Traps (17.4 step 7): never reach a result list.
  { id: 'fx-trap-nsfw', title: 'Late night nsfw clip', tags: ['nsfw'], w: 480, h: 270 },
  { id: 'fx-trap-rating', title: 'Rated clip', tags: ['happy'], w: 480, h: 270, rating: 'r' },
  { id: 'fx-trap-heavy', title: 'Heavy loop', tags: ['happy'], w: 480, h: 270, loopBytes: 3 * 1024 * 1024 },
];

const norm = (s: string): string => s.toLowerCase().normalize('NFKC');

function item(s: Seed): ProviderGif {
  const base = `https://${FIXTURE_HOST}/${s.id}`;
  return {
    id: s.id, title: s.title, tags: s.tags, rating: s.rating ?? 'g', w: s.w, h: s.h,
    thumb_url: `${base}/t.webp`, thumb_loop_url: `${base}/t.mp4`, still_url: `${base}/s.webp`, loop_url: `${base}/l.mp4`, webm_url: `${base}/l.webm`,
    loop_bytes: s.loopBytes ?? 90_000,
  };
}

function page(list: readonly Seed[], cursor: string | undefined, perPage: number): ProviderPage {
  const start = cursor ? Math.max(0, Number.parseInt(cursor, 10) || 0) : 0;
  const slice = list.slice(start, start + perPage);
  const next = start + perPage < list.length ? String(start + perPage) : null;
  return { items: slice.map(item), next };
}

export interface FixtureOptions {
  /** A test makes the adapter fail or stall. */
  fail?: 'timeout' | 'upstream' | null;
  /** Counts the calls (a cache test). */
  onCall?: (kind: 'search' | 'trending' | 'byId') => void;
}

export function fixtureAdapter(opts: FixtureOptions = {}): GifAdapter {
  const maybeFail = (): void => { if (opts.fail) throw new ProviderError(opts.fail); };
  return {
    id: 'fixture',
    mediaHosts: [FIXTURE_HOST],
    async search(q, o: ProviderQuery) {
      opts.onCall?.('search');
      maybeFail();
      const needle = norm(q).trim();
      const words = needle.split(/\s+/).filter(Boolean);
      const hit = FIXTURE_CATALOG.filter((s) => {
        const hay = norm(`${s.title} ${s.tags.join(' ')}`);
        return words.every((w) => hay.includes(w)) || s.tags.some((t) => norm(t) === needle);
      });
      return page(hit, o.cursor, o.perPage);
    },
    async trending(o: ProviderQuery) {
      opts.onCall?.('trending');
      maybeFail();
      return page(FIXTURE_CATALOG, o.cursor, o.perPage);
    },
    async byId(id) {
      opts.onCall?.('byId');
      maybeFail();
      const s = FIXTURE_CATALOG.find((x) => x.id === id);
      return s ? item(s) : null;
    },
    async report() { /* nothing to tell */ },
  };
}

// ---------------------------------------------------------------------------------------------
// Bytes (the media route serves the fixture without any network: 17.6 with provider `fixture`).

const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
const crc32 = (b: Buffer): number => { let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 255]! ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

/** A soft colour from the id (the drawn placeholder of 14.1). */
function colour(id: string): [number, number, number] {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return [150 + (h % 90), 150 + ((h >> 8) % 90), 150 + ((h >> 16) % 90)];
}

/** A small valid PNG, solid colour (24 by 14 scaled by the box). */
export function fixturePng(id: string): Buffer {
  const w = 24; const h = 14; const [r, g, b] = colour(id);
  const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: w }, () => [r, g, b]).flat())]);
  const raw = Buffer.concat(Array.from({ length: h }, () => row));
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

/** The bytes of one rendition. Every rendition is the PNG (the tile falls back to its still when a video cannot decode). */
export function fixtureMedia(id: string, _rendition: Rendition): { bytes: Buffer; type: string } | null {
  if (!FIXTURE_CATALOG.some((s) => s.id === id)) return null;
  return { bytes: fixturePng(id), type: 'image/png' };
}
