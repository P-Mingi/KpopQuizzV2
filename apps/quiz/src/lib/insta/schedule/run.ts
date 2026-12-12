// INSTA-1 lane D: the weekly scheduler. Reads (PlanSources), plans (planWeek, pure), then inserts the drafts. Idempotent: every draft has a dedupe_key,
// so a second run (or two at once) inserts nothing twice; an idea becomes a draft once. It writes drafts and one insta_log line, nothing else.
// Nothing is approved here: the owner (or, after the first 4 weeks, the per-type automatic mode for quiz and Kpopdle) moves a draft on.
import { listPosts, listSlots, getSettings, insertPost, logRun, setIdeaStatus } from '../store';

import { nextWeekStart, planWeek } from './plan';

import type { Db } from '../store';
import type { Plan } from './plan';
import type { PlanSources } from './types';

export interface SchedulerResult {
  weekStart: string;
  created: number;
  already: number;
  skipped: Record<string, number>;
}

const DAY = 86_400_000;

export async function runScheduler(d: { db: Db; sources: PlanSources; now: () => Date; runId: string }): Promise<SchedulerResult> {
  const now = d.now();
  const [settings, slots] = await Promise.all([getSettings(d.db), listSlots(d.db)]);
  const start = nextWeekStart(now);
  const from = start.toISOString().slice(0, 10);
  const days = Array.from({ length: 7 }, (_, i) => new Date(start.getTime() + i * DAY).toISOString().slice(0, 10));

  const [quizPools, birthdays, topGroups, debates, ideas, history] = await Promise.all([
    d.sources.quizPools(),
    d.sources.birthdays(from, 7),
    d.sources.topGroupSlugs(30),
    d.sources.debateQuestions(),
    d.sources.acceptedIdeas(),
    listPosts(d.db, { postType: ['quiz', 'debate'], limit: 500 }),
  ]);
  const kpopdle = new Map<string, Awaited<ReturnType<PlanSources['kpopdleDay']>>>();
  const wantsKpopdle = slots.some((s) => s.enabled && s.post_type === 'kpopdle');
  if (wantsKpopdle) for (const day of days) kpopdle.set(day, await d.sources.kpopdleDay(day));

  const plan: Plan = planWeek({ now, slots, settings, quizPools, kpopdle, birthdays, topGroups, debates, ideas, history });

  let created = 0;
  let already = 0;
  for (const p of plan.posts) {
    const row = await insertPost(d.db, p.post);
    if (!row) { already += 1; continue; }
    created += 1;
    if (p.ideaId !== null) await setIdeaStatus(d.db, p.ideaId, 'accepted', row.id);
  }
  // Counts only: no caption, no name, no date of birth in the journal.
  await logRun(d.db, { runId: d.runId, kind: 'plan', outcome: 'ok', detail: { week: from, created, already, skipped: plan.skipped } });
  console.info('[insta] plan', { runId: d.runId, week: from, created, already });
  return { weekStart: plan.weekStart, created, already, skipped: plan.skipped };
}
