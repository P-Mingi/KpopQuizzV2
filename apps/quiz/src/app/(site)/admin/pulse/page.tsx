import { createServiceRoleClient } from '@/lib/supabase/server';
import { requireAdmin } from '@/lib/admin/guard';

import { PulseAdmin } from './pulse-admin';

import type { PulsePayload } from '@/lib/pulse/compute';

export const dynamic = 'force-dynamic';

export interface CitationRow {
  id: number;
  source: string;
  claim: string;
  url: string;
  as_of_date: string;
  active: boolean;
  ord: number;
}

export interface ReportRow {
  month: string;
  updated_at: string;
  fandom: string | null;
  plays: number;
  /** Version 2 reports only. */
  headline: NonNullable<PulsePayload['headline']> | null;
  review: NonNullable<PulsePayload['review']> | null;
}

/** The month a report is generated for: the one that just ended. */
function previousUtcMonth(): string {
  const now = new Date();
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export default async function PulseAdminPage(): Promise<React.ReactElement> {
  await requireAdmin();

  const svc = createServiceRoleClient();
  // Admin sees ALL citations (including inactive), which the public RLS hides.
  const [{ data: citeRows }, { data: reportRows }] = await Promise.all([
    svc.from('pulse_citations').select('id, source, claim, url, as_of_date, active, ord').order('ord').order('id'),
    svc.from('pulse_reports').select('month, updated_at, payload').order('month', { ascending: false }),
  ]);

  const citations = (citeRows ?? []) as CitationRow[];
  const reports: ReportRow[] = ((reportRows ?? []) as Array<{ month: string; updated_at: string; payload: PulsePayload }>).map((r) => ({
    month: r.month,
    updated_at: r.updated_at,
    fandom: r.payload?.fandom?.name ?? null,
    plays: r.payload?.community?.plays ?? 0,
    headline: r.payload?.headline ?? null,
    review: r.payload?.review ?? null,
  }));

  return <PulseAdmin citations={citations} reports={reports} defaultMonth={previousUtcMonth()} />;
}
