'use client';

// Owner console, tab Stats (board S32 state 4): the KPIs of plan 13.3 with denominators, windows, both targets and a status, exact
// numbers for the owner. Under a floor the wording replaces the number. Rows come from lib/community/kpis.ts. Lane D (CMD).

import { useState } from 'react';

import { SITE_NAME, reversalTotals } from '@/lib/community/console-view';
import { KPI_FLOORS, buildKpis, extrasFromRows, windowLabel } from '@/lib/community/kpis';
import { adminApi } from '@/lib/community/mod-client';

import { Btn, Chip, Heading, Loaded, Table, tdCls, trCls } from './ui';
import { useLoad } from './use-load';

import type { KpiExtras, KpiInput, KpiRow } from '@/lib/community/kpis';
import type { ApiResult } from '@/lib/community/mod-client';
import type { CmAdminSpace, CmSiteFacts, CmStatsRow, CmStaffRowView } from '@/lib/community/contract.types';

export type StatsSite = 'kpop' | 'anime' | 'network';
export interface StatsData { site: StatsSite; from: string; to: string; input: KpiInput }
export interface StatsTabProps { initial?: StatsData; site?: StatsSite; extras?: KpiExtras }

const DAY = 86_400_000;
const iso = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

async function loadStats(site: StatsSite, extras: KpiExtras | undefined): Promise<ApiResult<StatsData>> {
  const to = iso(Date.now() - DAY);
  const from = iso(Date.parse(to) - 6 * DAY);
  const from30 = iso(Date.parse(to) - 29 * DAY);
  const sites: Array<'kpop' | 'anime'> = site === 'network' ? ['kpop', 'anime'] : [site];
  const per = await Promise.all(sites.map(async (s) => ({ f: await adminApi.siteFacts(s), r7: await adminApi.stats(s, from, to), r30: await adminApi.stats(s, from30, to) })));
  const staff = await adminApi.staff();
  for (const p of per) {
    if (!p.f.ok) return p.f;
    if (!p.r7.ok) return p.r7;
    if (!p.r30.ok) return p.r30;
  }
  const facts: CmSiteFacts[] = per.map((p) => (p.f.ok ? p.f.data.facts : (null as never)));
  const spaces: CmAdminSpace[] = per.flatMap((p) => (p.f.ok ? p.f.data.spaces : []));
  const rows7: CmStatsRow[] = per.flatMap((p) => (p.r7.ok ? p.r7.data.rows : []));
  const rows30: CmStatsRow[] = per.flatMap((p) => (p.r30.ok ? p.r30.data.rows : []));
  const staffRows: CmStaffRowView[] = staff.ok ? staff.data.staff : [];
  return {
    ok: true,
    data: {
      site, from, to,
      input: { scale: site === 'anime' ? 'anime' : 'kpop', week: 4, wapLastWeek: facts.reduce((n, f) => n + f.wap_last_week, 0), rows7, rows30, appeals: reversalTotals(staffRows), spaces, extras: { ...extrasFromRows(rows7, rows30), ...(extras ?? {}) } },
    },
  };
}

export function StatsView({ data }: { data: StatsData }): React.ReactElement {
  const kpis: KpiRow[] = buildKpis(data.input);
  const year = data.to.slice(0, 4);
  return (
    <div>
      <p className="mb-3 font-semibold text-primary">Stats {'·'} week of {windowLabel(data.from, data.to)} {year}</p>
      <Table caption="KPIs of the community" head={['KPI', 'Now', 'Denominator and window', 'Week 4 target', 'Week 12 target', 'Status']}>
        {kpis.map((k) => (
          <tr key={k.id} className={trCls}>
            <th scope="row" className={`${tdCls} text-left font-semibold`}>{k.name}</th>
            <td className={`${tdCls} ${k.replaced ? 'text-xs font-semibold text-secondary' : 'text-base font-extrabold'}`} data-kpi={k.id}>{k.value}</td>
            <td className={`${tdCls} text-xs text-secondary`}>{k.denominator}</td>
            <td className={tdCls}>{k.week4}</td>
            <td className={tdCls}>{k.week12}</td>
            <td className={tdCls}><Chip tone={k.status === 'on_track' ? 'ok' : k.status === 'below' ? 'warn' : 'neutral'}>{k.statusLabel}</Chip></td>
          </tr>
        ))}
      </Table>
      <p className="mt-3 text-xs text-secondary">Exact numbers, owner only. Public pages use the floors of the plan: D7 from {KPI_FLOORS.d7Joiners} joiners, appeal reversals from {KPI_FLOORS.reversalAppeals} appeals. WAP is never a public headline.</p>
    </div>
  );
}

function StatsBody({ site, initial, extras }: { site: StatsSite; initial?: StatsData | undefined; extras?: KpiExtras | undefined }): React.ReactElement {
  const load = useLoad(() => loadStats(site, extras), initial);
  return (
    <Loaded loading={load.loading} error={load.error}>
      {load.data ? <StatsView data={load.data} /> : null}
    </Loaded>
  );
}

export function StatsTab({ initial, site: siteIn = 'kpop', extras }: StatsTabProps): React.ReactElement {
  const [site, setSite] = useState<StatsSite>(initial?.site ?? siteIn);
  const opts: ReadonlyArray<{ id: StatsSite; label: string }> = [{ id: 'kpop', label: SITE_NAME.kpop }, { id: 'anime', label: SITE_NAME.anime }, { id: 'network', label: 'Network' }];
  return (
    <div>
      <Heading
        sub="The KPIs of the plan, each with its denominator and window."
        right={
          <div role="group" aria-label="Site" className="flex gap-1">
            {opts.map((o) => <Btn key={o.id} small aria-pressed={site === o.id} tone={site === o.id ? 'primary' : 'ghost'} onClick={() => setSite(o.id)}>{o.label}</Btn>)}
          </div>
        }
      >
        Stats
      </Heading>
      <StatsBody key={site} site={site} initial={initial && initial.site === site ? initial : undefined} extras={extras} />
    </div>
  );
}
