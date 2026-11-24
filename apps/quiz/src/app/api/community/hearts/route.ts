// POST /api/community/hearts: one heart per fan on a post or a comment, exact counts.
import { heartBody } from '@/lib/community/server/bodies';
import { route } from '@/lib/community/server/route';

export const dynamic = 'force-dynamic';

export const POST = route({ auth: 'user', body: heartBody }, async (c) =>
  c.svc.call('cm_heart', { p_actor: c.user!.id, p_target_type: c.body.target_type, p_target_id: c.body.target_id, p_on: c.body.on }));
