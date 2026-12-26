// CARDS-V4 (lot V4-B): the v4 opening behind NET_CARDS_OPENING4. The flag (off by default, off keeps today's opening and never asks for the new code),
// the engine (one clock: every timeline ends on time, its moments fire once, a tap jumps to the end pose and never loses the done, the loop stops at
// rest), the stylesheet (nothing animates in CSS: the engine writes transform and opacity only), the light shipped byte for byte from the kit under a two-line KpopQuiz header, the stylesheet drawn as a <link precedence> by the opening
// itself and imported by no module, and a blocked flash that plays no white at all.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { MAX_FLASHES, RM } from '@/lib/cards/opening4-plan';
import { opening4On } from '@/lib/cards/opening4-flag';
import { O1_FLAGS } from '@/lib/site/registry';

import { Engine, ONode, kf } from './o4-engine';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const APP = path.resolve(HERE, '../../..');
const read = (p: string): string => fs.readFileSync(path.join(APP, p), 'utf8');

describe('NET_CARDS_OPENING4', () => {
  it('is off by default, on with 1 or true', () => {
    expect(opening4On({})).toBe(false);
    expect(opening4On({ NET_CARDS_OPENING4: '0' })).toBe(false);
    expect(opening4On({ NET_CARDS_OPENING4: '1' })).toBe(true);
    expect(opening4On({ NET_CARDS_OPENING4: 'true' })).toBe(true);
  });
  it('is a registered server flag of the Cards lane', () => {
    const f = O1_FLAGS.find((x) => x.name === 'NET_CARDS_OPENING4');
    expect(f).toMatchObject({ scope: 'server', lane: 'CARDS', reserved: false });
  });
  it('one pack opens in the v4 opening only with the flag on; Open 5 and the flag off keep the opening of before; the new code is fetched on demand', () => {
    const src = read('src/components/cards/opening-mount.tsx');
    expect(src).toMatch(/const Opening = PackOpeningV7;/);
    expect(src).toMatch(/const Shown = opening4 && extra\.packs === 1 \? PackOpeningV4 : Opening;/);
    expect(src).toMatch(/<Shown\n/);
    expect(src).toMatch(/dynamic\(\(\) => import\('\.\/o4-opening'\)/);
    expect(src).not.toMatch(/^import [^;]*o4-opening/m);
    expect(src).not.toMatch(/o4-stage|o4-engine|cards-opening4\.css|opening4\.css/);
  });
  // kfx.js = a two-line header naming it KpopQuiz code (the KpopCards kit, no outside author), then the kit's fx/kfx.js byte for byte:
  // c84e0d2b... is the whole served file, 13f8b403... the kit file under the header (the hash of the kit's own fx/kfx.js).
  it('the light script is the kit\'s fx/kfx.js byte for byte under a KpopQuiz header, and only the opening screen asks for it', () => {
    const buf = fs.readFileSync(path.join(APP, 'public/cards-opening4/kfx.js'));
    expect(crypto.createHash('sha256').update(buf).digest('hex')).toBe('c84e0d2bc947772bafd9a9ef07fecd062d03d723c3a6fe5df787846675a9d9bb');
    const lines = buf.toString('utf8').split('\n');
    expect(lines[0]).toMatch(/^\/\* KpopQuiz code: .*No outside author\.$/);
    expect(lines[1]).toMatch(/\*\/$/);
    expect(crypto.createHash('sha256').update(lines.slice(2).join('\n')).digest('hex')).toBe('13f8b4034d5e3397e6e178baa1f4f88376200045ee8b970c34de0761ad218c46');
    const users = ['src/components/cards/o4-fx.ts', 'src/components/cards/o4-opening.tsx', 'src/components/cards/opening-mount.tsx', 'src/components/cards/v7-opening.tsx'].filter((f) => /cards-opening4\/kfx\.js|loadKfx\(/.test(read(f)));
    expect(users.sort()).toEqual(['src/components/cards/o4-fx.ts', 'src/components/cards/o4-opening.tsx']);
  });
});

describe('the stylesheet and the writes of the engine', () => {
  it('the stylesheet is drawn by the opening as a <link precedence>, never imported: no module of src/ imports a stylesheet of the opening', () => {
    const o = read('src/components/cards/o4-opening.tsx');
    expect(o).toMatch(/<link rel="stylesheet" href=\{withBasePath\(OPENING4_CSS\)\} precedence="kpopcards-o4" \/>/);
    expect(o).toMatch(/export const OPENING4_CSS = '\/cards-opening4\/opening4\.css';/);
    expect(fs.existsSync(path.join(APP, 'src/styles/cards/cards-opening4.css'))).toBe(false);
    const all = (d: string): string[] =>
      fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? all(path.join(d, e.name)) : /\.(tsx?|css)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [path.join(d, e.name)] : []));
    const importers = all(path.join(APP, 'src')).filter((f) => /(^|\n)\s*(import|@import)\b[^;\n]*opening4[^;\n]*\.css/.test(fs.readFileSync(f, 'utf8')));
    expect(importers).toEqual([]);
  });
  it('nothing animates in CSS: no keyframes, no transition, no animation', () => {
    const css = read('public/cards-opening4/opening4.css');
    expect(css).not.toMatch(/@keyframes|transition\s*:|animation\s*:/);
  });
  it('the engine writes only transform, opacity and visibility on the moving nodes', () => {
    const props = new Set<string>();
    for (const f of ['src/components/cards/o4-engine.ts']) for (const m of read(f).matchAll(/\.style\.(\w+)\s*=/g)) props.add(m[1]!);
    expect([...props].sort()).toEqual(['opacity', 'transform', 'visibility']);
  });
  it('the reduced motion fades last 200 ms, never more than 3 flashes a second', () => {
    expect(RM).toBe(200);
    expect(MAX_FLASHES).toBe(3);
  });
  it('no player word of the opening carries a dash, an ellipsis or an emoji', () => {
    for (const f of ['src/components/cards/o4-opening.tsx', 'src/components/cards/o4-stage.ts', 'src/lib/cards/opening4-plan.ts', 'public/cards-opening4/opening4.css', 'public/cards-opening4/kfx.js']) {
      expect(read(f), f).not.toMatch(/[\u2013\u2014\u2026]|\p{Extended_Pictographic}/u);
    }
  });
});

