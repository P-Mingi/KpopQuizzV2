// PATCH, DELETE /api/community/comments/[id]: the author edits within 60 minutes (`edit_window`), or deletes (a tombstone keeps the replies).
import { editBody } from '@/lib/community/server/bodies';
import { applyEffects } from '@/lib/community/server/effects';
import { fail, idParam, route } from '@/lib/community/server/route';
import { guardText } from '@/lib/community/server/writes';

export const dynamic = 'force-dynamic';

export const PATCH = route({ auth: 'user', body: editBody }, async (c) => {
  const id = idParam(c.params.id);
  if (id === null) return fail('bad_shape');
  const g = c.body.body ? await guardText(c, { spaceId: null, text: c.body.body, channel: 'comment' }) : { hold: null, flag: null, care: false };
  if ('response' in g) return g.response;
  const r = await c.svc.call('cm_comment_edit', { p_actor: c.user!.id, p_comment: id, p_body: c.body.body, p_remove_gif: c.body.remove_gif ?? false });
  return { comment: r.comment, care: g.care };
});

export const DELETE = route({ auth: 'user' }, async (c) => {
  const id = idParam(c.params.id);
  if (id === null) return fail('bad_shape');
  const r = await c.svc.call('cm_comment_delete', { p_actor: c.user!.id, p_comment: id });
  await applyEffects(undefined);
  return r;
});
