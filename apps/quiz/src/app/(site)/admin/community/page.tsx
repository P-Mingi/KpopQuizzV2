import { notFound } from 'next/navigation';

import { ConsoleTabBody } from '@/components/community/cm/staff/console';
import { ConsoleShell } from '@/components/community/cm/staff/console/shell';
import { requireAdmin } from '@/lib/admin/guard';
import { parseTab } from '@/lib/community/console-view';
import { communityOn, gifsOn } from '@/lib/community/flags';

import type { Metadata } from 'next';

// The owner console of the community (boards S29 to S32): spaces, roles, unlock queue, filters, escalations, appeals, sanctions, stats
// and, with the GIFs flag, GIFs. The tab is the `?tab=` query. The admin lock comes first (404 for anyone but a listed admin at aal2),
// then the community flag (404 when off). Each tab is a client component that calls /api/admin/community/* through adminApi.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Community | Admin | KpopQuiz',
  robots: { index: false, follow: false },
};

interface PageProps {
  searchParams: Promise<{ tab?: string | string[]; new?: string | string[] }>;
}

export default async function AdminCommunityPage({ searchParams }: PageProps): Promise<React.ReactElement> {
  await requireAdmin();
  if (!communityOn()) notFound();
  const sp = await searchParams;
  const gifs = gifsOn();
  const tab = parseTab(sp.tab, gifs);
  const prefill = Array.isArray(sp.new) ? sp.new[0] : sp.new;
  return (
    <ConsoleShell tab={tab} gifsOn={gifs}>
      <ConsoleTabBody tab={tab} prefill={prefill} />
    </ConsoleShell>
  );
}
