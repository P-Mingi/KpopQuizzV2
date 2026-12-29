// Daily games step 4: what stays on this device (board Reglages.dc.html: "Gardées sur cet appareil"): the browser token of the plays, the finished
// plays that make the stats and the streaks, and the settings. Pure over a storage it is given, so the tests run it on a Map. Every read and
// write survives a storage that throws (a private window) or holds garbage: the page keeps working with nothing remembered.
import { addDays } from './day';
import { builtGames } from './games';

import type { DleGameId } from './games';
import type { DleLocale } from './types';

export interface KeyStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const K_TOKEN = 'dle:v1:token';
const K_HISTORY = 'dle:v1:history';
const K_SETTINGS = 'dle:v1:settings';
/**
 * STREAK-SYNC: the finished plays of the signed-in account (dle_my_days of L58), kept apart from the device's own plays, and the account this device was claimed
 * for. Never the account id itself: a sha256 of it (accountKey of account-sync.ts), and both keys leave the device when the account signs out.
 */
const K_ACCOUNT = 'dle:v1:account';
const K_CLAIMED = 'dle:v1:claimed';
/** The key of the "How far are you?" choice, which Otakudle no longer has (CR-026): never written again, still erased with the rest. */
const K_RETIRED_PROGRESS = 'dle:v1:progress';

function readJson(store: KeyStore, key: string): unknown {
  try {
    const raw = store.getItem(key);
    return raw ? (JSON.parse(raw) as unknown) : null;
  } catch {
    return null;
  }
}
function write(store: KeyStore, key: string, value: string): void {
  try { store.setItem(key, value); } catch { /* a full or blocked storage: this visit keeps its state in memory */ }
}

// ---- the token ------------------------------------------------------------------------------------------------------------------

/** A new token of the shape dle_check accepts (^[A-Za-z0-9_-]{16,64}$), from the browser's random source. */
export function newToken(random: (bytes: Uint8Array) => Uint8Array = (b) => globalThis.crypto.getRandomValues(b)): string {
  const bytes = random(new Uint8Array(24));
  const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-';
  return Array.from(bytes, (b) => abc[b % 64]!).join('');
}

const TOKEN_SHAPE = /^[A-Za-z0-9_-]{16,64}$/;

/** True when this browser already has a token, so when a play of its own can exist. A device that never guessed has none. */
export function hasToken(store: KeyStore): boolean {
  try { return TOKEN_SHAPE.test(store.getItem(K_TOKEN) ?? ''); } catch { return false; }
}

export function getToken(store: KeyStore): string {
  let t: string | null = null;
  try { t = store.getItem(K_TOKEN); } catch { t = null; }
  if (t && TOKEN_SHAPE.test(t)) return t;
  return resetToken(store);
}

/** dle_token_taken: this browser's token belongs to another account's play. A new one, never that play. */
export function resetToken(store: KeyStore): string {
  const t = newToken();
  write(store, K_TOKEN, t);
  return t;
}

// ---- the finished plays ---------------------------------------------------------------------------------------------------------

export interface LocalPlay { readonly won: boolean; readonly guesses: number }
export type LocalHistory = Readonly<Record<string, Readonly<Record<string, LocalPlay>>>>;

const DATE = /^\d{4}-\d{2}-\d{2}$/;

function cleanHistory(raw: unknown): LocalHistory {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, Record<string, LocalPlay>> = {};
  for (const [game, days] of Object.entries(raw as Record<string, unknown>)) {
    if (!days || typeof days !== 'object' || Array.isArray(days)) continue;
    const clean: Record<string, LocalPlay> = {};
    for (const [date, play] of Object.entries(days as Record<string, unknown>)) {
      const p = play as { won?: unknown; guesses?: unknown } | null;
      if (DATE.test(date) && p && typeof p.won === 'boolean' && typeof p.guesses === 'number' && p.guesses > 0 && p.guesses <= 300) clean[date] = { won: p.won, guesses: p.guesses };
    }
    out[game] = clean;
  }
  return out;
}

/** The plays finished on this device only. */
export const readDeviceHistory = (store: KeyStore): LocalHistory => cleanHistory(readJson(store, K_HISTORY));

/** The plays of the signed-in account last read from the server (empty when signed out or before the first read). */
export function readAccountHistory(store: KeyStore): LocalHistory {
  const raw = readJson(store, K_ACCOUNT) as { v?: unknown; history?: unknown } | null;
  return raw && raw.v === 1 ? cleanHistory(raw.history) : {};
}

