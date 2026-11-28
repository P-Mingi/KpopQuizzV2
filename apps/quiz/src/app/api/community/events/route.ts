// POST /api/community/events: staff (aal2) create or change an event (one open event room per space). Reads: `cm_list_events`.
// Everyone who is not staff gets 404 (the console never leaks that it exists).
import { eventBody } from '@/lib/community/server/bodies';
import { fail, route } from '@/lib/community/server/route';

export const dynamic = 'force-dynamic';

export const GET = route({ auth: 'anyone' }, async (c) => {
  const sp = c.req.nextUrl.searchParams;
  const space = sp.get('space');
  if (space !== null && !/^[0-9]{1,12}$/.test(space)) return fail('bad_shape');
  return c.read.call('cm_list_events', space ? { p_space: Number(space) } : { p_site: c.site });
});

export const POST = route({ auth: 'user', body: eventBody }, async (c) => {
  const state = await c.read.call('cm_viewer_state', { p_site: c.site });
  if (!state.is_staff) return fail('not_found');
  if (c.user!.aal !== 'aal2') return fail('aal2_required');
  const b = c.body;
  return c.svc.call('cm_event_upsert', {
    p_actor: c.user!.id, p_space: b.space, p_event: b.id ?? null, p_kind: b.kind, p_title: b.title, p_body: b.body ?? null,
    p_starts_at: b.starts_at, p_ends_at: b.ends_at, p_channel: b.channel ?? null, p_live_room_code: b.live_room_code ?? null, p_status: b.status ?? 'scheduled',
    // R-C-22 and R-C-23: the spoiler option of the room the event opens, and the note a cancel leaves (each only when the body sends it).
    ...(b.spoiler_room !== undefined ? { p_spoiler_room: b.spoiler_room } : {}), ...(b.cancel_note !== undefined ? { p_cancel_note: b.cancel_note } : {}),
  });
});
