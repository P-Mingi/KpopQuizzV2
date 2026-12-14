// GET /api/community/spaces/[id]/posts: the board (keyset 20 per page; New, Hot, Top with a window; flair; full text search).
// POST: a member writes a post. Order after the shell: document check, filters, `cm_post_create` (held or flagged by the verdict),
// effects. A block is 422 with the engine's message and spans and nothing is stored.
import { validateDoc } from '@/lib/community/doc-schema';
import { postBody } from '@/lib/community/server/bodies';
import { applyEffects } from '@/lib/community/server/effects';
import { fail, idParam, route } from '@/lib/community/server/route';
import { guardText, withFreshGifs } from '@/lib/community/server/writes';
import { postPath, postSlug } from '@/lib/community/slugs';
import { SORTS, TOP_WINDOWS } from '@/lib/community/types';

import type { CmDoc } from '@/lib/community/contract.types';

export const dynamic = 'force-dynamic';

export const GET = route({ auth: 'anyone' }, async (c) => {
  const id = idParam(c.params.id);
  if (id === null) return fail('bad_shape');
  const sp = c.req.nextUrl.searchParams;
  const sort = sp.get('sort') ?? 'new';
  const win = sp.get('window') ?? 'week';
  const flair = sp.get('flair');
  const q = sp.get('q');
  const cursor = sp.get('cursor');
  if (!(SORTS as readonly string[]).includes(sort) || !(TOP_WINDOWS as readonly string[]).includes(win) || (flair !== null && flair.length > 32) || (q !== null && q.length > 100) || (cursor !== null && cursor.length > 200)) return fail('bad_shape');
  return c.read.call('cm_board', { p_space: id, p_sort: sort as 'new', p_window: win as 'week', p_flair: flair, p_q: q && q.trim() ? q.trim() : null, p_cursor: cursor, p_limit: 20 });
});

export const POST = route({ auth: 'user', body: postBody }, async (c) => {
  const id = idParam(c.params.id);
  if (id === null) return fail('bad_shape');
  const b = c.body;
  const doc = validateDoc(b.body);
  if (!doc.ok) return fail(doc.code, doc.code === 'too_long' ? { limit: 20000 } : {});
  const g = await guardText(c, { spaceId: id, text: [b.title, doc.text, b.summary ?? '', ...doc.links, ...doc.gifAlts, ...(b.poll?.options ?? [])].join('\n'), channel: 'board' });
  if ('response' in g) return g.response;
  const r = await withFreshGifs(doc.gifs, () => c.svc.call('cm_post_create', {
    p_actor: c.user!.id, p_space: id, p_flair: b.flair, p_title: b.title, p_slug: postSlug(b.title), p_body: b.body as CmDoc, p_body_text: doc.text,
    p_summary: b.summary ?? null, p_cover: (b.cover ?? null) as never, p_spoiler_arc_ord: b.spoiler_arc_ord ?? null,
    p_series_group_id: b.series_group_id ?? null, p_search_opt_in: b.search_opt_in ?? false, p_poll: b.poll ?? null, p_hold: g.hold, p_flag: g.flag,
  }));
  await applyEffects(r.effects);
  const spaces = await c.read.call('cm_list_spaces', { p_site: c.site });
  const space = spaces.spaces.find((s) => s.id === id);
  return { post: r.post, held: r.held, care: g.care, href: space ? `${postPath(space.slug, r.post.id, r.post.slug)}${r.held ? '?held=1' : ''}` : null };
});