/** The key of the account the cached plays belong to (null with none). */
export function accountDaysOwner(store: KeyStore): string | null {
  const raw = readJson(store, K_ACCOUNT) as { v?: unknown; owner?: unknown } | null;
  return raw && raw.v === 1 && typeof raw.owner === 'string' ? raw.owner : null;
}

/** The union of two histories: every day of both; on a day both have, the first one's play stays. */
function union(first: LocalHistory, second: LocalHistory): LocalHistory {
  const out: Record<string, Record<string, LocalPlay>> = {};
  for (const g of new Set([...Object.keys(second), ...Object.keys(first)])) out[g] = { ...(second[g] ?? {}), ...(first[g] ?? {}) };
  return out;
}

/**
 * What the pages show (stats, streaks, the games left today): the device's plays and, signed in, the account's (owner decision 2026-12-23: the union
 * of the days on screen). The device's play stays on a day both have. Anything public reads the server days only, never this.
 */
export const readHistory = (store: KeyStore): LocalHistory => union(readDeviceHistory(store), readAccountHistory(store));

/** Records a play that is over, on the device; called again with the same day it changes nothing (the server's state is the truth). */
export function recordPlay(store: KeyStore, game: string, date: string, play: LocalPlay): LocalHistory {
  const h = readDeviceHistory(store);
  const next: LocalHistory = { ...h, [game]: { ...(h[game] ?? {}), [date]: play } };
  write(store, K_HISTORY, JSON.stringify(next));
  return union(next, readAccountHistory(store));
}

/** One finished play of the account, as dle_my_days gives it. */
export interface AccountDay { readonly game: string; readonly date: string; readonly won: boolean; readonly guesses: number }

/** Keeps the account's plays (replacing the last read) with the key of their account; anything that is not a play is dropped. */
export function writeAccountDays(store: KeyStore, days: readonly AccountDay[], owner: string): LocalHistory {
  const raw: Record<string, Record<string, LocalPlay>> = {};
  for (const d of days) {
    if (!d || typeof d.game !== 'string' || typeof d.date !== 'string') continue;
    (raw[d.game] ??= {})[d.date] = { won: d.won, guesses: d.guesses };
  }
  const history = cleanHistory(raw);
  write(store, K_ACCOUNT, JSON.stringify({ v: 1, owner, history }));
  return history;
}

/** Another account, or no fresh read: the cached account plays leave the screen of this device. */
export function clearAccountDays(store: KeyStore): void {
  try { store.removeItem(K_ACCOUNT); } catch { /* nothing to remove */ }
}

/** Signed out: nothing of the account stays on this device (its plays and the key of the claim). */
export function forgetAccount(store: KeyStore): void {
  for (const k of [K_ACCOUNT, K_CLAIMED]) {
    try { store.removeItem(k); } catch { /* nothing to remove */ }
  }
}

/** The key of the account the guest plays of this device were last given to (dle_claim_device), so the claim runs once per device and sign-in. */
export function claimedFor(store: KeyStore): string | null {
  try { return store.getItem(K_CLAIMED); } catch { return null; }
}
export function markClaimed(store: KeyStore, key: string): void {
  write(store, K_CLAIMED, key);
}

export interface GameStats {
  readonly plays: number;
  readonly wins: number;
  /** null with no win. */
  readonly average: number | null;
  readonly firstTry: number;
  readonly streak: number;
  readonly bestStreak: number;
  /** wins per number of guesses, index 0 = one guess; the last bucket holds the rest. */
  readonly histogram: readonly number[];
}

const HIST_BUCKETS = 8;

/** The longest run of consecutive days in a sorted list, and the run ending today or yesterday. */
function runs(dates: readonly string[], today: string): { current: number; best: number } {
  const sorted = [...new Set(dates)].sort();
  let best = 0;
  let run = 0;
  let prev: string | null = null;
  for (const d of sorted) {
    run = prev !== null && addDays(prev, 1) === d ? run + 1 : 1;
    if (run > best) best = run;
    prev = d;
  }
  const current = prev !== null && (prev === today || addDays(prev, 1) === today) ? run : 0;
  return { current, best };
}

export function gameStats(history: LocalHistory, game: string, today: string): GameStats {
  const days = history[game] ?? {};
  const plays = Object.values(days);
  const wins = plays.filter((p) => p.won);
  const histogram = Array.from({ length: HIST_BUCKETS }, () => 0);
  for (const w of wins) histogram[Math.min(w.guesses, HIST_BUCKETS) - 1]! += 1;
  const { current, best } = runs(Object.keys(days), today);
  return {
    plays: plays.length,
    wins: wins.length,
    average: wins.length ? wins.reduce((n, w) => n + w.guesses, 0) / wins.length : null,
    firstTry: wins.filter((w) => w.guesses === 1).length,
    streak: current,
    bestStreak: best,
    histogram,
  };
}

