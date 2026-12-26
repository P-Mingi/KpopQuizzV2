// AD-7 bis: the message (0 against "non mesuré", the drop rule, no id and no dash), one send a day, Discord never blocking.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const sw = vi.hoisted(() => ({ on: true }));
vi.mock('@/lib/admin/switches', () => ({ isSwitchOn: async () => sw.on }));

import { useDiscord } from '@/lib/community/server/discord';

import { isDrop, loadReport, renderReport, REPORT_CRON, REPORT_LINES, runDailyReport, type ReportData, type StatRow } from './daily-report';

import type { SupabaseClient } from '@supabase/supabase-js';

const HOOK = 'https://discord.com/api/webhooks/123456789012345678/CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC';
const NOW = new Date('2026-12-26T07:12:00Z');
const DAY = '2026-12-25';
const BEFORE = '2026-12-18';

function fullDay(day: string, value: number, computed = '2026-12-26T04:15:00Z'): StatRow[] {
  return REPORT_LINES.flatMap((l) => l.sites.map((site) => ({ day, site_id: site, metric: l.metric, value, computed_at: computed })));
}
const set = (rows: StatRow[], day: string, site: string, metric: string, value: number): StatRow[] =>
  rows.map((r) => (r.day === day && r.site_id === site && r.metric === metric ? { ...r, value } : r));
const data = (rows: StatRow[], extra: Partial<ReportData> = {}): ReportData => ({ day: DAY, rows, pendingReports: 3, failedTasks: null, ...extra });

describe('renderReport', () => {
  it('says the UTC day, keeps a measured 0 and writes "non mesuré" for a figure with no row', () => {
    const rows = fullDay(DAY, 0).filter((r) => r.metric !== 'card_packs');
    const out = renderReport(data(rows, { pendingReports: null }));
    expect(out).toContain('vendredi 25 décembre 2026 (jour UTC)');
    expect(out).toContain('Inscriptions : 0\n');
    expect(out).toContain('Parties de quiz : 0\n');
    expect(out).toContain('Paquets de cartes : non mesuré\n');
    expect(out).toContain('Tâches automatiques en échec : non mesuré\n');
    expect(out).toContain('Signalements en attente : non mesuré');
  });

  it('names a site only when it is not zero, and says which one was not measured', () => {
    const rows = set(set(fullDay(DAY, 0), DAY, 'kpop', 'quiz_plays', 340), DAY, 'kpop', 'blindtest_runs', 5)
      .filter((r) => !(r.metric === 'blindtest_runs' && r.site_id === 'anime'));
    const out = renderReport(data(rows));
    expect(out).toContain('Parties de quiz : KpopQuiz 340\n');
    expect(out).toContain('Blindtests lancés : KpopQuiz 5, OtakuQuiz non mesuré\n');
  });

  it('ignores a row computed before its day ended', () => {
    expect(renderReport(data(fullDay(DAY, 9, '2026-12-25T23:00:00Z')))).toContain('Inscriptions : non mesuré');
  });

  it('flags a fall of more than 30 % from at least 100, against the same weekday', () => {
    expect(isDrop(69, 100)).toBe(true);
    expect(isDrop(70, 100)).toBe(false);
    expect(isDrop(0, 99)).toBe(false);
    const rows = [...set(fullDay(DAY, 100), DAY, 'kpop', 'quiz_plays', 40), ...set(fullDay(BEFORE, 100), BEFORE, 'kpop', 'quiz_plays', 120)];
    const out = renderReport(data(rows));
    expect(out).toContain('Baisse : Parties de quiz KpopQuiz, 40 contre 120 le vendredi précédent');
    expect(out.match(/Baisse :/g)).toHaveLength(1);
  });

  it('holds no dash, ellipsis, address or id', () => {
    const out = renderReport(data(fullDay(DAY, 7), { failedTasks: ['admin-daily-report'] }));
    expect(out.replace('admin-daily-report', '')).not.toMatch(/[\u2013\u2014\u2026@]|[0-9a-f]{8}-[0-9a-f]{4}|https?:/);
    expect(out).not.toContain('...');
  });
});

