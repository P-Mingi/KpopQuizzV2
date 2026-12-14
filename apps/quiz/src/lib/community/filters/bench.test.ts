// AUTOMOD-1b AM1-08: the latency bench. `BENCH=1 vitest run src/lib/community/filters/bench --silent=false --reporter=verbose` prints p50, p95,
// max over the two red-team corpora (every rule on) and the two worst cases (a 1000 character text with 5 recent messages, a repetition
// trap). Without BENCH=1 it only checks that the worst cases stay far under a loose ceiling (never a tight wall-clock gate: the cap is
// tested with an injected clock in budget.test.ts).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { allOn, buildTermSet, compileNames, DEFAULT_FILTER_ROWS, filterText } from './index';
import { RULES } from './rules';

import type { FilterContext, FilterTermSet } from './index';

const here = path.dirname(fileURLToPath(import.meta.url));
const TERMS: FilterTermSet = buildTermSet([{ term: 'kys', action: 'block' }], allOn(DEFAULT_FILTER_ROWS));
const ALL_ON: Record<string, 'on'> = Object.fromEntries(RULES.map((r) => [r.id, 'on' as const]));
const NAMES = compileNames(['BTS', 'Jungkook', 'Jimin', 'Felix', 'Stray Kids', 'Hyunjin', '정국', '田柾国']);
const ctx = (previous: readonly string[]): FilterContext => ({ site: 'kpop', channel: 'chat', tier: 'member', terms: TERMS, names: NAMES, titles: [], recentTexts: previous, ruleModes: ALL_ON });

const MIXED = 'lol that was the best stage ever, did you see the dance break? my bias wrecked me again, im crying. anyone going to the fansign next week? the line was so long last time. ';
const cut = (s: string, n: number): string => s.slice(0, n);
const big = cut('lol '.repeat(40) + MIXED.repeat(8), 1000);
const trap = cut('a'.repeat(400) + 'add me add me '.repeat(40), 1000);
const previous = [0, 1, 2, 3, 4].map((i) => cut(MIXED.slice(i * 7) + MIXED, 60 + i * 10));

// Distinct words every run (no memo can help): 1000 characters of pseudo-words and 5 recent messages of the same kind.
let seed = 7;
const rnd = (): number => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pseudo = (): string => Array.from({ length: 1 + Math.floor(rnd() * 3) }, () => String.fromCharCode(97 + Math.floor(rnd() * 26))).join('') + Array.from({ length: 3 + Math.floor(rnd() * 5) }, () => String.fromCharCode(97 + Math.floor(rnd() * 26))).join('');
const fresh = (n: number): string => { let t = ''; while (t.length < n) t += pseudo() + ' '; return t.slice(0, n); };

const pct = (xs: number[], p: number): number => xs[Math.min(xs.length - 1, Math.floor((p / 100) * xs.length))]!;
function time(text: string, prev: readonly string[]): number {
  const t0 = performance.now();
  filterText(text, ctx(prev));
  return performance.now() - t0;
}
const median = (xs: number[]): number => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;

describe('AM1-08 latency bench', () => {
  it('prints p50, p95, max and the two worst cases', { timeout: 60000 }, () => {
    const texts: string[] = [];
    for (const f of ['corpus.json', 'corpus-e.json']) {
      const rows = JSON.parse(fs.readFileSync(path.join(here, 'redteam', f), 'utf8')) as { text: string }[];
      for (const r of rows) if (r.text && !/^\[.*\]$/.test(r.text)) texts.push(r.text);
    }
    for (const t of texts) time(t, []); // warm up
    const ms = texts.map((t) => time(t, [])).sort((a, b) => a - b);
    const worstBig = median(Array.from({ length: 9 }, () => time(big, previous)));
    const worstTrap = median(Array.from({ length: 9 }, () => time(trap, [])));
    const worstFresh = median(Array.from({ length: 9 }, () => time(fresh(1000), [fresh(80), fresh(60), fresh(100), fresh(70), fresh(90)])));
    if (process.env.BENCH === '1') {
      console.info(`[bench] ${texts.length} corpus texts: p50 ${pct(ms, 50).toFixed(2)} ms, p95 ${pct(ms, 95).toFixed(2)} ms, max ${ms[ms.length - 1]!.toFixed(2)} ms`);
      console.info(`[bench] worst case 1000 chars + 5 recent: ${worstBig.toFixed(1)} ms; repetition trap: ${worstTrap.toFixed(1)} ms; 1000 chars of fresh words + 5 recent: ${worstFresh.toFixed(1)} ms`);
    }
    expect(ms.length).toBeGreaterThan(100);
    expect(worstBig).toBeLessThan(500);
    expect(worstTrap).toBeLessThan(500);
    expect(worstFresh).toBeLessThan(500);
  });
});
