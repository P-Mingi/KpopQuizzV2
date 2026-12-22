// DLE4 (owner, 2026-11-27): the figures behind the tab "Jeux du jour" of /admin on bunnyverse.org/anime. The page reads ONE database function,
// dle_admin_stats (docs/pending-migrations/multisite/launch/L57-l1-dle-admin-stats.sql, applied by the owner), with the service role after requireAdmin.
// This module is the pure part: the filters of the URL, the arguments of the call (the UTC day is injected, never read here), the three states of the answer
// (ready, L57 not applied, unreadable) and the view model the tab draws. No figure is made up here: a missing function is said plainly, never filled in.
import { isMissingFunction } from '@/lib/cards/admin-stats';

export const DLE_PERIODS = [
  { value: 'today', label: "Aujourd'hui" }, { value: '7d', label: '7 jours' }, { value: '30d', label: '30 jours' }, { value: 'all', label: 'Tout' },
] as const;
export type DlePeriod = (typeof DLE_PERIODS)[number]['value'];

/** The games the owner knows by name; a game the database returns that is not here is drawn under its id. */
export const DLE_GAME_LABELS: Readonly<Record<string, string>> = {
  'kpopdle-idol': 'Kpopdle',
  otakudle: 'Otakudle',
  'otakudle-one-piece': 'Otakudle One Piece',
  'otakudle-dragon-ball': 'Otakudle Dragon Ball',
};
export const DLE_GAME_IDS = Object.keys(DLE_GAME_LABELS);
export const dleGameLabel = (id: string): string => DLE_GAME_LABELS[id] ?? id;

export interface DleQuery { period: DlePeriod; game: string | null }
export const DEFAULT_DLE_QUERY: DleQuery = { period: '7d', game: null };

type Params = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined): string => (typeof v === 'string' ? v : '');

/** The filters named by the URL (?p= and ?g=). An unknown or repeated value falls back to the default: nothing from the URL reaches the database unchecked. */
export function parseDleQuery(params: Params | undefined): DleQuery {
  const p = params ?? {};
  const period = DLE_PERIODS.find((x) => x.value === first(p.p))?.value ?? DEFAULT_DLE_QUERY.period;
  const game = DLE_GAME_IDS.find((g) => g === first(p.g)) ?? null;
  return { period, game };
}

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
function addDays(day: string, delta: number): string {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10);
}

/** The arguments of dle_admin_stats for a query. `today` is the UTC day (the dle day), injected: this function never reads the clock. */
export function dleStatsArgs(query: DleQuery, today: string): { p_from: string | null; p_to: string | null; p_game: string | null } {
  if (!DAY_RE.test(today)) throw new Error('dleStatsArgs: today must be YYYY-MM-DD');
  const span = query.period === 'today' ? 0 : query.period === '7d' ? 6 : query.period === '30d' ? 29 : null;
  return { p_from: span === null ? null : addDays(today, -span), p_to: span === null ? null : today, p_game: query.game };
}

/** The link of this tab for a query: only what differs from the default is in the URL. */
export function dleHref(query: DleQuery, change: Partial<DleQuery> = {}): string {
  const n: DleQuery = { ...query, ...change };
  const u = new URLSearchParams({ tab: 'dle-stats' });
  if (n.period !== DEFAULT_DLE_QUERY.period) u.set('p', n.period);
  if (n.game) u.set('g', n.game);
  return `/admin?${u.toString()}`;
}

export interface DleHint { key: string; after: number; unlocked: number; wins: number; share: number | null }
export interface DleSteps { players: number; anime_found: number; anime_found_rate: number | null; avg_step1: number | null; avg_step2: number | null; give_ups_step1: number; give_ups_step2: number }
export interface DleGame {
  game: string; players: number; wins: number; give_ups: number; unfinished: number; win_rate: number | null; avg_guesses: number | null; median_guesses: number | null; first_try: number;
  dist: number[]; signed_in: number; guests: number; median_solve_seconds: number | null; hints: DleHint[]; steps?: DleSteps;
}
export interface DleDay {
  date: string; game: string; players: number; wins: number; give_ups: number; unfinished: number; win_rate: number | null; avg_guesses: number | null; median_guesses: number | null; first_try: number;
  signed_in: number; guests: number; median_solve_seconds: number | null; dist: number[]; hints: DleHint[]; steps?: DleSteps;
}
export interface DleTotals { players: number; wins: number; give_ups: number; unfinished: number; win_rate: number | null; signed_in: number; guests: number }
export interface DleAnswer { from: string | null; to: string | null; game: string | null; games: DleGame[]; days: DleDay[]; totals: DleTotals }

