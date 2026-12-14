// POST /api/community/onboard (S13 to S16, corrections 5): age and rules, once per person. The age is locked server side
// (`age_locked` on a second call). Under 13 starts the existing passport deletion (owner decision O-2).
import { startUnder13Deletion } from '@/lib/community/server/deletion';
import { route } from '@/lib/community/server/route';
import { onboardBody } from '@/lib/community/server/bodies';

export const dynamic = 'force-dynamic';


export const POST = route({ auth: 'user', body: onboardBody }, async (c) => {
  const b = c.body;
  const r = await c.svc.call('cm_onboard', {
    p_actor: c.user!.id, p_birth_ym: b.birth_ym, p_rules_version: b.rules_version,
    p_bell_mentions: b.bell_mentions ?? null, p_digest_weekly: b.digest_weekly ?? null,
  });
  if (r.start_deletion) await startUnder13Deletion(c.user!.id, c.site);
  // `next` is where the client goes: nothing for a locked fan (the locked screen S16 is shown), else the page the fan came for.
  return { band: r.band, locked: r.locked, start_deletion: r.start_deletion, next: null };
});
