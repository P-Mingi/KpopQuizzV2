// Lot BRAND-OG-1 (BRAND-OG.md 4.4 point 8 and the family rules of 2.3): the specs of the family "Big mark" and the tree they draw. The words of every family: no U+2014, U+2013 or U+2026, no emoji,
// no name of a group, a game or a studio but the series the page is about; the rabbit is the only picture; a new site needs only its accent.
import { describe, expect, it } from 'vitest';

import { bigMarkTree, treeFind, treeText } from './big-mark';
import { FAMILY_IDS, HUB_PINK, accentStops, dleFamily, ogFamily, ogText, playerRows } from './families';
import { HUB_WORDMARK_TAIL } from '../site/brand';

import type { FamilyData, FamilyId } from './families';

const RABBIT = 'data:image/png;base64,AAAA';

/** The data a page of each family gives: the series of a series hub and of an Otakudle series is the page's own, the only name a spec may carry. */
const OWN = 'One Piece';
const DATA: Readonly<Record<FamilyId, FamilyData>> = {
  hub: {}, anime: {}, 'anime-series': { name: OWN, quizCount: 12 }, 'anime-quiz': { title: `Who said it? ${OWN} edition`, questionCount: 10 },
  otakudle: { gameNo: 214 }, 'otakudle-series': { name: OWN, gameNo: 214 }, kpopdle: { gameNo: 214 }, daily: {}, kpopcards: {}, gamers: { accent: '#6D28D9' },
};

// Names a share image must never carry (groups, games, studios, publishers), checked without case. The series of the page itself is taken out of the text first.
const BANNED = [
  'bts', 'blackpink', 'twice', 'stray kids', 'seventeen', 'newjeans', 'aespa', 'itzy', 'ive', 'exo', 'txt', 'enhypen', 'ateez', 'le sserafim', 'red velvet',
  'pokemon', 'nintendo', 'zelda', 'mario', 'minecraft', 'fortnite', 'valorant', 'league of legends', 'genshin', 'elden ring', 'sony', 'playstation', 'xbox', 'steam', 'riot', 'blizzard', 'ubisoft',
  'ghibli', 'toei', 'mappa', 'madhouse', 'bones', 'shueisha', 'crunchyroll', 'naruto', 'dragon ball', 'bleach', 'demon slayer', 'attack on titan', 'one piece', 'kpop demon hunters', 'hybe', 'sm entertainment', 'jyp', 'yg',
];
const EMOJI = /[\p{Extended_Pictographic}\u200D\uFE0F]/u;

const textOf = (spec: ReturnType<typeof ogFamily>): string => treeText(bigMarkTree(spec, { rabbit: RABBIT })).join(' | ');

describe('the text of every family spec', () => {
  it.each(FAMILY_IDS)('%s: no U+2014, U+2013 or U+2026, no emoji', (id) => {
    const text = textOf(ogFamily(id, DATA[id]));
    expect(text).not.toMatch(/[\u2014\u2013\u2026]/);
    expect(text).not.toMatch(EMOJI);
    expect(text.length).toBeGreaterThan(0);
  });

  it.each(FAMILY_IDS)('%s: no name of a group, a game or a studio but the series of the page', (id) => {
    const own = id === 'anime-series' || id === 'anime-quiz' || id === 'otakudle-series' ? OWN.toLowerCase() : '';
    // the words are read as a viewer reads them (a title may break between two lines inside the series name)
    const words = ` ${textOf(ogFamily(id, DATA[id])).toLowerCase().replace(/[^a-z0-9]+/g, ' ')} `;
    const text = own ? words.split(own).join(' ') : words;
    for (const name of BANNED) expect(text, `${id} carries "${name}"`).not.toContain(` ${name} `);
  });

  it('the games of lib/dle/games.ts, in both locales and as a shared result, say nothing outside the rule', () => {
    const games = [
      { id: 'kpopdle-idol', brand: 'Kpopdle', guess: { en: 'Idol of the day', fr: 'Idol du jour' } },
      { id: 'kpopdle-group', brand: 'Kpopdle', guess: { en: 'Group of the day', fr: 'Groupe du jour' } },
      { id: 'otakudle', brand: 'Otakudle', guess: { en: 'Character of the day', fr: 'Personnage du jour' } },
      { id: 'otakudle-one-piece', brand: 'Otakudle', guess: { en: 'One Piece character of the day', fr: 'Le personnage One Piece du jour' }, series: { name: OWN } },
    ] as const;
    for (const g of games) {
      for (const locale of ['en', 'fr'] as const) {
        for (const counts of [[], [2, 5, 8]]) {
          const text = textOf(dleFamily(g, locale, 214, counts));
          expect(text).not.toMatch(/[\u2014\u2013\u2026]/);
          expect(text).not.toMatch(EMOJI);
        }
      }
    }
  });

  it('ogText keeps what the faces draw: no emoji, no dash of the three, spaces collapsed, cut at a word, nothing for a title of kana', () => {
    expect(ogText('Who  said \u2014 it? \u{1F525}', 40)).toBe('Who said - it?');
    expect(ogText('a\u2013b\u2026', 40)).toBe('a-b...');
    expect(ogText('One Piece quiz of the whole crew', 20)).toBe('One Piece quiz of');
    expect(ogText('\u30EF\u30F3\u30D4\u30FC\u30B9', 40)).toBe('');
  });
});