/* ---------- the engine on a fake 60 fps clock ---------- */
let queue: Map<number, FrameRequestCallback>, id: number, now: number;
const step = (n: number): number => { for (let k = 0; k < n; k++) { now += 1000 / 60; const l = [...queue.values()]; queue.clear(); for (const f of l) f(now); } return queue.size; };
function fakeEl(): HTMLElement {
  const cls = new Set<string>();
  return { style: {} as CSSStyleDeclaration, classList: { add: (c: string) => cls.add(c), remove: (c: string) => cls.delete(c), contains: (c: string) => cls.has(c) } } as unknown as HTMLElement;
}
beforeEach(() => {
  queue = new Map(); id = 1; now = 0;
  (globalThis as { requestAnimationFrame?: unknown }).requestAnimationFrame = (f: FrameRequestCallback): number => { queue.set(id, f); return id++; };
  (globalThis as { cancelAnimationFrame?: unknown }).cancelAnimationFrame = (i: number): void => { queue.delete(i); };
});
afterEach(() => {
  delete (globalThis as { requestAnimationFrame?: unknown }).requestAnimationFrame;
  delete (globalThis as { cancelAnimationFrame?: unknown }).cancelAnimationFrame;
});

describe('the engine', () => {
  it('a timeline ends on time, its moments fire once and in order, then the loop stops', () => {
    const e = new Engine(), n = new ONode(fakeEl());
    e.nodes = [n];
    const seen: string[] = [];
    let done: boolean | null = null;
    e.play({ dur: 700, fn: (t) => { n.s.x = t; }, at: [[100, (f) => seen.push(`a${f}`)], [400, (f) => seen.push(`b${f}`)]], done: (f) => { done = f; } });
    let frames = 0;
    while (done === null && frames < 200) { step(1); frames++; }
    // the first frame only starts the clock (dt 0) and 42 frames of 1000/60 sum to a hair under 700 in floating point: the done comes within two frames after 700 ms
    expect(frames * 1000 / 60).toBeGreaterThanOrEqual(700);
    expect(frames * 1000 / 60).toBeLessThanOrEqual(700 + 2 * 1000 / 60 + 1e-6);
    while (step(1) > 0 && frames < 400) frames++;
    expect(seen).toEqual(['afalse', 'bfalse']);
    expect(done).toBe(false);
    expect(n.s.x).toBe(700);
    expect(e.raf).toBe(0);
  });
  it('a tap jumps: the moments fire as skipped, the pose glides to the end, the done comes once', () => {
    const e = new Engine(), n = new ONode(fakeEl());
    e.nodes = [n];
    const seen: string[] = [];
    let dones = 0;
    e.play({ dur: 2400, fn: (t) => { n.s.x = t; }, at: [[2000, (f) => seen.push(`land${f}`)]], done: () => { dones++; } });
    step(10);
    expect(e.skip(100)).toBe(true);
    expect(e.skip(100)).toBe(true); // a second tap while gliding is not lost and does not restart anything
    expect(seen).toEqual(['landtrue']);
    while (step(1) > 0);
    expect(n.s.x).toBe(2400);
    expect(dones).toBe(1);
  });
  it('a resize runs every timeline to its end at once, with its done', () => {
    const e = new Engine(), n = new ONode(fakeEl());
    e.nodes = [n];
    let next = false;
    e.play({ dur: 500, fn: (t) => { n.s.x = t; }, done: (f) => { if (f) e.play({ dur: 300, fn: (t) => { n.s.y = t; }, done: () => { next = true; } }); } });
    step(3);
    e.flush();
    expect(n.s.x).toBe(500);
    expect(n.s.y).toBe(300);
    expect(next).toBe(true);
  });
  it('destroy stops the loop for good', () => {
    const e = new Engine();
    e.play({ dur: 1000, fn: null });
    e.destroy();
    expect(queue.size).toBe(0);
    e.wake();
    expect(queue.size).toBe(0);
  });
  it('kf holds the first and last values outside its keys', () => {
    expect(kf(-5, 0, 1, 100, 0)).toBe(1);
    expect(kf(150, 0, 1, 100, 0)).toBe(0);
    expect(kf(50, 0, 0, 100, 1)).toBeCloseTo(0.5);
  });
});

