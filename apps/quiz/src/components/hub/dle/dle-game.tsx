'use client';

// Daily games step 4: the game of a page (board Kpopdle.dc.html, v2 section 6): title, steps, hints, the centred box with its suggestions, the result, the grid. It is one client component, drawn on the server too:
// the title, the steps and the box are in the HTML. The statuses come from dle_guess, never from a comparison here; the pool is the public one of dle_pool; the answer arrives only inside a finished play.
import { useEffect, useMemo, useRef, useState } from 'react';

import { analytics } from '@/lib/analytics';
import { DleError, shareParam } from '@/lib/dle/client';
import { dleCopy, formatCount, gameCopy, hintValueLabel, valueLabel } from '@/lib/dle/copy';
import { dleGame, localePath } from '@/lib/dle/games';
import { readHistory, recordPlay, universeStreak } from '@/lib/dle/local';
import { LIVE_REFRESH_MS, liveCopy, shownPlayers, shownRank } from '@/lib/dle/live';
import { suggest } from '@/lib/dle/search';
import { correctCounts, shareTextSteps } from '@/lib/dle/share';
import { board1, board2, columnWords, offered, pills, stepCopy, stepStage, stepText, stepView, stepsReady, wrongAnime } from '@/lib/dle/steps';
import { utcDate } from '@/lib/dle/day';
import { burrowHref, liveGame, liveModes, nextLiveMode, worldOf } from '@/lib/dle/worlds';
import { withBasePath } from '@/lib/site/base-path';

import { clock, deviceStore, useDleClient, useDlePreview, useResetCountdown } from './dle-hooks';
import { DleSeriesReview } from './dle-series-review';
import { IconMark } from '@/components/photos/icon-mark';

import { D, Flame, Ic, Spark, libraryIcon, savedIcon } from './dle-icons';
import { Avatar, firstValue, parentName } from './dle-avatar';
import { DleCard } from './dle-card';

import type { AvatarLook } from './dle-avatar';

import type { LiveIcons } from '@/lib/photos/icons-read';
import type { LocalHistory } from '@/lib/dle/local';
import type { DlePicture } from '@/lib/dle/read';
import type { DleGameCopy } from '@/lib/dle/copy';
import type { DleGameDef, DleGameId, DleHintDef } from '@/lib/dle/games';
import type { StepCopy, StepStage, StepView } from '@/lib/dle/steps';
import type { DleCell, DleGuess, DleLocale, DlePlayState, DlePool, DlePoolEntity, DlePublicEntity, DleStats, DleStepColumn } from '@/lib/dle/types';
import dynamic from 'next/dynamic';

import { flagOn } from '@/lib/site/registry';

// Bunnyverse Cards (lane B, NEXT_PUBLIC_NET_CARDS_BRIDGES, off by default): the bonus pack line of a Kpopdle win, loaded only with the public
// flag on (review 1 finding 13: a dynamic import, so the game ships none of its code while the flag is off and the result is today's).
const CARDS_BONUS = flagOn(process.env.NEXT_PUBLIC_NET_CARDS_BRIDGES);
const BonusPackLine = CARDS_BONUS ? dynamic(() => import('@/components/cards-bridge/bonus-pack-line').then((m) => m.BonusPackLine), { ssr: false }) : null;

export interface DleGameProps {
  readonly locale: DleLocale;
  readonly game: DleGameId;
  readonly gameNo: number | null;
  readonly stats: DleStats | null;
  readonly pool: DlePool | null;
  readonly pictures: Readonly<Record<string, DlePicture>>;
  /** The tiles the server resolved beyond the pool's own thumbs (Kpopdle idols: a verified trivia picture, else a KpopCards photo), by entity id. */
  readonly thumbs?: Readonly<Record<string, { readonly src: string; readonly position: string | null }>>;
  /** Group name to its address on KpopQuiz: the result's links (a name it does not know gets none). */
  readonly quizLinks: Readonly<Record<string, string>>;
  /** Group name to the address of its blind test on KpopQuiz (P5, link 3); empty for a game of another world. */
  readonly blindLinks?: Readonly<Record<string, string>>;
  readonly kpopName: string;
  /** The name of yesterday's answer (lib/dle/yesterday.ts), or null: the line under the input is then absent. */
  readonly yesterday?: string | null;
  /** The icon slots of the admin (lib/photos/icons-read.ts): a step, or the title of the hints, draws the owner's icon once a row is saved. Read on the server. */
  readonly icons?: LiveIcons;
  /** Lot 3 DLE (E3): the public path of the series photo already in place on the anime pages, by series name, for the tiles and the card of a character. Empty for a K-pop game. */
  readonly seriesArt?: Readonly<Record<string, string>>;
  /** Lot 3 DLE (E2): true only when this build may offer the owner's private preview (PRIVATE_LAUNCH=1 on the hub). A boolean, never an address: the pictures are asked for after the page, by the admin routes. */
  readonly ownerPreview?: boolean;
  /** Bunnyverse bridges: the address of KpopCards, set by the page only with NET_CARDS and NET_CARDS_BRIDGES on; the result then ends with a link to it. */
  readonly cardsHref?: string;
  /** COMMUNITY-1 (board S35 crop 4): the K-pop Lounge daily thread of kpopquiz.org, set by the page only with NET_COMMUNITY on and the Lounge open; the result then ends with a line to it. */
  readonly communityHref?: string;
}

const CONFETTI: Readonly<Record<'k' | 'a', readonly string[]>> = {
  k: ['#D13A6E', '#F59BBB', '#1F1B17', '#FCE8EF', '#8A2A4C', '#FFD7C2'],
  a: ['#C2410C', '#FDBA8C', '#1F1B17', '#FFF1E6', '#9A3412', '#2F6E5B'],
};

function Confetti({ tone }: { tone: 'k' | 'a' }): React.ReactElement {
  return (
    <div aria-hidden="true" className="hub-dle-confetti">
      {Array.from({ length: 26 }, (_, i) => (
        <span key={i} className="hub-dle-cf" style={{
          left: `${(i * 37) % 100}%`, width: 6 + ((i * 7) % 7), height: 8 + ((i * 5) % 9), background: CONFETTI[tone][i % CONFETTI[tone].length],
          animationDelay: `${(i * 53) % 700}ms`, borderRadius: i % 3 === 0 ? '50%' : 2,
        }} />
      ))}
    </div>
  );
}

