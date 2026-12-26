import { NextResponse } from 'next/server';
import { journaled } from '@/lib/admin/journal';
import { adminNotFound } from '@/lib/admin/guard';

import { adminGate, generateTemplateDrafts } from '@/lib/editorial/admin-api';
import { checkDraftInput } from '@/lib/editorial/drafts';
import { createDraft } from '@/lib/editorial/pipeline';
import { quizPostAction } from '@/lib/editorial/quiz/admin-api';

import type { NextRequest } from 'next/server';

// /api/admin/editorial (V12 G9, SYSTEM.md 5.6). Admin only, behind the v12 flag,
// 503 not_live before any write until v12-g9-editorial.sql is applied.
//   GET   the queue: every draft (newest first, 200) and the editorial accounts
//   POST  { action: 'create', draft }   a draft written by the admin
//         { action: 'generate' }        template drafts from this week's real data
//         { action: 'import_quizzes' | 'approve_quizzes' | 'schedule_quizzes' | 'close_review_batch' }
//                                       the quiz lane (lib/editorial/quiz/admin-api.ts): only with EDITORIAL_QUIZ on and SQL 012
//                                       applied (503 quiz_not_live); with the flag off they are a bad_action like any unknown one
// A draft is never published from here: approve it with a date
// (PATCH /api/admin/editorial/<id>), the cron publishes it.
export const dynamic = 'force-dynamic';

export async function GET(): Promise<NextResponse> {
  const g = await adminGate();
  if (!g.ok) return g.res;
  try {
    const [drafts, accounts] = await Promise.all([g.store.listDrafts(200), g.store.accounts()]);
    return NextResponse.json({ ok: true, drafts, accounts });
  } catch {
    return NextResponse.json({ error: 'read_failed' }, { status: 500 });
  }
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const g = await adminGate();
  if (!g.ok) return g.res;
  let body: unknown;
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'bad_json' }, { status: 400 }); }
  const b = (body ?? {}) as { action?: unknown; draft?: unknown };
  try {
    if (b.action === 'generate') {
      return journaled(NextResponse.json({ ok: true, ...(await generateTemplateDrafts(g.store, Date.now())) }), g.adminId, { action: 'editorial.generate' });
    }
    if (b.action === 'create') {
      const c = checkDraftInput(b.draft);
      if (!c.ok) return NextResponse.json({ error: c.error }, { status: 400 });
      const r = await createDraft(g.store, c.value, { adminId: g.adminId });
      if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
      return journaled(NextResponse.json({ ok: true, draft: r.value }), g.adminId, { action: 'editorial.create', type: 'draft', id: r.value.id });
    }
    const quiz = await quizPostAction((body ?? {}) as Record<string, unknown>, g.adminId);
    if (quiz) return journaled(quiz, g.adminId, { action: `editorial.quiz_${String(b.action)}` });
    return NextResponse.json({ error: 'bad_action' }, { status: 400 });
  } catch (err) {
    console.error('[admin/editorial] failed:', err instanceof Error ? err.message : err);
    return NextResponse.json({ error: 'write_failed' }, { status: 500 });
  }
}

// ADMIN-1: a method this route does not implement is the admin 404 too (Next would answer 405 and name the real ones).
export const PUT = adminNotFound;
export const PATCH = adminNotFound;
export const DELETE = adminNotFound;
export const HEAD = adminNotFound;
export const OPTIONS = adminNotFound;
