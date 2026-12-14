// Shared loaders of the console tabs (client side, adminApi only). Lane D (CMD).

import { adminApi } from '@/lib/community/mod-client';

import type { ApiResult } from '@/lib/community/mod-client';
import type { CmSiteFacts } from '@/lib/community/contract.types';

export interface HubInputs { kpop: CmSiteFacts | null; anime: CmSiteFacts | null; votes: number; mods: number; target: string | null; name: string }

/** The inputs of the Bunnyverse Lounge rule: both site Lounges' WAP, the hub votes and ready moderators of the hub request. */
export async function loadHubInputs(): Promise<ApiResult<HubInputs>> {
  const [k, a, h] = await Promise.all([adminApi.siteFacts('kpop'), adminApi.siteFacts('anime'), adminApi.requests('hub')]);
  if (!k.ok) return k;
  const row = h.ok ? h.data.rows[0] : undefined;
  return { ok: true, data: { kpop: k.data.facts, anime: a.ok ? a.data.facts : null, votes: row?.votes ?? 0, mods: row?.moderators_ready ?? 0, target: row?.target ?? null, name: row?.name ?? 'Bunnyverse Lounge' } };
}