describe('the shards line in the v4 opening (Mingi 2026-12-26)', () => {
  it('the opening gives every card its shards line, and the stage draws it as one more label of the prototype', () => {
    expect(read('src/components/cards/o4-opening.tsx')).toMatch(/tags: cardTags4\(x, count, o\), worth: worthLine4\(x, o\),/);
    const st = read('src/components/cards/o4-stage.ts');
    expect(st).toContain("(r.worth ? `<span class=\"rtag dup worth\">${esc(r.worth)}</span>` : '')");
    // the next-card hint keeps the kit's place (card bottom + 56); a second row of labels takes that place and the hint is not drawn for that card
    expect(st).toContain('hintNext.style.top = `${G.cy + G.hh / 2 + 56}px`;');
    expect(st).toContain("hintNext.style.display = l && l.el.offsetHeight > 44 ? 'none' : '';");
  });
  it('puts back none of the three lines Mingi left out: the Wished ribbon and toast, the headline, the Full Art odds line', () => {
    const o = read('src/components/cards/o4-opening.tsx') + read('src/components/cards/o4-stage.ts');
    expect(o).not.toMatch(/wishedToast|Wished!|headline|FULL_ART_ODDS|fullArtOdds/);
  });
});

describe('with both flags off, nothing of the new code in the first load (brief: flag off = identical pages)', () => {
  it('the flag of the opening rides on the Cards context: no module, provider or hook of its own', () => {
    expect(fs.existsSync(path.join(APP, 'src/components/cards/opening4-ctx.tsx'))).toBe(false);
    expect(read('src/components/cards/opening-mount.tsx')).toMatch(/const opening4 = c\.opening4 === true;/);
    expect(read('src/components/cards/v7-opening.tsx')).toMatch(/opening4 = ctx\.opening4 === true/);
  });
  it('the face renderer loads while either flag is on, and the v4 opening waits for it before it draws a face', () => {
    expect(read('src/components/cards/cards-provider.tsx')).toContain('<Design3Provider value={design3} load={design3 || opening4}>{children}</Design3Provider>');
    expect(read('src/components/cards/o4-opening.tsx')).toMatch(/Promise\.all\(\[loadKfx\(IMAGE_WAIT_MS\), import\('\.\/o4-stage'\), cssReady\(IMAGE_WAIT_MS\), loadDesign3\(\)\]\)/);
    for (const f of ['src/components/cards/o4-opening.tsx', 'src/components/cards/v7-opening.tsx']) expect(read(f), f).not.toMatch(/from '\.\/card-design3';/);
  });
});
