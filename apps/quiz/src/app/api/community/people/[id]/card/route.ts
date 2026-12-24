// GET /api/community/people/[id]/card?space=: the public profile card of a member (S18) from `cm_profile_card` (R-C-3). Anyone; the read redacts
// (the bio key is always null, whatever the age; nothing for a banned, Team or unknown account: 404). Request R-C-19 asks lane A to print this row in CONTRACT.md section 6.
import { fail, route } from '@/lib/community/server/route';

export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const GET = route({ auth: 'anyone' }, async (c) => {
  const id = c.params.id ?? '';
  if (!UUID.test(id)) return fail('bad_shape');
  const sp = c.req.nextUrl.searchParams.get('space');
  if (sp !== null && !/^[0-9]{1,12}$/.test(sp)) return fail('bad_shape');
  const card = await c.read.call('cm_profile_card', { p_user: id, p_space: sp === null ? null : Number(sp) });
  // kq-guardian 24/12: the route drops the bio itself, so the card is the same at every age even before CM-PC01-card.sql reaches the database.
  return card ? { card: { ...card, bio: null } } : fail('not_found');
});
