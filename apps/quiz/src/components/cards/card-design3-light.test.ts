// CARDS-DESIGN-3 (D2): the light of the focused card. Pure rules (one light at a time, nothing in reduced motion, nothing without WebGL or with the data saver),
// the engine file degrading without WebGL, the weight of the maps against the 120 kB budget, and the proof that with the flag off nothing of the light is in the
// page (the layout draws the gate only inside the flag, and the gate fetches the watcher on demand).
import fs from 'node:fs';
import zlib from 'node:zlib';
import { describe, expect, it } from 'vitest';

import { RARITIES } from '@/lib/cards/rules';

import { LIGHT_BASE, LIGHT_COLOURS, LIGHT_ENGINE, OneLight, lightMaps, whyNotLit } from './card-design3-light-core';

import type { LightCandidate, LightHandle, LightWorld } from './card-design3-light-core';
import type { Rarity } from '@/lib/cards/types';

const PUB = new URL('../../../public/cards-d3/', import.meta.url);
const SRC = new URL('./', import.meta.url);
const size = (f: string): number => fs.statSync(new URL(f, PUB)).size;
const okWorld: LightWorld = { reducedMotion: false, saveData: false, webgl: true };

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
  it('says why: reduced motion, the data saver, no WebGL, in that order', () => {
    expect(whyNotLit(okWorld)).toBeNull();
    expect(whyNotLit({ ...okWorld, reducedMotion: true })).toBe('reduced-motion');
    expect(whyNotLit({ ...okWorld, saveData: true })).toBe('save-data');
    expect(whyNotLit({ ...okWorld, webgl: false })).toBe('no-webgl');
    expect(whyNotLit({ reducedMotion: true, saveData: true, webgl: false })).toBe('reduced-motion');
  });

  it('mounts nothing in reduced motion, with the data saver, or without WebGL, and puts a lit card back when the setting turns on', async () => {
    for (const w of [{ reducedMotion: true }, { saveData: true }, { webgl: false }]) {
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

describe('the maps and the budget', () => {
  it('has the frame, the relief and the mask of every edition, each set under 120 kB', () => {
    for (const r of RARITIES) {
      const m = lightMaps(r);
      for (const u of [m.frame, m.normal, m.mask]) {
        expect(u.startsWith(LIGHT_BASE)).toBe(true);
        expect(fs.existsSync(new URL(u.slice(LIGHT_BASE.length), PUB))).toBe(true);
      }
      const total = size(m.frame.slice(LIGHT_BASE.length)) + size(m.normal.slice(LIGHT_BASE.length)) + size(m.mask.slice(LIGHT_BASE.length));
      expect(total).toBeLessThanOrEqual(120_000);
    }
  });

  it('keeps Gold, the heaviest, under half of the 233 kB it had before the relief map was halved', () => {
    const m = lightMaps('UR');
    const total = size(m.frame.slice(LIGHT_BASE.length)) + size(m.normal.slice(LIGHT_BASE.length)) + size(m.mask.slice(LIGHT_BASE.length));
    expect(total).toBeLessThan(233_100 / 2 + 1);
  });

  it('has a colour set for each edition', () => {
    for (const r of RARITIES) {
      const c = LIGHT_COLOURS[r];
      for (const v of [c.main, c.accent, c.dark]) expect(v).toMatch(/^#[0-9a-fA-F]{6}$/);
    }
  });

  it('keeps the engine small (it is fetched on demand, by one card): under 16 kB gzipped', () => {
    const gz = zlib.gzipSync(fs.readFileSync(new URL('foil.js', PUB)), { level: 9 }).length;
    expect(gz).toBeLessThan(16_000);
    expect(LIGHT_ENGINE).toBe(`${LIGHT_BASE}foil.js`);
  });
});

describe('the engine file', () => {
  const src = fs.readFileSync(new URL('foil.js', PUB), 'utf8');

  it('never adds rim light, tint or a cut to the photo plate: the subject is the plate itself', () => {
    expect(src).toContain("f('rimK', opts.plate ? 0 : 1)");
    expect(src).toContain('opts.plate || opts.photo');
    expect(src).not.toMatch(/\bfetch\(|XMLHttpRequest|eval\(|new Function\(|document\.write/);
  });

  it('adds nothing to the photo colour (sc) in plate mode, in any edition branch of the shader', () => {
    const a = src.indexOf('vec3 sc=lin(sub.rgb'), b = src.indexOf('vec3 scene=mix(bg,sc,sub.a)');
    expect(a).toBeGreaterThan(0);
    expect(b).toBeGreaterThan(a);
    const lines = src.slice(a, b).split('\n');
    for (let ed = 0; ed < 6; ed++) {
      // a tiny preprocessor: #if ED==n, #elif ED==n, #else, #endif (no nesting in this stretch)
      let active = true, taken = false;
      const live: string[] = [];
      for (const raw of lines) {
        const l = raw.trim();
        let m: RegExpExecArray | null;
        if ((m = /^#if ED==(\d)$/.exec(l))) { active = Number(m[1]) === ed; taken = active; continue; }
        if ((m = /^#elif ED==(\d)$/.exec(l))) { active = !taken && Number(m[1]) === ed; taken ||= active; continue; }
        if (l === '#else') { active = !taken; continue; }
        if (l === '#endif') { active = true; taken = false; continue; }
        if (/^#if ED>/.test(l)) { active = ed > 0; continue; }
        if (active) live.push(l);
      }
      const writes = live.filter((l, i) => i > 0 && /\bsc\s*(\+|-|\*|\/)?=[^=]/.test(l));
      for (const w of writes) expect(w, 'edition ' + ed + ': ' + w).toContain('rimK');
    }
    // the only plain assignment is the photo itself: gamma decode of the plate, nothing else
    expect(src.slice(a, b).match(/\bsc\s*=[^=]/g)).toHaveLength(1);
  });

  // The audit of the photo path, as a function so the tests can run it on the real shader and on mutated copies of it. It returns what is wrong (empty: clean).
  // Three things are checked: (1) every write to the photo colour sc, plain or through a swizzle (sc.rgb+=, sc.r=), carries rimK as a plain factor (never 1.-rimK, -rimK, /rimK);
  // (2) the scene colour is written once, from the photo; (3) the output colour of the photo area is the scene itself (the frame only counts where its alpha is above 0).
  const audit = (code: string): string[] => {
    const bad: string[] = [];
    const a0 = code.indexOf('vec3 sc=lin(sub.rgb'), b0 = code.indexOf('vec3 scene=mix(bg,sc,sub.a)');
    if (a0 < 0 || b0 < a0) return ['photo lines not found'];
    const lines = code.slice(a0, b0).split('\n').map((l) => l.trim());
    lines.forEach((l, i) => {
      if (i === 0) return;
      if (!/\bsc(\.[rgbaxyzw]+)?\s*([-+*/])?=[^=]/.test(l)) return;
      const gated = /\*\s*rimK\b|\brimK\s*\*/.test(l) && !/[-/]\s*rimK\b|\(\s*1\.\s*-\s*rimK|rimK\s*[-/]/.test(l);
      if (!gated) bad.push('ungated write to sc: ' + l);
    });
    const tail = code.slice(b0);
    const tailLines = tail.split('\n').map((l) => l.trim());
    tailLines.forEach((l, i) => {
      if (i > 0 && /\bscene(\.[rgbaxyzw]+)?\s*([-+*/])?=[^=]/.test(l)) bad.push('scene written after the photo line: ' + l);
      if (/\bsc(\.[rgbaxyzw]+)?\s*([-+*/])?=[^=]/.test(l)) bad.push('sc written after the scene line: ' + l);
    });
    const outs = tail.match(/\boutc(\.[rgbaxyzw]+)?\s*([-+*/])?=[^=][^;]*;/g) ?? [];
    if (outs.length !== 1 || outs[0] !== 'outc=mix(sqrt(clamp(scene,0.,1.)),sqrt(fc),fa);') bad.push('outc is not the one mix of the scene and the frame: ' + outs.join(' | '));
    if (!tail.includes('float fa=fr.a*(1.-cov);')) bad.push('the frame weight fa changed');
    if (!/gl_FragColor=vec4\(outc,1\.\);\}`;/.test(tail)) bad.push('the output is not outc');
    return bad;
  };

  it('passes the photo audit on the real shader', () => {
    expect(audit(src)).toEqual([]);
  });

  const mutate = (from: string, to: string): string => {
    expect(src.includes(from), 'mutation target present: ' + from).toBe(true);
    return src.replace(from, to);
  };

  it('catches a write to the photo through a swizzle', () => {
    expect(audit(mutate('sc+=(.012+.05*sc)*sat*.6*rimK;', 'sc.rgb+=(.012+.05*sc)*sat*.6*rimK;'))).toEqual([]);
    expect(audit(mutate('sc+=(.012+.05*sc)*sat*.6*rimK;', 'sc.rgb+=(.012+.05*sc)*sat*.6;')).length).toBeGreaterThan(0);
    expect(audit(mutate('sc+=(.012+.05*sc)*sat*.6*rimK;', 'sc.r=sc.r+.05;')).length).toBeGreaterThan(0);
    expect(audit(mutate('sc+=(.012+.05*sc)*sat*.6*rimK;', 'sc.g*=1.04;')).length).toBeGreaterThan(0);
  });

  it('catches an inverted or divided gate', () => {
    expect(audit(mutate('sc+=(.012+.05*sc)*sat*.6*rimK;', 'sc+=(.012+.05*sc)*sat*.6*(1.-rimK);')).length).toBeGreaterThan(0);
    expect(audit(mutate('sc+=(.012+.05*sc)*sat*.6*rimK;', 'sc+=(.012+.05*sc)*sat*.6/rimK;')).length).toBeGreaterThan(0);
    expect(audit(mutate('rim*.20*rimK*smoothstep', 'rim*.20*(1.-rimK)*smoothstep')).length).toBeGreaterThan(0);
    expect(audit(mutate('rim*rimK*(.12+.07*float(ED))', 'rim*(1.-rimK)*(.12+.07*float(ED))')).length).toBeGreaterThan(0);
  });

  it('catches a later write that changes the photo area (scene, outc, the frame weight)', () => {
    expect(audit(mutate('vec3 scene=mix(bg,sc,sub.a);', 'vec3 scene=mix(bg,sc,sub.a);\n  scene+=.02;')).length).toBeGreaterThan(0);
    expect(audit(mutate('vec3 scene=mix(bg,sc,sub.a);', 'vec3 scene=mix(bg,sc,sub.a);\n  scene.rgb*=1.05;')).length).toBeGreaterThan(0);
    expect(audit(mutate('vec3 outc=mix(sqrt(clamp(scene,0.,1.)),sqrt(fc),fa);', 'vec3 outc=mix(sqrt(clamp(scene,0.,1.)),sqrt(fc),fa)+.01*sub.a;')).length).toBeGreaterThan(0);
    expect(audit(mutate('gl_FragColor=vec4(outc,1.);}', 'outc.r+=.01;gl_FragColor=vec4(outc,1.);}')).length).toBeGreaterThan(0);
    expect(audit(mutate('float fa=fr.a*(1.-cov);', 'float fa=max(fr.a*(1.-cov),.02);')).length).toBeGreaterThan(0);
  });

  it('writes no long or medium dash', () => {
    expect(src.includes('\u2014') || src.includes('\u2013')).toBe(false);
  });

  it('degrades to the still card without WebGL: mode css, canvas hidden, the card untouched', async () => {
    const style = { cssText: '', display: '', props: {} as Record<string, string>, setProperty(k: string, v: string) { this.props[k] = v; }, removeProperty(k: string) { delete this.props[k]; }, transform: '' };
    const canvases: Array<{ style: { display: string; cssText: string }; getContext: () => null }> = [];
    const g = globalThis as unknown as Record<string, unknown>;
    const saved = { document: g.document, matchMedia: g.matchMedia, caf: g.cancelAnimationFrame };
    g.cancelAnimationFrame = () => {};
    g.document = { createElement: () => { const c = { width: 0, height: 0, className: '', style: { display: '', cssText: '' }, setAttribute() {}, getContext: () => null, remove() {} }; canvases.push(c); return c; }, hidden: false };
    g.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
    try {
      const mod = (await import(/* @vite-ignore */ new URL('foil.js', PUB).href)) as { mountFoil(el: unknown, o: Record<string, unknown>): { mode: string; reason?: string; ready: Promise<unknown>; destroy(): void } };
      const mount = { append() {} };
      const card = { style, dataset: {} as Record<string, string>, clientWidth: 360 };
      const f = mod.mountFoil(card, { edition: 'R', plate: {}, frame: 'x', normal: 'y', mask: 'z', mount, touch: false, lean: 0 });
      await f.ready;
      expect(f.mode).toBe('css');
      expect(f.reason).toBe('no webgl');
      expect(card.dataset.foil).toBe('css');
      expect(canvases[0]!.style.display).toBe('none');
      expect(style.transform).toBe('');
      f.destroy();
      expect(card.dataset.foil).toBeUndefined();
    } finally {
      g.document = saved.document; g.matchMedia = saved.matchMedia; g.cancelAnimationFrame = saved.caf;
    }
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
