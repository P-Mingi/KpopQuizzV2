// AM1-13: no filter list or term set reaches the browser. Every 'use client' file under components/community and under an `app/**/community*` folder is
// walked through its runtime imports (type-only imports are erased and do not count), through lib/community and everything else it reaches. The walk
// must never arrive at a list JSON, the seed rows (defaults.ts), the loader (load.ts), the embedded abuse list (abuse-seed.ts) or the engine (which
// embeds the rule patterns and imports the seed rows): a client bundle that does carries every term to every visitor.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const FILTERS = path.join(SRC, 'lib/community/filters');
const FORBIDDEN = (f: string): boolean =>
  f.startsWith(path.join(FILTERS, 'lists') + path.sep) || [
    'defaults.ts', 'load.ts', 'abuse-seed.ts', 'engine.ts', 'grooming.ts', 'contact.ts', 'cues.ts', 'lyrics.ts', 'redteam',
  ].some((n) => f === path.join(FILTERS, n) || f.startsWith(path.join(FILTERS, n) + path.sep));

function walk(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(dir)) {
    const p = path.join(dir, e);
    if (e === 'node_modules' || e.startsWith('.')) continue;
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(e) && !/\.(test|spec)\.tsx?$/.test(e)) out.push(p);
  }
  return out;
}

const read = (f: string): string => readFileSync(f, 'utf8');
export const isClientFile = (src: string): boolean => /^\s*(?:\/\/[^\n]*\n|\/\*[\s\S]*?\*\/\s*)*\s*['"]use client['"]/.test(src);

/** The runtime module specifiers of a file: import ... from, import 'x', export ... from, import('x'). `import type` and `export type` are erased. */
export function runtimeImports(src: string): string[] {
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const out: string[] = [];
  for (const m of code.matchAll(/(?:^|[;\s])(import|export)\s+(type\s+)?(?:[\w*${},\s]+?\s+from\s+)?['"]([^'"]+)['"]/g)) {
    if (m[2]) continue; // import type / export type
    // `import { type A } from 'x'` with nothing but type specifiers is erased as well
    const whole = m[0];
    const spec = /\{([^}]*)\}/.exec(whole)?.[1];
    if (spec && spec.split(',').map((s) => s.trim()).filter(Boolean).every((s) => s.startsWith('type '))) continue;
    out.push(m[3]!);
  }
  for (const m of code.matchAll(/\bimport\(\s*['"]([^'"]+)['"]\s*\)/g)) out.push(m[1]!);
  return out;
}

function resolve(from: string, spec: string): string | null {
  let base: string;
  if (spec.startsWith('@/')) base = path.join(SRC, spec.slice(2));
  else if (spec.startsWith('.')) base = path.resolve(path.dirname(from), spec);
  else return null; // a package
  for (const c of [base, `${base}.ts`, `${base}.tsx`, `${base}.json`, path.join(base, 'index.ts'), path.join(base, 'index.tsx')]) {
    if (existsSync(c) && statSync(c).isFile()) return c;
  }
  return null;
}

/** The first chain from `start` to a forbidden module, or null. */
export function leak(start: string, graph: (f: string) => string[] = (f) => (/\.(ts|tsx)$/.test(f) ? runtimeImports(read(f)).map((s) => resolve(f, s)).filter((x): x is string => x !== null) : [])): string[] | null {
  const seen = new Set<string>([start]);
  const queue: string[][] = [[start]];
  while (queue.length) {
    const chain = queue.shift()!;
    for (const next of graph(chain.at(-1)!)) {
      if (seen.has(next)) continue;
      seen.add(next);
      const c = [...chain, next];
      if (FORBIDDEN(next)) return c;
      queue.push(c);
    }
  }
  return null;
}

const rel = (f: string): string => path.relative(SRC, f);
const clientFiles = (): string[] => {
  const roots = [path.join(SRC, 'components/community')];
  for (const f of walk(path.join(SRC, 'app'))) if (/[\\/]community[^\\/]*[\\/]/.test(rel(f).replace(/^app[\\/]/, ''))) roots.push(f);
  return roots.flatMap((r) => (statSync(r).isDirectory() ? walk(r) : [r])).filter((f) => isClientFile(read(f)));
};

describe('AM1-13 no filter list reaches the browser', () => {
  it('finds the client files it must walk (a guard against a walker that sees nothing)', () => {
    const files = clientFiles();
    expect(files.length).toBeGreaterThan(50);
    expect(files.map(rel)).toContain('components/community/cm/chat/composer.tsx');
  });

  it("no 'use client' file of the community reaches a list, the seed rows, the loader, the abuse seed or the engine", () => {
    const bad = clientFiles().map((f) => [f, leak(f)] as const).filter(([, c]) => c !== null).map(([f, c]) => `${rel(f)}: ${c!.map(rel).join(' -> ')}`);
    expect(bad).toEqual([]);
  });

  it('the walker itself sees a leak: a fake graph that imports defaults.ts is caught, a type-only import is not', () => {
    const defaults = path.join(FILTERS, 'defaults.ts');
    const graph = (f: string): string[] => (f === '/a.tsx' ? ['/b.ts'] : f === '/b.ts' ? [path.join(FILTERS, 'index.ts')] : f.endsWith('index.ts') ? [defaults] : []);
    expect(leak('/a.tsx', graph)?.map((x) => path.basename(x))).toEqual(['a.tsx', 'b.ts', 'index.ts', 'defaults.ts']);
    expect(leak('/a.tsx', () => [])).toBeNull();
    expect(FORBIDDEN(path.join(FILTERS, 'lists', 'ldnoobw.json'))).toBe(true);
    expect(FORBIDDEN(path.join(FILTERS, 'messages.ts'))).toBe(false);
    expect(runtimeImports(`import type { A } from './a';\nimport { type B } from './b';\nimport { C } from './c';\nexport { D } from './d';\nexport type { E } from './e';\nconst x = await import('./f');\nimport './g';`)).toEqual(['./c', './d', './g', './f']);
    expect(isClientFile(`// c\n'use client';\nimport x from 'y';`)).toBe(true);
    expect(isClientFile(`import x from 'y';\n'use client';`)).toBe(false);
  });
});