function Cell({ cell, value, label, words, fresh, index }: { cell: DleCell; value: string; label: string; words: { right: string; near: string; wrong: string; unknown: string; up: string; down: string }; fresh: boolean; index: number }): React.ReactElement {
  const word = cell.status === 'correct' ? words.right : cell.status === 'near' ? words.near : cell.status === 'wrong' ? words.wrong : words.unknown;
  const aria = `${label}: ${value || '?'}, ${word}${cell.arrow === 'up' ? `, ${words.up}` : cell.arrow === 'down' ? `, ${words.down}` : ''}`;
  return (
    <div role="img" aria-label={aria} className={`hub-dle-tile hub-dle-t-${cell.status}${value.length > 11 ? ' hub-dle-tile-long' : ''}${fresh ? ' hub-dle-flip' : ''}`} style={fresh ? { animationDelay: `${index * 110}ms, ${index * 110 + 400}ms` } : undefined}>
      {cell.status === 'correct' ? <span className="hub-dle-mark"><Ic d={D.check} size={14} width={3} /></span> : null}
      {cell.status === 'near' ? <span aria-hidden="true" className="hub-dle-mark hub-dle-approx">≈</span> : null}
      <span>{value || '?'}</span>
      {cell.arrow === 'up' ? <Ic d={D.up} size={18} width={2.6} /> : null}
      {cell.arrow === 'down' ? <Ic d={D.down} size={18} width={2.6} /> : null}
    </div>
  );
}

/** The hint a play has been served for a slot. A slot several keys can fill (024: the signature technique, else the Japanese voice actor) takes the one the server served; null while it has served none. */
export function servedHint(h: DleHintDef, hints: readonly { readonly key: string; readonly value: unknown }[], locale: DleLocale): { readonly key: string; readonly value: string } | null {
  const served = hints.find((x) => (h.or ?? [h.key]).includes(x.key));
  return served ? { key: served.key, value: hintValueLabel(served.value, locale) } : null;
}

/** The label of a hint slot follows the key actually served; before that, the label of a slot that several keys can fill is the one of its pending words. */
export function hintLabel(w: Pick<DleGameCopy, 'hints' | 'hintsPending'>, h: DleHintDef, servedKey: string | null): string {
  return servedKey ? w.hints[servedKey] ?? servedKey : w.hintsPending?.[h.key] ?? w.hints[h.key] ?? h.key;
}

/** "What next" under a result: the next game of the chain (Otakudle, One Piece, Dragon Ball), or at its end the way back to the Burrow, with "All done today" once every game of the world is finished on this device. */
export function DleAfter({ locale, game, quizHref, blindHref, parentLabel, kpopName, allDone, clockText }: {
  readonly locale: DleLocale; readonly game: DleGameId; readonly quizHref: string | undefined; readonly blindHref?: string | undefined; readonly parentLabel: string; readonly kpopName: string; readonly allDone: boolean; readonly clockText: string;
}): React.ReactElement {
  const t = dleCopy(locale);
  const w = gameCopy(game, locale);
  const g = dleGame(game);
  const nextMode = nextLiveMode(game);
  return (
    <div className="hub-dle-after">
      <span className="hub-dle-smalltitle">{t.whatNow}</span>
      {nextMode ? (
        <a href={withBasePath(localePath(liveGame(nextMode)!.path, locale))} className="hub-dle-nextgame">{nextMode.name[locale]}<Ic d={D.arrowRight} /></a>
      ) : (
        <>
          {/* The end of the chain (Otakudle, One Piece, then Dragon Ball): the day is done when every game of the world is finished on this device (Plan.dc.html, link 9). */}
          {g.series && allDone ? <p className="hub-dle-alldone"><strong>{t.allDone}</strong> {t.allDoneLine}</p> : null}
          <a href={withBasePath(burrowHref(locale))} className="hub-dle-nextgame">{t.backToBurrow}<Ic d={D.arrowRight} /></a>
        </>
      )}
      {quizHref || blindHref ? (
        <div className="hub-dle-gateways">
          {quizHref ? <a href={quizHref} className="hub-dle-gateway"><span>{t.onKpopQuiz.replace('KpopQuiz', kpopName)}</span><strong>{t.quizOf(parentLabel)}</strong></a> : null}
          {blindHref ? <a href={blindHref} className="hub-dle-gateway"><span>{t.onKpopQuiz.replace('KpopQuiz', kpopName)}</span><strong>{t.blindOf(parentLabel)}</strong></a> : null}
        </div>
      ) : null}
      <span className="hub-dle-line">{w.nextIn} <span className="hub-dle-num">{clockText}</span></span>
    </div>
  );
}

/** COMMUNITY-1 (board S35 crop 4): the K-pop Lounge line under a solved Kpopdle, in the page's language. Nothing without the href, which the page sets only with NET_COMMUNITY on and the Lounge open. */
export function DleLoungeLine({ locale, href }: { readonly locale: DleLocale; readonly href: string | null | undefined }): React.ReactElement | null {
  if (!href) return null;
  return <p style={{ marginTop: 12 }} data-testid="dle-community-link"><a className="ux-lnk" href={href}>{locale === 'fr' ? 'Parle du Kpopdle du jour dans le K-pop Lounge' : "Talk about today's Kpopdle in the K-pop Lounge"}</a></p>;
}

/** One value of a column in the words of the game: the columns of a game of one series read through the table of value-i18n.ts (and the `l` of a stored value), the others keep their own rules. */
export function cellText(g: DleGameDef, e: DlePoolEntity, key: string, locale: DleLocale): string {
  const l = e.attrs[key]?.l;
  return valueLabel(key, e.attrs[key]?.v, locale, g.series ? { series: true, ...(l ? { label: l } : {}) } : undefined);
}

/** What is written under a character's name in a row or a suggestion: the first value of the sub column, in the words of the game. */
export function subText(g: DleGameDef, e: DlePoolEntity, subKey: string, locale: DleLocale): string {
  return g.series ? cellText(g, e, subKey, locale).split(', ')[0]! : firstValue(e.attrs[subKey]?.v);
}

interface GridWords { right: string; near: string; wrong: string; unknown: string; up: string; down: string }

