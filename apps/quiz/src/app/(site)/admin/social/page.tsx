import { notFound } from 'next/navigation';

import { addDays, isoDay, parseWeek } from '@/components/admin/insta/week';
import { ImportPanel } from '@/components/admin/social/ImportPanel';
import { SocialBoard } from '@/components/admin/social/SocialBoard';
import { toCard } from '@/components/admin/social/types';
import { requireAdmin } from '@/lib/admin/guard';
import { autopublish, socialSite } from '@/lib/social/flags';
import { listWindow, socialDb, socialLive } from '@/lib/social/store';

export const dynamic = 'force-dynamic';

const dayFr = (d: Date): string => new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' }).format(d);

async function SocialPageBody({ searchParams }: { searchParams: Promise<{ week?: string }> }): Promise<React.ReactElement> {
  const { week } = await searchParams;
  const now = new Date();
  const start = parseWeek(week, now);
  const end = addDays(start, 7);
  const db = socialDb();
  const live = await socialLive(db).catch(() => false);
  // The week runs Monday 00:00 UTC to the next Monday; the cards show Paris time.
  const posts = live ? (await listWindow(db, start.toISOString(), end.toISOString())).map((r) => toCard(r, now)) : [];
  return (
    <SocialBoard
      live={live}
      posts={posts}
      autopublishAsked={autopublish().requested}
      title={`Social : semaine du ${dayFr(start)}`}
      prevWeek={isoDay(addDays(start, -7))}
      nextWeek={isoDay(end)}
      thisWeek={isoDay(parseWeek(undefined, now))}
      importPanel={live ? <ImportPanel /> : null}
    />
  );
}

// SOCIAL-1 S1b. The guard of the admin lock first, with nothing read before it (admin-lock.static.test.ts); then the site: kpopquiz.org only.
export default async function SocialPage(props: React.ComponentProps<typeof SocialPageBody>): Promise<React.ReactElement> {
  await requireAdmin();
  if (!socialSite()) notFound();
  return <SocialPageBody {...props} />;
}
