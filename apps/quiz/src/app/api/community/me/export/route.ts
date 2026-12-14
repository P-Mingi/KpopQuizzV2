// GET /api/community/me/export: the fan's own community data as a JSON download (their posts, comments and messages, newest first, at most 2000 of
// each; `truncated` says one was cut). Signed in only. Limited to 3 an hour by the `export` bucket of `cm_rate_take` (R-C-7).
import { NextResponse } from 'next/server';

import { fail, route } from '@/lib/community/server/route';

export const dynamic = 'force-dynamic';

export const GET = route({ auth: 'user' }, async (c) => {
  const take = await c.svc.call('cm_rate_take', { p_actor: c.user!.id, p_bucket: 'export', p_window_s: 3600, p_max: 3 });
  if (take.retry_after > 0) return fail('rate_limited', { retry_after: take.retry_after, limit: 3 });
  const data = await c.svc.call('cm_my_export', { p_actor: c.user!.id });
  const res = NextResponse.json(data, { status: 200 });
  res.headers.set('Cache-Control', 'no-store');
  res.headers.set('Referrer-Policy', 'no-referrer');
  res.headers.set('Content-Disposition', 'attachment; filename="my-community-data.json"');
  return res;
});