/** The table of the guesses, newest first: a header per column of the pool (8 for a game of one series), a row per guess. */
export function DleGrid({ locale, game, pool, guesses, byId, wonId, fresh, words, look, placeholder = false }: {
  readonly locale: DleLocale; readonly game: DleGameId; readonly pool: DlePool | null; readonly guesses: readonly DleGuess[];
  readonly byId: ReadonlyMap<string, DlePoolEntity>; readonly wonId: string | null; readonly fresh: string | null; readonly words: GridWords;
  /** What a tile draws behind a name when the character has no licensed photo (series photo, owner's preview). */
  readonly look?: (e: DlePoolEntity) => AvatarLook;
  /** Before the first guess of a play still open: one row of empty cells under the real headers, so a player sees where the clues will land. Never with a guess in the table. */
  readonly placeholder?: boolean;
}): React.ReactElement {
  const g = dleGame(game);
  const w = gameCopy(game, locale);
  const showEmpty = placeholder && guesses.length === 0;
  return (
    <>
    <div className="hub-dle-gridwrap">
      <table className={`hub-dle-grid${(pool?.attributes.length ?? 0) > 7 ? ' hub-dle-grid-wide' : ''}`}>
        <caption className="hub-dle-sr">{w.tableCaption}</caption>
        <thead>
          <tr>
            <th scope="col" className="hub-dle-th-name">{w.rowHead}</th>
            {(pool?.attributes ?? []).map((a) => <th key={a.key} scope="col" title={w.columns[a.key]?.help}>{w.columns[a.key]?.label ?? a.key}</th>)}
          </tr>
        </thead>
        <tbody>
          {showEmpty ? (
            <tr aria-hidden="true" className="hub-dle-emptyrow" data-testid="dle-empty-row">
              <th scope="row"><span className="hub-dle-rowhead hub-dle-rowhead-empty"><span className="hub-dle-avatar-empty" /><span className="hub-dle-rowname-empty" /></span></th>
              {(pool?.attributes ?? []).map((a) => <td key={a.key}><div className="hub-dle-tile hub-dle-t-empty" /></td>)}
            </tr>
          ) : null}
          {[...guesses].reverse().map((row) => {
            const e = byId.get(row.id);
            const isTarget = wonId !== null && row.id === wonId;
            const isNew = fresh === row.id;
            const sub = e ? firstValue(e.attrs[w.subKey]?.v) : '';
            return (
              <tr key={row.id}>
                <th scope="row">
                  <span className={`hub-dle-rowhead${isTarget ? ' hub-dle-rowhead-win' : ''}${isNew ? ' hub-dle-rowin' : ''}`}>
                    {e ? <Avatar entity={e} tone={sub} size={36} radius={10} font={12} look={look?.(e)} /> : null}
                    <span className="hub-dle-rowname"><strong>{e?.name ?? row.id}</strong><small>{e ? subText(g, e, w.subKey, locale) : ''}</small></span>
                  </span>
                </th>
                {row.result.map((c, i) => (
                  <td key={c.key}>
                    <Cell cell={c} value={e ? cellText(g, e, c.key, locale) : ''} label={w.columns[c.key]?.label ?? c.key} words={words} fresh={isNew} index={i} />
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
    {showEmpty ? <p className="hub-dle-emptycap" data-testid="dle-empty-caption">{dleCopy(locale).emptyCells}</p> : null}
    </>
  );
}

const HINT_KEY = 'bunnyverse:dle:wide-hint';
function hintSeen(): boolean { try { return window.localStorage.getItem(HINT_KEY) === '1'; } catch { return false; } }
function rememberHint(): void { try { window.localStorage.setItem(HINT_KEY, '1'); } catch { /* no storage: the hint comes back next visit */ } }

/** The board of step 2 (Otakudle in two steps): the columns the server sent for the anime found, a row per character of that anime guessed, newest first. */
export function DleStepGrid({ locale, game, view, guesses, byId, wonId, fresh, words, look, initialHintSeen }: {
  readonly locale: DleLocale; readonly game: DleGameId; readonly view: StepView; readonly guesses: readonly DleGuess[];
  readonly byId: ReadonlyMap<string, DlePoolEntity>; readonly wonId: string | null; readonly fresh: string | null; readonly words: GridWords;
  readonly look?: (e: DlePoolEntity) => AvatarLook;
  /** Tests only: whether the player already scrolled a wide board sideways (the hint is then gone). Left out, it is read from this device after the page loads. */
  readonly initialHintSeen?: boolean | undefined;
}): React.ReactElement {
  const g = dleGame(game);
  const w = gameCopy(game, locale);
  const sc = stepCopy(locale);
  const columns: readonly DleStepColumn[] = view.columns;
  const own = (id: DleGameId): Readonly<Record<string, { label: string; help: string }>> => gameCopy(id, locale).columns;
  const word = (c: DleStepColumn): { label: string; help: string } => columnWords(c, view.series, locale, own);
  // One Piece and Dragon Ball (a wide board): on a phone the board scrolls sideways under its sticky name column. A hint says so until the first sideways scroll, remembered on this device; the right edge fades while there is more.
  const wide = columns.length > 7;
  const [seen, setSeen] = useState<boolean | null>(initialHintSeen ?? null);
  const [atEnd, setAtEnd] = useState(false);
  // The hint keeps its place after the first sideways scroll (it only fades out): taking it out of the flow would move the board up under the player's finger.
  const [hadHint, setHadHint] = useState(false);
  useEffect(() => { if (seen === null) setSeen(hintSeen()); }, [seen]);
  useEffect(() => { if (seen === false) setHadHint(true); }, [seen]);
  const onScroll = (e: React.UIEvent<HTMLDivElement>): void => {
    const el = e.currentTarget;
    if (el.scrollLeft > 0 && seen !== true) { setSeen(true); rememberHint(); }
    setAtEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 2);
  };
  return (
    <>
    {wide && (seen === false || hadHint) ? <p className={`hub-dle-widehint${seen === false ? '' : ' hub-dle-widehint-gone'}`} data-testid="dle-wide-hint">{sc.wideHint(columns.length)}</p> : null}
    <div className={`hub-dle-fade${wide && !atEnd ? ' hub-dle-fade-on' : ''}`}>
    <div className="hub-dle-gridwrap" onScroll={wide ? onScroll : undefined}>
      <table className={`hub-dle-grid hub-dle-grid-step2${columns.length > 7 ? ' hub-dle-grid-wide' : ''}`}>
        <caption className="hub-dle-sr">{sc.board2Caption}</caption>
        <thead>
          <tr>
            <th scope="col" className="hub-dle-th-name">{sc.rowHead2}</th>
            {columns.map((c) => <th key={c.key} scope="col" title={word(c).help}>{word(c).label}</th>)}
          </tr>
        </thead>
        <tbody>
          {[...guesses].reverse().map((row) => {
            const e = byId.get(row.id);
            const isTarget = wonId !== null && row.id === wonId;
            const isNew = fresh === row.id;
            const sub = e ? firstValue(e.attrs[w.subKey]?.v) : '';
            return (
              <tr key={row.id}>
                <th scope="row">
                  <span className={`hub-dle-rowhead${isTarget ? ' hub-dle-rowhead-win' : ''}${isNew ? ' hub-dle-rowin' : ''}`}>
                    {e ? <Avatar entity={e} tone={sub} size={36} radius={10} font={12} look={look?.(e)} /> : null}
                    <span className="hub-dle-rowname"><strong>{e?.name ?? row.id}</strong><small>{e ? subText(g, e, w.subKey, locale) : ''}</small></span>
                  </span>
                </th>
                {(row.step2 ?? []).map((c, i) => {
                  const col = columns.find((x) => x.key === c.key) ?? { key: c.key, kind: 'single' as const };
                  return (
                    <td key={c.key}>
                      <Cell cell={c} value={stepText(col, view.series, c.value, locale)} label={word(col).label} words={words} fresh={isNew} index={i} />
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
    </div>
    </>
  );
}

/** The stepper (owner design of 2026-11-27): two pills right above the input, "1 Find the anime" and "2 Find the character". A state is an icon plus words, never colour alone: current (filled), done (check), stopped (cross), not reached (dashed). */
export function DleStepper({ locale, stage, animate = false, listRef }: { readonly locale: DleLocale; readonly stage: StepStage; readonly animate?: boolean; readonly listRef?: React.Ref<HTMLOListElement> }): React.ReactElement {
  const sc = stepCopy(locale);
  const states = pills(stage);
  const words = { current: '', done: sc.stepperDone, stopped: sc.stepperStopped, next: sc.stepperNext };
  return (
    <ol ref={listRef} aria-label={sc.stepperLabel} className="hub-dle-stp" data-testid="dle-stepper" data-stage={stage}>
      {([1, 2] as const).map((n) => {
        const state = states[n - 1]!;
        return (
          <li key={n} className={`hub-dle-stp-pill hub-dle-stp-${state}`} aria-current={state === 'current' ? 'step' : undefined} data-state={state}>
            <span aria-hidden="true" className={`hub-dle-stp-mark${animate && state === 'done' && n === 1 ? ' hub-dle-stp-pop' : ''}`}>
              {state === 'done' ? <Ic d={D.check} size={13} width={3.2} /> : state === 'stopped' ? <Ic d={D.x} size={13} width={3} /> : n}
            </span>
            <span className="hub-dle-stp-text">{n === 1 ? sc.stepper1 : sc.stepper2}</span>
            <span className="hub-dle-sr">{sc.stepSr(n)}{words[state] ? `, ${words[state]}` : ''}</span>
          </li>
        );
      })}
    </ol>
  );
}

/** The line under the stepper: the helper of step 1 (before and after a miss), or the found card of step 2 until the first guess beyond the founding row. The card is plain text any screen reader can read, the first-try explanation included; it is not a live region (a region inserted with its text is not announced reliably): the find is announced by the polite region at the bottom of the game, which stays in the DOM. */
export function DleStepNote({ locale, stage, view, seriesShown, animate = false }: { readonly locale: DleLocale; readonly stage: StepStage; readonly view: StepView; readonly seriesShown: string; readonly animate?: boolean }): React.ReactElement | null {
  const sc = stepCopy(locale);
  if (stage === 'A') return <p className="hub-dle-helper" data-testid="dle-helper">{sc.helper1Zero}</p>;
  if (stage === 'B') return <p className="hub-dle-helper" data-testid="dle-helper">{sc.helper1Miss}</p>;
  if (stage !== 'C') return null;
  const first = view.anime === 1;
  return (
    <div className={`hub-dle-found${animate ? ' hub-dle-found-in' : ''}`} data-testid="dle-found" data-first={first ? 'true' : 'false'}>
      <p className="hub-dle-found-title">{first ? sc.foundTitleFirst(seriesShown) : sc.foundTitle(seriesShown)}</p>
      <p className="hub-dle-found-body">{first ? sc.foundBodyFirst : sc.foundBody(view.anime, view.total)}</p>
    </div>
  );
}

/** The boards of Otakudle in two steps: one active board right under the input. Before the anime is found it is the board of step 1. After, it is the board of step 2 behind a chip that says what was found; the board of step 1 folds into that chip and opens below the active one. */
export function DleStepBoards({ locale, view, seriesShown, open, onToggle, legend, count1, count2, grid1, grid2 }: {
  readonly locale: DleLocale; readonly view: StepView; readonly seriesShown: string; readonly open: boolean; readonly onToggle: () => void;
  readonly legend: React.ReactNode; readonly count1: number; readonly count2: number; readonly grid1: React.ReactNode; readonly grid2: React.ReactNode;
}): React.ReactElement {
  const sc = stepCopy(locale);
  const head1 = (active: boolean): React.ReactElement => (
    <div className="hub-dle-gridhead">
      <h2 id="dle-grid">{sc.board1Title}{count1 ? <span className="hub-dle-num"> ({count1})</span> : null}</h2>
      {active ? legend : null}
    </div>
  );
  if (!view.found) {
    return <section aria-labelledby="dle-grid" className="hub-dle-gridsec" data-testid="dle-board1">{head1(true)}{grid1}</section>;
  }
  return (
    <div className="hub-dle-stack">
      <div className="hub-dle-chipbar" data-testid="dle-chip">
        <p className="hub-dle-chiptxt">{view.anime === 1 ? sc.chipFirst(seriesShown) : sc.chip(seriesShown, view.anime)}</p>
        <button type="button" className="hub-dle-chipbtn" aria-expanded={open} aria-controls="dle-board1-fold" onClick={onToggle}>{open ? sc.chipClose : sc.chipOpen}</button>
      </div>
      <section aria-labelledby="dle-grid2" className="hub-dle-gridsec hub-dle-step2" data-testid="dle-step2">
        <div className="hub-dle-gridhead">
          <h2 id="dle-grid2">{sc.board2Title}{count2 ? <span className="hub-dle-num"> ({count2})</span> : null}</h2>
          {legend}
        </div>
        {grid2}
      </section>
      <div id="dle-board1-fold" className="hub-dle-fold" data-open={open ? 'true' : 'false'} inert={!open}>
        <div className="hub-dle-fold-in">
          <section aria-labelledby="dle-grid" className="hub-dle-gridsec" data-testid="dle-board1">{head1(false)}{grid1}</section>
        </div>
      </div>
    </div>
  );
}

/** DLE4 (owner, 2026-11-27): the meta line of every daily game, "Game no 19 · 3 players today · next in 12:03". The count shows from the 1st player and only when it exists (absent before L40). */
export function DleMetaLine({ locale, gameNo, players, clockText }: { readonly locale: DleLocale; readonly gameNo: string | null; readonly players: number | null | undefined; readonly clockText: string }): React.ReactElement {
  const words = liveCopy(locale);
  const shown = shownPlayers(players);
  return (
    <p className="hub-dle-meta hub-dle-num">
      {gameNo !== null ? <span>{gameNo}</span> : null}
      {shown !== null ? <span>{words.playersToday(shown)}</span> : null}
      <span>{words.nextShort} {clockText}</span>
    </p>
  );
}

/** DLE4: under the answer of a win, how many players found it before this one, then out of how many. Nothing for a play that gave up, or when the rank or the count is absent (L40 not applied). */
export function DleRankLine({ locale, won, name, rank, players }: { readonly locale: DleLocale; readonly won: boolean; readonly name: string; readonly rank: number | null | undefined; readonly players: number | null | undefined }): React.ReactElement | null {
  const words = liveCopy(locale);
  const shown = shownRank(rank, players);
  const total = shownPlayers(players);
  if (!won || shown === null || total === null) return null;
  return <p className="hub-dle-rank">{words.rankLine(name, shown)}<span> {words.outOf(total)}</span></p>;
}

/** Reduced motion, from the browser or from the hub's own "still" setting: no transition, no animation, instant swaps. */
export function stillMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches || !!document.querySelector('.hub-dle-still');
}

/** The board of step 1 opens under the board of step 2 for a moment only to fold with a transition. With reduced motion it starts closed: it is never opened and then closed. */
export function foldOpensOnFind(finds: boolean, still: boolean): boolean {
  return finds && !still;
}

/** The words the polite region says on the guess that finds the anime. Empty on every other guess and on a return visit (nothing is announced when the page opens). */
export function foundAnnouncement(sc: StepCopy, view: StepView, guesses: number, seriesShown: string, foundNow: boolean): string {
  return foundNow && view.found && guesses === view.anime ? sc.announceFound(view.anime, seriesShown) : '';
}

export function DleGame({ locale, game, gameNo, stats: initialStats, pool, pictures, thumbs, quizLinks, blindLinks, kpopName, yesterday = null, icons, seriesArt, ownerPreview = false, cardsHref, communityHref }: DleGameProps): React.ReactElement {
  const t = dleCopy(locale);
  const g = dleGame(game);
  const w = gameCopy(game, locale);
  const world = worldOf(game);
  const client = useDleClient();
  const left = useResetCountdown();
  // The owner's private preview (E2): asked for after the page, Otakudle only, only when the server said this build may offer it.
  const pv = useDlePreview(ownerPreview && g.universe === 'anime');
  /** What stands behind a name with no licensed photo: the preview (the owner's session only), then the series photo; the card of the result takes the large preview. */
  const lookOf = (e: Pick<DlePublicEntity, 'id' | 'attrs'>, size: 'tile' | 'full' = 'tile'): AvatarLook => ({
    art: seriesArt?.[parentName(g, w.subKey, e.attrs)] ?? null,
    preview: (size === 'full' ? pv?.full(e.id) : pv?.tile(e.id)) ?? null,
    thumb: thumbs?.[e.id]?.src ?? null,
    position: thumbs?.[e.id]?.position ?? null,
  });

  const [date, setDate] = useState<string | null>(null);
  const [no, setNo] = useState<number | null>(gameNo);
  const [stats, setStats] = useState<DleStats | null>(initialStats);
  const [play, setPlay] = useState<DlePlayState | null>(null);
  const [off, setOff] = useState(pool === null || gameNo === null);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fresh, setFresh] = useState<string | null>(null);
  const [justOver, setJustOver] = useState(false);
  // L40: the plays of the day as the server counts them (null until the browser has read them, and while the server does not send them); the page shows them from the 1st player (owner rule of 2026-11-27).
  const [players, setPlayers] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const [canShare, setCanShare] = useState(false);
  const [streak, setStreak] = useState(0);
  // Every live game of this world finished today on this device: the end of the chain says "All done today" only then.
  const [allDone, setAllDone] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const stepperRef = useRef<HTMLOListElement>(null);
  // OTK3: the guess that just found the anime (motion, scroll and the fold only then, never on a return visit), and whether the board of step 1 is open under the board of step 2.
  const [foundNow, setFoundNow] = useState(false);
  const [step1Open, setStep1Open] = useState(false);
  // The polite region speaks only for what the player does in this visit, never when the page opens on a play already made.
  const [spoken, setSpoken] = useState(false);

  const byId = useMemo(() => new Map((pool?.entities ?? []).map((e) => [e.id, e])), [pool]);
  const guesses = play?.guesses ?? [];
  const guessed = useMemo(() => new Set(guesses.map((x) => x.id)), [guesses]);
  // L42: Otakudle in two steps. Without the step fields of the play state, none of this applies and the page is the one board game.
  const sv = stepView(play, stepsReady(game, pool?.attributes));
  const sc = stepCopy(locale);
  const seriesShown = sv.seriesLabel ? valueLabel('series', sv.seriesLabel, locale) : '';
  const entities = useMemo(() => offered(pool?.entities ?? [], sv), [pool, sv.found, sv.seriesLabel]);  // eslint-disable-line react-hooks/exhaustive-deps
  const over = play ? play.status !== 'playing' : false;
  const won = play?.status === 'won';
  const stage = stepStage(sv, play?.status, guesses.length);
  const errors = guesses.length - (won ? 1 : 0);
  const sugg = useMemo(() => (open && pool ? suggest(entities, query, guessed) : []), [open, pool, entities, query, guessed]);
  const counts = correctCounts(guesses);
  // The "so close" toast reads the board the player is on: in two steps, the cells of step 2 of the last guess (never the 4 of step 1, which only say the anime is right).
  const lastGuess = guesses[guesses.length - 1];
  const lastCells = sv.two ? lastGuess?.step2 ?? [] : lastGuess?.result ?? [];
  const lastCount = lastCells.filter((c) => c.status === 'correct').length;
  const lastSize = lastCells.length;
  const label = world.universe === 'kpop' ? t.kpopLabel : t.animeLabel;
  const worldGames = world.modes.flatMap((m) => (m.game ? [m.game] : []));
  const liveGames = world.modes.flatMap((m) => (liveGame(m) ? [m.game!] : []));
  const doneAll = (h: LocalHistory, day: string): boolean => liveGames.every((id) => !!h[id]?.[day]);

  /** A new state of the play: the clock of the server wins, a finished play is remembered on this device. */
  const applyPlay = (next: DlePlayState, live: boolean): void => {
    setPlay(next);
    if (live) setSpoken(true);
    setDate(next.date);
    setNo(next.game_no);
    if (next.stats) setStats(next.stats);
    if (typeof next.players_today === 'number') setPlayers(next.players_today);
    if (next.status !== 'playing' && next.guesses.length > 0) {
      const history = recordPlay(deviceStore(), game, next.date, { won: next.status === 'won', guesses: next.guesses.length });
      setStreak(universeStreak(history, worldGames, utcDate(new Date())));
      setAllDone(doneAll(history, next.date));
      window.dispatchEvent(new Event('dle:history'));
      if (live) {
        setJustOver(true);
        analytics.gameComplete({ site: 'hub', game: 'dle', mode: 'daily', kind: game, score: next.status === 'won' ? 1 : 0, max: 1 });
      }
    }
  };

  useEffect(() => {
    let alive = true;
    setCanShare(typeof navigator.share === 'function');
    const history = readHistory(deviceStore());
    setStreak(universeStreak(history, worldGames, utcDate(new Date())));
    setAllDone(doneAll(history, utcDate(new Date())));
    if (off) return () => { alive = false; };
    client.day(game).then((d) => {
      if (!alive) return;
      setDate(d.date);
      setNo(d.game_no);
      if (d.stats) setStats(d.stats);
      if (typeof d.players_today === 'number') setPlayers(d.players_today);
      if (d.play) applyPlay(d.play, false);
    }).catch((e: unknown) => {
      if (!alive) return;
      if (e instanceof DleError && e.code === 'dle_unavailable') setOff(true);
      else setError(messageOf(e));
    });
    return () => { alive = false; };
    // One read of the day per visit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // OTK3: the anime has just been found. The step 1 board was open a moment ago: it folds into its chip (the fold is a transition), and the page scrolls to the stepper only when its top is hidden above the viewport.
  useEffect(() => {
    if (!foundNow) return undefined;
    const still = stillMotion();
    const el = stepperRef.current;
    if (el) {
      const head = document.querySelector('.hub-dle-head');
      const bar = head && getComputedStyle(head).position === 'sticky' ? head.getBoundingClientRect().height : 0;
      el.style.scrollMarginTop = `${Math.round(bar) + 8}px`;
      if (el.getBoundingClientRect().top < bar) el.scrollIntoView({ block: 'start', behavior: still ? 'auto' : 'smooth' });
    }
    const id = window.setTimeout(() => setStep1Open(false), still ? 0 : 60);
    return () => window.clearTimeout(id);
  }, [foundNow]);

  // The count of the meta line is read again every minute while the tab is visible, and when it becomes visible again.
  useEffect(() => {
    if (off) return undefined;
    let alive = true;
    const refresh = (): void => {
      if (document.visibilityState !== 'visible') return;
      client.day(game).then((d) => { if (alive && typeof d.players_today === 'number') setPlayers(d.players_today); }).catch(() => undefined);
    };
    const id = window.setInterval(refresh, LIVE_REFRESH_MS);
    document.addEventListener('visibilitychange', refresh);
    return () => { alive = false; window.clearInterval(id); document.removeEventListener('visibilitychange', refresh); };
    // The client and the game do not change for the life of the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [off]);

  function messageOf(e: unknown): string {
    const code = e instanceof DleError ? e.code : 'dle_network';
    if (code === 'dle_rate_limited') return t.errorRate;
    if (code === 'dle_unknown_entity') return t.errorUnknown;
    if (code === 'dle_bad_date') return t.errorNewDay;
    if (code === 'dle_too_many_guesses') return t.errorTooMany;
    return t.errorNetwork;
  }

  const send = async (e: DlePoolEntity): Promise<void> => {
    if (busy || over || !date || guessed.has(e.id)) return;
    // OTK3: once the anime is found, a character of another anime is never sent (the server would count it as a wrong row of step 1): the words say so and the focus stays in the input.
    if (wrongAnime(e, sv)) {
      setError(sc.wrongAnime(seriesShown));
      setOpen(false);
      inputRef.current?.focus();
      return;
    }
    setBusy(true);
    setError('');
    try {
      const first = guesses.length === 0;
      const next = await client.guess(game, date, e.id);
      if (first) analytics.gameStart({ site: 'hub', game: 'dle', mode: 'daily', kind: game });
      setFresh(e.id);
      const finds = sv.two && !sv.found && stepView(next).found;
      setFoundNow(finds);
      if (foldOpensOnFind(finds, stillMotion())) setStep1Open(true);
      applyPlay(next, true);
      setQuery('');
      setOpen(false);
      setActive(0);
      // The phone keyboard stays open; when the anime is found the scroll rule above decides the position, not the focus.
      inputRef.current?.focus(finds ? { preventScroll: true } : undefined);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  const giveUp = async (): Promise<void> => {
    if (busy || over || !date) return;
    setBusy(true);
    setError('');
    try {
      const first = guesses.length === 0;
      const next = await client.giveUp(game, date);
      if (first) analytics.gameStart({ site: 'hub', game: 'dle', mode: 'daily', kind: game });
      applyPlay(next, true);
      setOpen(false);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  const onKey = (e: React.KeyboardEvent<HTMLInputElement>): void => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const pick = sugg[active] ?? sugg[0];
      if (pick) void send(pick);
    } else if (e.key === 'Escape') {
      setOpen(false);
    } else if (e.key === 'ArrowDown' && sugg.length) {
      e.preventDefault();
      setActive((a) => (a + 1) % sugg.length);
    } else if (e.key === 'ArrowUp' && sugg.length) {
      e.preventDefault();
      setActive((a) => (a - 1 + sugg.length) % sugg.length);
    }
  };

  // ---- the words that depend on the play
  const nameOf = (id: string): string => byId.get(id)?.name ?? '';
  const last = guesses[guesses.length - 1];
  const columnLabel = (key: string): string => { const col = sv.columns.find((x) => x.key === key); return col ? columnWords(col, sv.series, locale, (id) => gameCopy(id, locale).columns).label : key; };
  const foundSays = foundAnnouncement(sc, sv, guesses.length, seriesShown, foundNow);
  const announce = !spoken ? '' : won && play?.target
    ? t.announceWon(play.target.name, guesses.length)
    : last ? `${t.announceGuess(guesses.length, nameOf(last.id))} ${(last.step2 && sv.found ? last.step2 : last.result).map((c) => `${last.step2 && sv.found ? columnLabel(c.key) : w.columns[c.key]?.label ?? c.key}: ${c.status === 'correct' ? t.right : c.status === 'near' ? t.near : c.status === 'wrong' ? t.wrong : t.unknownCell}`).join(', ')}.${foundSays ? ` ${foundSays}` : ''}` : '';
  const hintServed = (h: DleHintDef): { readonly key: string; readonly value: string } | null => servedHint(h, play?.hints ?? [], locale);
  const words = { right: t.right, near: t.near, wrong: t.wrong, unknown: t.unknownCell, up: t.answerUp, down: t.answerDown };
  const shareUrl = (): string => {
    const base = `${window.location.origin}${withBasePath(localePath(g.path, locale))}`;
    return counts.length ? `${base}?r=${shareParam(counts)}` : base;
  };
  const shareBody = (): string => shareTextSteps(g, no ?? 0, guesses, won, shareUrl(), locale, sv);
  const previewUrl = `bunnyverse.org${localePath(g.path, locale)}`;
  const preview = play && over ? shareTextSteps(g, no ?? 0, guesses, won, previewUrl, locale, sv) : '';

  const copy = async (): Promise<void> => {
    analytics.shareClick('dle_result', 'dle');
    try {
      await navigator.clipboard.writeText(shareBody());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch { /* no clipboard: the text is on the screen */ }
  };

  const words2 = liveCopy(locale);
  const target: DlePublicEntity | null = over ? play?.target ?? null : null;
  // What stands next to the name: the series of a game of one series, else the group (the first value of the sub column).
  const targetGroup = target ? (g.series ? g.series.name : firstValue(target.attrs[w.subKey]?.v)) : '';
  const targetTone = target ? firstValue(target.attrs[w.subKey]?.v) || targetGroup : '';
  const targetParent = target ? parentName(g, w.subKey, target.attrs) : '';
  // The words shown for it ("L'Attaque des Titans" in French); the quiz is still looked up by the name as stored.
  const targetShown = g.series ? targetParent : valueLabel(w.subKey, targetParent, locale);
  const quizHref = targetParent ? quizLinks[targetParent] : undefined;
  const blindHref = targetParent ? blindLinks?.[targetParent] : undefined;
  const picture = target ? pictures[target.id] : undefined;

  // Two steps: the box of a finished play keeps the stepper and no input; the legend and the grids are shared by both layouts.
  const showInput = !(sv.two && over);
  const legend = (
    <div aria-label={t.legend} className="hub-dle-legend">
      <span><i aria-hidden="true" className="hub-dle-sw hub-dle-sw-correct" />{t.right}</span>
      <span><i aria-hidden="true" className="hub-dle-sw hub-dle-sw-near" />{t.near}</span>
      <span><i aria-hidden="true" className="hub-dle-sw hub-dle-sw-wrong" />{t.wrong}</span>
      <span><Ic d={D.up} size={14} width={2.6} />{w.arrowHelp ?? t.arrowHelp}</span>
    </div>
  );
  const grid1 = guesses.length || (pool && pool.attributes.length > 0 && !over && !off) ? (
    <DleGrid
      locale={locale} game={game} pool={pool} guesses={board1(guesses, sv)} byId={byId} wonId={play?.status === 'won' ? play.target?.id ?? null : null} fresh={fresh}
      words={words} look={lookOf} placeholder
    />
  ) : (
    <div className="hub-dle-empty">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={withBasePath('/mascot/mascot-think.png')} alt="" width={48} height={48} />
      <span>{w.empty}</span>
    </div>
  );
  const grid2 = (
    <DleStepGrid
      locale={locale} game={game} view={sv} guesses={board2(guesses)} byId={byId} wonId={play?.status === 'won' ? play.target?.id ?? null : null} fresh={fresh}
      words={words} look={lookOf}
    />
  );

  return (
    <>
      <section aria-labelledby="dle-h1" className="hub-dle-title">
        <ol aria-label={t.breadcrumb} className="hub-dle-crumbs">
          <li><a href={withBasePath(burrowHref(locale))}>{t.navBurrow}</a></li>
          <li aria-hidden="true">/</li>
          {g.series ? (
            <>
              <li><a href={withBasePath(localePath(dleGame('otakudle').path, locale))}>{g.brand}</a></li>
              <li aria-hidden="true">/</li>
              <li aria-current="page">{g.guess[locale]}</li>
            </>
          ) : <li aria-current="page">{g.brand} · {g.guess[locale]}</li>}
        </ol>

        {/* ADS-HUB AH1 (kq-seo-lead): a world with one game has no steps to switch between, so no nav at all. */}
        {liveModes(world).length > 1 ? (
        <nav aria-label={w.stepsLabel} className="hub-dle-z2 hub-dle-switch">
          <ol className="hub-dle-steps">
            {/* ADS-HUB AH1: only the steps that have a game (no "soon" step on an indexable page). */}
            {liveModes(world).map((m) => {
              const live = liveGame(m);
              const isHere = m.game === game;
              const state = isHere ? (over && won ? 'done' : 'current') : live ? 'next' : 'soon';
              const line = isHere ? (over ? (won ? w.stepDone : t.gaveUp) : t.stepNow) : live ? '' : t.soon;
              // The owner's icon of this game once saved in the admin (its picture, drawn plain: no circle or ring); else the page's own drawing.
              const mine = savedIcon(icons, m.iconSlot);
              const inner = (
                <>
                  {mine ? (
                    <span className={`hub-dle-stepmark hub-dle-stepmark-${state}`}>
                      <IconMark cfg={mine.cfg} png={mine.png} state={state === 'soon' ? 'next' : state} size={56} glyph={52} slot={m.iconSlot} plain />
                    </span>
                  ) : (
                    <span className={`hub-dle-stepic hub-dle-stepic-${state}`}>
                      <Ic d={libraryIcon(m.icon)} size={44} width={1.7} />
                    </span>
                  )}
                  <span className={`hub-dle-steplabel hub-dle-steplabel-${state}`}>{m.step[locale]}</span>
                  <span className={`hub-dle-stepstate hub-dle-stepstate-${state}`}>
                    {state === 'done' ? <Ic d={D.check} size={11} width={3.4} /> : null}{line || ' '}
                  </span>
                </>
              );
              return (
                <li key={m.id}>
                  {live
                    ? <a href={withBasePath(localePath(live.path, locale))} aria-current={isHere ? 'step' : undefined} className="hub-dle-step">{inner}</a>
                    : <span aria-disabled="true" className="hub-dle-step">{inner}</span>}
                </li>
              );
            })}
          </ol>
        </nav>
        ) : null}

        <DleMetaLine locale={locale} gameNo={no !== null ? t.gameNo(w.noLabel ?? `${g.brand} ${world.modes.find((m) => m.game === game)!.step[locale]}`, no) : null} players={players} clockText={clock(left)} />
        <h1 id="dle-h1">{w.h1}</h1>
      </section>

      <section aria-label={sv.found ? sc.proposeLabel(seriesShown) : w.proposeLabel} className="hub-dle-box">
        {off ? <p role="status" className="hub-dle-off">{t.unavailable}</p> : (
          <>
            {stage ? <DleStepper locale={locale} stage={stage} animate={foundNow} listRef={stepperRef} /> : null}
            {stage ? <DleStepNote locale={locale} stage={stage} view={sv} seriesShown={seriesShown} animate={foundNow} /> : null}
            {showInput ? (
            <div className="hub-dle-inputwrap" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
              <label htmlFor="dle-guess" className="hub-dle-sr">{t.guessLabel}</label>
              <span id="dle-enter-help" className="hub-dle-sr">{t.enterHelp}</span>
              <div className="hub-dle-inputrow">
                <input
                  ref={inputRef} id="dle-guess" type="text" autoComplete="off" spellCheck={false} value={query} disabled={over} placeholder={sv.found ? sc.placeholder(seriesShown) : sv.two ? sc.placeholder1 : w.placeholder}
                  className={sv.two ? `hub-dle-in2${sv.found ? ' hub-dle-in-s2' : ''}` : undefined}
                  role="combobox" aria-autocomplete="list" aria-controls="dle-sugg" aria-expanded={sugg.length > 0} aria-describedby="dle-enter-help"
                  aria-activedescendant={sugg[active] ? `dle-opt-${sugg[active]!.id}` : undefined}
                  onChange={(e) => { setQuery(e.target.value); setOpen(true); setActive(0); setFresh(null); }}
                  onFocus={() => setOpen(true)} onKeyDown={onKey}
 />
                {sv.two ? <span aria-hidden="true" className={`hub-dle-badge2${sv.found ? ' hub-dle-badge2-s2' : ''}`} data-testid="dle-badge">{sv.found ? sc.badge2 : sc.badge1}</span> : null}
                <button type="button" className="hub-dle-go" disabled={over || busy} onClick={() => { const p = sugg[active] ?? sugg[0]; if (p) void send(p); }}>{t.validate}</button>
              </div>
              {sugg.length > 0 && !over ? (
                <ul id="dle-sugg" role="listbox" aria-label={t.suggestions} className="hub-dle-sugg hub-dle-drop">
                  {sugg.map((e, i) => {
                    const sub = firstValue(e.attrs[w.subKey]?.v);
                    const second = g.series ? cellText(g, e, w.suggestSecond, locale).split(', ')[0]! : firstValue(e.attrs[w.suggestSecond]?.v);
                    const native = w.nativeLang ? e.search.find((x) => /[^\u0000-ɏ]/.test(x)) : undefined;
                    return (
                      <li key={e.id} id={`dle-opt-${e.id}`} role="option" aria-selected={i === active}>
                        <button type="button" tabIndex={-1} className={i === active ? 'hub-dle-opt-active' : ''} onClick={() => void send(e)}>
                          <Avatar entity={e} tone={sub} size={40} radius={10} font={13} look={lookOf(e)} />
                          <span className="hub-dle-sugg-text">
                            <span className="hub-dle-sugg-name">{e.name}{native ? <span lang={w.nativeLang ?? undefined}> {native}</span> : null}</span>
                            <span className="hub-dle-sugg-sub">{[g.series ? subText(g, e, w.subKey, locale) : sub, second].filter(Boolean).join(' · ')}</span>
                          </span>
                          {i === 0 ? <span aria-hidden="true" className="hub-dle-sugg-enter">{t.enterKey}</span> : null}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : null}
            </div>
            ) : null}
            {sv.found && !over && sv.total !== null ? <p className="hub-dle-count2 hub-dle-num" data-testid="dle-count2">{sc.count2(sv.total)}</p> : null}
            {showInput ? (
            <div className="hub-dle-hintline">
              {g.hints.length ? (
                <ul aria-label={t.hintsTitle} className="hub-dle-hintlist">
                  {g.hints.map((h) => {
                    // The server opens a hint by the errors counted, also on a finished play: a hint it did not open stays closed, its value is not on this page.
                    const unlocked = errors >= h.after;
                    const served = hintServed(h);
                    const name = hintLabel(w, h, served?.key ?? null);
                    return (
                      <li key={h.key} className={unlocked ? 'hub-dle-hint-open' : undefined}>
                        {unlocked
                          ? <>{name} : <strong className="hub-dle-hint-value hub-dle-toast">{served?.value ?? t.hintNone}</strong></>
                          : <>{name} <span>{over ? t.hintClosed : t.hintIn(h.after - errors)}</span></>}
                      </li>
                    );
                  })}
                </ul>
              ) : null}
              {!over && guesses.length > 0 ? <button type="button" className="hub-dle-giveup" disabled={busy} onClick={() => void giveUp()}>{t.giveUp}</button> : null}
            </div>
            ) : null}
            {yesterday && showInput ? <p className="hub-dle-yline">{words2.yesterdayShort}<strong className="hub-dle-ylast">{yesterday}</strong></p> : null}
            {error ? <p role="alert" className="hub-dle-error">{error}</p> : null}
            {!over && lastCount >= 4 ? (
              <div role="status" className="hub-dle-close hub-dle-toast">
                <span aria-hidden="true" className="hub-dle-close-ic"><Spark /></span>{lastCount >= 6 ? t.close6(lastCount, lastSize) : t.close4(lastCount, lastSize)}
              </div>
            ) : null}
          </>
        )}
      </section>

      <p aria-live="polite" className="hub-dle-sr">{announce}</p>

      {over && target ? (
        <section aria-labelledby="dle-win" className="hub-dle-result hub-dle-reveal">
          {won && justOver ? <Confetti tone={world.tone} /> : null}
          <figure className="hub-dle-photo">
            {picture ? (
              // A plain img: the file made at upload (no Vercel image optimisation); only a verified licence reaches this page.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={picture.url} alt={target.name} style={{ objectPosition: picture.position }} />
            ) : (
              <DleCard name={target.name} sub={targetShown} tone={targetTone} look={lookOf(target, 'full')} />
            )}
            <span aria-hidden="true" className="hub-dle-shine" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {won ? <img src={withBasePath('/mascot/mascot-celebrate.png')} alt="" width={76} height={76} className="hub-dle-bounce hub-dle-photo-mascot" /> : null}
            {/* No credit here (CR-021): /credits lists the pictures that need one. */}
            {picture ? null : <figcaption>{w.noPhoto ?? t.noPhoto}</figcaption>}
          </figure>
          <div className="hub-dle-resultbody">
            <div className="hub-dle-resulthead">
              <p className="hub-dle-eyebrow">{won ? w.found ?? t.found : sv.two ? (sv.found ? sc.gaveUpStart2(sv.anime) : sc.gaveUpStart1) : t.answerWas}</p>
              <h2 id="dle-win">{target.name}{targetGroup ? <span> {g.series ? targetGroup : valueLabel(w.subKey, targetGroup, locale)}</span> : null}</h2>
              <p>{won ? (sv.found ? `${sc.wonLine(guesses.length, sv.anime, sv.character)}${stats ? ` ${t.fansLine(formatCount(stats.wins, locale))}.` : ''}` : t.wonLine(guesses.length, stats ? formatCount(stats.wins, locale) : null)) : sv.two ? '' : t.gaveUpLine(guesses.length, label)}</p>
              <DleRankLine locale={locale} won={won} name={target.name} rank={play?.solve_rank} players={players} />
              {BonusPackLine && won && world.id === 'kpopdle' ? <BonusPackLine /> : null}
            </div>
            {streak > 0 ? (
              <div className="hub-dle-floatup hub-dle-chips">
                <span className="hub-dle-chip"><Flame size={16} className="hub-dle-flame" />{t.streakChip(label, streak)}</span>
              </div>
            ) : null}
            <div className="hub-dle-sparkwrap">
              <span className="hub-dle-smalltitle">{t.bars}</span>
              <div aria-hidden="true" className="hub-dle-spark">
                {counts.map((k, i) => <span key={i} className={`hub-dle-grow${lastSize && k === lastSize ? ' hub-dle-spark-full' : ''}`} style={{ height: Math.max(6, Math.round((k / Math.max(1, lastSize)) * 56)), animationDelay: `${300 + i * 90}ms` }} />)}
              </div>
            </div>
            <div className="hub-dle-sharebox">
              <span className="hub-dle-smalltitle">{t.shareTitle}</span>
              <pre className="hub-dle-num">{preview}</pre>
              <div className="hub-dle-sharebtns">
                <button type="button" className="hub-dle-btn hub-dle-btn-accent" onClick={() => void copy()}><Ic d={copied ? D.check : D.copy} />{copied ? t.copied : t.copy}</button>
                {canShare ? <button type="button" className="hub-dle-btn hub-dle-btn-line" onClick={() => { analytics.shareClick('dle_result', 'dle'); void navigator.share({ text: shareBody() }).catch(() => {}); }}><Ic d={D.share} />{t.share}</button> : null}
              </div>
            </div>
            <DleAfter locale={locale} game={game} quizHref={quizHref} blindHref={blindHref} parentLabel={targetShown} kpopName={kpopName} allDone={allDone} clockText={clock(left)} />
            <DleLoungeLine locale={locale} href={communityHref} />
            {cardsHref ? <p style={{ marginTop: 12 }} data-testid="dle-cards-link"><a className="ux-lnk" href={cardsHref}>{locale === 'fr' ? 'Ouvre des paquets de cartes gratuits sur KpopCards' : 'Open free card packs on KpopCards'}</a></p> : null}
          </div>
        </section>
      ) : null}

      {sv.two && stage ? (
        <DleStepBoards
          locale={locale} view={sv} seriesShown={seriesShown} open={step1Open} onToggle={() => setStep1Open((o) => !o)} legend={legend}
          count1={board1(guesses, sv).length} count2={board2(guesses).length} grid1={grid1} grid2={sv.found ? grid2 : null}
        />
      ) : (
        <section aria-labelledby="dle-grid" className="hub-dle-gridsec">
          <div className="hub-dle-gridhead">
            <h2 id="dle-grid">{t.tries}{guesses.length ? <span className="hub-dle-num"> ({guesses.length})</span> : null}</h2>
            {legend}
          </div>
          {grid1}
        </section>
      )}
      {/* The owner's check of the series pictures that remain (2026-11-14): the general Otakudle page only, asked for after the page, nothing for anyone else. */}
      <DleSeriesReview enabled={ownerPreview && g.universe === 'anime' && !g.series} />
    </>
  );
}
