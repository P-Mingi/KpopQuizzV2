// CARDS-C1a (owner decision of Mingi, 2026-12-22): an idol whose group has no card in packs shows its real group, not "Soloist". The one rule is
// groupLineOf (lib/cards/catalog.ts); the theme rule is worldFrom (lib/kpopcards/server.ts). A true soloist and an idol of an unknown group stay "Soloist".
import { Fragment, createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/supabase/server', () => ({ createServiceRoleClient: () => ({}) }));

import { CardFront } from '@/components/cards/card-art';
import { sectionsOf } from '@/lib/kpopcards/model';
import { dbFollowsLineThemes, lineThemeProbe, worldFrom } from '@/lib/kpopcards/server';
import { buildCatalog, groupLineOf, groupLineRows } from './catalog';
import { SOLOIST, buildSlim } from './ui-model';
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

describe('the server world: the Soloists pack and the sections', () => {
  const themes = (opts?: { lineGroupThemes?: boolean }) => {
    const w = worldFrom(after(), TYPES, opts);
    return Object.fromEntries(['idol:momo', 'idol:jennie', 'idol:rose', 'idol:felix', 'idol:iu', 'idol:ghost'].map((id) => [id, w.themeOf.get(id) ?? null]));
  };
  it('until the database follows, a member of a group with no card stays in the Soloists pack (the rule of 110), so the draw and cards_open agree', () => {
    expect(themes()).toEqual({ 'idol:momo': 'girls', 'idol:jennie': 'solo', 'idol:rose': 'solo', 'idol:felix': 'solo', 'idol:iu': 'solo', 'idol:ghost': 'solo' });
  });
  it('once the database follows, such an idol takes the type of its group (none for a group of no type)', () => {
    expect(themes({ lineGroupThemes: true })).toEqual({ 'idol:momo': 'girls', 'idol:jennie': 'girls', 'idol:rose': 'girls', 'idol:felix': null, 'idol:iu': 'solo', 'idol:ghost': 'solo' });
  });
  it('the Soloists pack holds the true soloists and the idols of an unknown group, never the 3 members', () => {
    const w = worldFrom(after(), TYPES, { lineGroupThemes: true });
    const solo = w.cards.filter((c) => w.themeOf.get(c.entity) === 'solo').map((c) => c.name).sort();
    expect(solo).toEqual(['Ghost', 'IU']);
    // the same world with the line rows absent from the payload (the old read) is the old rule: Jennie, Rose and Felix are group-less there, hence soloists
    const old = worldFrom(before(), TYPES);
    expect(old.cards.filter((c) => old.themeOf.get(c.entity) === 'solo').map((c) => c.name).sort()).toEqual(['Felix', 'Ghost', 'IU', 'Jennie', 'Rose']);
  });
  it('the sections of the server binder: one per group, the members under their real group, the true soloists under Soloists', () => {
    const secs = sectionsOf(worldFrom(after(), TYPES));
    const byName = Object.fromEntries(secs.map((s) => [s.name, s.ids.filter((i) => i.startsWith('idol:')).sort()]));
    expect(byName).toEqual({ BLACKPINK: ['idol:jennie', 'idol:rose'], SEVENTEEN: ['idol:felix'], TWICE: ['idol:momo'], Soloists: ['idol:ghost', 'idol:iu'] });
  });
  it('the probe names one idol whose pack depends on the database (a member of a group with no card) and the theme of the new rule', () => {
    const p = lineThemeProbe(after(), TYPES)!;
    expect(['idol:jennie', 'idol:rose', 'idol:felix']).toContain(p.id);
    expect(p.theme).toBe(p.id === 'idol:felix' ? null : 'girls');
    // a group of no type: the probe still asks, and the new rule answers no themed pack
    expect(lineThemeProbe(after(), new Map([['group:twice', 'girl']]))!.theme).toBeNull();
    expect(lineThemeProbe(before(), TYPES)).toBeNull();
  });
  it('the database follows only when it answers the new rule: the old answer solo, another answer or an error keep the rule of 110', () => {
    expect(dbFollowsLineThemes({ theme: 'girls' }, { error: null, data: 'girls' })).toBe(true);
    expect(dbFollowsLineThemes({ theme: null }, { error: null, data: null })).toBe(true);
    expect(dbFollowsLineThemes({ theme: 'girls' }, { error: null, data: 'solo' })).toBe(false);
    expect(dbFollowsLineThemes({ theme: null }, { error: null, data: 'solo' })).toBe(false);
    expect(dbFollowsLineThemes({ theme: 'girls' }, { error: { message: 'x' }, data: 'girls' })).toBe(false);
    expect(dbFollowsLineThemes({ theme: 'girls' }, { error: null, data: 'boys' })).toBe(false);
  });
});

describe('an age-locked group keeps the rule of today', () => {
  it('its members stay in the Soloists pack until the database follows (the age rule is not touched here), then take the group type', () => {
    const p = buildCatalog(CARDS, ACTIVE, [], NOW, undefined, new Set(['group:twice']), null, [], undefined, groupLineRows(ACTIVE, INACTIVE));
    expect(worldFrom(p, TYPES).themeOf.get('idol:momo')).toBe('solo');
    expect(worldFrom(p, TYPES, { lineGroupThemes: true }).themeOf.get('idol:momo')).toBe('girls');
  });
});