describe('the tree of a spec', () => {
  it.each(FAMILY_IDS)('%s: 1200 x 630, one picture and it is the rabbit, no url() background', (id) => {
    const tree = bigMarkTree(ogFamily(id, DATA[id]), { rabbit: RABBIT });
    expect((tree.props.style as { width: number; height: number }).width).toBe(1200);
    expect((tree.props.style as { width: number; height: number }).height).toBe(630);
    const imgs = treeFind(tree, 'img');
    expect(imgs).toHaveLength(1);
    expect(imgs[0]!.props.src).toBe(RABBIT);
    expect(JSON.stringify(tree)).not.toMatch(/url\(/);
  });

  it('the address is bunnyverse.org in the left wing and the number of a game is a #N chip only when a helper gives one', () => {
    const withNo = textOf(ogFamily('otakudle', { gameNo: 214 }));
    expect(withNo).toContain('bunnyverse.org');
    expect(withNo).toContain('#214');
    expect(textOf(ogFamily('otakudle', { gameNo: null }))).not.toContain('#');
    expect(textOf(ogFamily('otakudle', { counts: [3, 6], gameNo: 214 }))).not.toContain('#');
    expect(textOf(ogFamily('anime-series', { name: 'X', quizCount: 0 }))).not.toMatch(/\d+ quiz/);
    expect(textOf(ogFamily('anime-series', { name: 'X', quizCount: 12 }))).toContain('12 quizzes');
  });
});

describe('a shared result', () => {
  it('prints the number of guesses in the language of the page, and draws the player\'s own rows', () => {
    expect(textOf(ogFamily('kpopdle', { counts: [1, 3, 6], locale: 'en' }))).toContain('3 guesses');
    expect(textOf(ogFamily('kpopdle', { counts: [4], locale: 'en' }))).toContain('1 guess');
    expect(textOf(ogFamily('kpopdle', { counts: [2, 4], locale: 'fr' }))).toContain('2 essais');
    const rows = playerRows([2, 4, 8]);
    expect(rows.left).toHaveLength(4);
    expect(rows.left[0]).toEqual([0, 0, 0, 0]);
    // the best guess lights every cell of its row, a weaker one fewer
    expect(rows.left[3]).toEqual([2, 2, 2, 2]);
    expect(rows.right[3]).toEqual([2, 2, 2, 2]);
    expect(rows.left[1]!.filter((c) => c === 2).length).toBeLessThan(4);
  });
});

describe('the colours', () => {
  it('the hub pink is the pink of the Bunnyverse wordmark', () => {
    expect(HUB_PINK).toBe(HUB_WORDMARK_TAIL);
  });

  // Final review gap 3: the hub card draws its wordmark from families.ts, so the accent literal of SITES.hub in brand-marks.mjs drives nothing; the ink of the drawn "verse" is pinned here.
  it('ogFamily("hub") draws "Bunny" in the cream head ink and "verse" in HUB_WORDMARK_TAIL', () => {
    const [first] = ogFamily('hub').title.lines;
    expect(first!.map((p) => p.text)).toEqual(['Bunny', 'verse']);
    expect(first![1]!.ink).toBe(HUB_WORDMARK_TAIL);
    expect(first![0]!.ink).toBe('#FAF8F5');
    expect(first![0]!.ink).not.toBe(HUB_WORDMARK_TAIL);
  });

  it('accentStops gives the stops of the validated mockups for their accents, and a rule for a new one', () => {
    expect(accentStops('#4F46E5')).toEqual({ ground: { lift: '#6D63F0', base: '#4F46E5', deep: '#2A2380' }, tail: '#C7C2FF' });
    expect(accentStops('#0F766E').ground).toEqual({ lift: '#14A39A', base: '#0F766E', deep: '#063F3B' });
    const violet = accentStops('#6D28D9');
    expect(violet.ground.base).toBe('#6D28D9');
    for (const c of [violet.ground.lift, violet.ground.deep, violet.tail]) expect(c).toMatch(/^#[0-9A-F]{6}$/);
    const lum = (hex: string): number => [1, 3, 5].reduce((a, i) => a + parseInt(hex.slice(i, i + 2), 16), 0);
    expect(lum(violet.ground.lift)).toBeGreaterThan(lum('#6D28D9'));
    expect(lum(violet.ground.deep)).toBeLessThan(lum('#6D28D9'));
    expect(lum(violet.tail)).toBeGreaterThan(lum(violet.ground.lift));
    expect(() => accentStops('violet')).toThrow();
  });

  it('GamersQuiz takes the ground, and the tail ink, of its accent', () => {
    const spec = ogFamily('gamers', { accent: '#6D28D9' });
    expect(spec.ground.base).toBe('#6D28D9');
    expect(spec.title.lines[0]![1]!.ink).toBe(accentStops('#6D28D9').tail);
    expect(textOf(spec)).toContain('Video game quizzes made by fans');
  });
});
