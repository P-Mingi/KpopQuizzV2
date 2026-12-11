import { WeekCalendar } from '@/components/admin/insta/WeekCalendar';
import { addDays, buildWeek, isoDay, parseWeek, toCard } from '@/components/admin/insta/week';
import { MONTHS_FR } from '@/components/admin/insta/labels';
import { instaDb, instaLive, listPosts, listSlots } from '@/lib/insta/store';

import { notFound } from 'next/navigation';

import { Shell } from '@/components/admin/insta/Shell';
import { requireAdmin } from '@/lib/admin/guard';
import { instaEnabled } from '@/lib/insta/flags';

export const dynamic = 'force-dynamic';

const fmt = (d: Date): string => `${d.getUTCDate()} ${MONTHS_FR[d.getUTCMonth()]}`;

async function CalendarPageBody({ searchParams }: { searchParams: Promise<{ week?: string }> }): Promise<React.ReactElement> {
  const { week } = await searchParams;
  const now = new Date();
  const start = parseWeek(week, now);
  const end = addDays(start, 7);
  const db = instaDb();
  if (!(await instaLive(db))) return <p className="text-sm text-secondary">Rien à afficher tant que le SQL 001 n&apos;est pas appliqué.</p>;
  const [slots, inWeek, proposals] = await Promise.all([
    listSlots(db),
    listPosts(db, { from: start.toISOString(), to: end.toISOString(), limit: 300 }),
    listPosts(db, { status: ['draft', 'to_approve'], limit: 100 }),
  ]);
  const cards = inWeek.filter((p) => p.status !== 'rejected').map(toCard);
  const tray = proposals.filter((p) => p.scheduled_at === null).map(toCard);
  return (
    <WeekCalendar
      days={buildWeek(start, slots, cards)}
      tray={tray}
      prevWeek={isoDay(addDays(start, -7))}
      nextWeek={isoDay(end)}
      thisWeek={isoDay(parseWeek(undefined, now))}
      rangeLabel={`${fmt(start)} au ${fmt(addDays(start, 6))}`}
    />
  );
}

// The guard of the admin lock first, with nothing read before it (admin-lock.static.test.ts); then the flag; the shell wraps the page.
export default async function CalendarPage(props: React.ComponentProps<typeof CalendarPageBody>): Promise<React.ReactElement> {
  await requireAdmin();
  if (!instaEnabled()) notFound();
  return (
    <Shell>
      <CalendarPageBody {...props} />
    </Shell>
  );
}
