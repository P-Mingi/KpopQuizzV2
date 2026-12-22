// Otakudle in two steps, the clear version (OTK3, owner design of 2026-11-27): every state of the page from A to G, the first-try case, the wrong anime guard, the lines of the share, the French singulars,
// and the play state without the step fields (the old one board game). Render tests in the style of the other dle tests: the pieces of the page are drawn on the server with a play state.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { dleCopy } from '@/lib/dle/copy';
import { dleGame } from '@/lib/dle/games';
import { shareTextSteps } from '@/lib/dle/share';
import { board1, board2, pills, stepCopy, stepStage, stepsReady, stepView, wrongAnime } from '@/lib/dle/steps';
import type { StepStage } from '@/lib/dle/steps';
import type { DleCell, DleGuess, DleLocale, DlePlayState, DlePool, DlePoolEntity, DleStepColumn } from '@/lib/dle/types';

import { DleGrid, DleStepBoards, DleStepGrid, DleStepNote, DleStepper, foldOpensOnFind, foundAnnouncement } from './dle-game';

const NO_DASH = new RegExp(`[${String.fromCharCode(0x2013, 0x2014, 0x2026)}]`);
const cell = (key: string, status: 'correct' | 'near' | 'wrong'): DleCell => ({ key, status, arrow: null });
const r1 = (...s: ('correct' | 'wrong')[]): DleCell[] => s.map((x, i) => cell(['series', 'genres', 'year', 'studio'][i]!, x));
const wrong1 = (): DleCell[] => r1('wrong', 'wrong', 'wrong', 'wrong');
const right1 = (): DleCell[] => r1('correct', 'correct', 'correct', 'correct');
const s2 = (...s: ('correct' | 'near' | 'wrong')[]) => ['gender', 'village', 'rank'].map((k, i) => ({ ...cell(k, s[i] ?? 'wrong'), value: { v: i === 0 ? 'male' : i === 1 ? 'Konoha' : 'x' } }));
const COLUMNS: DleStepColumn[] = [
  { key: 'gender', kind: 'single' },
  { key: 'village', kind: 'single', label: { en: 'Village', fr: 'Village' }, help: { en: 'Home village', fr: 'Village d\'origine' } },
  { key: 'rank', kind: 'single', label: { en: 'Rank', fr: 'Rang' }, help: { en: 'Rank', fr: 'Rang' } },
];
const ids = (list: string[]): Map<string, DlePoolEntity> => new Map(list.map((id) => [id, { id, name: `N-${id}`, search: [], attrs: { series: { v: id.startsWith('o') ? 'Bleach' : 'Naruto' } }, thumb: null } as DlePoolEntity]));
const BY_ID = ids(['a', 'c', 'b', 'd', 'e', 'o1']);
const POOL: DlePool = { game: 'otakudle', universe: 'anime', attributes: ['series', 'genres', 'year', 'studio'].map((key) => ({ key, kind: 'single' as const, near: null })), entities: [] };
const WORDS = { right: 'Right', near: 'Close', wrong: 'Wrong', unknown: 'n/a', up: 'up', down: 'down' };

const base = { date: '2026-11-27', game_no: 6, hints: [], target: null, stats: null } as const;
const found = (guesses: readonly DleGuess[], anime: number, status: DlePlayState['status'] = 'playing', total = 12): DlePlayState => ({
  ...base, status, guesses, step: 2, series: 'naruto', series_label: 'Naruto', step1_guesses: anime, step2_guesses: guesses.filter((g) => g.step2).length, step2_total: total, step2_columns: COLUMNS,
});
const step1 = (guesses: readonly DleGuess[], status: DlePlayState['status'] = 'playing'): DlePlayState => ({ ...base, status, guesses, step: 1 });

const A = step1([]);
const B = step1([{ id: 'a', result: wrong1() }, { id: 'o1', result: wrong1() }]);
const C = found([{ id: 'a', result: wrong1() }, { id: 'c', result: wrong1() }, { id: 'b', result: right1(), step2: s2('correct', 'wrong', 'wrong') }], 3);
const D = found([...C.guesses, { id: 'd', result: right1(), step2: s2('correct', 'near', 'wrong') }], 3);
const E = found([...D.guesses, { id: 'e', result: right1(), step2: s2('correct', 'correct', 'correct') }], 3, 'won');
const F1 = step1(B.guesses, 'given_up');
const F2 = found(D.guesses, 3, 'given_up');
const FIRST = found([{ id: 'b', result: right1(), step2: s2('correct', 'wrong', 'wrong') }], 1);

