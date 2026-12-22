// GET, POST /api/community/blocks: mute or block a fan, network-wide (the fan is never told). GET: the two lists of Settings.
import { blocksBody } from '@/lib/community/server/bodies';
import { route } from '@/lib/community/server/route';

export const dynamic = 'force-dynamic';

export const GET = route({ auth: 'user' }, async (c) => c.read.call('cm_my_blocks', {}));

export const POST = route({ auth: 'user', body: blocksBody }, async (c) =>
  c.svc.call('cm_block', { p_actor: c.user!.id, p_other: c.body.other, p_kind: c.body.kind, p_on: c.body.on }));
