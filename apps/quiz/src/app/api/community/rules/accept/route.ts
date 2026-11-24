// POST /api/community/rules/accept (correction 6): an onboarded fan accepts a new rules version (S13 "We updated the rules").
import { route } from '@/lib/community/server/route';
import { rulesBody } from '@/lib/community/server/bodies';

export const dynamic = 'force-dynamic';

export const POST = route({ auth: 'user', body: rulesBody }, async (c) =>
  c.svc.call('cm_accept_rules', { p_actor: c.user!.id, p_version: c.body.version }));
