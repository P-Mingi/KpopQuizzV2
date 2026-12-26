// AD-7 bis: the morning report on Discord (owner, 2026-12-26). Yesterday (a UTC day) from public.admin_daily_stats against the same
// weekday a week before. Numbers and fixed French words only: no name, no address, no text, no id. A figure without a usable row is
// "non mesuré", never 0. The figures are recomputed here only when yesterday's rows are missing or were computed before the day ended
// (the nightly cron has normally done it): duel_votes is scanned at most once more.
import { claimRun, finishRun } from '@/lib/admin/cron-lock';
import { isSwitchOn } from '@/lib/admin/switches';
import { roomConfigured, sendToRoom } from '@/lib/community/server/discord';

import type { SupabaseClient } from '@supabase/supabase-js';

export const REPORT_CRON = '/api/cron/admin-daily-report';

const SITES = ['kpop', 'anime', 'hub'] as const;
type Site = (typeof SITES)[number] | 'all';
const SITE_NAMES: Readonly<Record<string, string>> = { kpop: 'KpopQuiz', anime: 'OtakuQuiz', hub: 'Bunnyverse' };

interface Line {
  readonly label: string;
  readonly metric: string;
  /** The sites that always count; 'hub' is added only when it has something. */
  readonly sites: readonly Site[];
}

export const REPORT_LINES: readonly Line[] = [
  { label: 'Inscriptions', metric: 'signups', sites: ['all'] },
  { label: 'Parties de quiz', metric: 'quiz_plays', sites: ['kpop', 'anime'] },
  { label: 'Blindtests lancés', metric: 'blindtest_runs', sites: ['kpop', 'anime'] },
  { label: 'Blindtests terminés', metric: 'blindtest_completed', sites: ['kpop', 'anime'] },
  { label: 'Votes de duels', metric: 'duel_votes', sites: ['kpop'] },
  { label: 'Votants aux duels', metric: 'duel_voters', sites: ['kpop'] },
  { label: 'Paquets de cartes', metric: 'card_packs', sites: ['kpop'] },
  { label: 'Parties Kpopdle', metric: 'dle_plays', sites: ['kpop'] },
  { label: 'Parties Otakudle', metric: 'dle_plays', sites: ['anime'] },
  { label: 'Quiz publiés', metric: 'quizzes_published', sites: ['kpop', 'anime'] },
];

export interface StatRow { readonly day: string; readonly site_id: string; readonly metric: string; readonly value: number; readonly computed_at: string }

/** A null count is "non mesuré". */
export interface ReportData {
  readonly day: string;
  readonly rows: readonly StatRow[];
  readonly pendingReports: number | null;
  /** The paths of the automatic tasks whose last run failed; null when no task records its runs. */
  readonly failedTasks: readonly string[] | null;
}

const DAY_MS = 86_400_000;
export const utcDay = (now: Date, back: number): string => new Date(now.getTime() - back * DAY_MS).toISOString().slice(0, 10);
const shift = (day: string, back: number): string => utcDay(new Date(`${day}T00:00:00Z`), back);

/** A row counts only when it was computed after its day ended. */
function valueOf(rows: readonly StatRow[], day: string, site: Site, metric: string): number | null {
  const row = rows.find((r) => r.day === day && r.site_id === site && r.metric === metric);
  if (!row || Date.parse(row.computed_at) < Date.parse(`${day}T00:00:00Z`) + DAY_MS) return null;
  return Number(row.value);
}

const complete = (rows: readonly StatRow[], day: string): boolean =>
  REPORT_LINES.every((l) => l.sites.every((s) => valueOf(rows, day, s, l.metric) !== null));

/** A drop of more than 30 % from at least 100. */
export const isDrop = (now: number, before: number): boolean => before >= 100 && now * 10 < before * 7;

const frDate = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const frWeekday = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', timeZone: 'UTC' });
const count = (v: number | null): string => (v === null ? 'non mesuré' : String(v));

function figure(data: ReportData, line: Line): string {
  const values = line.sites.map((site) => ({ site, v: valueOf(data.rows, data.day, site, line.metric) }));
  const hub = line.sites.length > 1 ? valueOf(data.rows, data.day, 'hub', line.metric) : null;
  if (hub) values.push({ site: 'hub', v: hub });
  if (line.sites.length === 1) return count(values[0]!.v);
  if (values.every((x) => x.v === null)) return 'non mesuré';
  const shown = values.filter((x) => x.v !== 0);
  return shown.length === 0 ? '0' : shown.map((x) => `${SITE_NAMES[x.site]} ${count(x.v)}`).join(', ');
}

