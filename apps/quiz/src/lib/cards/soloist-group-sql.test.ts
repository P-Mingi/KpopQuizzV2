// CARDS-C1a: the proof of docs/chantier/sql/CARDS-C1a.sql (and its rollback) on PGlite, on top of the real files 104, 105, 107 and 110. The file lives
// outside git (docs/chantier), so the proof runs where it exists and is skipped where it does not.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it, vi } from 'vitest';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

import { CARDS_SQL } from './sql-harness';
import { coreDb, newUser, one, openSql, tryOpen } from '../kpopcards/sql-fixture';

const REPO = path.resolve(CARDS_SQL, '../../..');
const roots = [REPO, path.resolve(REPO, '../../..')];
const find = (file: string): string | null => roots.map((r) => path.join(r, 'docs/chantier/sql', file)).find((p) => existsSync(p)) ?? null;
const APPLY = find('CARDS-C1a.sql');
const UNDO = find('CARDS-C1a-rollback.sql');

describe.skipIf(!APPLY || !UNDO)('CARDS-C1a.sql: cards_theme_of follows the group row of an idol', () => {
  // The file refuses 23:50 to 00:30 UTC by the database clock; the proof runs with the clock of the test machine, so it is run outside that window.
  const t = new Date();
  const inWindow = (t.getUTCHours() === 23 && t.getUTCMinutes() >= 50) || (t.getUTCHours() === 0 && t.getUTCMinutes() < 30);
  const sql = (p: string | null): string => readFileSync(p!, 'utf8');

  it('is one DO block with Verify lines, an Undo line, no dash and the 23:50 to 00:30 guard', () => {
    for (const [p, tag] of [[APPLY, 'c1a'], [UNDO, 'c1r']] as const) {
      const text = sql(p);
      const code = text.split('\n').filter((l) => !l.startsWith('--')).join('\n').trim();
      expect(code.startsWith(`do $${tag}$\nbegin`)).toBe(true);
      expect(code.endsWith(`end\n$${tag}$;`)).toBe(true);
      expect(code.split(`$${tag}$`).length).toBe(3);
      expect(text).toMatch(/^-- Verify: /m);
      expect(text).toContain("time '23:50'");
      expect(text).toContain("time '00:30'");
      expect(text).not.toMatch(new RegExp(`[${String.fromCharCode(0x2013, 0x2014, 0x2026)}]`));
      expect(text).not.toMatch(/\bcreate\s+(local\s+|global\s+)?temp(orary)?\b/i);
    }
    expect(sql(APPLY)).toMatch(/^-- Undo: /m);
  });

  it.skipIf(inWindow)('before: idol C1 (group G5 has no card in packs) is a soloist; after: it takes the theme of G5; a true soloist stays solo (group_id has a foreign key, so a group row always exists)', async () => {
    const db = await coreDb();
    expect(await one(db, "select public.cards_theme_of('idol:C1')")).toBe('solo');
    const u = await newUser(db);
    // card 24 is idol C1: in the Soloists pack today, refused in the Girl groups pack
    expect(await tryOpen(db, u, { theme: 'girls', draws: [{ c: [1, 2, 24, 6, 16] }] })).toMatch(/cards: pack/);
    await db.exec(sql(APPLY));
    expect(await one(db, "select public.cards_theme_of('idol:C1')")).toBe('girls');
    expect(await one(db, "select public.cards_theme_of('idol:S1')")).toBe('solo');
    expect(await one(db, "select public.cards_theme_of('idol:A1')")).toBe('girls');
    expect(await one(db, "select public.cards_theme_of('group:G5')")).toBe('girls');
    expect(await one(db, "select public.cards_theme_of('event:e1')")).toBeNull();
    expect((await openSql(db, u, { theme: 'girls', draws: [{ c: [1, 2, 24, 6, 16] }] })).packs[0]!.theme).toBe('girls');
    expect(await tryOpen(db, u, { theme: 'solo', draws: [{ c: [20, 24, 20, 21, 22] }] })).toMatch(/cards: pack/);
    expect((await openSql(db, u, { theme: 'solo', draws: [{ c: [20, 21, 20, 21, 22] }] })).packs[0]!.theme).toBe('solo');
    // the checks of the file: no browser role can execute the function
    expect(await one(db, "select has_function_privilege('anon', 'public.cards_theme_of(text)', 'execute') or has_function_privilege('authenticated', 'public.cards_theme_of(text)', 'execute')")).toBe(false);
    expect(await one(db, "select has_function_privilege('service_role', 'public.cards_theme_of(text)', 'execute')")).toBe(true);
    // a second run changes nothing
    await db.exec(sql(APPLY));
    expect(await one(db, "select public.cards_theme_of('idol:C1')")).toBe('girls');
  });

  it.skipIf(inWindow)('a group of no type puts its idols in no themed pack (All idols only); the rollback puts file 110 back', async () => {
    const db = await coreDb();
    await db.exec("update public.cards_group_types set gender = 'mixed' where entity_id = 'group:G5'");
    await db.exec(sql(APPLY));
    expect(await one(db, "select public.cards_theme_of('idol:C1')")).toBeNull();
    const u = await newUser(db);
    expect(await tryOpen(db, u, { theme: 'solo', draws: [{ c: [20, 24, 20, 21, 22] }] })).toMatch(/cards: pack/);
    expect((await openSql(db, u, { theme: 'all', draws: [{ c: [20, 24, 20, 21, 22] }] })).packs).toHaveLength(1);
    await db.exec(sql(UNDO));
    expect(await one(db, "select public.cards_theme_of('idol:C1')")).toBe('solo');
    expect(await one(db, "select has_function_privilege('anon', 'public.cards_theme_of(text)', 'execute') or has_function_privilege('authenticated', 'public.cards_theme_of(text)', 'execute')")).toBe(false);
  });
});
