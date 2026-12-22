// POST /api/community/events/[id]/remind: a reminder 15 minutes before (a toggle). The count shows from 5 (floors.ts).
import { fail, idParam, route } from '@/lib/community/server/route';
import { remindBody } from '@/lib/community/server/bodies';

export const dynamic = 'force-dynamic';

export const POST = route({ auth: 'user', body: remindBody, optionalBody: true }, async (c) => {
  const id = idParam(c.params.id);
  if (id === null) return fail('bad_shape');
  return c.svc.call('cm_event_remind', { p_actor: c.user!.id, p_event: id, p_on: (c.body as { on?: boolean }).on ?? true });
});
