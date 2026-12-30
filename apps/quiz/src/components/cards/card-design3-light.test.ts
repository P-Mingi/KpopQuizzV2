// CARDS-DESIGN-3 (D2), CARDS-V4: the light of the focused card. Pure rules (one light at a time, nothing in reduced motion or with the data saver), the soft band
// that replaced the WebGL foil (CARDS-V4 brief, point 4: never more than half opaque over the face, transform only, one pass then the finger), the proof that the
// foil engine and its maps left with it, and the proof that with the flag off nothing of the light is in the page (the layout draws the gate only inside the flag,
// and the gate fetches the watcher on demand).
// The OneLight cases are the ones of D2, unchanged. The cases of the foil (its maps, its shader audit, its WebGL fallback) left with the foil itself.
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';

import { RARITIES } from '@/lib/cards/rules';

import { OneLight, SWEEP_MS, bandAt, whyNotLit } from './card-design3-light-core';

import type { LightCandidate, LightHandle, LightWorld } from './card-design3-light-core';
import type { Rarity } from '@/lib/cards/types';

const PUB = new URL('../../../public/cards-d3/', import.meta.url);
const SRC = new URL('./', import.meta.url);
const okWorld: LightWorld = { reducedMotion: false, saveData: false };

interface Card { id: string; live: boolean; on: boolean }
function rig(world: () => LightWorld = () => okWorld) {
  const cards: Record<string, Card> = {};
  let focus: string | null = null;
  const log: string[] = [];
  let live = 0, peak = 0, fail = new Set<string>();
  const one = new OneLight<Card>({
    world,
    scan: () => (focus ? ({ el: cards[focus]!, rarity: 'R' as Rarity } satisfies LightCandidate<Card>) : null),
    alive: (el) => el.live,
    mount: async (c): Promise<LightHandle | null> => {
      log.push(`mount ${c.el.id}`);
      await Promise.resolve();
      if (fail.has(c.el.id)) return null;
      live += 1; peak = Math.max(peak, live);
      c.el.on = true;
      return { destroy: () => { live -= 1; c.el.on = false; log.push(`destroy ${c.el.id}`); } };
    },
  });
  const add = (id: string): Card => (cards[id] = { id, live: true, on: false });
  return { one, add, cards, log, focus: (id: string | null) => { focus = id; }, peak: () => peak, failOn: (id: string) => fail.add(id), reset: () => { fail = new Set(); } };
}

