// AUTOMOD-1 piece 9 (MOD10): OWNER-RUN script. Screens every legacy community text that C08 would copy and writes one row per text into
// `cm_legacy_screen` (source_table, source_id, verdict, category, reason, screened_at). It never stores or prints a text.
//
// Needs: the SQL of AUTOMOD-1 applied (`cm_legacy_screen` exists) and the v12 community tables.
// DRY RUN BY DEFAULT: reads, screens and prints counts only (by table and verdict). Nothing is written without --write.
//
//   set -a; . apps/quiz/.env.local; set +a     # NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY, from your own shell
//   pnpm -C apps/quiz exec tsx src/lib/community/legacy/screen-run.ts            # dry run, counts only
//   pnpm -C apps/quiz exec tsx src/lib/community/legacy/screen-run.ts --write    # fills cm_legacy_screen (upsert, safe to repeat)
//
// Which rows: the ones C08 imports (verse_threads and verse_essays with origin 'community' that are visible or featured, and their visible
// verse_discussions). The lists are the live ones (verse_banned_terms, cm_filter_terms, cm_link_allow), with the same fallbacks as the site.

import { createClient } from '@supabase/supabase-js';

import { BASE_LINK_ALLOW } from '../filters/links';
import { assembleTerms } from '../filters/load';

import { screenLegacyItem } from './screen';

import type { RawTermRow } from '../filters/load';
import type { LegacyLists, LegacySource, LegacyScreen } from './screen';
import type { BannedTerm } from '@/lib/verse/banned-match';

/** The part of the supabase client the script uses (a test passes a fake). */
export interface LegacyDb {
  from(table: string): {
    select(cols: string): { range(a: number, b: number): PromiseLike<{ data: unknown[] | null; error: { message: string } | null }> } & Record<string, unknown>;
    upsert(rows: unknown[], opts: { onConflict: string }): PromiseLike<{ error: { message: string } | null }>;
  };
}

const PAGE = 1000;
const CHUNK = 500;

async function readAll<T>(db: LegacyDb, table: string, cols: string, where?: (q: any) => any): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    let q: any = db.from(table).select(cols);
    if (where) q = where(q);
    const { data, error } = await q.order('id', { ascending: true }).range(from, from + PAGE - 1);
    if (error) throw new Error(`${table}: ${error.message}`);
    const rows = (data ?? []) as T[];
    out.push(...rows);
    if (rows.length < PAGE) return out;
  }
}

async function readOptional<T>(db: LegacyDb, table: string, cols: string): Promise<T[] | null> {
  try {
    const out: T[] = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await (db.from(table).select(cols) as any).range(from, from + PAGE - 1);
      if (error) return null;
      const rows = (data ?? []) as T[];
      out.push(...rows);
      if (rows.length < PAGE) return out;
    }
  } catch {
    return null;
  }
}

/** The live lists, with the site's own fallbacks (the embedded abuse list, the launch rows, the base link list). */
export async function loadLists(db: LegacyDb): Promise<LegacyLists> {
  const verse = await readOptional<BannedTerm>(db, 'verse_banned_terms', 'term, action');
  const rows = await readOptional<RawTermRow>(db, 'cm_filter_terms', 'term, lang, category, action, near_name, mode')
    ?? await readOptional<RawTermRow>(db, 'cm_filter_terms', 'term, lang, category, action, near_name');
  const links = await readOptional<{ domain: string; site_id: string | null }>(db, 'cm_link_allow', 'domain, site_id');
  const linkAllow = links && links.length ? links.map((l) => ({ domain: l.domain, site: (l.site_id ?? 'all') as 'all' })) : BASE_LINK_ALLOW.map((domain) => ({ domain, site: 'all' as const }));
  return { terms: assembleTerms(verse, rows), linkAllow };
}

export interface LegacyRunResult { counts: Record<string, Record<'pass' | 'hold' | 'block', number>>; written: number }

/** Screens every legacy text. With `write` false nothing is written (counts only). */
export async function runLegacyScreen(db: LegacyDb, opts: { write: boolean; now?: () => Date }): Promise<LegacyRunResult> {
  const lists = await loadLists(db);
  const now = (opts.now ?? ((): Date => new Date()))().toISOString();
  const counts: LegacyRunResult['counts'] = {};
  const out: Array<{ source_table: LegacySource; source_id: string; verdict: string; category: string | null; reason: string | null; screened_at: string }> = [];
  const add = (t: LegacySource, id: unknown, s: LegacyScreen): void => {
    const c = (counts[t] ??= { pass: 0, hold: 0, block: 0 });
    c[s.verdict] += 1;
    out.push({ source_table: t, source_id: String(id), verdict: s.verdict, category: s.category, reason: s.reason, screened_at: now });
  };

  const threads = await readAll<{ id: number | string; title: string | null }>(db, 'verse_threads', 'id, title', (q) => q.eq('origin', 'community').eq('status', 'visible'));
  for (const t of threads) add('verse_threads', t.id, screenLegacyItem('verse_threads', t, lists));
  const essays = await readAll<{ id: number | string; title: string | null; content: unknown }>(db, 'verse_essays', 'id, title, content', (q) => q.eq('origin', 'community').eq('status', 'featured'));
  for (const e of essays) add('verse_essays', e.id, screenLegacyItem('verse_essays', e, lists));
  const comments = await readAll<{ id: number | string; body: string | null }>(db, 'verse_discussions', 'id, body', (q) => q.eq('status', 'visible'));
  for (const d of comments) add('verse_discussions', d.id, screenLegacyItem('verse_discussions', d, lists));

  let written = 0;
  if (opts.write) {
    for (let i = 0; i < out.length; i += CHUNK) {
      const chunk = out.slice(i, i + CHUNK);
      const { error } = await db.from('cm_legacy_screen').upsert(chunk, { onConflict: 'source_table,source_id' });
      if (error) throw new Error(`cm_legacy_screen: ${error.message}`);
      written += chunk.length;
    }
  }
  return { counts, written };
}

export function formatCounts(r: LegacyRunResult, write: boolean): string {
  const lines = Object.entries(r.counts).map(([t, c]) => `${t}: pass ${c.pass}, hold ${c.hold}, block ${c.block}`);
  lines.push(write ? `written ${r.written} rows to cm_legacy_screen` : 'DRY RUN: nothing written (add --write to fill cm_legacy_screen)');
  return lines.join('\n');
}

// Only when run as a script, never when imported (the tests import this file).
const asScript = typeof process !== 'undefined' && /screen-run\.(ts|mts|js)$/.test(process.argv[1] ?? '');
if (asScript) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    console.error('ABORT: NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in your shell (see the header).');
    process.exit(1);
  }
  const write = process.argv.includes('--write');
  const db = createClient(url, key, { auth: { persistSession: false } }) as unknown as LegacyDb;
  runLegacyScreen(db, { write })
    .then((r) => console.log(formatCounts(r, write)))
    .catch((e: unknown) => { console.error('FAILED:', e instanceof Error ? e.message : String(e)); process.exit(1); });
}
