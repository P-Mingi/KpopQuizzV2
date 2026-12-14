import { describe, expect, it } from 'vitest';

import { alsoForLinks, playFormats, playRowFormats } from './play-formats';

import type { PlayFormatsInput } from './play-formats';

// UX-1 Q9 (prototype C, #q9): the formats of a group, the hub's play row and the "Also for" line of a quiz page.
const BTS: PlayFormatsInput = {
  slug: 'bts', name: 'BTS', quizzes: 33, blindtest: true, songs: 20,
  nameAll: { href: '/bts-name-all-members', members: 7 },
  whichMember: { href: '/which-bts-member-are-you' },
  cards: { href: '/auth/passport/out?to=hub&next=%2Fkpopcards%2Fcollection%2Fbts&via=k.pp', nofollow: true },
};
const APINK: PlayFormatsInput = { slug: 'apink', name: 'Apink', quizzes: 2, blindtest: true, songs: 0, nameAll: null, whichMember: null, cards: null };

describe('UX-1 Q9: playFormats', () => {
  it('every format the group has, in the prototype order, with its tile words and an accessible name that carries the group', () => {
    expect(playFormats(BTS)).toEqual([
      { key: 'quizzes', href: '#hub-quizzes', title: 'Quizzes', sub: '33', label: 'BTS quizzes, 33' },
      { key: 'blindtest', href: '/blindtest/group-bts', title: 'Blind test', sub: '20 songs', label: 'BTS blind test, 20 songs' },
      { key: 'name-all', href: '/bts-name-all-members', title: 'Name them all', sub: '7 members', label: 'Name all BTS members' },
      { key: 'which-member', href: '/which-bts-member-are-you', title: 'Which member?', sub: '8 questions', label: 'Which BTS member are you?' },
      { key: 'cards', href: BTS.cards!.href, title: 'Cards', sub: 'Bunnyverse', label: 'BTS cards on Bunnyverse', external: true, nofollow: true },
    ]);
  });

  it('a partial group gets only its formats: no tile for a format the data does not have (prototype: Apink)', () => {
    expect(playFormats(APINK).map((f) => [f.key, f.sub, f.label])).toEqual([
      ['quizzes', '2', 'Apink quizzes, 2'],
      // A pool that fills a round but no playable count: the tile says "Songs", as the prototype's Apink tile.
      ['blindtest', 'Songs', 'Apink blind test'],
    ]);
    expect(playFormats({ ...APINK, songs: 18 }).find((f) => f.key === 'blindtest')).toMatchObject({ sub: '18 songs', label: 'Apink blind test, 18 songs' });
    expect(playFormats({ ...APINK, songs: 1 }).find((f) => f.key === 'blindtest')?.sub).toBe('1 song');
    expect(playFormats({ ...APINK, blindtest: false }).map((f) => f.key)).toEqual(['quizzes']);
  });

  it('Name them all needs two members when the roster is known (as Ways to play); a quiz page that only knows the page exists keeps it', () => {
    expect(playFormats({ ...BTS, nameAll: { href: '/x-name-all-members', members: 1 } }).some((f) => f.key === 'name-all')).toBe(false);
    expect(playFormats({ ...BTS, nameAll: { href: '/x-name-all-members', members: null } }).find((f) => f.key === 'name-all')?.sub).toBe('Members');
  });

  it('a Cards door without a binder section has no nofollow; thousands get a comma', () => {
    const cards = playFormats({ ...BTS, quizzes: 1234, cards: { href: '/auth/passport/out?to=hub&next=%2Fkpopcards%2Fcollection&via=k.pp', nofollow: false } });
    expect(cards.find((f) => f.key === 'cards')).not.toHaveProperty('nofollow');
    expect(cards[0]).toMatchObject({ sub: '1,234', label: 'BTS quizzes, 1,234' });
  });

  it('no em or en dash, no ellipsis, no curly quote in any word', () => {
    expect(JSON.stringify([playFormats(BTS), alsoForLinks(BTS)])).not.toMatch(/[\u2013\u2014\u2026\u2018\u2019\u201C\u201D]/);
  });
});

describe('UX-1 Q9: the play row shows two formats or more', () => {
  it('BTS: five tiles; Apink: two; a group with its quizzes only: no row (the Start button is enough)', () => {
    expect(playRowFormats(BTS)).toHaveLength(5);
    expect(playRowFormats(APINK)).toHaveLength(2);
    expect(playRowFormats({ ...APINK, blindtest: false })).toEqual([]);
    expect(playRowFormats({ ...APINK, quizzes: 0, blindtest: false })).toEqual([]);
  });
});

describe('UX-1 Q9: alsoForLinks', () => {
  it('"Also for ENHYPEN:" names the blind test with its group (rulebook 8.2), then Name them all, Which member are you?, Cards; never the quizzes', () => {
    expect(alsoForLinks({ ...BTS, name: 'ENHYPEN', slug: 'enhypen', nameAll: { href: '/enhypen-name-all-members', members: null }, whichMember: { href: '/which-enhypen-member-are-you' } })).toEqual([
      { href: '/blindtest/group-enhypen', text: 'ENHYPEN blind test' },
      { href: '/enhypen-name-all-members', text: 'Name them all' },
      { href: '/which-enhypen-member-are-you', text: 'Which member are you?' },
      { href: BTS.cards!.href, text: 'Cards', external: true, nofollow: true },
    ]);
  });

  it('a group with none of these formats gets no link', () => {
    expect(alsoForLinks({ ...APINK, blindtest: false })).toEqual([]);
  });
});
