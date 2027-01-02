// KpopCards (lot 5): /kpopcards/idol/<name>, the page of an idol, unlocked by owning one of their cards, linked to the idol's quizzes on kpopquiz.org. Closed to search
// engines while the hub is private (an idol page depends on what the visitor owns). An unknown idol is a 404.
import { notFound } from 'next/navigation';

import { IdolView } from '@/components/cards/idol-view';
import { findIdol } from '@/lib/cards/kc-idol';
import { loadCatalog } from '@/lib/cards/ui-catalog';
import { buildSlim } from '@/lib/cards/ui-model';
import { robotsFor } from '@/lib/site/indexing';

import type { Metadata } from 'next';

// Open-ended values: rendered per request (as u/[username]), dynamicParams = true. Until 2027-01-02 the [site] layout set dynamicParams =
// false, which Next applies to the whole route, and an empty list of static params then answered every value with NoFallbackError (a 404;
// seen with next start on 2026-11-13). The layout no longer sets it; this shape stays the rule of the hub's open-ended pages.
export const dynamic = 'force-dynamic';
export const dynamicParams = true;

interface Props { params: Promise<{ name: string }> }

async function idolName(name: string): Promise<string | null> {
  const cat = await loadCatalog();
  return cat ? findIdol(buildSlim(cat), decodeURIComponent(name))?.name ?? null : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const n = await idolName((await params).name);
  if (!n) notFound();
  return { title: n, robots: robotsFor(false) };
}

export default async function KpopCardsIdolPage({ params }: Props): Promise<React.ReactElement> {
  const { name } = await params;
  if (!(await idolName(name))) notFound();
  return <IdolView slug={decodeURIComponent(name)} />;
}