export type DleResult =
  | { state: 'ready'; data: DleAnswer }
  | { state: 'missing' }
  | { state: 'error' };

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object';
/** The answer has the shape the tab draws; anything else is "unreadable", never half drawn. */
export function isDleAnswer(v: unknown): v is DleAnswer {
  if (!isObj(v)) return false;
  const t = v.totals;
  if (!isObj(t) || !['players', 'wins', 'give_ups', 'unfinished', 'signed_in', 'guests'].every((k) => isNum(t[k]))) return false;
  if (!Array.isArray(v.games) || !Array.isArray(v.days)) return false;
  const gameOk = (g: unknown): boolean => isObj(g) && typeof g.game === 'string' && ['players', 'wins', 'give_ups', 'unfinished', 'first_try', 'signed_in', 'guests'].every((k) => isNum(g[k]))
    && Array.isArray(g.dist) && g.dist.length === 10 && g.dist.every(isNum) && Array.isArray(g.hints);
  const dayOk = (d: unknown): boolean => isObj(d) && typeof d.date === 'string' && typeof d.game === 'string' && ['players', 'wins', 'give_ups', 'unfinished', 'first_try', 'signed_in', 'guests'].every((k) => isNum(d[k]))
    && Array.isArray(d.dist) && d.dist.length === 10 && d.dist.every(isNum) && Array.isArray(d.hints);
  return v.games.every(gameOk) && v.days.every(dayOk);
}

interface RpcClient { rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { code?: string; message?: string } | null }> }

/** Calls the function. It never throws: an unreachable database or a changed answer is `error`, a function that is not there is `missing`. */
export async function loadDleStats(db: () => RpcClient, query: DleQuery, today: string): Promise<DleResult> {
  try {
    const { data, error } = await db().rpc('dle_admin_stats', dleStatsArgs(query, today));
    if (error) return isMissingFunction(error) ? { state: 'missing' } : { state: 'error' };
    return isDleAnswer(data) ? { state: 'ready', data } : { state: 'error' };
  } catch {
    return { state: 'error' };
  }
}

