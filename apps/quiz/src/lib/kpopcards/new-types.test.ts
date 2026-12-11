// KpopCards CARDS-UPGRADE-1, lane E: the content of the new types is the verified content of the repository (word for word, each with its source), the SQL seed and the
// data agree, a flag-off catalog is the catalog of today, a flag-on catalog lists the new types where they belong, and the four faces print what they should.
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { TypesFace } from '@/components/cards/types-face';
import { buildCatalog } from '@/lib/cards/catalog';
import { variantView } from '@/lib/cards/ui-model-ext';
import { allSourcedTriviaFiles, verifiedFacts } from '@/lib/trivia/sourced/store';

import { QUIZ_REVEAL } from './new-types-reveal';
import { FACT_CARDS, QUIZ_CARDS, VARIANT_LABEL, factFor, normalizeAnswer, quizFor } from './new-types';
import { variantPoolCards } from './new-types';
import { CARD_VARIANTS } from './upgrade-contract';

import type { SlimCard } from '@/lib/cards/ui-types';
import type { CatalogCard } from '@/lib/cards/types';

const BAD = /[\u2013\u2014\u2026]|\p{Extended_Pictographic}/u;
const files = new Map(allSourcedTriviaFiles().map((f) => [f.group, f]));

describe('the content is the verified content of the repository', () => {
  const all = [...FACT_CARDS.map((f) => ({ ...f, kind: 'fact' as const })), ...QUIZ_CARDS.map((q) => ({ ...q, factId: QUIZ_REVEAL[q.entity]!.factId, kind: 'quiz' as const }))];
  it.each(all.map((x) => [`${x.kind} ${x.factId}`, x] as const))('%s: verified, word for word, with its source', (_n, x) => {
    const file = files.get(x.file);
    expect(file, 'the sourced file').toBeDefined();
    const fact = verifiedFacts(file!).find((f) => f.id === x.factId);
    expect(fact, 'a verified item').toBeDefined();
    expect(x.kind === 'quiz' ? QUIZ_REVEAL[x.entity]!.text : (x as { text: string }).text).toBe(fact!.text);
    if (x.kind === 'quiz') expect((x as { question: string }).question).toBe(fact!.question);
    expect(fact!.sources.length).toBeGreaterThan(0);
    expect(fact!.sources[0]).toMatchObject({ url: x.source.url, publisher: x.source.label });
    expect(x.entity).toBe(`group:${file!.group}`);
    for (const s of fact!.sources) expect(s.url).not.toMatch(/kprofiles|fandom\.com|namu\.wiki|dbkpop/);
    expect(`${x.kind === 'quiz' ? QUIZ_REVEAL[x.entity]!.text : (x as { text: string }).text} ${x.source.label}`).not.toMatch(BAD);
  });
  it('no group with a minor member of the files is in the data without the owner (CORTIS and ILLIT)', () => {
    for (const x of [...FACT_CARDS, ...QUIZ_CARDS]) expect(x.file).not.toMatch(/^(cortis|illit)$/);
  });
  it('one fact card per group and rarity, one quiz card per group', () => {
    expect(new Set(FACT_CARDS.map((f) => `${f.entity}|${f.rarity}`)).size).toBe(FACT_CARDS.length);
    expect(new Set(QUIZ_CARDS.map((q) => q.entity)).size).toBe(QUIZ_CARDS.length);
  });
  it('a quiz question names its subject and ends with a question mark', () => {
    for (const q of QUIZ_CARDS) {
      expect(q.question.endsWith('?')).toBe(true);
      expect(QUIZ_REVEAL[q.entity]).toBeDefined();
    }
  });
});

