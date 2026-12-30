// CARDS-V4, Mingi 2026-12-26: NET_CARDS_DESIGN3 and NET_CARDS_OPENING4 always switch on together. The v4 opening (and the new cards) only with both;
// one alone behaves as both off, and the server log says so.
import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';

import { cardsV4On, design3On, halfOnLine, opening4On, resetHalfOnWarning } from './v4-flags';

const SRC = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const D3 = 'NET_CARDS_DESIGN3';
const O4 = 'NET_CARDS_OPENING4';

describe('the two flags switch on together', () => {
  beforeEach(() => resetHalfOnWarning());
  it('both on: on. Both off: off, and nothing is logged', () => {
    const said: string[] = [];
    expect(cardsV4On({ [D3]: '1', [O4]: 'true' }, (l) => said.push(l))).toBe(true);
    expect(cardsV4On({}, (l) => said.push(l))).toBe(false);
    expect(cardsV4On({ [D3]: '0', [O4]: 'false' }, (l) => said.push(l))).toBe(false);
    expect(said).toEqual([]);
  });
  it('one alone, either one: both behave as off, and the log says which one is on and that both are treated as off', () => {
    for (const [env, on, off] of [[{ [D3]: '1' }, D3, O4], [{ [O4]: '1' }, O4, D3], [{ [D3]: 'true', [O4]: '0' }, D3, O4]] as const) {
      resetHalfOnWarning();
      const said: string[] = [];
      expect(cardsV4On(env, (l) => said.push(l))).toBe(false);
      expect(said).toEqual([halfOnLine(on, off)]);
      expect(said[0]).toContain(`${on} is on but ${off} is off`);
      expect(said[0]).toContain('both are treated as off');
    }
  });
  it('the log line is said once per server process, not on every page', () => {
    const said: string[] = [];
    for (let i = 0; i < 5; i++) cardsV4On({ [O4]: '1' }, (l) => said.push(l));
    expect(said).toHaveLength(1);
  });
  it('the readers the layout uses follow the pair: one alone gives neither the new cards nor the v4 opening', () => {
    const quiet = console.warn;
    console.warn = () => {};
    try {
      expect(design3On({ [D3]: '1' })).toBe(false);
      expect(opening4On({ [O4]: '1' })).toBe(false);
      expect(design3On({ [O4]: '1' })).toBe(false);
      expect(opening4On({ [D3]: '1' })).toBe(false);
      expect(design3On({ [D3]: '1', [O4]: '1' })).toBe(true);
      expect(opening4On({ [D3]: '1', [O4]: '1' })).toBe(true);
    } finally {
      console.warn = quiet;
    }
  });
  it('the Cards layout reads the two flags through the pair only, never the raw readers, and no other module reads them', () => {
    const layout = fs.readFileSync(path.join(SRC, 'app/sites/[site]/(hub)/kpopcards/layout.tsx'), 'utf8');
    expect(layout).toContain("import { design3On, opening4On } from '@/lib/cards/v4-flags';");
    expect(layout).not.toMatch(/design3-flag'|opening4-flag'/);
    const users: string[] = [];
    const walk = (d: string): void => {
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        const p = path.join(d, e.name);
        if (e.isDirectory()) walk(p);
        else if (/\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) && /from '[^']*(design3-flag|opening4-flag)'/.test(fs.readFileSync(p, 'utf8'))) users.push(path.relative(SRC, p));
      }
    };
    walk(SRC);
    expect(users).toEqual(['lib/cards/v4-flags.ts']);
  });
});
