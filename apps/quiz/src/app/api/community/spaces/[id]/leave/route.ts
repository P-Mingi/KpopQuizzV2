// POST /api/community/spaces/[id]/leave: `cm_leave` (a sole space admin cannot leave: `last_admin`).
import { fail, idParam, route } from '@/lib/community/server/route';

export const dynamic = 'force-dynamic';

export const POST = route({ auth: 'user' }, async (c) => {
  const id = idParam(c.params.id);
  if (id === null) return fail('bad_shape');
  return c.svc.call('cm_leave', { p_actor: c.user!.id, p_space: id });
});