describe('one light at a time', () => {
  it('lights the focused card and nothing else', async () => {
    const t = rig(); t.add('a'); t.add('b');
    t.focus('a'); await t.one.step();
    expect(t.one.lit?.id).toBe('a');
    expect(t.cards.b!.on).toBe(false);
  });

  it('moves the light to the next focused card and puts the first one back to its still picture', async () => {
    const t = rig(); t.add('a'); t.add('b');
    t.focus('a'); await t.one.step();
    t.focus('b'); await t.one.step();
    expect(t.one.lit?.id).toBe('b');
    expect(t.cards.a!.on).toBe(false);
    expect(t.peak()).toBe(1);
  });

  it('never mounts twice for the same card while it is lit or being built', async () => {
    const t = rig(); t.add('a');
    t.focus('a');
    await Promise.all([t.one.step(), t.one.step(), t.one.step()]);
    await t.one.step();
    expect(t.log.filter((l) => l === 'mount a')).toHaveLength(1);
    expect(t.peak()).toBe(1);
  });

  it('puts the card back when it loses the focus or leaves the page', async () => {
    const t = rig(); t.add('a');
    t.focus('a'); await t.one.step();
    t.focus(null); await t.one.step();
    expect(t.one.lit).toBeNull();
    expect(t.cards.a!.on).toBe(false);
    t.focus('a'); t.cards.a!.live = true; await t.one.step();
    t.cards.a!.live = false; await t.one.step();
    expect(t.one.lit).toBeNull();
  });

  it('drops a light that finishes building after the card moved on', async () => {
    const t = rig(); t.add('a'); t.add('b');
    t.focus('a');
    const first = t.one.step();
    t.focus('b');
    await first; await t.one.step();
    expect(t.one.lit?.id).toBe('b');
    expect(t.cards.a!.on).toBe(false);
    expect(t.peak()).toBe(1);
  });

  it('keeps the still card, and does not retry, when a card cannot be lit', async () => {
    const t = rig(); t.add('a');
    t.failOn('a'); t.focus('a');
    await t.one.step(); await t.one.step(); await t.one.step();
    expect(t.one.lit).toBeNull();
    expect(t.log.filter((l) => l === 'mount a')).toHaveLength(1);
  });

  it('does not mark a card failed when it only lost the focus while its light was built', async () => {
    const t = rig(); const c = t.add('a');
    t.failOn('a'); t.focus('a');
    // the focus leaves during the build: the build ends with null, but the card was not at fault
    const first = t.one.step(); c.live = false; await first;
    t.reset(); c.live = true; await t.one.step();
    expect(t.one.lit?.id).toBe('a');
  });

  it('survives a mount that throws, and stop() leaves nothing lit', async () => {
    const one = new OneLight<object>({
      world: () => okWorld, scan: () => ({ el: {}, rarity: 'C' }), alive: () => true,
      mount: () => Promise.reject(new Error('context lost')),
    });
    await expect(one.step()).resolves.toBeUndefined();
    const t = rig(); t.add('a'); t.focus('a'); await t.one.step();
    t.one.stop();
    expect(t.one.lit).toBeNull();
    expect(t.cards.a!.on).toBe(false);
    t.focus('a'); await t.one.step();
    expect(t.one.lit).toBeNull();
  });
});


describe('when no card is lit', () => {
  it('says why: reduced motion, then the data saver', () => {
    expect(whyNotLit(okWorld)).toBeNull();
    expect(whyNotLit({ ...okWorld, reducedMotion: true })).toBe('reduced-motion');
    expect(whyNotLit({ ...okWorld, saveData: true })).toBe('save-data');
    expect(whyNotLit({ reducedMotion: true, saveData: true })).toBe('reduced-motion');
  });

  it('mounts nothing in reduced motion or with the data saver, and puts a lit card back when the setting turns on', async () => {
    for (const w of [{ reducedMotion: true }, { saveData: true }]) {
      const t = rig(() => ({ ...okWorld, ...w })); t.add('a'); t.focus('a');
      await t.one.step();
      expect(t.log).toEqual([]);
      expect(t.one.lit).toBeNull();
    }
    let rm = false;
    const t = rig(() => ({ ...okWorld, reducedMotion: rm })); t.add('a'); t.focus('a');
    await t.one.step(); expect(t.one.lit?.id).toBe('a');
    rm = true; await t.one.step();
    expect(t.one.lit).toBeNull();
    expect(t.cards.a!.on).toBe(false);
  });
});

