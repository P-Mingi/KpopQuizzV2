// GET /api/community/spaces/[id]/members?q=: the mention search of a space (8 rows, members only; the RPC skips fans who blocked the viewer).
import { fail, idParam, route } from '@/lib/community/server/route';

export const dynamic = 'force-dynamic';

export const GET = route({ auth: 'user' }, async (c) => {
  const id = idParam(c.params.id);
  const q = (c.req.nextUrl.searchParams.get('q') ?? '').trim().toLowerCase();
  if (id === null || !/^[a-z0-9_]{0,30}$/.test(q)) return fail('bad_shape');
  return c.read.call('cm_member_search', { p_space: id, p_prefix: q });
});
