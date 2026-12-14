// KQ1-02: a hard link to a Name them all page only exists while the page does. The predicate is the page's own (getNameAllSet not null).
import { createElement as h } from 'react';
import { renderToString } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/cache', () => ({ unstable_cache: <T,>(fn: T) => fn }));

const db = { reads: 0, fail: false, count: 5, slug: 'illit' };
function query(table: string): Record<string, unknown> {
  const q: Record<string, unknown> = {};
  for (const k of ['select', 'eq', 'is', 'order']) q[k] = () => q;
  q.maybeSingle = async () => {
    db.reads += 1;
    return db.fail ? { data: null, error: { message: 'down' } } : { data: { id: 7, slug: db.slug, name: 'G', fandom_name: null }, error: null };
  };
  const idols = Array.from({ length: db.count }, (_, i) => ({ name: `M${i}`, name_romanized: null, name_hangul: null, ord: i + 1, birth_date: '2000-01-01' }));
  q.then = (resolve: (v: unknown) => void) => resolve({ data: table === 'idols' ? idols : [], error: null });
  return q;
}
vi.mock('@/lib/supabase/server', () => ({
  createPublicReadClient: () => ({ from: (t: string) => query(t) }),
  createServiceRoleClient: () => { throw new Error('no service client in this test'); },
}));

const { nameAllPageExists, nameAllPageSlugs } = await import('./server');
const { NAME_ALL_GROUPS, SOURCED_LINEUP_GROUPS, hasStaticNameAllPage, sourcedLineupSize } = await import('./spellings');
const { groupPages } = await import('@/lib/growth/bt-group');
const { WmaAbout } = await import('@/components/personality/about');
import type { QuizView } from '@/lib/personality/view';

beforeEach(() => { db.reads = 0; db.fail = false; db.count = 5; db.slug = 'illit'; });

describe('nameAllPageExists', () => {
  it('the older groups need no read and keep their link', async () => {
    for (const s of NAME_ALL_GROUPS.filter(hasStaticNameAllPage)) expect(await nameAllPageExists(s)).toBe(true);
    expect(db.reads).toBe(0);
    expect(NAME_ALL_GROUPS.filter(hasStaticNameAllPage)).toHaveLength(17);
  });

  it('a sourced group has the link only with its whole line-up, the same test as the page', async () => {
    db.slug = 'illit';
    db.count = 4;
    expect(await nameAllPageExists('illit')).toBe(false);
    db.count = 5;
    expect(await nameAllPageExists('illit')).toBe(true);
    db.count = 6;
    expect(await nameAllPageExists('illit')).toBe(false);
    db.slug = 'babymonster';
    db.count = sourcedLineupSize('babymonster')!;
    expect(await nameAllPageExists('babymonster')).toBe(true);
  });

  it('a failed read and an unknown slug mean no link', async () => {
    db.fail = true;
    expect(await nameAllPageExists('illit')).toBe(false);
    expect(await nameAllPageExists('not-a-group')).toBe(false);
  });

  it('nameAllPageSlugs keeps the older groups and drops the sourced ones that have no page', async () => {
    db.count = 3;
    const out = await nameAllPageSlugs(NAME_ALL_GROUPS);
    expect(out).toHaveLength(17);
    for (const s of SOURCED_LINEUP_GROUPS) expect(out).not.toContain(s);
    expect(out).toContain('bts');
  });
});

describe('the link lists', () => {
  it('groupPages: no Name them all link for a sourced group unless told the page exists', () => {
    const hrefs = (s: string, ...a: [boolean?]) => groupPages(s, s.toUpperCase(), [], ...a).map((p) => p.href);
    expect(hrefs('illit')).not.toContain('/illit-name-all-members');
    expect(hrefs('illit', false)).not.toContain('/illit-name-all-members');
    expect(hrefs('illit', true)).toContain('/illit-name-all-members');
    expect(hrefs('bts')).toContain('/bts-name-all-members');
  });

  const VIEW = { results: [{ id: 'a', name: 'A', role: null, description: 'About A.', traits: [] }], distribution: null, questions: [] } as unknown as QuizView;
  const render = (slug: string, nameAll?: boolean): string =>
    renderToString(h(WmaAbout, { group: { slug, name: slug }, view: VIEW, wmaSlugs: [slug], names: new Map([[slug, slug]]), ...(nameAll === undefined ? {} : { nameAll }) }));

  it('WmaAbout (kpop and series layouts): the same rule', () => {
    expect(render('illit')).not.toContain('illit-name-all-members');
    expect(render('illit', true)).toContain('illit-name-all-members');
    expect(render('bts')).toContain('bts-name-all-members');
    expect(render('bts', false)).not.toContain('bts-name-all-members');
    const series = (slug: string, nameAll?: boolean) =>
      renderToString(h(WmaAbout, { group: { slug, name: slug }, view: VIEW, wmaSlugs: [slug], names: new Map([[slug, slug]]), words: { member: 'character', bias: 'oshi' }, ...(nameAll === undefined ? {} : { nameAll }) }));
    expect(series('illit')).not.toContain('illit-name-all-members');
    expect(series('illit', true)).toContain('illit-name-all-members');
    expect(series('bts')).toContain('bts-name-all-members');
  });
});
