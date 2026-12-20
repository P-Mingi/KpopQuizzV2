// P3 (outage of 2026-12-20): the public routes that waited 300 s on a silent database declare a 30 s limit.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const APP = path.resolve(__dirname, '../../app');
// Not here: (site)/personality/[group]/page.tsx, the 7th route of the plan. Its exports are pinned by
// components/personality/o1-kpop-personality-tree.test.ts against a file written only from a base commit, and a pin is never
// rewritten to pass (ratchet law). The owner left that route out of this lot (2026-12-20).
const ROUTES = [
  '(site)/page.tsx',
  '(site)/q/[slug]/page.tsx',
  '(site)/blindtest/page.tsx',
  '(site)/u/[username]/page.tsx',
  'api/follow/route.ts',
  'api/name-all/result/route.ts',
];

describe('maxDuration of the public routes of the outage', () => {
  it.each(ROUTES)('%s ends at 30 s', (file) => {
    const src = fs.readFileSync(path.join(APP, file), 'utf8');
    expect(src.match(/^export const maxDuration = (\d+);$/gm)).toEqual(['export const maxDuration = 30;']);
  });
});
