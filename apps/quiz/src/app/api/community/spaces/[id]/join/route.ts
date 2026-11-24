// POST /api/community/spaces/[id]/join: `cm_join`, or `cm_redeem_invite` when the fan sends a code (an invite-only beta).
// Anime and hub spaces: the site stamp (`ensure_membership`) is made first with the fan's own client (lib/passport/membership.ts).
import { sha256Hex } from '@/lib/community/server/invite';
import { fail, idParam, route } from '@/lib/community/server/route';
import { applyEffects } from '@/lib/community/server/effects';
import { ensureMembershipForWrite } from '@/lib/passport/membership';
import { obj, opt, str } from '@/lib/community/server/cm-shape';

import type { RpcClient } from '@/lib/passport/xp';
import type { SiteId } from '@/lib/site/types';

export const dynamic = 'force-dynamic';

const body = obj({ invite_code: opt(str({ min: 4, max: 64, re: /^[A-Za-z0-9-]+$/ })) });

async function stamp(site: SiteId): Promise<void> {
  if (site === 'kpop') return;
  try {
    const { createServerClient } = await import('@/lib/supabase/server');
    await ensureMembershipForWrite((await createServerClient()) as unknown as RpcClient, site);
  } catch {
    // fail soft, like every other stamp: cm_join answers `no_stamp` when it really is missing
  }
}

export const POST = route({ auth: 'user', body, optionalBody: true }, async (c) => {
  const id = idParam(c.params.id);
  if (id === null) return fail('bad_shape');
  const spaceSite = c.site;
  await stamp(spaceSite);
  const code = c.body.invite_code;
  const r = code
    ? await c.svc.call('cm_redeem_invite', { p_actor: c.user!.id, p_code_hash: await sha256Hex(code) })
    : await c.svc.call('cm_join', { p_actor: c.user!.id, p_space: id });
  await applyEffects(r.effects);
  return r;
});