function drops(data: ReportData): string[] {
  const before = shift(data.day, 7);
  const weekday = frWeekday.format(new Date(`${before}T00:00:00Z`));
  return REPORT_LINES.flatMap((line) => [...new Set<Site>([...line.sites, ...(line.sites.length > 1 ? ['hub' as const] : [])])].flatMap((site) => {
    const now = valueOf(data.rows, data.day, site, line.metric);
    const then = valueOf(data.rows, before, site, line.metric);
    if (now === null || then === null || !isDrop(now, then)) return [];
    const where = site === 'all' || line.sites.length === 1 ? '' : ` ${SITE_NAMES[site]}`;
    return [`Baisse : ${line.label}${where}, ${now} contre ${then} le ${weekday} précédent`];
  }));
}

export function renderReport(data: ReportData): string {
  const fallen = drops(data);
  const tasks = data.failedTasks === null ? 'non mesuré' : data.failedTasks.length === 0 ? 'aucune' : data.failedTasks.join(', ');
  return [
    `Rapport du matin : ${frDate.format(new Date(`${data.day}T00:00:00Z`))} (jour UTC)`,
    ...REPORT_LINES.map((l) => `${l.label} : ${figure(data, l)}`),
    '',
    'A regarder',
    ...(fallen.length > 0 ? fallen : ['Baisses de plus de 30 % : aucune parmi les chiffres mesurés']),
    `Tâches automatiques en échec : ${tasks}`,
    `Signalements en attente : ${count(data.pendingReports)}`,
  ].join('\n').slice(0, 1900);
}

async function readRows(db: SupabaseClient, days: string[]): Promise<StatRow[]> {
  try {
    const { data, error } = await db.from('admin_daily_stats').select('day, site_id, metric, value, computed_at').in('day', days);
    return error ? [] : ((data ?? []) as StatRow[]);
  } catch {
    return [];
  }
}

/** Reports waiting: quiz reports and card photo reports. One unreadable source makes the figure unmeasured. */
async function pendingReports(db: SupabaseClient): Promise<number | null> {
  try {
    const answers = await Promise.all([
      db.from('reports').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
      db.from('cards_reports').select('id', { count: 'exact', head: true }).eq('status', 'open'),
    ]);
    let total = 0;
    for (const a of answers) {
      if (a.error || typeof a.count !== 'number') return null;
      total += a.count;
    }
    return total;
  } catch {
    return null;
  }
}

/** Read before this run claims its own line, so that yesterday's failure of the report is still there. */
async function failedTasks(db: SupabaseClient): Promise<string[] | null> {
  try {
    const { data, error } = await db.from('admin_cron_runs').select('cron, last_ok, error_code').like('cron', '/api/cron/%');
    if (error || !data || data.length === 0) return null;
    return [...new Set((data as { cron: string; last_ok: boolean }[]).filter((r) => !r.last_ok).map((r) => r.cron.slice('/api/cron/'.length)))];
  } catch {
    return null;
  }
}

export async function loadReport(db: SupabaseClient, now: Date): Promise<Omit<ReportData, 'failedTasks'>> {
  const day = utcDay(now, 1);
  const days = [day, shift(day, 7)];
  let rows = await readRows(db, days);
  if (!complete(rows, day)) {
    try {
      const { error } = await db.rpc('admin_refresh_daily_stats', { p_from: day, p_to: day });
      if (!error) rows = await readRows(db, days);
      else console.error('[daily report] refresh failed:', error.code ?? 'unknown');
    } catch {
      console.error('[daily report] refresh failed');
    }
  }
  return { day, rows, pendingReports: await pendingReports(db) };
}

export type ReportOutcome = 'sent' | 'off' | 'not_configured' | 'already_sent' | 'unavailable' | 'failed';

/** One message a day. A failure is written on the task's line and is not tried again the same day. Never throws. */
export async function runDailyReport(db: SupabaseClient, now: Date = new Date()): Promise<ReportOutcome> {
  const started = Date.now();
  if (!(await isSwitchOn('daily'))) return 'off';
  if (!roomConfigured('daily')) return 'not_configured';
  const tasks = await failedTasks(db);
  const claim = await claimRun(db, REPORT_CRON, new Date(`${utcDay(now, 0)}T00:00:00Z`), now);
  if (claim !== 'claimed') return claim === 'taken' ? 'already_sent' : 'unavailable';
  try {
    const sent = await sendToRoom('daily', renderReport({ ...(await loadReport(db, now)), failedTasks: tasks }));
    await finishRun(db, REPORT_CRON, sent === 'sent', sent === 'sent' ? null : 'discord_failed', Date.now() - started);
    return sent === 'sent' ? 'sent' : 'failed';
  } catch {
    console.error('[daily report] failed');
    await finishRun(db, REPORT_CRON, false, 'report_failed', Date.now() - started);
    return 'failed';
  }
}
