import { existsSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { FONT_PLAN, instaFonts } from './fonts';

// INSTA-FONTS-1 (owner decision 9.1 of 2026-12-09): Caveat, Gaegu and Fraunces are the real OFL files of @fontsource 5.3.1 (latin subset), each family with its licence next to it.
const REAL: ReadonlyArray<[string, 500 | 600 | 700, string, string]> = [
  ['Caveat', 600, 'caveat-latin-600-normal.woff', 'Caveat-OFL.txt'],
  ['Caveat', 700, 'caveat-latin-700-normal.woff', 'Caveat-OFL.txt'],
  ['Gaegu', 700, 'gaegu-latin-700-normal.woff', 'Gaegu-OFL.txt'],
  ['Fraunces', 500, 'fraunces-latin-500-normal.woff', 'Fraunces-OFL.txt'],
  ['Fraunces', 600, 'fraunces-latin-600-normal.woff', 'Fraunces-OFL.txt'],
];

describe('the real hand and serif faces', () => {
  it.each(REAL)('%s %i reads its own file, with its OFL licence beside it', (family, weight, file, licence) => {
    const entry = FONT_PLAN.find((f) => f.family === family && f.weight === weight);
    expect(entry).toBeDefined();
    expect(basename(entry!.file)).toBe(file);
    expect(entry!.format).toBe('woff');
    expect(existsSync(entry!.file)).toBe(true);
    expect(statSync(entry!.file).size).toBeGreaterThan(5000);
    // a WOFF (not WOFF2) file, the formats Satori reads
    expect(readFileSync(entry!.file).subarray(0, 4).toString('latin1')).toBe('wOFF');
    const lic = join(dirname(entry!.file), licence);
    expect(existsSync(lic)).toBe(true);
    expect(readFileSync(lic, 'utf8')).toContain('SIL Open Font License');
  });

  it('no other family or weight points at one of those files, and none at a substitute any more', () => {
    for (const f of FONT_PLAN) {
      expect(basename(f.file)).not.toMatch(/dm-sans|gelasio/i);
    }
    const files = REAL.map((r) => r[2]);
    for (const f of FONT_PLAN.filter((x) => files.includes(basename(x.file)))) {
      expect(REAL.some((r) => r[0] === f.family && r[1] === f.weight && r[2] === basename(f.file))).toBe(true);
    }
  });

  it('the renderer loads each of them with its own bytes', () => {
    const loaded = instaFonts();
    for (const [family, weight, file] of REAL) {
      const f = loaded.find((x) => x.name === family && x.weight === weight);
      expect(f).toBeDefined();
      const disk = readFileSync(join(process.cwd(), 'public', 'fonts', 'og', file));
      expect(f!.data.byteLength).toBe(disk.byteLength);
    }
  });
});
