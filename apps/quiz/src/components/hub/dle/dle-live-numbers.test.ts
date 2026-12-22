// DLE4 (owner rule of 2026-11-27: live numbers from the 1st player): the meta line and the "players before you" line on every daily game, in both languages.
// Render tests in the style of the other dle tests: the two pieces are drawn on the server, once per game, with the numbers L40 gives.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { DLE_GAMES } from '@/lib/dle/games';
import type { DleLocale } from '@/lib/dle/types';

import { DleMetaLine, DleRankLine } from './dle-game';

const NO_DASH = new RegExp(`[${String.fromCharCode(0x2013, 0x2014, 0x2026)}]`);
const GAMES = ['kpopdle-idol', 'otakudle', 'otakudle-one-piece', 'otakudle-dragon-ball'] as const;
const text = (html: string): string => html.replace(/<[^>]+>/g, '').replace(/ | /g, ' ');
const meta = (locale: DleLocale, players: number | null | undefined, gameNo: string | null = 'No 19'): string => renderToStaticMarkup(createElement(DleMetaLine, { locale, gameNo, players, clockText: '12:03:44' }));
const rankLine = (locale: DleLocale, over: { won?: boolean; rank?: number | null | undefined; players?: number | null | undefined }): string =>
  renderToStaticMarkup(createElement(DleRankLine, { locale, won: over.won ?? true, name: 'Mingi', rank: over.rank, players: over.players }));

describe('the four daily games are the ones that carry the live numbers', () => {
  it('every game of the owner list exists and is a daily game of the hub', () => {
    for (const id of GAMES) expect(DLE_GAMES.some((g) => g.id === id), id).toBe(true);
  });
});

// DleMetaLine and DleRankLine take no game: one shared markup serves the four games, so these cases run once. What differs per game is the wiring, tested below.
describe('the meta line and the rank line (shared by the four games)', () => {
  it.each([
    ['en', 3, '3 players today'], ['en', 1, '1 player today'], ['en', 2400, '2,400 players today'],
    ['fr', 3, '3 joueurs aujourd&#x27;hui'], ['fr', 1, '1 joueur aujourd&#x27;hui'],
  ] as const)('meta line, %s, %i players: %s', (locale, n, line) => {
    const t = text(meta(locale, n));
    expect(t).toContain(line);
    expect(t).toContain(locale === 'fr' ? 'prochain dans 12:03:44' : 'next in 12:03:44');
    expect(t).toContain('No 19');
  });

  it('meta line: the French count over 999 uses the thin space of formatCount', () => {
    expect(meta('fr', 2400)).toMatch(/2.400\u00a0joueurs aujourd&#x27;hui/);
  });

  it('meta line: no count when it is 0, absent or null (L40 not applied), and the rest of the line stays', () => {
    for (const n of [0, undefined, null]) {
      const t = text(meta('en', n));
      expect(t).not.toMatch(/players? today/);
      expect(t).toContain('next in 12:03:44');
    }
  });

  it.each([
    ['en', 1, 3, 'You are the first to find Mingi today out of 3 players'],
    ['en', 2, 3, '1 player found Mingi before you today out of 3 players'],
    ['en', 5, 12, '4 players found Mingi before you today out of 12 players'],
    ['fr', 1, 3, 'Tu es le premier à trouver Mingi aujourd&#x27;hui sur 3 joueurs'],
    ['fr', 2, 3, '1 joueur a trouvé Mingi avant toi aujourd&#x27;hui sur 3 joueurs'],
    ['fr', 5, 12, '4 joueurs ont trouvé Mingi avant toi aujourd&#x27;hui sur 12 joueurs'],
    ['en', 1, 1, 'You are the first to find Mingi today out of 1 player'],
    ['fr', 1, 1, 'Tu es le premier à trouver Mingi aujourd&#x27;hui sur 1 joueur'],
  ] as const)('result card, %s, rank %i of %i', (locale, rank, players, line) => {
    expect(text(rankLine(locale, { rank, players }))).toBe(line);
  });

  it('result card: no line when the player gave up, when the rank is missing or null (L40 not applied), or when the count is missing', () => {
    expect(rankLine('en', { won: false, rank: 3, players: 12 })).toBe('');
    expect(rankLine('fr', { won: false, rank: null, players: 12 })).toBe('');
    expect(rankLine('en', { rank: undefined, players: 12 })).toBe('');
    expect(rankLine('en', { rank: null, players: 12 })).toBe('');
    expect(rankLine('en', { rank: 3, players: undefined })).toBe('');
    expect(rankLine('en', { rank: 3, players: 0 })).toBe('');
    // a rank above the day count is not a real number: hidden
    expect(rankLine('en', { rank: 4, players: 3 })).toBe('');
  });
});

const PAGES: Readonly<Record<(typeof GAMES)[number], { en: string; fr: string }>> = {
  'kpopdle-idol': { en: 'kpopdle', fr: 'fr/kpopdle' },
  otakudle: { en: 'otakudle', fr: 'fr/otakudle' },
  'otakudle-one-piece': { en: 'otakudle/one-piece', fr: 'fr/otakudle/one-piece' },
  'otakudle-dragon-ball': { en: 'otakudle/dragon-ball', fr: 'fr/otakudle/dragon-ball' },
};
describe.each(GAMES)('%s: its pages reach the live numbers', (game) => {
  it.each(['en', 'fr'] as const)('the %s page renders DleGamePage for this game, which gives the game and the locale to DleGame', (locale) => {
    const page = readFileSync(join(__dirname, '../../../app/sites/[site]/(hub)', PAGES[game][locale], 'page.tsx'), 'utf8');
    expect(page).toContain(`DleGamePage({ game: '${game}', locale: '${locale}' })`);
    const shell = readFileSync(join(__dirname, 'dle-game-page.tsx'), 'utf8');
    expect(shell).toMatch(/<DleGame\s+locale=\{locale\} game=\{game\}/);
  });
});

describe('the wiring in the page (one component serves the four games)', () => {
  const src = readFileSync(join(__dirname, 'dle-game.tsx'), 'utf8');
  it('reads players_today on the first load, after every guess and on the 60 s refresh', () => {
    expect(src).toContain('if (typeof d.players_today === \'number\') setPlayers(d.players_today);');
    expect(src).toContain('if (typeof next.players_today === \'number\') setPlayers(next.players_today);');
    expect(src).toContain('client.day(game).then((d) => { if (alive && typeof d.players_today === \'number\') setPlayers(d.players_today); })');
    expect(src).toContain('window.setInterval(refresh, LIVE_REFRESH_MS)');
  });
  it('draws the meta line and the rank line from the play state, not from a hand-made value', () => {
    expect(src).toContain('<DleMetaLine locale={locale}');
    expect(src).toContain('<DleRankLine locale={locale} won={won} name={target.name} rank={play?.solve_rank} players={players} />');
  });
  it('has no dash', () => {
    expect(src).not.toMatch(NO_DASH);
  });
});
