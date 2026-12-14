// POST /api/community/posts/[id]/pin: staff pin or unpin a post of their space (`cm_post_pin`, body { on }). Staff with a verified second step
// (aal2). Not a `cm_mod_act` action (R-C-6). The RPC checks the staff role of the post's space and the 3 pinned posts maximum.
import { pinBody } from '@/lib/community/server/bodies';
import { fail, idParam, route } from '@/lib/community/server/route';

export const dynamic = 'force-dynamic';

export const POST = route({ auth: 'user', body: pinBody }, async (c) => {
  const id = idParam(c.params.id);
  if (id === null) return fail('bad_shape');
  if (c.user!.aal !== 'aal2') return fail('aal2_required');
  return c.svc.call('cm_post_pin', { p_actor: c.user!.id, p_post: id, p_on: c.body.on });
});
