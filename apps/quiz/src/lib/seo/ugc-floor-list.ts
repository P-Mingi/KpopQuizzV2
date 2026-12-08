// SEO-2 A7-06: the list of the fan quizzes the quality floor would touch, and the body of ugc-floor-search.ts for a Search Console export. Pure (two CSV texts
// in, text out), so the page, the sitemap and this list share one definition (belowUgcFloor) and a test can pin it. The command line is ugc-floor-list.cli.ts.

import { parseCsv, parsePerformanceExport, pathOf } from './gsc-triage';
import {
  belowUgcFloor, UGC_FLOOR_IMPRESSIONS_UNDER, UGC_FLOOR_MIN_AGE_DAYS, UGC_FLOOR_MIN_QUESTIONS, UGC_FLOOR_PLAYS_UNDER,
} from './ugc-quality-floor';

/** slug -> [clicks, impressions] of the /q/ pages of a Performance export of Pages (3 months). */
export function searchMapOf(performanceCsv: string): Map<string, [number, number]> {
  const out = new Map<string, [number, number]>();
  for (const r of parsePerformanceExport(performanceCsv)) {
    const p = pathOf(r.url);
    if (p.startsWith('/q/')) out.set(p.slice(3), [r.clicks, r.impressions]);
  }
  return out;
}

/** The body of ugc-floor-search.ts for this export, dated `date` (YYYY-MM-DD). */
export function searchDataBody(performanceCsv: string, date: string): string {
  const rows = [...searchMapOf(performanceCsv).entries()].sort(([a], [b]) => a.localeCompare(b)).map(([s, [c, i]]) => `  '${s}': [${c}, ${i}],`);
  return `export const UGC_SEARCH_EXPORT: string | null = '${date}';\n\nexport const UGC_SEARCH_90D: Readonly<Record<string, readonly [number, number]>> = {\n${rows.join('\n')}\n};\n`;
}

export interface FloorListRow { slug: string; questions: string; clicks: number; impressions: number; plays: string }

/**
 * The quizzes under the floor. `quizzesCsv` is the read-only query of audit A7 annex B with two more columns:
 * slug, n_questions, total_completions, created_at, team, explained (true or t or 1 when the quiz has a verified explanation).
 */
export function floorList(quizzesCsv: string, performanceCsv: string, now: Date): { rows: FloorListRow[]; total: number } {
  const perf = searchMapOf(performanceCsv);
  const [head, ...body] = parseCsv(quizzesCsv).filter((r) => r.length > 1);
  const col = (name: string): number => {
    const i = (head ?? []).findIndex((h) => h.trim().toLowerCase() === name);
    if (i < 0) throw new Error(`column ${name} missing`);
    return i;
  };
  const [cSlug, cN, cDone, cAt, cTeam, cExp] = [col('slug'), col('n_questions'), col('total_completions'), col('created_at'), col('team'), col('explained')];
  const yes = (v: string | undefined): boolean => v === 'true' || v === 't' || v === '1';
  const rows: FloorListRow[] = [];
  for (const r of body) {
    const slug = r[cSlug]!;
    const [clicks, impressions] = perf.get(slug) ?? [0, 0];
    const n = Number(r[cN]);
    const hit = belowUgcFloor({
      slug, questionCount: Number.isFinite(n) ? n : null, createdAt: r[cAt]!, completedPlays: Number(r[cDone] ?? 0), verifiedExplanation: yes(r[cExp]), team: yes(r[cTeam]),
    }, now, { clicks, impressions });
    if (hit) rows.push({ slug, questions: r[cN]!, clicks, impressions, plays: r[cDone]! });
  }
  return { rows, total: body.length };
}

/** The text the command prints. */
export function floorListText(quizzesCsv: string, performanceCsv: string, now: Date): string {
  const { rows, total } = floorList(quizzesCsv, performanceCsv, now);
  return [
    `# the floor: under ${UGC_FLOOR_MIN_QUESTIONS} questions, or older than ${UGC_FLOOR_MIN_AGE_DAYS} days with 0 clicks, under ${UGC_FLOOR_IMPRESSIONS_UNDER} impressions, under ${UGC_FLOOR_PLAYS_UNDER} completed plays, no verified explanation, not Team`,
    `# ${rows.length} of ${total} published quizzes would be noindex,follow and leave the sitemap`,
    ...rows.map((r) => `${r.slug}\tquestions ${r.questions}\tclicks ${r.clicks}\timpressions ${r.impressions}\tplays ${r.plays}`),
  ].join('\n');
}
