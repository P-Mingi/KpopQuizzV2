// AD-3: the figures of the panel, from public.admin_daily_stats only (one row per UTC day, site and metric), never from the play tables;
// the pages read it through a five minute cache (tag 'admin-stats'). A day counts only when its
// row was computed after it ended; a period with a missing day is "non mesuré", never a partial total. Today is shown apart, partial.
import { unstable_cache } from 'next/cache';

import { fetchAllRows } from '@/lib/db/fetch-all';
import { createServiceRoleClient } from '@/lib/supabase/server';

import { isDrop, type StatRow } from './daily-report';

import type { SiteId } from '@/lib/site/types';
import type { SupabaseClient } from '@supabase/supabase-js';

export interface Game {
  readonly key: string;
  readonly label: string;
  readonly metric: string;
  /** The sites that hold this figure; null: one figure for the whole network. */
  readonly sites: readonly SiteId[] | null;
  /** 'average': distinct people a day, which do not add up over days. */
  readonly kind?: 'average';
}

export const GAMES: readonly Game[] = [
  { key: 'quiz', label: 'Parties de quiz', metric: 'quiz_plays', sites: ['kpop', 'anime', 'hub'] },
  { key: 'blindtest', label: 'Blindtests lancés', metric: 'blindtest_runs', sites: ['kpop', 'anime', 'hub'] },
  { key: 'blindtest_fini', label: 'Blindtests terminés', metric: 'blindtest_completed', sites: ['kpop', 'anime', 'hub'] },
  { key: 'duels', label: 'Votes de duels', metric: 'duel_votes', sites: ['kpop'] },
  { key: 'votants', label: 'Votants aux duels, par jour', metric: 'duel_voters', sites: ['kpop'], kind: 'average' },
  { key: 'cartes', label: 'Paquets de cartes', metric: 'card_packs', sites: ['kpop'] },
  { key: 'dle', label: 'Kpopdle et Otakudle', metric: 'dle_plays', sites: ['kpop', 'anime', 'hub'] },
  { key: 'publies', label: 'Quiz publiés', metric: 'quizzes_published', sites: ['kpop', 'anime', 'hub'] },
  { key: 'inscriptions', label: 'Inscriptions', metric: 'signups', sites: null },
];

export const PERIODS = [7, 28] as const;
export type Period = (typeof PERIODS)[number];

export interface Point { readonly day: string; readonly value: number | null }

export interface GameStats {
  readonly game: Game;
  /** The days of the period, oldest first, then today last. */
  readonly points: readonly Point[];
  readonly total: number | null;
  readonly before: number | null;
  /** Percent against the period before; null when either is missing or the one before is 0. */
  readonly change: number | null;
  readonly today: number | null;
}

export interface Drop { readonly label: string; readonly now: number; readonly before: number; readonly site: SiteId | 'all' }

export interface Stats {
  /** 'missing': the SQL of AD-1 is not applied. */
  readonly state: 'ok' | 'missing' | 'error';
  readonly days: Period;
  readonly games: readonly GameStats[];
  /** Falls of yesterday against the same weekday a week before (the rule of the morning report). */
  readonly drops: readonly Drop[];
  readonly yesterday: string;
}

const DAY_MS = 86_400_000;
const dayAt = (now: Date, back: number): string => new Date(now.getTime() - back * DAY_MS).toISOString().slice(0, 10);

const sitesOf = (game: Game, site: SiteId | null): readonly (SiteId | 'all')[] =>
  game.sites === null ? ['all'] : site === null ? game.sites : game.sites.includes(site) ? [site] : [];

/** The value of one day over the sites asked; null when one of them has no usable row. */
function valueOn(index: Map<string, StatRow>, day: string, sites: readonly string[], metric: string, today: string): number | null {
  let sum = 0;
  for (const site of sites) {
    const row = index.get(`${day}|${site}|${metric}`);
    if (!row) return null;
    if (day !== today && Date.parse(row.computed_at) < Date.parse(`${day}T00:00:00Z`) + DAY_MS) return null;
    sum += Number(row.value);
  }
  return sum;
}