// ---- Formatting (French) ----
const NBSP = ' ';
export const fmtInt = (n: number): string => n.toLocaleString('fr-FR');
export const fmtPct = (n: number | null): string => (n === null ? '-' : `${n.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}${NBSP}%`);
export const fmtNum = (n: number | null): string => (n === null ? '-' : n.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
/** 80 becomes "1 min 20 s"; 45 becomes "45 s"; none becomes "-". */
export function fmtDuration(seconds: number | null): string {
  if (seconds === null) return '-';
  const s = Math.round(seconds);
  if (s < 60) return `${s}${NBSP}s`;
  const m = Math.floor(s / 60);
  const r = s % 60;
  if (m < 60) return r === 0 ? `${m}${NBSP}min` : `${m}${NBSP}min${NBSP}${r}${NBSP}s`;
  const h = Math.floor(m / 60);
  return `${h}${NBSP}h${NBSP}${m % 60}${NBSP}min`;
}
/** "2026-03-10" becomes "10/03/2026". */
export function fmtDay(iso: string): string {
  return DAY_RE.test(iso) ? iso.split('-').reverse().join('/') : iso;
}

export const DIST_LABELS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10 ou plus'] as const;
export const HINT_LABELS: Readonly<Record<string, string>> = { fandom: 'Nom du fandom', initial: 'Initiale', voice_actor_ja: 'Doubleur japonais', devil_fruit_name: 'Nom du fruit du démon', signature_technique: 'Technique signature' };

export interface ViewStat { label: string; value: string; hint?: string }
export interface ViewBar { label: string; count: number; width: number }
export interface ViewGame {
  id: string; label: string; empty: boolean; stats: ViewStat[]; bars: ViewBar[];
  hints: { label: string; text: string }[]; steps: ViewStat[] | null;
}
export interface ViewDetail { empty: boolean; bars: ViewBar[]; hints: { label: string; text: string }[]; steps: ViewStat[] | null }
export interface ViewDay { date: string; game: string; cells: string[]; detail: ViewDetail }
export interface DleView { totals: ViewStat[]; games: ViewGame[]; days: ViewDay[]; scope: string }

const plural = (n: number, one: string, many: string): string => (n === 1 ? one : many);

function buildBars(dist: readonly number[]): ViewBar[] {
  const max = Math.max(0, ...dist);
  return dist.map((count, i) => ({ label: DIST_LABELS[i] ?? String(i + 1), count, width: max === 0 ? 0 : Math.round((100 * count) / max) }));
}
function buildHints(hints: readonly DleHint[]): { label: string; text: string }[] {
  return hints.map((h) => ({
    label: HINT_LABELS[h.key] ?? h.key,
    text: h.share === null ? `dès ${h.after} ${plural(h.after, 'erreur', 'erreurs')}, aucune victoire` : `dès ${h.after} ${plural(h.after, 'erreur', 'erreurs')} : ${fmtInt(h.unlocked)} sur ${fmtInt(h.wins)} ${plural(h.wins, 'victoire', 'victoires')} (${fmtPct(h.share)})`,
  }));
}
function buildSteps(s: DleSteps | undefined): ViewStat[] | null {
  if (!s) return null;
  return [
    { label: 'Anime trouvé', value: fmtInt(s.anime_found), hint: `Sur ${fmtInt(s.players)} ${plural(s.players, 'partie', 'parties')}` },
    { label: 'Taux anime trouvé', value: fmtPct(s.anime_found_rate) },
    { label: 'Étape 1, essais', value: fmtNum(s.avg_step1), hint: "Rang de l'essai qui trouve l'anime, moyenne" },
    { label: 'Étape 2, essais', value: fmtNum(s.avg_step2), hint: "Essais sur l'anime du jour, celui qui le trouve compris, moyenne" },
    { label: 'Abandons à l\'étape 1', value: fmtInt(s.give_ups_step1) },
    { label: 'Abandons à l\'étape 2', value: fmtInt(s.give_ups_step2) },
  ];
}

/** What the tab draws for an answer: every figure formatted, the bars as widths (the largest bar of a game is 100). */
export function buildDleView(data: DleAnswer): DleView {
  const t = data.totals;
  const totals: ViewStat[] = [
    { label: 'Joueurs', value: fmtInt(t.players), hint: 'Parties commencées (un premier essai joué)' },
    { label: 'Victoires', value: fmtInt(t.wins) },
    { label: 'Abandons', value: fmtInt(t.give_ups) },
    { label: 'Non terminées', value: fmtInt(t.unfinished), hint: 'Ni gagnées ni abandonnées' },
    { label: 'Taux de victoire', value: fmtPct(t.win_rate), hint: 'Victoires sur parties commencées' },
    { label: 'Connectés', value: fmtInt(t.signed_in), hint: 'Parties liées à un compte' },
    { label: 'Invités', value: fmtInt(t.guests), hint: 'Parties sans compte' },
  ];
  const games: ViewGame[] = data.games.map((g) => {
    const stats: ViewStat[] = [
      { label: 'Joueurs', value: fmtInt(g.players) },
      { label: 'Victoires', value: fmtInt(g.wins) },
      { label: 'Abandons', value: fmtInt(g.give_ups) },
      { label: 'Non terminées', value: fmtInt(g.unfinished) },
      { label: 'Taux de victoire', value: fmtPct(g.win_rate) },
      { label: 'Essais, moyenne', value: fmtNum(g.avg_guesses), hint: 'Sur les victoires' },
      { label: 'Essais, médiane', value: fmtNum(g.median_guesses), hint: 'Sur les victoires' },
      { label: 'Du premier coup', value: fmtInt(g.first_try) },
      { label: 'Connectés', value: fmtInt(g.signed_in) },
      { label: 'Invités', value: fmtInt(g.guests) },
      { label: 'Temps médian', value: fmtDuration(g.median_solve_seconds), hint: 'Du premier essai à la victoire' },
    ];
    const bars = buildBars(g.dist);
    const hints = buildHints(g.hints);
    const steps = buildSteps(g.steps);
    return { id: g.game, label: dleGameLabel(g.game), empty: g.players === 0, stats, bars, hints, steps };
  });
  const days: ViewDay[] = data.days.map((d) => ({
    date: d.date, game: d.game,
    cells: [fmtDay(d.date), dleGameLabel(d.game), fmtInt(d.players), fmtInt(d.wins), fmtInt(d.give_ups), fmtInt(d.unfinished), fmtPct(d.win_rate), fmtNum(d.avg_guesses), fmtNum(d.median_guesses), fmtInt(d.first_try), fmtInt(d.signed_in), fmtInt(d.guests), fmtDuration(d.median_solve_seconds)],
    detail: { empty: d.wins === 0, bars: buildBars(d.dist), hints: buildHints(d.hints), steps: buildSteps(d.steps) },
  }));
  const scope = data.from === null && data.to === null ? 'Depuis le début' : data.from === data.to ? `Le ${fmtDay(data.to ?? '')}` : `Du ${fmtDay(data.from ?? '')} au ${fmtDay(data.to ?? '')}`;
  return { totals, games, days, scope };
}