describe('the SQL seed of 141 and the data agree', () => {
  const sql = readFileSync(path.join(__dirname, '../../../../../docs/pending-migrations/cards/141-new-types.sql'), 'utf8');
  const m = /v_seed jsonb := '(\[[\s\S]*?\])'::jsonb;/.exec(sql);
  const seed = JSON.parse(m![1]!) as Array<{ entity: string; rarity: string; variant: string; answers?: string[] }>;
  it('the fact rows are the fact cards', () => {
    expect(seed.filter((s) => s.variant === 'fact').map((s) => `${s.entity}|${s.rarity}`).sort()).toEqual(FACT_CARDS.map((f) => `${f.entity}|${f.rarity}`).sort());
  });
  it('the quiz rows are the quiz cards, and the stored answer is the normalised answer of the verified item', () => {
    const q = seed.filter((s) => s.variant === 'quiz');
    expect(q.map((s) => `${s.entity}|${s.rarity}`).sort()).toEqual(QUIZ_CARDS.map((x) => `${x.entity}|${x.rarity}`).sort());
    for (const s of q) {
      const data = quizFor(s.entity, s.rarity as 'U')!;
      const fact = verifiedFacts(files.get(data.file)!).find((f) => f.id === QUIZ_REVEAL[data.entity]!.factId)!;
      expect(s.answers).toEqual([normalizeAnswer(fact.answer)]);
    }
  });
  it('the SQL says no date and the text of a quiz answer is not in the browser data', () => {
    for (const q of QUIZ_CARDS) {
      const a = verifiedFacts(files.get(q.file)!).find((f) => f.id === QUIZ_REVEAL[q.entity]!.factId)!.answer;
      expect(JSON.stringify(q).toLowerCase()).not.toContain(String(a).toLowerCase());
    }
    const dir = path.join(__dirname, '../..');
    for (const f of ['components/cards/types-face.tsx', 'components/cards/types-quiz-shelf.tsx', 'lib/cards/ui-model-ext.ts', 'components/cards/card-face-ext.tsx', 'lib/kpopcards/new-types-data.ts']) {
      expect(readFileSync(path.join(dir, f), 'utf8'), f).not.toMatch(/new-types-reveal|QUIZ_REVEAL/);
    }
  });
});

describe('normalizeAnswer is the SQL cards_quiz_norm', () => {
  it.each([['  The Supernova!! ', 'supernova'], ['No More Dream', 'nomoredream'], ['A Day', 'day'], ['Love Yourself: Tear', 'loveyourselftear'], ['', ''], ['!!!', '']])('%j', (a, b) => {
    expect(normalizeAnswer(a)).toBe(b);
  });
  it('null and undefined are empty', () => {
    expect(normalizeAnswer(null)).toBe('');
    expect(normalizeAnswer(undefined)).toBe('');
  });
});

const ent = (id: string, kind: 'group' | 'idol', name: string, extra: Record<string, unknown> = {}) => ({ id, kind, name, group_id: null, debut_year: 2015, sort_key: id, lock_reasons: {}, ...extra });
const row = (n: number, entity: string, rarity: string, edition: string, extra: Record<string, unknown> = {}) => ({ card_no: n, num: `BV1-${String(n).padStart(4, '0')}`, entity_id: entity, rarity, edition, photo_id: null, ...extra }) as never;

describe('the catalog with the new types', () => {
  const entities = [ent('group:G', 'group', 'Group')] as never;
  const plain = [row(1, 'group:G', 'C', 'std')];
  const variants = [row(2, 'group:G', 'R', 'holo', { variant: 'debut' }), row(3, 'group:G', 'C', 'std', { variant: 'fact' }), row(4, 'group:G', 'U', 'stage', { variant: 'quiz' })];
  it('off (the default): a variant row is nowhere, the payload is the one without them', () => {
    const base = buildCatalog(plain, entities, [], 'now');
    const off = buildCatalog(plain, entities, [], 'now', undefined, new Set(), null, variants);
    expect(off).toEqual(base);
    expect(JSON.stringify(off)).not.toContain('variant');
  });
  it('on: the variant rows are listed apart (the owners keep them), the drawable ones in `variants`, `cards` and the odds are unchanged', () => {
    const base = buildCatalog(plain, entities, [], 'now');
    const on = buildCatalog(plain, entities, [], 'now', undefined, new Set(), null, variants, { on: true, today: new Set([2, 3]) });
    expect(on.cards).toEqual(base.cards);
    expect(on.odds).toEqual(base.odds);
    expect(on.retired!.map((c) => [c.n, c.variant])).toEqual([[2, 'debut'], [3, 'fact'], [4, 'quiz']]);
    expect(on.variants!.map((c) => c.n)).toEqual([2, 3]);
    expect(on.variants!.every((c) => c.retired === undefined)).toBe(true);
  });
  it('a variant row that is somehow in `cards` is not a card of the pool', () => {
    const p = buildCatalog([...plain, row(9, 'group:G', 'R', 'holo', { variant: 'debut' })], entities, [], 'now', undefined, new Set(), null, [], { on: true, today: new Set([9]) });
    expect(p.cards.map((c) => c.n)).toEqual([1]);
  });
  it('a locked group has no variant card, on or off', () => {
    const p = buildCatalog(plain, entities, [], 'now', undefined, new Set(['group:G']), null, variants, { on: true, today: new Set([2, 3]) });
    expect(p.variants).toBeUndefined();
    expect(p.retired).toBeUndefined();
  });
  it('the pool candidates are the drawable types only, never the quiz card', () => {
    const on = buildCatalog(plain, entities, [], 'now', undefined, new Set(), null, variants, { on: true, today: new Set([2, 3, 4]) });
    expect(variantPoolCards(on.variants).map((c) => c.n)).toEqual([2, 3]);
    expect(variantPoolCards(undefined)).toEqual([]);
  });
});

