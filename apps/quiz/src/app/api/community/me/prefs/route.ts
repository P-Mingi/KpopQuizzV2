// PATCH /api/community/me/prefs (correction 5): the alerts, the GIF autoplay switch, and the notification mode of one space.
import { fail, route } from '@/lib/community/server/route';
import { bool, int, obj, oneOf, opt } from '@/lib/community/server/cm-shape';

export const dynamic = 'force-dynamic';

const body = obj({ bell_mentions: opt(bool), digest_weekly: opt(bool), gif_autoplay: opt(bool), space: opt(int({ min: 1 })), space_notif: opt(oneOf(['mentions', 'none'] as const)) });

export const PATCH = route({ auth: 'user', body }, async (c) => {
  const b = c.body;
  const hasField = b.bell_mentions !== undefined || b.digest_weekly !== undefined || b.gif_autoplay !== undefined || (b.space !== undefined && b.space_notif !== undefined);
  // `space` and `space_notif` go together; an empty change is a bad shape, never a silent no-op.
  if (!hasField || (b.space === undefined) !== (b.space_notif === undefined)) return fail('bad_shape');
  return c.svc.call('cm_set_prefs', {
    p_actor: c.user!.id,
    p_bell_mentions: b.bell_mentions ?? null, p_digest_weekly: b.digest_weekly ?? null, p_gif_autoplay: b.gif_autoplay ?? null,
    p_space: b.space ?? null, p_space_notif: b.space_notif ?? null,
  });
});
