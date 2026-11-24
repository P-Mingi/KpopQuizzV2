// GET, POST /api/community/requests: the request board of this site (real numbers, the floors are applied by the page) and a vote.
// POST: an eligible voter (account 7 days old, at most 3 active votes per site).
import { requestBody } from '@/lib/community/server/bodies';
import { route } from '@/lib/community/server/route';

export const dynamic = 'force-dynamic';

export const GET = route({ auth: 'anyone' }, async (c) => c.read.call('cm_request_board', { p_site: c.site }));

export const POST = route({ auth: 'user', body: requestBody }, async (c) =>
  c.svc.call('cm_vote_request', { p_actor: c.user!.id, p_site: c.site, p_target: c.body.target, p_on: c.body.on, p_would_mod: c.body.would_moderate ?? false }));