/** The page of a play as the player sees it from the stepper down: the stepper, the line under it, the chip and the boards. */
function page(play: DlePlayState, o: { locale?: DleLocale; open?: boolean; animate?: boolean } = {}): string {
  const locale = o.locale ?? 'fr';
  const v = stepView(play);
  const stage = stepStage(v, play.status, play.guesses.length)!;
  const grid1 = createElement(DleGrid, { locale, game: 'otakudle', pool: POOL, guesses: board1(play.guesses, v), byId: BY_ID, wonId: null, fresh: null, words: WORDS, placeholder: true });
  const grid2 = v.found ? createElement(DleStepGrid, { locale, game: 'otakudle', view: v, guesses: board2(play.guesses), byId: BY_ID, wonId: null, fresh: null, words: WORDS, initialHintSeen: true }) : null;
  return renderToStaticMarkup(createElement('div', null,
    createElement(DleStepper, { locale, stage, animate: o.animate ?? false }),
    createElement(DleStepNote, { locale, stage, view: v, seriesShown: 'Naruto', animate: o.animate ?? false }),
    createElement(DleStepBoards, { locale, view: v, seriesShown: 'Naruto', open: o.open ?? false, onToggle: () => undefined, legend: null, count1: board1(play.guesses, v).length, count2: board2(play.guesses).length, grid1, grid2 }),
  ));
}
const stageOf = (p: DlePlayState): StepStage | null => stepStage(stepView(p), p.status, p.guesses.length);
const pillStates = (html: string): string[] => [...html.matchAll(/data-state="(\w+)"/g)].map((m) => m[1]!);

describe('the stage of each state', () => {
  it('A to F, from the play state alone', () => {
    expect([A, B, C, D, E, F1, F2].map(stageOf)).toEqual(['A', 'B', 'C', 'D', 'E', 'F1', 'F2']);
  });
  it('the pills of each stage: icon states, never colour alone', () => {
    expect(pills('A')).toEqual(['current', 'next']);
    expect(pills('B')).toEqual(['current', 'next']);
    expect(pills('C')).toEqual(['done', 'current']);
    expect(pills('D')).toEqual(['done', 'current']);
    expect(pills('E')).toEqual(['done', 'done']);
    expect(pills('F1')).toEqual(['stopped', 'next']);
    expect(pills('F2')).toEqual(['done', 'stopped']);
  });
});