describe('the soft band (CARDS-V4)', () => {
  const css = fs.readFileSync(new URL('d3.css', PUB), 'utf8');
  const rule = (sel: RegExp): string => sel.exec(css)?.[1] ?? '';
  const alphas = (s: string): number[] => [...s.matchAll(/rgba\([^)]*,\s*(\.?\d*\.?\d+)\)/g)].map((m) => Number(m[1]));

  it('crosses each edition in the time of the kit (KFX.TIMES): faster for Standard, slower for Full Art', () => {
    expect(SWEEP_MS).toEqual({ C: 380, U: 400, R: 520, SR: 620, UR: 720, L: 900 });
    for (let i = 1; i < RARITIES.length; i++) expect(SWEEP_MS[RARITIES[i]!]).toBeGreaterThan(SWEEP_MS[RARITIES[i - 1]!]);
  });

  it('follows the finger from off the left edge to off the right edge, and never further', () => {
    expect(bandAt(0)).toBe(-190);
    expect(bandAt(1)).toBe(250);
    expect(bandAt(0.5)).toBe(30);
    expect(bandAt(-3)).toBe(-190);
    expect(bandAt(9)).toBe(250);
  });

  it('is never more than half opaque over the face, in any of its three colours', () => {
    const op = Number(/\.kd3 \.kd3-sweep\{[^}]*opacity:(\.?\d*\.?\d+)/.exec(css)?.[1]);
    expect(op).toBeGreaterThan(0);
    const bands = [rule(/\.kd3 \.kd3-sweep>i\{[^}]*?background:([^}]*)\}/), rule(/\.kd3-L \.kd3-sweep>i\{background:([^}]*)\}/), rule(/\.kd3-UR \.kd3-sweep>i\{background:([^}]*)\}/)];
    for (const b of bands) {
      const a = alphas(b);
      expect(a.length).toBeGreaterThan(5);
      expect(Math.max(...a) * op).toBeLessThanOrEqual(0.5);
    }
  });

  it('moves by transform only, sits above the card without taking a tap, and is gone in reduced motion', () => {
    const kf = /@keyframes kd3-sweep\{([\s\S]*?)\}\}/.exec(css)?.[1] ?? '';
    expect(kf).toContain('transform:');
    expect(kf.replace(/transform:[^}]*/g, '')).not.toMatch(/[a-z-]+:/);
    expect(rule(/\.kd3 \.kd3-sweep\{([^}]*)\}/)).toContain('pointer-events:none');
    expect(rule(/\.kd3 \.kd3-sweep\.follow>i\{([^}]*)\}/)).toMatch(/^transition:transform /);
    expect(css).toMatch(/@media \(prefers-reduced-motion:reduce\)\{\.kd3 \.kd3-sweep\{display:none\}\}/);
  });

  it('left the WebGL foil behind: no engine file, no relief or mask map, no WebGL in the watcher', () => {
    expect(fs.existsSync(new URL('foil.js', PUB))).toBe(false);
    expect(fs.existsSync(new URL('maps/', PUB))).toBe(false);
    const watcher = fs.readFileSync(new URL('card-design3-light.ts', SRC), 'utf8');
    expect(watcher).not.toMatch(/webgl|getContext|foil|requestAnimationFrame/i);
    expect(watcher).toContain("band.className = 'kd3-sweep play'");
  });
});

describe('with the flag off nothing of the light is in the page', () => {
  const layout = fs.readFileSync(new URL('../../app/sites/[site]/(hub)/kpopcards/layout.tsx', SRC), 'utf8');
  const gate = fs.readFileSync(new URL('card-design3-light-gate.tsx', SRC), 'utf8');

  it('draws the gate only inside the flag branch of the layout, once', () => {
    expect(layout.match(/Design3LightGate/g)).toHaveLength(2);
    expect(layout).toContain('design3On() ? <><CardsSprite /><Design3Defs /><Design3LightGate /></> : <CardsSprite />');
  });

  it('has a gate that draws nothing and fetches the watcher on demand', () => {
    expect(gate).toMatch(/import\('\.\/card-design3-light'\)/);
    expect(gate).not.toMatch(/^import .*card-design3-light/m);
    expect(gate).toContain('return null');
  });

  it('keeps every other module away from the watcher and the engine', () => {
    const walk = (d: URL): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(new URL(`${e.name}/`, d)) : [new URL(e.name, d).href]));
    // the folders a card or a Cards page can come from (a scan of the whole tree is slow under load)
    const bad = [...walk(SRC), ...walk(new URL('../../app/sites/', SRC))]
      .filter((f) => /\.(tsx?|mts)$/.test(f) && !/\.test\.ts$/.test(f))
      .filter((f) => !/card-design3-light(-core|-gate)?\.tsx?$/.test(f))
      .filter((f) => /card-design3-light(?!-core|-gate)|cards-d3\/foil/.test(fs.readFileSync(new URL(f), 'utf8')));
    expect(bad).toEqual([]);
  });
});
