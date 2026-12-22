// PATCH, DELETE /api/community/comments/[id]: the author edits within 60 minutes (`edit_window`), or deletes (a tombstone keeps the replies).
import { editBody } from '@/lib/community/server/bodies';
import { applyEffects } from '@/lib/community/server/effects';
import { fail, idParam, route } from '@/lib/community/server/route';
import { guardText } from '@/lib/community/server/writes';

export const dynamic = 'force-dynamic';

export const PATCH = route({ auth: 'user', body: editBody }, async (c) => {
  const id = idParam(c.params.id);
  if (id === null) return fail('bad_shape');
  // The space of the comment (for the tier and the names of the filter) comes from its post when the client names it; the text is filtered either way.
  const post = c.body.post_id !== undefined ? await c.read.call('cm_get_post', { p_post: c.body.post_id }).catch(() => null) : null;
  const g = c.body.body ? await guardText(c, { spaceId: post?.space_id ?? null, text: c.body.body, channel: 'comment' }) : { hold: null, flag: null, care: false };
  if ('response' in g) return g.response;
  // A hold is refused by the RPC (422 edit_held), a flag files a filter report (CONTRACT.md decision 32).
  const r = await c.svc.call('cm_comment_edit', { p_actor: c.user!.id, p_comment: id, p_body: c.body.body, p_remove_gif: c.body.remove_gif ?? false, p_hold: g.hold, p_flag: g.flag });
  return { comment: r.comment, care: g.care };
});

export const DELETE = route({ auth: 'user' }, async (c) => {
  const id = idParam(c.params.id);
  if (id === null) return fail('bad_shape');
  const r = await c.svc.call('cm_comment_delete', { p_actor: c.user!.id, p_comment: id });
  await applyEffects(undefined);
  return r;
});
