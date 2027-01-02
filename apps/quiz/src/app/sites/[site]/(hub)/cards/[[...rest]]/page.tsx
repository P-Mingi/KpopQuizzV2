// KpopCards: the old addresses. Bunnyverse Cards became KpopCards at /kpopcards, so /cards and every sub-path (binder, help, report, c/<num> ...) redirect there,
// permanently (308), the query kept (?card=BV1-0042 of the report form). Unknown sub-paths go to the lobby. NET_CARDS off: 404 before this page (the route map).
import { permanentRedirect } from 'next/navigation';

import { oldCardsTarget } from '@/lib/cards/kc-paths';

// Open-ended values: rendered per request (as u/[username]), dynamicParams = true. Until 2027-01-02 the [site] layout set dynamicParams =
// false, which Next applies to the whole route, and an empty list of static params then answered every value with NoFallbackError (a 404;
// seen with next start on 2026-11-13). The layout no longer sets it; this shape stays the rule of the hub's open-ended pages.
export const dynamic = 'force-dynamic';
export const dynamicParams = true;

interface Props { params: Promise<{ rest?: string[] }>; searchParams: Promise<Record<string, string | string[] | undefined>> }

export default async function OldCardsRedirect({ params, searchParams }: Props): Promise<never> {
  const [{ rest }, q] = await Promise.all([params, searchParams]);
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) for (const x of Array.isArray(v) ? v : v === undefined ? [] : [v]) qs.append(k, x);
  const target = oldCardsTarget(rest ?? []);
  permanentRedirect(qs.size ? `${target}?${qs.toString()}` : target);
}
