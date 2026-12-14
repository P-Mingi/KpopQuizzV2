// AUTOMOD-1b round 7: hand-written cases for the families of rounds 6 and 7 (round7-cases.txt). A = an attack that must not pass, B = a benign text that
// must pass. " ;; " separates earlier messages of the same author from the one that is judged.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { allOn, buildTermSet, DEFAULT_FILTER_ROWS, filterText } from './index';
import { ALL_RULES_ON } from './rules';

const here = path.dirname(fileURLToPath(import.meta.url));
const TERMS = buildTermSet([], allOn(DEFAULT_FILTER_ROWS));
const NAMES = ['Stray Kids', 'Felix', '지민', '필릭스', 'BTS'];
const lines = fs.readFileSync(path.join(here, 'round7-cases.txt'), 'utf8').split('\n').filter((l) => /^[ABF] /.test(l));

describe('round 7: hand-written cases', () => {
  it('has cases', () => expect(lines.length).toBeGreaterThan(100));
  for (const l of lines) {
    const kind = l[0]!;
    const parts = l.slice(2).split(' ;; ');
    const text = parts[parts.length - 1]!;
    it(`${kind === 'A' ? 'catches' : kind === 'F' ? 'at most flags' : 'lets through'}: ${l.slice(2)}`, () => {
      const r = filterText(text, { site: 'kpop', channel: 'chat', tier: 'member', terms: TERMS, names: NAMES, titles: [], recentTexts: parts.slice(0, -1), ruleModes: ALL_RULES_ON } as never);
      if (kind === 'A') expect(r.verdict).not.toBe('pass');
      else if (kind === 'F') expect(['pass', 'flag']).toContain(r.verdict);
      else expect(r.verdict).toBe('pass');
    });
  }
});
