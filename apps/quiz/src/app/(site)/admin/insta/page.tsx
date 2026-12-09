import { WeekCalendar } from '@/components/admin/insta/WeekCalendar';
import { addDays, buildWeek, isoDay, parseWeek, toCard } from '@/components/admin/insta/week';
import { MONTHS_FR } from '@/components/admin/insta/labels';
import { instaDb, instaLive, listPosts, listSlots } from '@/lib/insta/store';

import { pageGate } from './gate';

export const dynamic = 'force-dynamic';

const fmt = (d: Date): string => `${d.getUTCDate()} ${MONTHS_FR[d.getUTCMonth()]}`;

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ week?: string }> }): Promise<React.ReactElement> {
  await pageGate();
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