describe('state A, first visit', () => {
  const html = page(A);
  it('the stepper with 1 current and 2 not reached, the helper of the first guess, the step 1 board with its empty row', () => {
    expect(pillStates(html)).toEqual(['current', 'next']);
    expect(html).toContain('Propose n&#x27;importe quel personnage. Les cases te disent si tu es dans le bon anime.');
    expect(html).toContain('data-testid="dle-board1"');
    expect(html).toContain('dle-empty-row');
    expect(html).toContain('Étape 1 : l&#x27;anime');
    expect(html).not.toContain('dle-chip');
    expect(html).not.toContain('dle-step2');
    expect(html).not.toContain('dle-found');
  });
  it('the current pill has aria-current and a screen reader text, the next one says it is not reached', () => {
    expect(html.match(/aria-current="step"/g)).toHaveLength(1);
    expect(html).toContain('Étape 1 sur 2');
    expect(html).toContain('Étape 2 sur 2, pas atteinte');
    expect(html).toContain('Trouve l&#x27;anime');
    expect(html).toContain('Trouve le personnage');
  });
  it('the stepper does not reuse the classes of the games switch', () => {
    expect(html).not.toMatch(/hub-dle-steps?[ "]/);
    expect(html).toContain('hub-dle-stp');
  });
});

describe('the first visit has no play yet: the pool of the game says it is in two steps', () => {
  const four = ['series', 'genres', 'year', 'studio'].map((key) => ({ key }));
  const seven = ['series', 'genres', 'year', 'studio', 'gender', 'species', 'role'].map((key) => ({ key }));
  it('Otakudle with the four columns of the work is ready, before L42 (seven columns), on a series game and on Kpopdle it is not', () => {
    expect(stepsReady('otakudle', four)).toBe(true);
    expect(stepsReady('otakudle', seven)).toBe(false);
    expect(stepsReady('otakudle', [])).toBe(false);
    expect(stepsReady('otakudle', undefined)).toBe(false);
    expect(stepsReady('otakudle-one-piece', four)).toBe(false);
    expect(stepsReady('kpopdle-idol', four)).toBe(false);
  });
  it('a ready page with no play is stage A; a play that comes back without step fields is the old game, ready or not', () => {
    const v = stepView(null, true);
    expect(v).toMatchObject({ two: true, found: false });
    expect(stepStage(v, undefined, 0)).toBe('A');
    expect(stepView(null).two).toBe(false);
    expect(stepView({ ...base, status: 'playing', guesses: [{ id: 'a', result: wrong1() }] }, true).two).toBe(false);
  });
});

describe('state B, step 1 with guesses', () => {
  const html = page(B);
  it('the helper of a miss, the board of step 1 with its count, newest first', () => {
    expect(html).toContain('Dès que la case Série passe au vert, l&#x27;anime est trouvé.');
    expect(html).not.toContain('Propose n&#x27;importe quel personnage');
    expect(html).toContain('(2)');
    expect(html.indexOf('>N-o1<')).toBeLessThan(html.indexOf('>N-a<'));
    expect(html).not.toContain('dle-empty-row');
  });
  it('in English', () => {
    expect(page(B, { locale: 'en' })).toContain('As soon as the Series cell turns green, you have the anime.');
    expect(page(A, { locale: 'en' })).toContain('Guess any character. The cells tell you if you have the right anime.');
  });
});

describe('state C, the anime just found', () => {
  const html = page(C);
  it('1 done and 2 current, the found card with the title, the body and the count', () => {
    expect(pillStates(html)).toEqual(['done', 'current']);
    expect(html).toContain('data-testid="dle-found"');
    expect(html).toContain('Bien joué, c&#x27;est Naruto !');
    expect(html).toContain('Anime trouvé en 3 essais. Étape 2 : trouve le personnage parmi ses 12.');
    // The card is plain text a screen reader can read (no live region of its own, nothing hidden from it); the find is announced by the polite region of the game.
    expect(html).not.toMatch(/data-testid="dle-found"[^>]*role=|role="status"[^>]*data-testid="dle-found"/);
    const card = html.slice(html.indexOf('data-testid="dle-found"'), html.indexOf('</div>', html.indexOf('data-testid="dle-found"')));
    expect(card).not.toContain('aria-hidden');
    expect(card).not.toContain('hub-dle-sr');
    expect(html).not.toContain('Propose n&#x27;importe quel personnage');
    expect(html).not.toContain('Dès que la case Série');
  });
  it('the chip with its button closed, then the board of step 2 with the founding row, then the folded board of step 1', () => {
    expect(html).toContain('Anime : Naruto · trouvé en 3 essais');
    expect(html).toMatch(/<button[^>]*aria-expanded="false"[^>]*aria-controls="dle-board1-fold"[^>]*>Voir l&#x27;étape 1<\/button>/);
    const chip = html.indexOf('dle-chip');
    const board2At = html.indexOf('dle-step2');
    const fold = html.indexOf('id="dle-board1-fold"');
    expect(chip).toBeGreaterThan(-1);
    expect(board2At).toBeGreaterThan(chip);
    expect(fold).toBeGreaterThan(board2At);
    expect(html).toContain('Étape 2 : le personnage');
    expect(html).toContain('>N-b<');
    expect(html).toMatch(/id="dle-board1-fold"[^>]*data-open="false"/);
    expect(html).toContain('inert');
  });
  it('with Voir l\'étape 1 open: the button says so, the board of step 1 is below the board of step 2 and stays', () => {
    const open = page(C, { open: true });
    expect(open).toMatch(/aria-expanded="true"/);
    expect(open).toContain('>Masquer l&#x27;étape 1</button>');
    expect(open).toMatch(/id="dle-board1-fold"[^>]*data-open="true"/);
    expect(open).not.toMatch(/id="dle-board1-fold"[^>]*inert/);
    expect(open.indexOf('dle-step2')).toBeLessThan(open.indexOf('data-testid="dle-board1"'));
    expect(open).toContain('Étape 1 : l&#x27;anime');
  });
  it('the motion only when the anime was just found: the pop of the check and the slide of the card', () => {
    const live = page(C, { animate: true });
    expect(live).toContain('hub-dle-stp-pop');
    expect(live).toContain('hub-dle-found-in');
    expect(html).not.toContain('hub-dle-stp-pop');
    expect(html).not.toContain('hub-dle-found-in');
  });
});

describe('state D, step 2 with guesses', () => {
  const html = page(D);
  it('no found card (a step 2 guess beyond the founding row), the chip, the board of step 2 newest first', () => {
    expect(pillStates(html)).toEqual(['done', 'current']);
    expect(html).not.toContain('dle-found"');
    expect(html).toContain('dle-chip');
    expect(html).toContain('Étape 2 : le personnage');
    expect(html).toContain('(2)');
    expect(html.indexOf('>N-d<')).toBeLessThan(html.lastIndexOf('>N-b<'));
  });
});

describe('state E, won', () => {
  const html = page(E);
  it('both pills done, no found card, the chip and the board of step 2', () => {
    expect(pillStates(html)).toEqual(['done', 'done']);
    expect(html).not.toContain('aria-current');
    expect(html).not.toContain('dle-found"');
    expect(html).toContain('dle-chip');
    expect(html).toContain('dle-step2');
    expect(html).toContain('Étape 2 sur 2, terminée');
  });
});

describe('state F, gave up', () => {
  it('in step 1: 1 stopped and 2 not reached, the board of step 1 and no chip', () => {
    const html = page(F1);
    expect(pillStates(html)).toEqual(['stopped', 'next']);
    expect(html).toContain('Étape 1 sur 2, abandon');
    expect(html).toContain('data-testid="dle-board1"');
    expect(html).not.toContain('dle-chip');
    expect(html).not.toContain('dle-helper');
  });
  it('in step 2: 1 done and 2 stopped, the chip and the board of step 2', () => {
    const html = page(F2);
    expect(pillStates(html)).toEqual(['done', 'stopped']);
    expect(html).toContain('Étape 2 sur 2, abandon');
    expect(html).toContain('dle-chip');
    expect(html).toContain('dle-step2');
    expect(html).not.toContain('dle-found"');
  });
  it('the words of the result card of a give up, in both languages, ready for the answer', () => {
    expect(stepCopy('fr').gaveUpStart1).toBe('Tu as abandonné avant de trouver l\'anime. La réponse était');
    expect(stepCopy('fr').gaveUpStart2(3)).toBe('Tu as abandonné. Anime trouvé en 3 essais. La réponse était');
    expect(stepCopy('en').gaveUpStart1).toBe('You gave up before finding the anime. The answer was');
    expect(stepCopy('en').gaveUpStart2(3)).toBe('You gave up. Anime found in 3 guesses. The answer was');
  });
});

describe('state G, a return visit', () => {
  it('is the same page with no motion class at all, in step 2 with or without the found card', () => {
    for (const p of [C, D, E, F2]) {
      const html = page(p);
      expect(html).not.toContain('hub-dle-found-in');
      expect(html).not.toContain('hub-dle-stp-pop');
    }
    expect(page(C)).toContain('dle-found');
    expect(page(D)).not.toContain('dle-found"');
  });
  it('no scroll, no focus and no animation without a find in this visit: the effect runs only for foundNow and the input is focused only inside send', () => {
    const src = readFileSync(join(__dirname, 'dle-game.tsx'), 'utf8');
    expect(src).toContain('if (!foundNow) return undefined;');
    expect(src).toContain('setFoundNow(finds)');
    expect(src).not.toMatch(/autoFocus/);
    const focusCalls = src.match(/inputRef\.current\?\.focus\(/g) ?? [];
    expect(focusCalls).toHaveLength(2);
    expect(src).toContain("behavior: still ? 'auto' : 'smooth'");
    expect(src).toContain("getComputedStyle(head).position === 'sticky'");
  });
});

describe('the anime found on the first guess', () => {
  const html = page(FIRST);
  it('the card says "Du premier coup" and explains the founding row', () => {
    expect(stageOf(FIRST)).toBe('C');
    expect(html).toContain('Du premier coup, c&#x27;est Naruto !');
    expect(html).toContain('Ce personnage compte déjà comme ton premier essai de l&#x27;étape 2.');
    expect(html).not.toContain('Bien joué');
  });
  it('the chip says first try, and the step 1 board is never empty: it holds the one row', () => {
    expect(html).toContain('Anime : Naruto · trouvé du premier coup');
    expect(board1(FIRST.guesses, stepView(FIRST))).toHaveLength(1);
    const open = page(FIRST, { open: true });
    expect(open).toContain('(1)');
    expect(open).not.toContain('dle-empty-row');
    expect(open.match(/>N-b</g)).toHaveLength(2);
  });
  it('in English', () => {
    const en = page(FIRST, { locale: 'en' });
    expect(en).toContain('First try, it&#x27;s Naruto!');
    expect(en).toContain('This character already counts as your first guess in step 2.');
    expect(en).toContain('Anime: Naruto · found first try');
  });
});

describe('the wrong anime guard', () => {
  const v = stepView(D);
  const e = (series: string): Pick<DlePoolEntity, 'attrs'> => ({ attrs: { series: { v: series } } });
  it('a character of another anime is refused once the anime is found, a character of the anime and any character before are not', () => {
    expect(wrongAnime(e('Bleach'), v)).toBe(true);
    expect(wrongAnime(e('Naruto'), v)).toBe(false);
    expect(wrongAnime(e('Bleach'), stepView(B))).toBe(false);
    expect(wrongAnime(e('Bleach'), stepView(null))).toBe(false);
  });
  it('the words in both languages', () => {
    expect(stepCopy('fr').wrongAnime('Naruto')).toBe('Ce personnage n\'est pas de Naruto. Choisis dans la liste.');
    expect(stepCopy('en').wrongAnime('Naruto')).toBe('That character is not from Naruto. Pick one from the list.');
  });
  it('send() checks it before the server is called, shows the words and keeps the focus in the input', () => {
    const src = readFileSync(join(__dirname, 'dle-game.tsx'), 'utf8');
    const send = src.slice(src.indexOf('const send = async'), src.indexOf('const giveUp = async'));
    const guard = send.indexOf('if (wrongAnime(e, sv))');
    expect(guard).toBeGreaterThan(-1);
    expect(guard).toBeLessThan(send.indexOf('client.guess('));
    const block = send.slice(guard, send.indexOf('setBusy(true)'));
    expect(block).toContain('setError(sc.wrongAnime(seriesShown))');
    expect(block).toContain('inputRef.current?.focus()');
    expect(block).toContain('return;');
  });
  it('if the server still counts such a guess it is a wrong row of the board of step 1, never of step 2', () => {
    const stray: DleGuess = { id: 'o1', result: wrong1() };
    const p = found([...D.guesses, stray], 3);
    const pv = stepView(p);
    expect(board1(p.guesses, pv).map((g) => g.id)).toContain('o1');
    expect(board2(p.guesses).map((g) => g.id)).not.toContain('o1');
    expect(pv.anime).toBe(3);
    expect(pv.character).toBe(2);
  });
});

describe('the lines of the share', () => {
  const g = dleGame('otakudle');
  const url = 'https://x/otakudle';
  const lines = (p: DlePlayState, locale: DleLocale): string[] => shareTextSteps(g, 6, p.guesses, p.status === 'won', url, locale, stepView(p)).split('\n');
  it('normal, in French: one line per step with the tries, the fractions under it', () => {
    expect(lines(E, 'fr')).toEqual([
      'Otakudle by Bunnyverse #6 · Personnage du jour · trouvé en 5 essais (anime en 3, personnage en 3)',
      '1 Anime : 3 essais',
      '0/4 · 0/4 · 4/4',
      '2 Personnage : 3 essais',
      '1/3 · 1/3 · 3/3',
      url,
    ]);
  });
  it('normal, in English', () => {
    expect(lines(E, 'en').slice(1, 5)).toEqual(['1 Anime: 3 guesses', '0/4 · 0/4 · 4/4', '2 Character: 3 guesses', '1/3 · 1/3 · 3/3']);
  });
  it('first try', () => {
    const won = found([{ id: 'b', result: right1(), step2: s2('correct', 'correct', 'correct') }], 1, 'won');
    expect(lines(won, 'fr').slice(1, 3)).toEqual(['1 Anime : du premier coup', '4/4']);
    expect(lines(won, 'en')[1]).toBe('1 Anime: first try');
    expect(lines(won, 'fr')[3]).toBe('2 Personnage : 1 essai');
  });
  it('gave up in step 2: the title says the anime was found, step 2 says abandon', () => {
    const l = lines(F2, 'fr');
    expect(l[0]).toBe('Otakudle by Bunnyverse #6 · Personnage du jour · abandon, anime trouvé en 3');
    expect(l[1]).toBe('1 Anime : 3 essais');
    expect(l[3]).toBe('2 Personnage : abandon');
    expect(lines(F2, 'en')[0]).toContain('gave up, anime found in 3');
  });
  it('gave up in step 1: only the Anime line, then abandon', () => {
    const l = lines(F1, 'fr');
    expect(l).toEqual(['Otakudle by Bunnyverse #6 · Personnage du jour · abandon', '1 Anime : abandon', '0/4 · 0/4', url]);
    expect(lines(F1, 'en')[1]).toBe('1 Anime: gave up');
  });
  it('never names the anime, nor a character', () => {
    for (const p of [E, F1, F2, FIRST]) for (const l of ['fr', 'en'] as const) expect(lines(p, l).join('\n')).not.toMatch(/Naruto|N-/);
  });
});

describe('the French singulars', () => {
  it('1 essai, 1 personnage, in every sentence that counts', () => {
    const fr = stepCopy('fr');
    expect(fr.count2(1)).toBe('1 personnage');
    expect(fr.count2(12)).toBe('12 personnages');
    expect(fr.chip('Naruto', 1)).toBe('Anime : Naruto · trouvé en 1 essai');
    expect(fr.chip('Naruto', 2)).toBe('Anime : Naruto · trouvé en 2 essais');
    expect(fr.foundBody(1, 1)).toBe('Anime trouvé en 1 essai. Étape 2 : trouve le personnage parmi son seul personnage.');
    expect(fr.foundBody(1, 12)).toBe('Anime trouvé en 1 essai. Étape 2 : trouve le personnage parmi ses 12.');
    expect(fr.gaveUpStart2(1)).toBe('Tu as abandonné. Anime trouvé en 1 essai. La réponse était');
    expect(fr.shareTries(1)).toBe('1 essai');
    expect(fr.wonLine(1, 1, 1)).toBe('Trouvé en 1 essai : anime en 1, personnage en 1.');
    expect(fr.announceFound(1, 'Naruto')).toBe('Anime trouvé en 1 essai : Naruto. L\'étape 2 est ouverte.');
  });
  it('and 1 guess, 1 character in English', () => {
    const en = stepCopy('en');
    expect(en.count2(1)).toBe('1 character');
    expect(en.chip('Naruto', 1)).toBe('Anime: Naruto · found in 1 guess');
    expect(en.shareTries(1)).toBe('1 guess');
  });
  it('the count line under the input reads from the play state', () => {
    expect(stepCopy('fr').count2(stepView(C).total!)).toBe('12 personnages');
  });
});

describe('the words of the design, in both languages, with no dash and no ellipsis', () => {
  it('every new string exists and is clean', () => {
    for (const l of ['fr', 'en'] as const) {
      const c = stepCopy(l);
      const all = [c.stepper1, c.stepper2, c.stepperDone, c.stepperStopped, c.stepperNext, c.stepperLabel, c.helper1Zero, c.helper1Miss, c.badge1, c.badge2, c.placeholder1, c.count2(5), c.foundTitle('X'), c.foundBody(2, 5), c.foundBody(2, null),
        c.foundTitleFirst('X'), c.foundBodyFirst, c.chip('X', 2), c.chipFirst('X'), c.chipOpen, c.chipClose, c.wrongAnime('X'), c.wideHint(9), c.shareTries(2), c.shareFirst, c.shareGaveUp, c.shareGaveUpFound(2)];
      for (const s of all) { expect(s.length).toBeGreaterThan(1); expect(s).not.toMatch(NO_DASH); }
    }
    expect(stepCopy('fr').badge1).toBe('Étape 1');
    expect(stepCopy('fr').placeholder1).toBe('Un personnage d\'anime, n\'importe lequel');
    expect(stepCopy('en').placeholder1).toBe('Any anime character');
    expect(stepCopy('fr').wideHint(9)).toBe('Fais glisser pour voir les 9 colonnes');
    expect(stepCopy('en').wideHint(9)).toBe('Swipe to see all 9 columns');
  });
});

describe('the wide board of One Piece and Dragon Ball', () => {
  it('review of OTK3 (ORCH, 2026-11-27): the hint counts the attribute columns of the toast, without the name column, in both languages', () => {
    const cells = Array.from({ length: 8 }, (_, i) => cell(`c${i}`, i < 4 ? 'correct' : 'wrong'));
    const wide = (id: string): DlePlayState => found([{ id, result: right1(), step2: cells.map((c) => ({ ...c, value: { v: 'x' } })) }], 1);
    const cols8: DleStepColumn[] = cells.map((c) => ({ key: c.key, kind: 'single' as const }));
    const view8 = stepView({ ...wide('b'), series: 'one-piece', step2_columns: cols8 });
    // The toast of the same guess: "4 cases justes sur 8" (the cells of the guess), the hint says the same 8.
    const toast = wide('b').guesses[0]!.step2!;
    expect(toast.filter((c) => c.status === 'correct').length).toBe(4);
    expect(toast.length).toBe(8);
    const draw = (locale: DleLocale): string => renderToStaticMarkup(createElement(DleStepGrid, { locale, game: 'otakudle', view: view8, guesses: [], byId: BY_ID, wonId: null, fresh: null, words: WORDS, initialHintSeen: false }));
    expect(dleCopy('fr').close4(4, toast.length)).toContain('4 cases justes sur 8');
    expect(draw('fr')).toContain('Fais glisser pour voir les 8 colonnes');
    expect(draw('fr')).not.toContain('9 colonnes');
    expect(draw('en')).toContain('Swipe to see all 8 columns');
    expect(draw('en')).not.toContain('9 columns');
  });
  it('the hint keeps its room when it goes away: it fades in place, it is never taken out of the flow', () => {
    const css = readFileSync(join(__dirname, '../../../styles/sites/hub/dle.css'), 'utf8');
    const src = readFileSync(join(__dirname, 'dle-game.tsx'), 'utf8');
    expect(css).toMatch(/\.hub-dle-widehint-gone \{ opacity: 0; visibility: hidden;/);
    expect(css).not.toMatch(/\.hub-dle-widehint-gone \{[^}]*display: none/);
    expect(src).toContain("seen === false || hadHint");
    expect(src).toContain("hub-dle-widehint-gone");
  });
  const cols: DleStepColumn[] = Array.from({ length: 8 }, (_, i) => ({ key: `c${i}`, kind: 'single' as const, label: { en: `C${i}`, fr: `C${i}` } }));
  const view = stepView({ ...C, series: 'one-piece', step2_columns: cols });
  const draw = (seen: boolean | undefined, columns = view): string => renderToStaticMarkup(createElement(DleStepGrid, { locale: 'fr', game: 'otakudle', view: columns, guesses: [], byId: BY_ID, wonId: null, fresh: null, words: WORDS, initialHintSeen: seen }));
  it('shows the hint with the column count until the first sideways scroll has been remembered', () => {
    // 8 attribute columns (ORCH review of 2026-11-27: the count of the toast, not the name column too).
    expect(draw(false)).toContain('Fais glisser pour voir les 8 colonnes');
    expect(draw(true)).not.toContain('dle-wide-hint');
    expect(draw(undefined)).not.toContain('dle-wide-hint');
  });
  it('a board of 7 columns or fewer has no hint, and the fade is only on a wide board', () => {
    expect(draw(false, stepView(C))).not.toContain('dle-wide-hint');
    expect(draw(false)).toContain('hub-dle-fade-on');
    expect(draw(false, stepView(C))).not.toContain('hub-dle-fade-on');
  });
  it('the memory is in localStorage, wrapped in try/catch', () => {
    const src = readFileSync(join(__dirname, 'dle-game.tsx'), 'utf8');
    expect(src).toMatch(/try \{ return window\.localStorage\.getItem\(HINT_KEY\)[^}]*\} catch/);
    expect(src).toMatch(/try \{ window\.localStorage\.setItem\(HINT_KEY[^}]*\} catch/);
  });
});

describe('review of OTK3 (ORCH, 2026-11-27): the find is announced by the polite region, a return visit says nothing', () => {
  const sc = stepCopy('fr');
  it('on the guess that finds the anime the polite region gets the announceFound words, in both languages', () => {
    const v = stepView(C);
    expect(foundAnnouncement(sc, v, 3, 'Naruto', true)).toBe('Anime trouvé en 3 essais : Naruto. L\'étape 2 est ouverte.');
    expect(foundAnnouncement(stepCopy('en'), v, 3, 'Naruto', true)).toBe('Anime found in 3 guesses: Naruto. Step 2 is open.');
    expect(foundAnnouncement(sc, stepView(FIRST), 1, 'Naruto', true)).toBe('Anime trouvé en 1 essai : Naruto. L\'étape 2 est ouverte.');
  });
  it('nothing on a return visit (no find in this visit), on a later guess, and before the anime is found', () => {
    expect(foundAnnouncement(sc, stepView(C), 3, 'Naruto', false)).toBe('');
    expect(foundAnnouncement(sc, stepView(D), 4, 'Naruto', true)).toBe('');
    expect(foundAnnouncement(sc, stepView(B), 2, '', true)).toBe('');
  });
  it('the polite region is always in the DOM, filled only by what the player did in this visit; the found card is not a live region', () => {
    const src = readFileSync(join(__dirname, 'dle-game.tsx'), 'utf8');
    expect(src).toContain('<p aria-live="polite" className="hub-dle-sr">{announce}</p>');
    expect(src).not.toMatch(/\{error \? [^\n]*\n[^\n]*\n[^\n]*aria-live[^\n]*stage/);
    expect(src).toContain("const announce = !spoken ? '' :");
    expect(src).toContain('if (live) setSpoken(true);');
    expect(src).not.toContain('role="status" className={`hub-dle-found');
  });
});

describe('review of OTK3 (ORCH, 2026-11-27): with reduced motion the fold starts closed on a find', () => {
  it('the board of step 1 opens for the fold transition only when motion is on', () => {
    expect(foldOpensOnFind(true, false)).toBe(true);
    expect(foldOpensOnFind(true, true)).toBe(false);
    expect(foldOpensOnFind(false, false)).toBe(false);
  });
  it('send() asks the same helper as the effect (the browser setting and the still setting of the hub), before it opens anything', () => {
    const src = readFileSync(join(__dirname, 'dle-game.tsx'), 'utf8');
    expect(src).toContain('if (foldOpensOnFind(finds, stillMotion())) setStep1Open(true);');
    expect(src).toContain("window.matchMedia('(prefers-reduced-motion: reduce)').matches || !!document.querySelector('.hub-dle-still')");
    expect(src).not.toContain('if (finds) setStep1Open(true);');
  });
});

describe('review of OTK3 (ORCH, 2026-11-27): contrast of the step 2 ring and of the number in the current pill', () => {
  const css = readFileSync(join(__dirname, '../../../styles/sites/hub/dle.css'), 'utf8');
  const ux = readFileSync(join(__dirname, '../../../styles/ux-v1/a0.css'), 'utf8');
  const lum = (hex: string): number => {
    const ch = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * ch[0]! + 0.7152 * ch[1]! + 0.0722 * ch[2]!;
  };
  const ratio = (a: string, b: string): number => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi! + 0.05) / (lo! + 0.05); };
  const token = (src: string, re: RegExp): string => { const m = src.match(re); expect(m).not.toBeNull(); return m![1]!; };
  const pageLight = token(ux, /--ux-page: (#[0-9A-F]{6})/);
  const pageDark = token(ux.slice(ux.indexOf('--ux-page: #141312') - 40), /--ux-page: (#[0-9A-F]{6})/);
  const s2Light = token(css, /html\.ux-v1\[data-site="hub"\] \{ --hub-dle-s2: (#[0-9A-F]{6});/);
  const s2Dark = token(css, /html\.ux-v1\.dark\[data-site="hub"\] \{ --hub-dle-s2: (#[0-9A-F]{6});/);
  const fillDark = token(css, /html\.ux-v1\.dark\[data-site="hub"\] \{[^}]*--hub-dle-s2-fill: (#[0-9A-F]{6})/);
  const fillLight = token(css, /html\.ux-v1\[data-site="hub"\] \{[^}]*--hub-dle-s2-fill: (#[0-9A-F]{6})/);
  it('the ring is solid, in the accent, and 3:1 or more against the page in light and dark', () => {
    expect(css).toMatch(/hub-dle-in-s2:focus-visible \{ outline: 3px solid var\(--hub-dle-s2\);/);
    expect(ratio(s2Light, pageLight)).toBeGreaterThanOrEqual(3);
    expect(ratio(s2Dark, pageDark)).toBeGreaterThanOrEqual(3);
  });
  it('the number of the current pill is the colour of its fill on a solid white disc: 4.5:1 or more, step 1 and step 2, both themes', () => {
    expect(css).toMatch(/\.hub-dle-stp-current \.hub-dle-stp-mark \{ background: #FFFFFF; color: var\(--hub-dle-c\); \}/);
    expect(css).toMatch(/\.hub-dle-stp-pill:nth-child\(2\)\.hub-dle-stp-current \.hub-dle-stp-mark \{ color: var\(--hub-dle-s2-fill\); \}/);
    expect(css).not.toContain('rgba(255, 255, 255, .24)');
    expect(ratio('#C2410C', '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
    expect(ratio(fillLight, '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
    expect(ratio(fillDark, '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
  });
});

describe('review of OTK3 (ORCH, 2026-11-27): the phone layout keeps the chip text on one line and the French placeholder whole', () => {
  const css = readFileSync(join(__dirname, '../../../styles/sites/hub/dle.css'), 'utf8');
  it('the chip text is never cut by CSS: no ellipsis, no clamp; the button drops under it when both do not fit', () => {
    const chip = css.split('\n').filter((l) => /hub-dle-chip(bar|txt|btn)/.test(l)).join('\n');
    expect(chip).not.toMatch(/ellipsis|line-clamp|overflow: hidden/);
    expect(css).toMatch(/hub-dle-chipbar \{ padding: 6px 8px 6px 14px; gap: 2px 8px; flex-wrap: wrap; \}/);
    expect(css).toMatch(/hub-dle-chiptxt \{ flex: 0 1 auto; max-width: 100%;/);
  });
  it('the placeholder of step 1 is the words of the owner, and its size follows the width of the phone', () => {
    expect(stepCopy('fr').placeholder1).toBe('Un personnage d\'anime, n\'importe lequel');
    expect(css).toMatch(/hub-dle-in2::placeholder \{ font-size: clamp\(12px, calc\(\(100vw - 124px\) \/ 18\.9\), 13\.5px\); \}/);
  });
  it('OTK3 fit at 360 (owner request 2026-11-27): tight phone paddings and gap, Valider keeps its 58 px height, the font floor is 12 px, no ellipsis in the phone block', () => {
    const phone = css.slice(css.indexOf('hub-dle-inputrow:has(input.hub-dle-in2) { gap: 6px; }') - 80);
    const block = phone.slice(0, phone.indexOf('hub-dle-badge2 { left: 14px; top: 0;'));
    expect(block).toContain('hub-dle-inputrow:has(input.hub-dle-in2) { gap: 6px; }');
    expect(block).toContain('input.hub-dle-in2 { padding: 0 4px 0 8px; font-size: 15px; }');
    expect(block).toContain('.hub-dle-go { padding: 0 6px; }');
    expect(block).not.toMatch(/ellipsis|height: [0-9]{1,2}px|min-height: [0-9]{1,2}px/);
    // the placeholder size at 360: (360 - 124) / 18.9 = 12.49 px, between the 12 px floor and the 13.5 px cap; the French words are 18.86 times the font size wide.
    const px = (vw: number) => Math.min(13.5, Math.max(12, (vw - 124) / 18.9));
    expect(px(320)).toBe(12);
    expect(px(360)).toBeGreaterThan(12.4);
    expect(px(390)).toBe(13.5);
    // room of the content box: viewport - 32 (page) - 3 (border) - 12 (field padding) - 6 (gap) - 67 (Valider, measured) = vw - 120; the words must keep 3 px of it.
    for (const vw of [350, 360, 375, 390, 430]) expect(18.86 * px(vw) + 3).toBeLessThanOrEqual(vw - 120);
    // the 58 px of the row (height of the input and of Valider) comes from the base rules: the tap target stays above 44 px.
    expect(css).toMatch(/\.hub-dle-go \{ flex: none; height: 58px;/);
  });
});

describe('the input of each step', () => {
  const src = readFileSync(join(__dirname, 'dle-game.tsx'), 'utf8');
  it('a badge per step, the placeholder per step, the accent class from step 2', () => {
    expect(src).toContain('sv.found ? sc.placeholder(seriesShown) : sv.two ? sc.placeholder1 : w.placeholder');
    expect(src).toContain("hub-dle-in2${sv.found ? ' hub-dle-in-s2' : ''}");
    expect(src).toContain('sv.found ? sc.badge2 : sc.badge1');
    expect(stepCopy('fr').placeholder('Naruto')).toBe('Un personnage de Naruto');
  });
  it('the second accent is neither the green, the yellow nor the red of the cells, and the focus ring uses it, solid', () => {
    const css = readFileSync(join(__dirname, '../../../styles/sites/hub/dle.css'), 'utf8');
    expect(css).toContain('--hub-dle-s2: #534AB7');
    // Review of OTK3 (ORCH, 2026-11-27), item 4: a 45% ring was 2:1; a solid ring of the accent is 3:1 and more against the page in both themes.
    expect(css).toMatch(/hub-dle-in-s2:focus[^{]*\{ outline: 3px solid var\(--hub-dle-s2\); outline-offset: 2px; \}/);
    expect(css).toContain('grid-template-rows: 0fr');
    expect(css).toContain('grid-template-rows: 1fr');
    expect(css).toMatch(/prefers-reduced-motion: reduce\) \{[^}]*hub-dle-fold[^}]*transition: none/);
  });
});

describe('a play state without the step fields is the old single board game', () => {
  const old: DlePlayState = { ...base, status: 'playing', guesses: [{ id: 'a', result: wrong1() }, { id: 'c', result: right1() }] };
  it('no stage, so no stepper, no note, no chip and no second board: every guess on the one board', () => {
    expect(stepView(old).two).toBe(false);
    expect(stageOf(old)).toBeNull();
    expect(stepStage(stepView(null), undefined, 0)).toBeNull();
    expect(board1(old.guesses, stepView(old))).toEqual(old.guesses);
  });
  it('the component draws the old section with its own title when there is no stage, and the new pieces only behind the stage', () => {
    const src = readFileSync(join(__dirname, 'dle-game.tsx'), 'utf8');
    expect(src).toContain('{stage ? <DleStepper');
    expect(src).toContain('{stage ? <DleStepNote');
    expect(src).toContain('<h2 id="dle-grid">{t.tries}');
    expect(src).toContain('const showInput = !(sv.two && over);');
    const share = shareTextSteps(dleGame('otakudle'), 6, old.guesses, false, 'u', 'fr', stepView(old));
    expect(share).toBe(['Otakudle by Bunnyverse #6 · Personnage du jour · abandon', '0/4 · 4/4', 'u'].join('\n'));
  });
});
