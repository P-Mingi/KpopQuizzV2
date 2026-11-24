// POST /api/community/invites/redeem: a code of an invite-only beta space.
import { sha256Hex } from '@/lib/community/server/invite';
import { applyEffects } from '@/lib/community/server/effects';
import { route } from '@/lib/community/server/route';
import { obj, str } from '@/lib/community/server/cm-shape';

export const dynamic = 'force-dynamic';

export const POST = route({ auth: 'user', body: obj({ code: str({ min: 4, max: 64, re: /^[A-Za-z0-9-]+$/ }) }) }, async (c) => {
  const r = await c.svc.call('cm_redeem_invite', { p_actor: c.user!.id, p_code_hash: await sha256Hex(c.body.code) });
  await applyEffects(r.effects);
  return r;
});