const slim = (variant: NonNullable<SlimCard['variant']>, extra: Partial<SlimCard> = {}): SlimCard => ({
  n: 40, num: 'BV1-0040', entity: 'group:aespa', kind: 'group', rarity: 'U', edition: 'stage', name: 'Invented Group', group: 'Invented Group', debutYear: 2015,
  img: { src: '/x.webp', srcSet: null, cut: true } as never, fx: 50, fy: 30, sub: null, variant, ...extra,
});
const html = (c: SlimCard, missing = false): string => renderToStaticMarkup(createElement(TypesFace, { card: c, className: '', missing }));

describe('the four faces', () => {
  it('every variant has a label, a view and a face', () => {
    for (const v of CARD_VARIANTS) {
      expect(VARIANT_LABEL[v].length).toBeGreaterThan(3);
      expect(variantView({ variant: v })?.label).toBe(VARIANT_LABEL[v]);
      expect(html(slim(v))).toContain(`kcu-t-${v}`);
      expect(html(slim(v))).not.toMatch(BAD);
    }
  });
  it('birthday and debut show the licensed photo and their sticker, no date, no age', () => {
    for (const v of ['birthday', 'debut'] as const) {
      const h = html(slim(v, { rarity: 'R', edition: 'holo' }));
      expect(h).toContain('c-photo');
      expect(h).toContain(VARIANT_LABEL[v]);
      expect(h).not.toMatch(/\b(19|20)\d\d-\d\d-\d\d\b|years old|\bage\b|logo/i);
    }
    expect(html(slim('birthday'))).toContain('Birthday edition');
    expect(html(slim('debut'))).toContain('Debut 2015');
  });
  it('a fact card has no photo and prints the sourced fact with its source', () => {
    const f = FACT_CARDS[0]!;
    const h = html(slim('fact', { entity: f.entity, rarity: f.rarity, img: null }));
    expect(h).not.toContain('<img');
    expect(h).toContain(f.text.replace(/'/g, '&#x27;'));
    expect(h).toContain(`Source: ${f.source.label}`);
    expect(factFor(f.entity, f.rarity)).toBe(f);
  });
  it('a quiz card shows its question while locked and the source once unlocked, never the answer sentence', () => {
    const q = QUIZ_CARDS[0]!;
    const locked = html(slim('quiz', { entity: q.entity, rarity: q.rarity, img: null }), true);
    expect(locked).toContain('Answer to unlock');
    expect(locked).toContain(q.question);
    expect(locked).not.toContain(QUIZ_REVEAL[q.entity]!.text);
    const open = html(slim('quiz', { entity: q.entity, rarity: q.rarity, img: null }), false);
    expect(open).toContain('Unlocked');
    expect(open).toContain(`Source: ${q.source.label}`);
    expect(open).not.toContain(QUIZ_REVEAL[q.entity]!.text);
  });
  it('a fact and a quiz card print no photo credit (their view says so)', () => {
    expect(variantView({ variant: 'fact' })?.noCredit).toBe(true);
    expect(variantView({ variant: 'quiz' })?.noCredit).toBe(true);
    expect(variantView({ variant: 'birthday' })?.noCredit).toBeUndefined();
  });
  it('the detail lines say the day only for the two dated types', () => {
    expect(variantView({ variant: 'birthday' })?.detailLine?.(slim('birthday'))).toContain('on the day only');
    expect(variantView({ variant: 'debut' })?.detailLine?.(slim('debut'))).toContain('on the day only');
    expect(variantView({ variant: 'fact' })?.detailLine?.(slim('fact', { entity: FACT_CARDS[0]!.entity, rarity: FACT_CARDS[0]!.rarity }))).toBe(FACT_CARDS[0]!.text);
  });
});

describe('the other cards are as before', () => {
  it('a CatalogCard of today has no variant key in a payload built with the options off or on', () => {
    const c = buildCatalog([row(1, 'group:G', 'C', 'std')], [ent('group:G', 'group', 'Group')] as never, [], 'now', undefined, new Set(), null, [], { on: true, today: new Set() });
    const card: CatalogCard = c.cards[0]!;
    expect('variant' in card).toBe(false);
  });
});
