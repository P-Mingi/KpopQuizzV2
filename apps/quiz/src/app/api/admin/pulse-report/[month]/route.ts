import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

import { createServiceRoleClient } from '@/lib/supabase/server';
import { adminNotFound, requireAdmin } from '@/lib/admin/guard';
import { journaled } from '@/lib/admin/journal';
import { sameOrigin } from '@/lib/entity-images/route-kit';
import { PULSE_MONTH_RE } from '@/lib/pulse/data';
import { TITLE_MAX, titleLength } from '@/lib/pulse/headline';
import { announceChange } from '@/lib/pulse/publish';

import type { PulsePayload } from '@/lib/pulse/compute';

// PU-1: the owner approves one of the headline candidates of a month (or takes the approval back with candidateId null).
// Only a candidate written by the generator can be approved: no free text ever reaches the public page.

export async function POST(request: NextRequest, { params }: { params: Promise<{ month: string }> }): Promise<NextResponse> {
  const gate = await requireAdmin('api');
  if (!gate.ok) return gate.res;
  // A write comes from the admin page only: same origin, and a JSON body (a cross-site text/plain form is refused).
  if (!sameOrigin(request)) return adminNotFound();
  if ((request.headers.get('content-type') ?? '').split(';')[0]!.trim().toLowerCase() !== 'application/json') return adminNotFound();

  const { month } = await params;
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 }); }
  const candidateId = (body as { candidateId?: unknown } | null)?.candidateId;
  if (!PULSE_MONTH_RE.test(month) || (candidateId !== null && typeof candidateId !== 'string')) return NextResponse.json({ error: 'Invalid request' }, { status: 400 });

  const svc = createServiceRoleClient();
  const { data, error: readError } = await svc.from('pulse_reports').select('payload').eq('month', month).maybeSingle();
  if (readError) return NextResponse.json({ error: 'Read failed' }, { status: 500 });
  const payload = data?.payload as PulsePayload | undefined;
  if (!payload?.headline) return NextResponse.json({ error: 'No version 2 report for this month: regenerate it first' }, { status: 404 });

  const candidate = candidateId === null ? null : payload.headline.candidates.find((c) => c.id === candidateId);
  if (candidate === undefined) return NextResponse.json({ error: 'Unknown candidate' }, { status: 400 });
  if (candidate && titleLength(candidate.text) > TITLE_MAX) return NextResponse.json({ error: `Title too long: ${titleLength(candidate.text)} characters with the site name, ${TITLE_MAX} at most` }, { status: 400 });
  if ((candidate?.id ?? null) === payload.headline.approvedId) return NextResponse.json({ ok: true, changed: false });

  const now = new Date().toISOString();
  const headline = { ...payload.headline, approvedId: candidate?.id ?? null, approvedText: candidate?.text ?? null, approvedAt: candidate ? now : null, droppedText: null };
  const { error } = await svc.from('pulse_reports').update({ payload: { ...payload, headline }, updated_at: now }).eq('month', month);
  if (error) return NextResponse.json({ error: 'Write failed' }, { status: 500 });
  announceChange(month);
  // AD-1: the journal keeps the action only (the month and the candidate are no target type of the journal; no headline text is stored).
  return journaled(NextResponse.json({ ok: true, changed: true }), gate.user.id, { action: candidate ? 'pulse.headline.approve' : 'pulse.headline.clear' });
}

// ADMIN-1: a method this route does not implement is the admin 404 too (Next would answer 405 and name the real ones).
export const GET = adminNotFound;
export const PUT = adminNotFound;
export const PATCH = adminNotFound;
export const DELETE = adminNotFound;
export const HEAD = adminNotFound;
export const OPTIONS = adminNotFound;