/** admin_cron_runs behaves like the table (primary key); everything else answers empty. */
function fake(rows: StatRow[] = fullDay(DAY, 1)) {
  const runs = new Map<string, Record<string, unknown>>();
  const rpc = vi.fn(async () => ({ error: null }));
  const from = (table: string): unknown => {
    let op = 'select';
    let patch: Record<string, unknown> = {};
    const eq: Record<string, unknown> = {};
    let lt: string | null = null;
    const q: Record<string, unknown> = {};
    const chain = (f: (...a: unknown[]) => void) => (...a: unknown[]) => { f(...a); return q; };
    q['select'] = chain(() => {});
    q['in'] = chain(() => {});
    q['like'] = chain(() => {});
    q['eq'] = chain((k, v) => { eq[String(k)] = v; });
    q['lt'] = chain((_k, v) => { lt = String(v); });
    q['update'] = chain((p) => { op = 'update'; patch = p as Record<string, unknown>; });
    q['insert'] = async (row: Record<string, unknown>) => {
      if (runs.has(String(row['cron']))) return { error: { code: '23505' } };
      runs.set(String(row['cron']), row);
      return { error: null };
    };
    q['then'] = (ok: (v: unknown) => unknown) => {
      if (table === 'admin_daily_stats') return Promise.resolve({ data: rows, error: null }).then(ok);
      if (table !== 'admin_cron_runs') return Promise.resolve({ count: 2, error: null }).then(ok);
      if (op === 'select') return Promise.resolve({ data: [], error: null }).then(ok);
      const row = runs.get(String(eq['cron']));
      const hit = row && (lt === null || String(row['last_run_at']) < lt);
      if (hit) runs.set(String(eq['cron']), { ...row, ...patch });
      return Promise.resolve({ data: hit ? [{ cron: eq['cron'] }] : [], error: null }).then(ok);
    };
    return q;
  };
  return { db: { from, rpc } as unknown as SupabaseClient, runs, rpc };
}

describe('runDailyReport', () => {
  const sent: { content: string; allowed_mentions: { parse: string[] } }[] = [];
  let status = 204;
  const net = async (_url: string, init: { body: string }) => { sent.push(JSON.parse(init.body)); return { status, headers: { get: () => null } }; };

  beforeEach(() => {
    sent.length = 0; status = 204; sw.on = true;
    useDiscord({ fetch: net as never, env: { DISCORD_DAILY_REPORT_WEBHOOK_URL: HOOK } });
  });
  afterEach(() => { useDiscord(null); });

  it('sends one message a day, even when the cron runs twice at once', async () => {
    const { db } = fake();
    const out = await Promise.all([runDailyReport(db, NOW), runDailyReport(db, NOW)]);
    expect(out.sort()).toEqual(['already_sent', 'sent']);
    expect(sent).toHaveLength(1);
    expect(sent[0]!.allowed_mentions.parse).toEqual([]);
    expect(await runDailyReport(db, new Date('2026-12-27T07:12:00Z'))).toBe('sent');
  });

  it('a Discord failure is written on the task line and never thrown', async () => {
    status = 500;
    const { db, runs } = fake();
    expect(await runDailyReport(db, NOW)).toBe('failed');
    expect(runs.get(REPORT_CRON)).toMatchObject({ last_ok: false, error_code: 'discord_failed' });
  });

  it('switched off or without a webhook: nothing is claimed or sent', async () => {
    const { db, runs } = fake();
    sw.on = false;
    expect(await runDailyReport(db, NOW)).toBe('off');
    sw.on = true;
    useDiscord({ fetch: net as never, env: {} });
    expect(await runDailyReport(db, NOW)).toBe('not_configured');
    expect(runs.size).toBe(0);
    expect(sent).toHaveLength(0);
  });

  it('recomputes yesterday only when its rows are missing or older than the end of the day', async () => {
    const ready = fake();
    await loadReport(ready.db, NOW);
    expect(ready.rpc).not.toHaveBeenCalled();
    for (const rows of [[], fullDay(DAY, 1, '2026-12-25T22:00:00Z')]) {
      const stale = fake(rows);
      await loadReport(stale.db, NOW);
      expect(stale.rpc).toHaveBeenCalledWith('admin_refresh_daily_stats', { p_from: DAY, p_to: DAY });
    }
  });
});
