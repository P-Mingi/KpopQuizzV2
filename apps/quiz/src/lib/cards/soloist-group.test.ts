// CARDS-C1a (owner decision of Mingi, 2026-12-22): an idol whose group has no card in packs shows its real group, not "Soloist". The one rule is
// groupLineOf (lib/cards/catalog.ts); the pack rule (worldFrom, lib/kpopcards/server.ts) stays the one of cards_theme_of (110). A true soloist and an idol of an unknown group stay "Soloist".
import { Fragment, createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/supabase/server', () => ({ createServiceRoleClient: () => ({}) }));

import { CardFront } from '@/components/cards/card-art';
import { sectionsOf } from '@/lib/kpopcards/model';
import { cardsStats } from '@/lib/kpopcards/seo';
import { worldFrom } from '@/lib/kpopcards/server';
import { buildCatalog, groupLineOf, groupLineRows } from './catalog';
import { SOLOIST, buildSlim, sectionSlug } from './ui-model';
import { fromPayload } from './ui-catalog';

import type { EntityRow } from './catalog';
import type { Rarity } from './types';

const ent = (id: string, kind: 'idol' | 'group', name: string, group_id: string | null = null, extra: Partial<EntityRow> = {}): EntityRow =>
  ({ id, kind, name, group_id, debut_year: 2015, sort_key: `${name.toLowerCase()}|${kind === 'group' ? 1 : 0}`, lock_reasons: {}, ...extra });
let no = 0;
const card = (entity_id: string, rarity: Rarity = 'C') => { no += 1; return { card_no: no, num: `BV1-${String(no).padStart(4, '0')}`, entity_id, rarity, edition: 'std' as const, photo_id: null }; };

// TWICE has a card of its own (active). BLACKPINK and SEVENTEEN have none (their row is inactive: cards_build_catalog 103). IU has no group.
// Ghost points to a group row that does not exist. Momo is a normal member of TWICE.
const ACTIVE: EntityRow[] = [
  ent('group:twice', 'group', 'TWICE'), ent('idol:momo', 'idol', 'Momo', 'group:twice'),
  ent('idol:jennie', 'idol', 'Jennie', 'group:blackpink'), ent('idol:rose', 'idol', 'Rose', 'group:blackpink'),
  ent('idol:felix', 'idol', 'Felix', 'group:seventeen'), ent('idol:iu', 'idol', 'IU'), ent('idol:ghost', 'idol', 'Ghost', 'group:nowhere'),
];
const INACTIVE: EntityRow[] = [ent('group:blackpink', 'group', 'BLACKPINK'), ent('group:seventeen', 'group', 'SEVENTEEN'), ent('group:unused', 'group', 'UNUSED')];
const CARDS = [card('group:twice'), card('idol:momo'), card('idol:jennie'), card('idol:rose'), card('idol:felix'), card('idol:iu'), card('idol:ghost')];
const TYPES = new Map([['group:twice', 'girl'], ['group:blackpink', 'girl']]); // SEVENTEEN has no type row

const NOW = '2026-12-22T10:00:00Z';
const before = () => buildCatalog(CARDS, ACTIVE, [], NOW);
const after = () => buildCatalog(CARDS, ACTIVE, [], NOW, undefined, new Set(), null, [], undefined, groupLineRows(ACTIVE, INACTIVE));
const groupOf = (p: ReturnType<typeof after>, id: string) => p.cards.find((c) => c.entity === id)?.group;

describe('groupLineOf: the one rule of the group line', () => {
  const names = new Map([['group:a', { name: 'AAA' }], ['group:blank', { name: '  ' }]]);
  it('is the name of the group row, whether or not that group has a card', () => {
    expect(groupLineOf('group:a', names)).toBe('AAA');
  });
  it('is null (a soloist) with no group, and null when the group is unknown or has no name', () => {
    expect(groupLineOf(null, names)).toBeNull();
    expect(groupLineOf(undefined, names)).toBeNull();
    expect(groupLineOf('', names)).toBeNull();
    expect(groupLineOf('group:nowhere', names)).toBeNull();
    expect(groupLineOf('group:blank', names)).toBeNull();
  });
});

describe('groupLineRows: only the group rows an active entity points to', () => {
  it('keeps the inactive group rows that name an idol, drops the unused, the idols and the rows that are active', () => {
    const rows = groupLineRows(ACTIVE, [...INACTIVE, ent('idol:off', 'idol', 'Off', 'group:blackpink'), ent('group:twice', 'group', 'TWICE')]);
    expect(rows.map((r) => r.id).sort()).toEqual(['group:blackpink', 'group:seventeen']);
  });
  it('is empty when nothing points to an inactive group', () => {
    expect(groupLineRows(ACTIVE, [])).toEqual([]);
    expect(groupLineRows([ent('idol:iu', 'idol', 'IU')], INACTIVE)).toEqual([]);
  });
});

describe('the catalog payload: the group of a card and of an entity', () => {
  it('BEFORE (no line rows): the idols of a group with no card read null, as in production on 2026-12-22', () => {
    const p = before();
    for (const id of ['idol:jennie', 'idol:rose', 'idol:felix']) expect(groupOf(p, id), id).toBeNull();
    expect(groupOf(p, 'idol:momo')).toBe('TWICE');
  });
  it('AFTER: the real group, for the card and for the entity; a true soloist and an idol of an unknown group stay null', () => {
    const p = after();
    expect(groupOf(p, 'idol:jennie')).toBe('BLACKPINK');
    expect(groupOf(p, 'idol:rose')).toBe('BLACKPINK');
    expect(groupOf(p, 'idol:felix')).toBe('SEVENTEEN');
    expect(groupOf(p, 'idol:momo')).toBe('TWICE');
    expect(groupOf(p, 'idol:iu')).toBeNull();
    expect(groupOf(p, 'idol:ghost')).toBeNull();
    expect(p.entities.find((e) => e.id === 'idol:jennie')?.group).toBe('BLACKPINK');
    expect(p.entities.find((e) => e.id === 'idol:iu')?.group).toBeNull();
  });
  it('the naming group is an entity with NO card: no card of it is in the payload, the unused group is not listed, the cards are the same', () => {
    const p = after();
    expect(p.cards.map((c) => c.n)).toEqual(before().cards.map((c) => c.n));
    expect(p.cards.some((c) => c.entity === 'group:blackpink' || c.entity === 'group:seventeen')).toBe(false);
    expect(p.entities.map((e) => e.id)).toContain('group:blackpink');
    expect(p.entities.map((e) => e.id)).not.toContain('group:unused');
  });
  it('a group row that is inactive never becomes a card source, even when the table holds cards for it', () => {
    const rows = [...CARDS, card('group:blackpink')];
    const p = buildCatalog(rows, ACTIVE, [], NOW, undefined, new Set(), null, [], undefined, groupLineRows(ACTIVE, INACTIVE));
    expect(p.cards.some((c) => c.entity === 'group:blackpink')).toBe(false);
  });
  it('an out-of-packs card reads the same group line', () => {
    const out = card('idol:jennie', 'R');
    const p = buildCatalog(CARDS, ACTIVE, [], NOW, undefined, new Set(), null, [out], undefined, groupLineRows(ACTIVE, INACTIVE));
    expect(p.retired?.find((c) => c.n === out.card_no)?.group).toBe('BLACKPINK');
  });
  it('an age-locked idol is still locked and has no card (the age rule is untouched), and its section is its real group', () => {
    const p = buildCatalog(CARDS, ACTIVE, [], NOW, undefined, new Set(['idol:rose']), null, [], undefined, groupLineRows(ACTIVE, INACTIVE));
    expect(p.entities.find((e) => e.id === 'idol:rose')).toMatchObject({ locked: true, group: 'BLACKPINK' });
    expect(p.cards.some((c) => c.entity === 'idol:rose')).toBe(false);
    expect(p.entities.find((e) => e.id === 'group:blackpink')?.locked).toBeUndefined();
  });
});

describe('the binder and the card: the section and the line of the card', () => {
  it('BEFORE the idols are in the Soloists section; AFTER each is in the section of its group, and only the true soloists remain in Soloists', () => {
    const names = (p: ReturnType<typeof after>) => buildSlim(fromPayload(p)).sections.map((s) => s.name).sort();
    expect(names(before())).toEqual(['Soloists', 'TWICE']);
    expect(names(after())).toEqual(['BLACKPINK', 'SEVENTEEN', 'Soloists', 'TWICE']);
    const slim = buildSlim(fromPayload(after()));
    const inSection = (name: string) => slim.items.filter((i) => slim.sections.find((s) => s.id === i.sec)?.name === name && !i.locked).map((i) => ('card' in i ? i.card.name : '')).sort();
    expect(inSection('BLACKPINK')).toEqual(['Jennie', 'Rose']);
    expect(inSection('SEVENTEEN')).toEqual(['Felix']);
    expect(inSection('Soloists')).toEqual(['Ghost', 'IU']);
  });
  it('the plate of the card prints the group, and "Soloist" only for an idol with no group line', () => {
    const slim = buildSlim(fromPayload(after()));
    const html = (name: string) => renderToStaticMarkup(createElement(Fragment, null, createElement(CardFront, { card: slim.cards.find((c) => c.name === name)! })));
    expect(html('Jennie')).toContain('BLACKPINK');
    expect(html('Jennie')).not.toContain(SOLOIST);
    expect(html('IU')).toContain(SOLOIST);
    expect(html('Ghost')).toContain(SOLOIST);
    const old = buildSlim(fromPayload(before()));
    expect(renderToStaticMarkup(createElement(CardFront, { card: old.cards.find((c) => c.name === 'Jennie')! }))).toContain(SOLOIST);
  });
});

describe('the server world: the packs do not change, only the group line does (ORCH 2026-12-23)', () => {
  const themes = (p: ReturnType<typeof after>) => {
    const w = worldFrom(p, TYPES);
    return Object.fromEntries(['idol:momo', 'idol:jennie', 'idol:rose', 'idol:felix', 'idol:iu', 'idol:ghost'].map((id) => [id, w.themeOf.get(id) ?? null]));
  };
  const poolCounts = (p: ReturnType<typeof after>) => {
    const w = worldFrom(p, TYPES);
    const n: Record<string, number> = {};
    for (const c of w.cards) { const k = w.themeOf.get(c.entity) ?? 'none'; n[k] = (n[k] ?? 0) + 1; }
    return n;
  };
  it('the pack of every idol is the rule of cards_theme_of (110): a member of a group with no card is in the Soloists pack', () => {
    expect(themes(after())).toEqual({ 'idol:momo': 'girls', 'idol:jennie': 'solo', 'idol:rose': 'solo', 'idol:felix': 'solo', 'idol:iu': 'solo', 'idol:ghost': 'solo' });
  });
  it('the same pack for every subject with or without the group lines: the counts per theme before and after are equal', () => {
    expect(themes(after())).toEqual(themes(before()));
    expect(poolCounts(after())).toEqual(poolCounts(before()));
    expect(poolCounts(after())).toEqual({ girls: 2, solo: 5 });
  });
  it('the sections of the server binder: one per group, the members under their real group, the true soloists under Soloists', () => {
    const secs = sectionsOf(worldFrom(after(), TYPES));
    const byName = Object.fromEntries(secs.map((s) => [s.name, s.ids.filter((i) => i.startsWith('idol:')).sort()]));
    expect(byName).toEqual({ BLACKPINK: ['idol:jennie', 'idol:rose'], SEVENTEEN: ['idol:felix'], TWICE: ['idol:momo'], Soloists: ['idol:ghost', 'idol:iu'] });
  });
});

describe('an age-locked group keeps the rule of today', () => {
  it('its members stay in the Soloists pack (the age rule is not touched here)', () => {
    const p = buildCatalog(CARDS, ACTIVE, [], NOW, undefined, new Set(['group:twice']), null, [], undefined, groupLineRows(ACTIVE, INACTIVE));
    expect(worldFrom(p, TYPES).themeOf.get('idol:momo')).toBe('solo');
  });
});

describe('kq-guardian: no group line may be taken for another group, and no published count moves', () => {
  it('an inactive group row named like an active group is skipped: its idols keep "Soloist" and join no pool by name', () => {
    const twin = [...INACTIVE, ent('group:twice2', 'group', ' twice ')];
    const act = [...ACTIVE, ent('idol:sana', 'idol', 'Sana', 'group:twice2')];
    expect(groupLineRows(act, twin).map((r) => r.id).sort()).toEqual(['group:blackpink', 'group:seventeen']);
    const p = buildCatalog([...CARDS, card('idol:sana')], act, [], NOW, undefined, new Set(), null, [], undefined, groupLineRows(act, twin));
    expect(p.cards.find((c) => c.entity === 'idol:sana')?.group).toBeNull();
    expect(p.entities.filter((e) => e.kind === 'group' && e.name.trim().toLowerCase() === 'twice').map((e) => e.id)).toEqual(['group:twice']);
  });
  it('the line rows are marked nameOnly in the payload and in the UI catalog', () => {
    expect(after().entities.filter((e) => e.nameOnly).map((e) => e.id).sort()).toEqual(['group:blackpink', 'group:seventeen']);
    expect(fromPayload(after()).entities.filter((e) => e.nameOnly).map((e) => e.id).sort()).toEqual(['group:blackpink', 'group:seventeen']);
  });
  it('the counts of /kpopcards (text, meta, JSON-LD) are the same with and without the group lines', () => {
    expect(cardsStats(fromPayload(after()))).toEqual(cardsStats(fromPayload(before())));
  });
});

describe('kq-seo-lead: the back link of the idol page reaches the section of its group', () => {
  it('a group name with punctuation or accents gives the same id to the binder section and to the back link', () => {
    for (const name of ['f(x)', 'Kep1er!', 'Cherry Bullet ', 'Dreamcatcher']) {
      const p = buildCatalog([card('idol:z')], [ent('idol:z', 'idol', 'Z', 'group:x')], [], NOW, undefined, new Set(), null, [], undefined, [ent('group:x', 'group', name)]);
      const slim = buildSlim(fromPayload(p));
      expect(slim.sections.find((s) => s.name === name)?.id).toBe(sectionSlug(name));
    }
    expect(sectionSlug('f(x)')).toBe('f-x');
  });
});
