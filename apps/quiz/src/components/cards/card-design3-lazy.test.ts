// CARDS-V4: the face renderer of the new design is fetched on demand, as d3.css is (card-design3-slot.ts). With NET_CARDS_DESIGN3 off no module of a
// Cards page imports card-design3.tsx and nothing asks for it; with it on, the provider waits for it once and the cards below render the new face, on
// the server too. This file imports card-design3.tsx itself only through the slot, after a fresh module registry.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { prerenderToNodeStream } from 'react-dom/static';
import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { SIX } from './card-design3-fixture';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const SRC = path.resolve(HERE, '../..');

async function html(el: React.ReactElement): Promise<string> {
  const { prelude } = await prerenderToNodeStream(el);
  let s = '';
  for await (const c of prelude) s += String(c);
  return s;
}

// kq-guardian 2026-12-26: an explicit timeout. Each case resets the module graph and imports card-art, the provider and the renderer afresh, which
// can pass vitest's 5 s default on a loaded machine; the time is what a cold import takes, never a wait for something that may not come.
const COLD_IMPORT_MS = 30_000;

describe('the face renderer on demand', () => {
  beforeEach(() => { vi.resetModules(); });

  it('with the flag off: the card of before, and the renderer is never asked for', async () => {
    const slot = await import('./card-design3-slot');
    const { CardFront, CardBack } = await import('./card-art');
    const { Design3Provider } = await import('./card-design3-ctx');
    const off = renderToStaticMarkup(createElement(Design3Provider, { value: false, children: [createElement(CardFront, { card: SIX[0]!, key: 'f' }), createElement(CardBack, { key: 'b' })] }));
    expect(off).not.toMatch(/kd3/);
    expect(slot.design3Api()).toBeNull();
  }, COLD_IMPORT_MS);

  it('with the flag on: the provider waits for the renderer once, then every card below draws the new face and the new back', async () => {
    const slot = await import('./card-design3-slot');
    const { CardFront, CardBack } = await import('./card-art');
    const { Design3Provider } = await import('./card-design3-ctx');
    expect(slot.design3Api()).toBeNull();
    const on = await html(createElement(Design3Provider, { value: true, children: [createElement(CardFront, { card: SIX[4]!, key: 'f' }), createElement(CardBack, { key: 'b' })] }));
    expect(on).toMatch(/kd3 kd3-UR/);
    expect(on).toMatch(/kd3-back/);
    expect(slot.design3Api()).not.toBeNull();
    // loaded: a static render (the opening's cardHTML) draws at once, with nothing to wait for
    expect(renderToStaticMarkup(createElement(Design3Provider, { value: true, children: createElement(CardFront, { card: SIX[0]! }) }))).toMatch(/kd3 kd3-C/);
  }, COLD_IMPORT_MS);

  it('the opening\'s flag can load the renderer without changing the faces of the binder (load without value)', async () => {
    const slot = await import('./card-design3-slot');
    const { CardFront } = await import('./card-art');
    const { Design3Provider } = await import('./card-design3-ctx');
    const out = await html(createElement(Design3Provider, { value: false, load: true, children: createElement(CardFront, { card: SIX[1]! }) }));
    expect(out).not.toMatch(/kd3/);
    expect(slot.design3Api()).not.toBeNull();
  }, COLD_IMPORT_MS);

  it('every render with the flag on calls use() on the one promise of the slot, never only until the renderer is there (React forbids skipping a use() that suspended)', async () => {
    const ctx = fs.readFileSync(path.join(SRC, 'components/cards/card-design3-ctx.tsx'), 'utf8');
    const art = fs.readFileSync(path.join(SRC, 'components/cards/card-art.tsx'), 'utf8');
    expect(ctx).toContain('  if (load) use(loadDesign3());');
    expect(art.split('const m = d3 ? use(loadDesign3()) : null;').length - 1).toBe(2);
    expect(ctx + art).not.toMatch(/\?\? use\(|design3Api\(\)/);
    // fetched on demand: one promise, fulfilled once loaded
    const slot = await import('./card-design3-slot');
    const p = slot.loadDesign3() as Promise<unknown> & { status?: string };
    expect(slot.loadDesign3()).toBe(p);
    await p;
    expect(p.status).toBe('fulfilled');
  }, COLD_IMPORT_MS);

  it('a renderer evaluated first (a server render, a test) gives a promise fulfilled from the start: use() never waits for it', async () => {
    await import('./card-design3');
    const slot = await import('./card-design3-slot');
    const p = slot.loadDesign3() as Promise<unknown> & { status?: string; value?: unknown };
    expect(p.status).toBe('fulfilled');
    expect(p.value).toBe(slot.design3Api());
    expect(slot.loadDesign3()).toBe(p);
  }, COLD_IMPORT_MS);

  it('no module of the app imports card-design3.tsx, except the slot (on demand) and the Cards layout (a server component, behind the flag)', () => {
    const walk = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
    const users = walk(SRC)
      .filter((f) => /\.(tsx?|mts)$/.test(f) && !/\.test\.tsx?$/.test(f))
      .filter((f) => /(from|import\()\s*['"](\.\/|@\/components\/cards\/)card-design3['"]/.test(fs.readFileSync(f, 'utf8')))
      .map((f) => path.relative(SRC, f)).sort();
    expect(users).toEqual(['app/sites/[site]/(hub)/kpopcards/layout.tsx', 'components/cards/card-design3-slot.ts']);
    const slot = fs.readFileSync(path.join(SRC, 'components/cards/card-design3-slot.ts'), 'utf8');
    expect(slot).toMatch(/import\('\.\/card-design3'\)/);
    expect(slot).not.toMatch(/^import \{[^}]*\} from '\.\/card-design3';/m);
    expect(fs.readFileSync(path.join(SRC, 'app/sites/[site]/(hub)/kpopcards/layout.tsx'), 'utf8')).not.toMatch(/^['"]use client['"]/);
  });
});
