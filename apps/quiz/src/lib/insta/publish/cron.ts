// INSTA-1 lane D: what the three crons (publish, schedule, insights) check before they do anything. Order, each step answers 200 with a reason
// (a cron must never answer an error for "nothing to do"), none of them touches Meta or a table before the last one passes:
//   wrong or missing secret                  404 (the admin 404; no admin-by-origin door on these three)
//   not the kpop build                       { skipped: true }
//   INSTA_ENABLED off                        { ok: true, skipped: 'disabled' }, no database read
//   not a production deploy                  { ok: true, skipped: 'not_production' }
//   001-insta-core.sql not applied           { ok: true, skipped: 'not_live' }
import { randomUUID } from 'node:crypto';

import { NextResponse } from 'next/server';

import { adminNotFound } from '@/lib/admin/guard';
import { cronForSite, isCronAuthorized } from '@/lib/cron-auth';

import { instaSecrets, isProductionDeploy } from '../env';
import { instaEnabled } from '../flags';
import { errorText } from '../redact';
import { getSettings, instaDb, instaLive } from '../store';

import type { NextRequest } from 'next/server';

import type { InstaSettingsRow } from '../rows';
import type { Db } from '../store';

export interface Preflight {
  db: Db;
  settings: InstaSettingsRow;
  runId: string;
}

export async function cronPreflight(req: NextRequest): Promise<{ stop: Response } | { go: Preflight }> {
  if (!isCronAuthorized(req)) return { stop: adminNotFound() };
  const skip = cronForSite(['kpop']);
  if (skip) return { stop: skip };
  if (!instaEnabled()) return { stop: NextResponse.json({ ok: true, skipped: 'disabled' }) };
  if (!isProductionDeploy()) return { stop: NextResponse.json({ ok: true, skipped: 'not_production' }) };
  try {
    const db = instaDb();
    if (!(await instaLive(db))) return { stop: NextResponse.json({ ok: true, skipped: 'not_live' }) };
    return { go: { db, settings: await getSettings(db), runId: randomUUID() } };
  } catch (err) {
    // A database that does not answer is not a reason for an error page: say so, with no detail that could hold a secret.
    console.error('[insta] preflight failed:', errorText(err, instaSecrets()));
    return { stop: NextResponse.json({ ok: false, skipped: 'preflight_failed' }) };
  }
}