function total(values: readonly (number | null)[], kind: Game['kind']): number | null {
  if (values.length === 0 || values.some((v) => v === null)) return null;
  const sum = (values as number[]).reduce((a, b) => a + b, 0);
  return kind === 'average' ? Math.round(sum / values.length) : sum;
}

export function computeStats(rows: readonly StatRow[], options: { days: Period; site: SiteId | null; now: Date }): Omit<Stats, 'state'> {
  const { days, site, now } = options;
  const index = new Map(rows.map((r) => [`${r.day}|${r.site_id}|${r.metric}`, r]));
  const today = dayAt(now, 0);
  // Signups hold for the whole network: with one site chosen they are not this site's.
  const games = GAMES.filter((g) => sitesOf(g, site).length > 0).map((game): GameStats => {
    const sites = sitesOf(game, site);
    const at = (back: number): Point => ({ day: dayAt(now, back), value: valueOn(index, dayAt(now, back), sites, game.metric, today) });
    const current = Array.from({ length: days }, (_, i) => at(days - i));
    const previous = Array.from({ length: days }, (_, i) => at(2 * days - i));
    const sum = total(current.map((p) => p.value), game.kind);
    const before = total(previous.map((p) => p.value), game.kind);
    const partial = at(0).value;
    return {
      game, points: [...current, { day: today, value: partial }], total: sum, before, today: partial,
      change: sum === null || before === null || before === 0 ? null : Math.round(((sum - before) / before) * 100),
    };
  });

  const yesterday = dayAt(now, 1);
  const drops = games.flatMap(({ game }) => sitesOf(game, site).flatMap((s): Drop[] => {
    const current = valueOn(index, yesterday, [s], game.metric, today);
    const before = valueOn(index, dayAt(now, 8), [s], game.metric, today);
    return current !== null && before !== null && isDrop(current, before) ? [{ label: game.label, now: current, before, site: s }] : [];
  }));

  return { days, games, drops, yesterday };
}

/** Numbers only, no personal data. A failed read throws, so it is never cached. */
function readDaily(db: SupabaseClient, from: string): Promise<StatRow[]> {
  return fetchAllRows<StatRow>(() => db.from('admin_daily_stats').select('day, site_id, metric, value, computed_at')
    .gte('day', from).order('day').order('site_id').order('metric'));
}

async function statsFrom(read: () => Promise<StatRow[]>, options: { days: Period; site: SiteId | null; now: Date }): Promise<Stats> {
  try {
    return { state: 'ok', ...computeStats(await read(), options) };
  } catch (e) {
    const missing = e instanceof Error && /admin_daily_stats|schema cache|does not exist/i.test(e.message);
    return { state: missing ? 'missing' : 'error', ...computeStats([], options) };
  }
}

export async function loadStats(db: SupabaseClient, options: { days: Period; site: SiteId | null; now?: Date }): Promise<Stats> {
  const now = options.now ?? new Date();
  return statsFrom(() => readDaily(db, dayAt(now, Math.max(2 * options.days, 8))), { ...options, now });
}

export const STATS_CACHE_SECONDS = 300;

const cachedDaily = unstable_cache((from: string) => readDaily(createServiceRoleClient(), from), ['admin:daily-stats:v1'],
  { revalidate: STATS_CACHE_SECONDS, tags: ['admin-stats'] });

/** What the pages call, after their guards: one cached window of 56 days serves both periods and every site. */
export async function loadPanelStats(options: { days: Period; site: SiteId | null; now?: Date }): Promise<Stats> {
  const now = options.now ?? new Date();
  return statsFrom(() => cachedDaily(dayAt(now, 2 * Math.max(...PERIODS))), { ...options, now });
}

/** Semicolons and a French header, for a spreadsheet: one line a day, one column a figure. Numbers and fixed words only. */
export function statsCsv(stats: Stats): string {
  const header = ['jour (UTC)', ...stats.games.map((g) => g.game.label)].join(';');
  const rows = (stats.games[0]?.points ?? []).map((p, i) => [
    i === stats.days ? `${p.day} (partiel)` : p.day,
    ...stats.games.map((g) => g.points[i]?.value ?? 'non mesuré'),
  ].join(';'));
  return [header, ...rows].join('\n');
}
