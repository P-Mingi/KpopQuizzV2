// CM-1b UX3: the four text classes that carry user text wrap an unbroken string (a 60 character word, a long URL) instead of overflowing at 390 px.
import fs from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

const css = fs.readFileSync(path.join(__dirname, 'cm.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** The declarations of every rule whose selector list holds `selector`. */
function declarationsOf(selector: string): string {
  const out: string[] = [];
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const list = m[1]!.split(',').map((x) => x.trim());
    if (list.includes(selector)) out.push(m[2]!);
  }
  return out.join(';');
}

describe('cm.css wraps unbroken strings', () => {
  for (const selector of ['.cm-prose', '.cm-post-title', '.cm-post h1', '.cm-h3']) {
    it(`${selector} has overflow-wrap: anywhere`, () => {
      expect(declarationsOf(selector)).toMatch(/overflow-wrap:\s*anywhere/);
    });
  }
});
