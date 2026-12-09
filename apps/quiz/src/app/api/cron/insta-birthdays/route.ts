import { randomUUID } from 'node:crypto';

import { NextResponse } from 'next/server';

import { adminNotFound } from '@/lib/admin/guard';
import { cronForSite, isCronAuthorized } from '@/lib/cron-auth';
import { runBirthdayImport } from '@/lib/insta/birthdays/import';
import { birthdaysImportOn } from '@/lib/insta/flags';
import { isProductionDeploy } from '@/lib/insta/env';
import { instaDb, instaLive, logRun } from '@/lib/insta/store';

import type { NextRequest } from 'next/server';

// GET /api/cron/insta-birthdays (INSTA-1 lane A). Weekly (the vercel.json entry is a request to ORCH). Imports the birthdays of the idols we hold
// from Wikidata, controls them on MusicBrainz (1 request per second), and writes idol_birth_facts, the CLOSED table. A date is usable only when
// both sources give the same full date; the rest is needs_review. Minors are stored closed and flagged. The answer and the log carry COUNTS only.
//
// Does nothing, in this order:
//   wrong or missing secret      404 (the admin 404; the cron secret only, no admin door, like the other INSTA crons)
//   not the kpop build           200 { skipped: true }
//   INSTA_ENABLED or BIRTHDAYS_IMPORT off   200 { ok: true, skipped: 'disabled' }, no read, no write
//   SQL 001 or 002 not applied   200 { ok: true, skipped: 'not_live' }, no write
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

export async function GET(req: NextRequest): Promise<NextResponse | Response> {
  if (!isCronAuthorized(req)) return adminNotFound();
  const skip = cronForSite(['kpop']);
  if (skip) return skip;
  if (!birthdaysImportOn()) return NextResponse.json({ ok: true, skipped: 'disabled' });
  // Preview builds never import or read feeds into the shared database (the three publishing crons do the same in cronPreflight).
  if (!isProductionDeploy()) return NextResponse.json({ ok: true, skipped: 'not_production' });

  const db = instaDb();
  const runId = randomUUID();
  try {
    if (!(await instaLive(db))) return NextResponse.json({ ok: true, skipped: 'not_live' });
    const probe = await db.from('idol_birth_facts').select('idol_id').limit(1);
    if (probe.error) return NextResponse.json({ ok: true, skipped: 'not_live' });

    const started = Date.now();
    const r = await runBirthdayImport(db, { fetch: (url, init) => fetch(url, init), deadline: started + 270_000 });
    await logRun(db, { runId, kind: 'birthdays', outcome: r.errors.length > 0 ? 'fail' : 'ok', detail: { ...r, errors: r.errors.length, ms: Date.now() - started } });
    return NextResponse.json({ ok: true, ...r, errors: r.errors.length });
  } catch (err) {
    console.error('[cron/insta-birthdays] failed:', err instanceof Error ? err.message : err);
    await logRun(db, { runId, kind: 'birthdays', outcome: 'fail', detail: { error: 'import_failed' } }).catch(() => undefined);
    return NextResponse.json({ ok: false, skipped: 'import_failed' });
  }
}
