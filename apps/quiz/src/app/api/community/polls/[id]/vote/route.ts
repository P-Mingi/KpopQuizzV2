// POST /api/community/polls/[id]/vote: one vote per member, no change. The result carries no numbers under 5 votes (the RPC applies the floor).
import { voteBody } from '@/lib/community/server/bodies';
import { fail, idParam, route } from '@/lib/community/server/route';

export const dynamic = 'force-dynamic';

export const POST = route({ auth: 'user', body: voteBody }, async (c) => {
  const id = idParam(c.params.id);
  if (id === null) return fail('bad_shape');
  return c.svc.call('cm_poll_vote', { p_actor: c.user!.id, p_poll: id, p_option_id: c.body.option_id });
});
