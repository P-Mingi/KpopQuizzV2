// KQ-FIX-1 P10: the five Name them all groups added from their sourced line-ups.
// Every date below is made up for the test (a fixed "now" and offsets from it): no real birth date is written here.
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/cache', () => ({ unstable_cache: <T,>(fn: T) => fn }));

const db = { idols: [] as Record<string, unknown>[], group: { id: 7, slug: 'illit', name: 'ILLIT', fandom_name: 'GLLIT' } as Record<string, unknown> | null };

/** A query builder that answers the two reads of readSet. */
function query(table: string): Record<string, unknown> {
  const q: Record<string, unknown> = {};
  for (const k of ['select', 'eq', 'is', 'order']) q[k] = () => q;
  q.maybeSingle = async () => ({ data: db.group, error: null });
  q.then = (resolve: (v: unknown) => void) => resolve({ data: table === 'idols' ? db.idols : [], error: null });
  return q;
}
vi.mock('@/lib/supabase/server', () => ({
  createPublicReadClient: () => ({ from: (t: string) => query(t) }),
  createServiceRoleClient: () => { throw new Error('no service client in this test'); },
}));

const { everyoneAdult, buildRoster } = await import('./roster');
const { NAME_ALL_GROUPS, NAME_ALL_SPELLINGS, SOURCED_LINEUP_GROUPS, STAGE_NAMES_ONLY, sourcedLineupSize } = await import('./spellings');
const { getNameAllSet } = await import('./server');

const NEW = ['illit', 'cortis', 'katseye', 'babymonster', 'hearts2hearts'] as const;
const NOW = new Date('2030-06-15T12:00:00Z');
const adultDate = '2000-01-01';

function rows(names: readonly string[], birth: string | null = adultDate): Record<string, unknown>[] {
  return names.map((name, i) => ({ name, name_romanized: null, name_hangul: null, ord: i + 1, birth_date: birth }));
}

describe('everyoneAdult (rulebook 6.2)', () => {
  it('18 on the day counts, the day before does not, unknown never does', () => {
    expect(everyoneAdult(['2012-06-15'], NOW)).toBe(true);
    expect(everyoneAdult(['2012-06-16'], NOW)).toBe(false);
    expect(everyoneAdult([adultDate, null], NOW)).toBe(false);
    expect(everyoneAdult([adultDate, undefined], NOW)).toBe(false);
    expect(everyoneAdult([adultDate, 'soon'], NOW)).toBe(false);
    expect(everyoneAdult([], NOW)).toBe(false);
    expect(everyoneAdult([adultDate, '1999-12-31T00:00:00Z'], NOW)).toBe(true);
  });
});

describe('the five groups of P10', () => {
  it('are Name them all groups, with the sourced line-up sizes, stage names only', () => {
    for (const s of NEW) {
      expect(NAME_ALL_GROUPS).toContain(s);
      expect(SOURCED_LINEUP_GROUPS.has(s)).toBe(true);
      expect(STAGE_NAMES_ONLY.has(s)).toBe(true);
    }
    expect(NEW.map((s) => sourcedLineupSize(s))).toEqual([5, 5, 6, 7, 8]);
    expect(sourcedLineupSize('bts')).toBeNull();
    expect(sourcedLineupSize('nct')).toBeNull();
  });

  it('the groups with a member under 18 list no two-word name (a birth name is a family and a given name)', () => {
    for (const s of ['cortis', 'babymonster', 'hearts2hearts'] as const) {
      for (const [name, spellings] of Object.entries(NAME_ALL_SPELLINGS[s])) {
        expect(name, s).not.toMatch(/\s/);
        for (const sp of spellings) expect(sp, `${s} ${name}`).not.toMatch(/\s/);
      }
    }
  });

  it('a database name in another case or without a hyphen still finds its table row', () => {
    const [yunah] = buildRoster('illit', [{ name: 'YUNAH', name_romanized: null, name_hangul: null }]);
    expect(yunah!.spellings).toEqual(['Yuna', '윤아']);
    const [ana] = buildRoster('hearts2hearts', [{ name: 'Ana', name_romanized: null, name_hangul: null }]);
    expect(ana!.spellings).toEqual(['에이나']);
    // an exact key still wins, and a name the table does not know keeps the row's own spellings only
    const [minju, other] = buildRoster('illit', [
      { name: 'Minju', name_romanized: null, name_hangul: null },
      { name: 'Somebody', name_romanized: 'Some Body', name_hangul: '누구' },
    ]);
    expect(minju!.spellings).toEqual(['민주']);
    expect(other!.spellings).toEqual(['Some Body', '누구']);
  });
});

describe('getNameAllSet for a P10 group', () => {
  beforeEach(() => {
    db.group = { id: 7, slug: 'illit', name: 'ILLIT', fandom_name: 'GLLIT' };
  });

  it('is null until the database holds the whole sourced line-up', async () => {
    db.idols = rows(['Yunah', 'Minju', 'Moka', 'Wonhee']);
    expect(await getNameAllSet('illit')).toBeNull();
  });

  it('with the whole line-up: the page, stage names only, and no per-member stat while a date is unknown', async () => {
    db.idols = [...rows(['Yunah', 'Minju', 'Moka', 'Wonhee']), ...rows(['Iroha'], null)];
    const set = await getNameAllSet('illit');
    expect(set?.members.map((m) => m.name)).toEqual(['Yunah', 'Minju', 'Moka', 'Wonhee', 'Iroha']);
    expect(set?.stageNamesOnly).toBe(true);
    expect(set?.noMemberStats).toBe(true);
  });

  it('every date known and adult: the per-member stat is allowed', async () => {
    db.idols = rows(['Yunah', 'Minju', 'Moka', 'Wonhee', 'Iroha']);
    const set = await getNameAllSet('illit');
    expect(set?.noMemberStats).toBeUndefined();
  });

  it('an older group keeps no sourced-count rule and no stage-names-only flag', async () => {
    db.group = { id: 3, slug: 'bts', name: 'BTS', fandom_name: 'ARMY' };
    db.idols = rows(['RM', 'Jin', 'Suga']);
    const set = await getNameAllSet('bts');
    expect(set?.members).toHaveLength(3);
    expect(set?.stageNamesOnly).toBeUndefined();
    expect(set?.noMemberStats).toBeUndefined();
  });
});
