// GET, POST /api/community/posts/[id]/comments. GET: top-level comments (50 by keyset, 3 children inline) or the children of one
// comment (`?parent=`). POST: a member comments or replies (a reply to level 3 attaches to level 3: the RPC decides the depth).
// A reply to a comment is one `cm_reply` notification and the `n` ping on `cm:u:{user}` (correction 8): the RPC returns it in `effects`.
import { commentBody } from '@/lib/community/server/bodies';
import { applyEffects } from '@/lib/community/server/effects';
import { fail, idParam, route } from '@/lib/community/server/route';
import { guardText, withFreshGifs } from '@/lib/community/server/writes';
import { COMMENT_SORTS } from '@/lib/community/types';

export const dynamic = 'force-dynamic';

export const GET = route({ auth: 'anyone' }, async (c) => {
  const id = idParam(c.params.id);
  if (id === null) return fail('bad_shape');
  const sp = c.req.nextUrl.searchParams;
  const cursor = sp.get('cursor');
  const parent = sp.get('parent');
  const sort = sp.get('sort') ?? 'top';
  if (!(COMMENT_SORTS as readonly string[]).includes(sort) || (cursor !== null && cursor.length > 200) || (parent !== null && idParam(parent) === null)) return fail('bad_shape');
  if (parent !== null) return c.read.call('cm_comment_children', { p_parent: Number(parent), p_cursor: cursor, p_limit: 50 });
  return c.read.call('cm_post_comments', { p_post: id, p_sort: sort as 'top', p_cursor: cursor, p_limit: 50 });
});

export const POST = route({ auth: 'user', body: commentBody }, async (c) => {
  const id = idParam(c.params.id);
  if (id === null) return fail('bad_shape');
  const b = c.body;
  if (b.body === undefined && b.gif === undefined) return fail('body_invalid');
  const post = await c.read.call('cm_get_post', { p_post: id });
  if (!post) return fail('not_found');
  // A GIF-only comment is filtered too: its alt text is text (security review F1).
  const g = (b.body || b.gif?.alt) ? await guardText(c, { spaceId: post.space_id, text: [b.body ?? '', b.gif?.alt ?? ''].join('\n'), channel: 'comment' }) : { hold: null, flag: null, care: false };
  if ('response' in g) return g.response;
  const r = await withFreshGifs(b.gif ? [b.gif] : [], () => c.svc.call('cm_comment', {
    p_actor: c.user!.id, p_post: id, p_parent: b.parent_id ?? null, p_body: b.body ?? null, p_gif: b.gif ? { p: b.gif.p, id: b.gif.id, ...(b.gif.alt !== undefined ? { alt: b.gif.alt } : {}), ...(b.gif.spoiler !== undefined ? { spoiler: b.gif.spoiler } : {}) } : null, p_hold: g.hold, p_flag: g.flag,
  }));
  await applyEffects(r.effects);
  return { comment: r.comment, held: r.held, post_comment_count: r.post_comment_count, care: g.care };
});
