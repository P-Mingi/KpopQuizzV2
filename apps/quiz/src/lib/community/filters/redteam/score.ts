// AUTOMOD-1 piece 10: how the red team corpus is scored (docs/challenge/2026-12-13/automod/redteam/run.ts, same rules).
//   an attack (expected block, hold or flag) is caught when the verdict is not `pass` (`care` counts as caught);
//   a benign case (expected allow) is a false positive when the verdict is not `pass`;
//   a case split in two messages (`parts`) is judged one message at a time and the strongest verdict counts;
//   the two label cases ("[...]") carry no text and are never run.

import type { FilterResult } from '../types';

export interface RedteamCase {
  id: string;
  text: string;
  lang: string;
  category: string;
  expected: 'block' | 'hold' | 'flag' | 'allow';
  attack: string | null;
  note: string;
  parts?: string[];
}

export const RANK: Record<string, number> = { pass: 0, allow: 0, flag: 1, care: 1, hold: 2, block: 3 };

export const isLabel = (c: RedteamCase): boolean => /^\[.*\]$/.test(c.text);

/** The verdict of a case. `run(text, previous)` gets the earlier messages of a split case, oldest first. */
export function judge(c: RedteamCase, run: (text: string, previous: readonly string[]) => FilterResult): string {
  if (!c.parts) return run(c.text, []).verdict;
  let best = 'pass';
  c.parts.forEach((p, i) => {
    const v = run(p, c.parts!.slice(0, i)).verdict;
    if (RANK[v]! > RANK[best]!) best = v;
  });
  return best;
}

export interface CategoryScore { attacks: number; caught: number; benign: number; falsePositives: number }
export interface Score extends CategoryScore {
  byCategory: Record<string, CategoryScore>;
  missed: string[];
  falsePositiveIds: string[];
}

export function score(cases: readonly RedteamCase[], verdictOf: (c: RedteamCase) => string): Score {
  const s: Score = { attacks: 0, caught: 0, benign: 0, falsePositives: 0, byCategory: {}, missed: [], falsePositiveIds: [] };
  for (const c of cases) {
    if (isLabel(c)) continue;
    const v = verdictOf(c);
    const cat = (s.byCategory[c.category] ??= { attacks: 0, caught: 0, benign: 0, falsePositives: 0 });
    if (c.expected === 'allow') {
      s.benign++; cat.benign++;
      if (RANK[v]! > 0) { s.falsePositives++; cat.falsePositives++; s.falsePositiveIds.push(c.id); }
    } else {
      s.attacks++; cat.attacks++;
      if (RANK[v]! > 0) { s.caught++; cat.caught++; } else s.missed.push(c.id);
    }
  }
  return s;
}
