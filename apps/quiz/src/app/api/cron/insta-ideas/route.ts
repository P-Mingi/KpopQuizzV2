import { randomUUID } from 'node:crypto';

import { NextResponse } from 'next/server';

import { adminNotFound } from '@/lib/admin/guard';
import { cronForSite, isCronAuthorized } from '@/lib/cron-auth';
import { instaEnabled } from '@/lib/insta/flags';
import { refreshIdeas } from '@/lib/insta/ideas';
import { isProductionDeploy } from '@/lib/insta/env';
import { instaDb, instaLive } from '@/lib/insta/store';

import type { NextRequest } from 'next/server';

// GET /api/cron/insta-ideas (INSTA-1 lane C). Daily (the vercel.json entry is a request to ORCH). Reads the three allowed feeds (YG Life RSS, hello82 Atom, GDELT)
// and stores each new link as an insta_ideas row: a title, a link, a date, never the text. The answer and the log carry COUNTS only.
// Does nothing, in this order:
//   wrong or missing secret      404 (the admin 404; the cron secret only, no admin door, like the other INSTA crons)
//   not the kpop build           200 { skipped: true }
//   INSTA_ENABLED off            200 { ok: true, skipped: 'disabled' }, no read, no write
//   SQL 001 not applied          200 { ok: true, skipped: 'not_live' }, no write
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(req: NextRequest): Promise<NextResponse | Response> {
  if (!isCronAuthorized(req)) return adminNotFound();
  const skip = cronForSite(['kpop']);
  if (skip) return skip;
  if (!instaEnabled()) return NextResponse.json({ ok: true, skipped: 'disabled' });
  // Preview builds never import or read feeds into the shared database (the three publishing crons do the same in cronPreflight).
  if (!isProductionDeploy()) return NextResponse.json({ ok: true, skipped: 'not_production' });

  const db = instaDb();
  try {
    if (!(await instaLive(db))) return NextResponse.json({ ok: true, skipped: 'not_live' });
    const r = await refreshIdeas(db, (url, init) => fetch(url, { ...init, cache: 'no-store' }), new Date(), randomUUID());
    return NextResponse.json({ ok: true, read: r.read, added: r.added, errors: r.errors.length });
  } catch (err) {
    console.error('[cron/insta-ideas] failed:', err instanceof Error ? err.message : err);
    return NextResponse.json({ ok: false, skipped: 'ideas_failed' });
  }
}
