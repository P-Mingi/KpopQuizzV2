// GET, PATCH, DELETE /api/community/posts/[id]. GET: anyone (a held post only to its author, a removed one is a tombstone).
// PATCH and DELETE: the author. A material change of a featured post, or its deletion, is announced to IndexNow (plan 10).
import { validateDoc } from '@/lib/community/doc-schema';
import { postEditBody } from '@/lib/community/server/bodies';
import { applyEffects } from '@/lib/community/server/effects';
import { fail, idParam, route } from '@/lib/community/server/route';
import { guardText, withFreshGifs } from '@/lib/community/server/writes';
import { queueIndexNow } from '@/lib/community/seo/outbox';
import { postPath } from '@/lib/community/slugs';

import type { CmDoc } from '@/lib/community/contract.types';

export const dynamic = 'force-dynamic';

export const GET = route({ auth: 'anyone' }, async (c) => {
  const id = idParam(c.params.id);
  if (id === null) return fail('bad_shape');
  const post = await c.read.call('cm_get_post', { p_post: id });
  return post ? { post } : fail('not_found');
});

async function pathOf(c: Parameters<Parameters<typeof route>[1]>[0], postId: number, spaceId: number, slug: string): Promise<string | null> {
  const spaces = await c.read.call('cm_list_spaces', { p_site: c.site });
  const sp = spaces.spaces.find((s) => s.id === spaceId);
  return sp ? postPath(sp.slug, postId, slug) : null;
}

export const PATCH = route({ auth: 'user', body: postEditBody }, async (c) => {
  const id = idParam(c.params.id);
  if (id === null) return fail('bad_shape');
  const b = c.body;
  const doc = validateDoc(b.body);
  if (!doc.ok) return fail(doc.code, doc.code === 'too_long' ? { limit: 20000 } : {});
  const before = await c.read.call('cm_get_post', { p_post: id });
  if (!before) return fail('not_found');
  const g = await guardText(c, { spaceId: before.space_id, text: [b.title, doc.text, b.summary ?? '', ...doc.links, ...doc.gifAlts].join('\n'), channel: 'board' });
  if ('response' in g) return g.response;
  const r = await withFreshGifs(doc.gifs, () => c.svc.call('cm_post_edit', {
    p_actor: c.user!.id, p_post: id, p_title: b.title, p_body: b.body as CmDoc, p_body_text: doc.text, p_summary: b.summary ?? null,
    p_cover: (b.cover ?? null) as never, p_spoiler_arc_ord: b.spoiler_arc_ord ?? null, p_search_opt_in: b.search_opt_in ?? false,
    // The full verdict, as on create: a hold is refused by the RPC (422 edit_held), a flag files a filter report (CONTRACT.md decision 32).
    p_hold: g.hold, p_flag: g.flag,
  }));
  await applyEffects(r.effects);
  // A material edit of a featured post (its title or text changed) is announced; a cosmetic one is not.
  if (before.featured && (before.title !== r.post.title || before.word_count !== r.post.word_count)) {
    const path = await pathOf(c, id, before.space_id, r.post.slug);
    if (path) queueIndexNow([path]);
  }
  return { post: r.post, held: r.held, care: g.care };
});

export const DELETE = route({ auth: 'user' }, async (c) => {
  const id = idParam(c.params.id);
  if (id === null) return fail('bad_shape');
  const before = await c.read.call('cm_get_post', { p_post: id });
  const r = await c.svc.call('cm_post_delete', { p_actor: c.user!.id, p_post: id });
  if (before?.featured) {
    const path = await pathOf(c, id, before.space_id, before.slug);
    if (path) queueIndexNow([path]);
  }
  return r;
});
