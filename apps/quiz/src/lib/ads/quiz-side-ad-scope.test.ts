// ADS-READY-1 part B: forward-only guard (lib/site/kpop-adsense.test.ts stays as it is). In the code paths of kpopquiz.org the ONLY file that names the AdSense
// script or adsbygoogle is components/ads/quiz-side-rail.tsx, and it is reachable only through a build flag literal.
// Scope: every non test source file under src/ is scanned, minus the hub-only code, which the kpop build never mounts:
//   components/cards-bridge, components/cards (the cards pages, hub only), lib/cards (the hub's ad helpers that the side ad reuses as pure exports, never
//   a script), and the side ad's own pure module lib/ads/quiz-side-ad.ts (it holds the script address and attributes, it loads nothing).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

const SRC = path.resolve(__dirname, '../..');
const NAMES = /adsbygoogle|pagead2\.googlesyndication|googlesyndication\.com\/pagead|AD_SCRIPT_BASE/;
const HUB_ONLY = ['components/cards-bridge/', 'components/cards/', 'lib/cards/'];
const PURE = ['lib/ads/quiz-side-ad.ts'];

function walk(dir: string, out: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    const p = path.join(dir, n);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(n) && !/\.test\.(ts|tsx)$/.test(n)) out.push(p);
  }
  return out;
}
const rel = (p: string): string => path.relative(SRC, p).split(path.sep).join('/');

describe('who names the ad script on kpopquiz.org', () => {
  const kpopFiles = walk(SRC).filter((f) => !HUB_ONLY.some((h) => rel(f).startsWith(h)) && !PURE.includes(rel(f)));
  it('only components/ads/quiz-side-rail.tsx', () => {
    const hits = kpopFiles.filter((f) => NAMES.test(readFileSync(f, 'utf8'))).map(rel);
    expect(hits).toEqual(['components/ads/quiz-side-rail.tsx']);
  });
  it('the rail is imported only by the mount, behind the build flag literal; the controller only by the hook (behind the flag) and the rail', () => {
    const importers = (needle: RegExp) => walk(SRC).filter((f) => needle.test(readFileSync(f, 'utf8'))).map(rel).sort();
    expect(importers(/import\('\.\/quiz-side-rail'\)/)).toEqual(['components/ads/quiz-side-ad-mount.tsx']);
    expect(importers(/quiz-side-ad-client'/)).toEqual(['components/ads/quiz-side-rail.tsx', 'lib/ads/quiz-side-ad-hook.ts']);
    const mount = readFileSync(path.join(SRC, 'components/ads/quiz-side-ad-mount.tsx'), 'utf8');
    expect(mount).toMatch(/const BUILT = process\.env\.NEXT_PUBLIC_NET_QUIZ_SIDE_AD === '1'/);
    expect(mount).toMatch(/BUILT \? lazy\(\(\) => import\('\.\/quiz-side-rail'\)\) : null/);
    const hook = readFileSync(path.join(SRC, 'lib/ads/quiz-side-ad-hook.ts'), 'utf8');
    expect(hook).toMatch(/if \(!SIDE_AD_BUILT[^)]*\) return;/);
  });
  it('flag unset: the hook never loads the controller and no script or global is created', async () => {
    const g = globalThis as Record<string, unknown>;
    const appended: unknown[] = [];
    g.document = { head: { appendChild: (n: unknown) => { appended.push(n); } }, createElement: () => ({}) };
    const hook = await import('@/lib/ads/quiz-side-ad-hook');
    expect(hook.SIDE_AD_BUILT).toBe(false);
    hook.sideAdStart('q1', 'classic');
    hook.sideAdComplete('q1', 'classic');
    await new Promise((r) => setTimeout(r, 100));
    expect(appended).toEqual([]);
    expect(g.adsbygoogle).toBeUndefined();
    delete g.document;
  });
});
