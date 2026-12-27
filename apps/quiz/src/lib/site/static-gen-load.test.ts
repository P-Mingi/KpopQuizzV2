import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { STATIC_GEN_DEFAULT, staticGenLoad } from './static-gen-load';

describe('static generation load cap', () => {
  it('caps at 2 workers of 2 pages by default', () => {
    expect(staticGenLoad(undefined)).toEqual({ cpus: 2, staticGenerationMaxConcurrency: 2 });
    expect(staticGenLoad('')).toEqual(STATIC_GEN_DEFAULT);
  });

  it('gives back the Next defaults on "default"', () => {
    expect(staticGenLoad('default')).toEqual({});
    expect(staticGenLoad(' DEFAULT ')).toEqual({});
  });

  it('reads <workers>x<pages> within 1 to 16', () => {
    expect(staticGenLoad('3x2')).toEqual({ cpus: 3, staticGenerationMaxConcurrency: 2 });
    expect(staticGenLoad('1x1')).toEqual({ cpus: 1, staticGenerationMaxConcurrency: 1 });
    expect(staticGenLoad('16x16')).toEqual({ cpus: 16, staticGenerationMaxConcurrency: 16 });
  });

  it('keeps the cap on an unreadable or out of range value', () => {
    for (const bad of ['0x2', '2x0', '17x1', '4', 'x2', '2x', 'two', '-1x2', '2x2x2']) {
      expect(staticGenLoad(bad)).toEqual(STATIC_GEN_DEFAULT);
    }
  });

  it('is wired into next.config experimental', () => {
    const src = readFileSync(join(__dirname, '../../../next.config.ts'), 'utf8');
    expect(src).toMatch(/experimental:\s*\{[^}]*\.\.\.staticGenLoad\(process\.env\.KPQ_STATIC_GEN\)/);
  });
});