/** One streak per universe (v2 section 0): any finished game of the universe keeps it, a give-up too (board: "ta série tient quand même"). */
export function universeStreak(history: LocalHistory, games: readonly DleGameId[], today: string): number {
  const dates = games.flatMap((g) => Object.keys(history[g] ?? {}));
  return runs(dates, today).current;
}

/** The built games still to finish today, for the badge of the Burrow tab. */
export function gamesLeftToday(history: LocalHistory, today: string): number {
  return builtGames().filter((g) => !history[g.id]?.[today]).length;
}

// ---- the settings ---------------------------------------------------------------------------------------------------------------

export type LangChoice = 'auto' | DleLocale;
export interface DleSettings { readonly lang: LangChoice; readonly colorblind: boolean; readonly reducedMotion: boolean }
export const DEFAULT_SETTINGS: DleSettings = { lang: 'auto', colorblind: false, reducedMotion: false };

export function readSettings(store: KeyStore): DleSettings {
  const r = readJson(store, K_SETTINGS) as Partial<DleSettings> | null;
  if (!r || typeof r !== 'object') return DEFAULT_SETTINGS;
  return {
    lang: r.lang === 'fr' || r.lang === 'en' ? r.lang : 'auto',
    colorblind: r.colorblind === true,
    reducedMotion: r.reducedMotion === true,
  };
}
export function writeSettings(store: KeyStore, s: DleSettings): void {
  write(store, K_SETTINGS, JSON.stringify(s));
}

/**
 * The language the visitor wants (v2 section 4): a choice is kept; with none, a browser in French reads French, any other language reads English. It runs in
 * the browser only, never from the IP address. Since SEO-LAUNCH-1 only an explicit choice redirects (savedLanguageTarget); with none, this feeds a visible link (languageHint).
 * Returns the locale wanted if it is not the current one, or null.
 */
export function languageTarget(choice: LangChoice, browserLanguage: string | undefined, current: DleLocale): DleLocale | null {
  const wanted: DleLocale = choice !== 'auto' ? choice : /^fr\b/i.test(browserLanguage ?? '') ? 'fr' : 'en';
  return wanted === current ? null : wanted;
}

/**
 * SEO-LAUNCH-1, rule 10.5 (no language redirect without a choice): a page moves the visitor to the other language only when the visitor saved an explicit choice (settings or the FR/EN
 * switch). With no choice ('auto') nothing moves: the page stays what the URL says, for the visitor and for a crawler alike. Returns the locale to go to, or null to stay.
 */
export function savedLanguageTarget(choice: LangChoice, current: DleLocale): DleLocale | null {
  return choice !== 'auto' && choice !== current ? choice : null;
}

/** With no saved choice, the language the visitor's browser prefers when it is not the page's: the page offers a visible link to it, it never redirects. Null: no hint. */
export function languageHint(choice: LangChoice, browserLanguage: string | undefined, current: DleLocale): DleLocale | null {
  return choice === 'auto' ? languageTarget('auto', browserLanguage, current) : null;
}

// ---- transfer and erase ---------------------------------------------------------------------------------------------------------

/** The stats of this device as text, to paste on another device (board: "Transférer mes données"). */
export function exportData(store: KeyStore): string {
  return JSON.stringify({ v: 1, history: readDeviceHistory(store), settings: readSettings(store) });
}

/** Adds pasted stats to this device's; returns false for text that is not an export. A day this device already has stays. */
export function importData(store: KeyStore, text: string): boolean {
  let raw: { v?: unknown; history?: unknown; settings?: unknown };
  try { raw = JSON.parse(text) as typeof raw; } catch { return false; }
  if (!raw || raw.v !== 1) return false;
  const incoming = cleanHistory(raw.history);
  const mine = readDeviceHistory(store);
  const merged: Record<string, Record<string, LocalPlay>> = {};
  for (const g of new Set([...Object.keys(incoming), ...Object.keys(mine)])) merged[g] = { ...(incoming[g] ?? {}), ...(mine[g] ?? {}) };
  write(store, K_HISTORY, JSON.stringify(merged));
  return true;
}

export function eraseData(store: KeyStore): void {
  for (const k of [K_HISTORY, K_SETTINGS, K_TOKEN, K_RETIRED_PROGRESS, K_ACCOUNT, K_CLAIMED]) {
    try { store.removeItem(k); } catch { /* nothing to erase */ }
  }
}
