import Link from 'next/link';

import { CHIP, H2, HINT } from '@/components/admin/insta/ui';
import { LANE_FR, STATUS_FR, TYPE_FR } from '@/components/admin/insta/labels';
import { instantLabel, toCard } from '@/components/admin/insta/week';
import { instaDb, instaLive, listPosts } from '@/lib/insta/store';

import { notFound } from 'next/navigation';

import { Shell } from '@/components/admin/insta/Shell';
import { requireAdmin } from '@/lib/admin/guard';
import { instaEnabled } from '@/lib/insta/flags';

import type { PostStatus } from '@/lib/insta/contract';

export const dynamic = 'force-dynamic';

const TABS: ReadonlyArray<{ key: string; label: string; statuses: readonly PostStatus[] }> = [
  { key: 'draft', label: 'Brouillons', statuses: ['draft'] },
  { key: 'to_approve', label: 'À approuver', statuses: ['to_approve'] },
  { key: 'scheduled', label: 'Programmés', statuses: ['scheduled'] },
  { key: 'published', label: 'Publiés', statuses: ['published', 'published_by_hand'] },
  { key: 'failed', label: 'Échecs', statuses: ['failed'] },
  { key: 'rejected', label: 'Rejetés', statuses: ['rejected'] },
];

async function QueuePageBody({ searchParams }: { searchParams: Promise<{ s?: string }> }): Promise<React.ReactElement> {
  const { s } = await searchParams;
  const tab = TABS.find((t) => t.key === s) ?? TABS[1]!;
  const db = instaDb();
  if (!(await instaLive(db))) return <p className="text-sm text-secondary">Rien à afficher tant que le SQL 001 n&apos;est pas appliqué.</p>;
  const all = await listPosts(db, { limit: 500 });
  const counts = new Map(TABS.map((t) => [t.key, all.filter((p) => t.statuses.includes(p.status)).length]));
  const rows = all.filter((p) => tab.statuses.includes(p.status)).sort((a, b) => (tab.key === 'published' ? (b.published_at ?? '').localeCompare(a.published_at ?? '') : (a.scheduled_at ?? '9').localeCompare(b.scheduled_at ?? '9') || a.id - b.id));
  return (
    <section aria-labelledby="queue-h" className="flex flex-col gap-3">
      <h2 id="queue-h" className={H2}>File</h2>
      <nav aria-label="Statuts" className="-mx-1 flex gap-1 overflow-x-auto pb-1">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={`/admin/insta/file?s=${t.key}`}
            aria-current={t.key === tab.key ? 'page' : undefined}
            className={`inline-flex min-h-[44px] shrink-0 items-center rounded-lg px-3 text-sm font-semibold ${t.key === tab.key ? 'bg-btn text-white' : 'border border-default bg-surface text-primary hover:bg-elevated'}`}
          >
            {t.label} ({counts.get(t.key)})
          </Link>
        ))}
      </nav>
      {rows.length === 0 ? (
        <p className={HINT}>Aucun post dans « {tab.label} ».</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {rows.map((p) => {
            const c = toCard(p);
            return (
              <li key={p.id} className="rounded-xl border border-default bg-surface p-3">
                <Link href={`/admin/insta/p/${p.id}`} className="text-base font-semibold text-primary underline-offset-2 hover:underline">{c.title}</Link>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <span className={CHIP}>{TYPE_FR[p.post_type]}</span>
                  <span className={CHIP}>{LANE_FR[p.lane]}</span>
                  <span className={CHIP}>{STATUS_FR[p.status]}</span>
                  {p.publish_mode === 'manual' && <span className={CHIP}>À la main</span>}
                  <span className={HINT}>{p.scheduled_at ? instantLabel(new Date(p.scheduled_at)) : 'sans créneau'}</span>
                </div>
                {p.last_error && <p className="mt-1 text-xs text-secondary">Dernière erreur : {p.last_error}</p>}
                {p.rejected_reason && <p className="mt-1 text-xs text-secondary">Motif : {p.rejected_reason}</p>}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

// The guard of the admin lock first, with nothing read before it (admin-lock.static.test.ts); then the flag; the shell wraps the page.
export default async function QueuePage(props: React.ComponentProps<typeof QueuePageBody>): Promise<React.ReactElement> {
  await requireAdmin();
  if (!instaEnabled()) notFound();
  return (
    <Shell>
      <QueuePageBody {...props} />
    </Shell>
  );
}
