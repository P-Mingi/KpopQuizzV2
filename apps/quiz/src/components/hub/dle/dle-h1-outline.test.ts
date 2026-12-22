// SEO-2B, B4-02 (audit A4; rulebook 2.1 and 2.4): the H1 of /kpopdle and /otakudle opens with the brand the title opens with (TARGETS names "kpopdle" as the
// main query), the guide is "How to play Kpopdle?", and the three dialogs of the top bar (How to play, Your statistics, Settings) put no h2 before the H1
// in the server HTML: a closed dialog's title is a plain line, an open one is its heading.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { gameCopy } from '@/lib/dle/copy';
import { GAME_SEO } from '@/lib/dle/seo';

vi.mock('@/lib/site/registry', async (original) => {
  const real = await original<typeof import('@/lib/site/registry')>();
  return { ...real, SITE_ID: 'hub', SITE: real.REGISTRY.hub };
});

describe('the H1 of the daily games', () => {
  it('opens with the brand of the title, in both languages', () => {
    expect(gameCopy('kpopdle-idol', 'en').h1).toBe('Kpopdle: guess the K-pop idol of the day');
    expect(gameCopy('kpopdle-idol', 'fr').h1).toBe('Kpopdle : devine l\'idol K-pop du jour');
    expect(gameCopy('otakudle', 'en').h1).toBe('Otakudle: guess the anime character of the day');
    expect(gameCopy('otakudle', 'fr').h1).toBe('Otakudle : devine le personnage d\'anime du jour');
    for (const game of ['kpopdle-idol', 'otakudle'] as const) for (const l of ['en', 'fr'] as const) {
      const brand = GAME_SEO[game]!.title[l].split(/\s*:/)[0]!;
      expect(gameCopy(game, l).h1.startsWith(`${brand}`), `${game} ${l}`).toBe(true);
      expect(GAME_SEO[game]!.title[l].toLowerCase().startsWith(gameCopy(game, l).h1.toLowerCase().split(/\s*:/)[0]!)).toBe(true);
    }
  });
  it('the guide names the game, not its first mode', () => {
    expect(gameCopy('kpopdle-idol', 'en').howTitle).toBe('How to play Kpopdle?');
    expect(gameCopy('kpopdle-idol', 'fr').howTitle).toBe('Comment jouer à Kpopdle ?');
  });
  it('a series game keeps its H1: the title and the H1 already share "{series} character"', () => {
    for (const game of ['otakudle-one-piece', 'otakudle-dragon-ball'] as const) {
      const h1 = gameCopy(game, 'en').h1.toLowerCase();
      const phrase = GAME_SEO[game]!.title.en.toLowerCase().split(' guessing game')[0]!;
      expect(h1, game).toContain(phrase);
    }
  });
});

describe('the dialogs of the top bar', () => {
  it('server HTML: no h2 while closed, each dialog still named by its id', async () => {
    const { DleGameTools } = await import('./dle-tools');
    for (const game of ['kpopdle-idol', 'otakudle', 'otakudle-one-piece'] as const) {
      const html = renderToStaticMarkup(createElement(DleGameTools, { locale: 'en', enPath: '/kpopdle', game, universeGames: [game] }));
      expect(html, game).not.toMatch(/<h[1-6]\b/);
      for (const id of ['dle-how', 'dle-stats', 'dle-settings']) {
        expect(html, `${game} ${id}`).toContain(`aria-labelledby="${id}"`);
        expect(html, `${game} ${id}`).toContain(`<p id="${id}" class="hub-dle-dialog-title">`);
      }
    }
  });
});
