// GET /api/community/me/export: the fan's own community data as a JSON download (their posts, comments and messages, newest first, at most 2000 of
// each; `truncated` says one was cut; CM-6: and the direct messages they wrote, their friend requests and message settings). Signed in only. Limited to 3 an hour by the `export` bucket of `cm_rate_take` (R-C-7).
import { NextResponse } from 'next/server';

import { chatOn } from '@/lib/community/flags';
import { fail, route } from '@/lib/community/server/route';

export const dynamic = 'force-dynamic';

export const GET = route({ auth: 'user' }, async (c) => {
  const take = await c.svc.call('cm_rate_take', { p_actor: c.user!.id, p_bucket: 'export', p_window_s: 3600, p_max: 3 });
  if (take.retry_after > 0) return fail('rate_limited', { retry_after: take.retry_after, limit: 3 });
  const data = await c.svc.call('cm_my_export', { p_actor: c.user!.id });
  // CM-6: the fan's own direct messages, their friend requests and their message settings (kq-security condition 8). Only with the chat flag on
  // (kq-security L-1): with it off the export is today's, byte for byte, and never calls the DM SQL.
  let body: unknown = data;
  if (chatOn()) {
    const dm = await c.svc.call('cm_dm_export', { p_actor: c.user!.id });
    body = { ...data, direct_messages: dm.direct_messages, friend_requests: dm.friend_requests, message_preferences: dm.preferences };
  }
  const res = NextResponse.json(body, { status: 200 });
  res.headers.set('Cache-Control', 'no-store');
  res.headers.set('Referrer-Policy', 'no-referrer');
  res.headers.set('Content-Disposition', 'attachment; filename="my-community-data.json"');
  return res;
});
