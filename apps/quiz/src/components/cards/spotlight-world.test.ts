// CARDS-DESIGN-2 C2: the Spotlight world of a Full Art. The world never holds a face, is made once per photo, and a failure keeps the
// palette takeover (null), never a broken picture. The opening reads it synchronously at the hit.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { prepareWorld, resetWorlds, worldNow, worldStrips, WORLD_FIELD, WORLD_OUT } from './spotlight-world';

beforeEach(() => resetWorlds());

describe('the world strips', () => {
  it('are the left and right 22 % of the top 55 %: the middle of the photo, where the face is, is never drawn', () => {
    for (const [w, h] of [[640, 989], [1280, 1978], [400, 618]] as const) {
      const s = worldStrips(w, h);
      expect(s.leftX).toBe(0);
      expect(s.leftX + s.sw).toBeCloseTo(w * 0.22, 6);
      expect(s.rightX).toBeCloseTo(w * 0.78, 6);
      expect(s.rightX + s.sw).toBeCloseTo(w, 6);
      expect(s.sh).toBeCloseTo(h * 0.55, 6);
    }
    expect(WORLD_FIELD).toEqual({ w: 24, h: 38 });
    expect(WORLD_OUT).toEqual({ w: 120, h: 190 });
  });
});

describe('prepareWorld and worldNow', () => {
  it('makes a world once per photo and serves it synchronously once ready', async () => {
    const make = vi.fn(async (src: string) => `data:image/png;base64,${src.length}`);
    expect(worldNow('https://x.invented/a.webp')).toBeUndefined();
    const [a, b] = await Promise.all([prepareWorld('https://x.invented/a.webp', make), prepareWorld('https://x.invented/a.webp', make)]);
    expect(make).toHaveBeenCalledTimes(1);
    expect(a).toBe(b);
    expect(worldNow('https://x.invented/a.webp')).toBe(a);
  });
  it('a failed fetch or a refused CORS read is null, so the Full Art keeps the palette takeover', async () => {
    await prepareWorld('https://x.invented/b.webp', async () => { throw new TypeError('Failed to fetch'); });
    expect(worldNow('https://x.invented/b.webp')).toBeNull();
    await prepareWorld('https://x.invented/c.webp', async () => null);
    expect(worldNow('https://x.invented/c.webp')).toBeNull();
  });
  it('keeps at most 12 photos', async () => {
    for (let k = 0; k < 14; k++) await prepareWorld(`https://x.invented/${k}.webp`, async () => `data:${k}`);
    expect(worldNow('https://x.invented/0.webp')).toBeUndefined();
    expect(worldNow('https://x.invented/1.webp')).toBeUndefined();
    expect(worldNow('https://x.invented/13.webp')).toBe('data:13');
  });
});

describe('the opening wires the world', () => {
  const src = (f: string): string => readFileSync(join(__dirname, f), 'utf8');
  it('prepares every Full Art at the start, reads it at the hit, stops the endless beams after the takeover, and keeps the still version', () => {
    const e = src('v7-engine.tsx');
    expect(e).toMatch(/for \(const r of this\.rows\) if \(r\.r === 'L' && r\.card\.img\) void prepareWorld\(r\.card\.img\.src\);/);
    expect(e).toContain("const url = c.card.img ? worldNow(c.card.img.src) : null;");
    expect(e).toMatch(/if \(world\) this\.worldMotion\(to\);/);
    // reduced motion returns before worldMotion: the world shows still, with no drift and no beam swing
    const tin = e.slice(e.indexOf('private takeoverIn('), e.indexOf('private worldIn('));
    expect(tin.indexOf('if (reduced)')).toBeLessThan(tin.indexOf('this.worldMotion(to)'));
    expect(e).toContain("this.later(() => { if (tok === this.G.token) this.worldOff(); }, 440);");
    expect(e).toContain("n.takeover.classList.remove('v7-on', 'v7-world-on'); n.takeover.style.removeProperty('--wimg');");
    const o = src('v7-opening.tsx');
    expect(o).toContain('<div className="v7-world"><i className="v7-w-beam" /><i className="v7-w-beam v7-w-b2" /></div>');
    const css = readFileSync(join(__dirname, '../../styles/cards/cards-opening-v7.css'), 'utf8');
    expect(css).toContain('.v7-takeover.v7-world-on .v7-world{display:block}');
    // the photo and its shade are the takeover's own background (no layer of their own); only the beams move, by transform
    expect(css).toMatch(/\.v7-takeover\.v7-world-on\{background:[^}]*var\(--wimg\) 50% 30%\/cover no-repeat/);
    expect(css).toMatch(/\.v7-w-beam\{[^}]*will-change:transform/);
    expect(e).not.toContain('.w-photo');
    expect(css).not.toMatch(/\.v7-w-[a-z0-9-]+\{[^}]*filter:/);
  });
});
