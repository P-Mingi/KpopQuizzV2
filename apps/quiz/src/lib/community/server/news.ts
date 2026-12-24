// CM-7: GET /api/community/news. News is fetched ONLY when a fan clicks "Show today's news" (nothing is read when the page loads): the newest visible post of the News space
// of this site, read into stories (news-doc.ts), with the real counts of that post. No post yet is `post: null`, never an invented story. Public read, like the board.

import { parseNewsDoc } from '../news-doc';

import type { RouteCtx } from './route';

export interface NewsAnswer {
  post: { id: number; slug: string; space_slug: string; title: string; created_at: string; heart_count: number; comment_count: number; locked: boolean; hearted: boolean } | null;
  stories: ReturnType<typeof parseNewsDoc>;
}

export async function newsHandler(c: RouteCtx<undefined>): Promise<NewsAnswer> {
  const spaces = (await c.read.call('cm_list_spaces', { p_site: c.site })).spaces;
  const space = spaces.find((s) => s.slug === 'news' && s.status === 'open');
  if (!space) return { post: null, stories: [] };
  const page = await c.read.call('cm_board', { p_space: space.id, p_sort: 'new', p_window: 'week', p_flair: null, p_q: null, p_cursor: null, p_limit: 5 });
  const card = page.posts.find((p) => p.status === 'visible' && p.author_kind === 'system') ?? page.posts.find((p) => p.status === 'visible');
  if (!card) return { post: null, stories: [] };
  const full = await c.read.call('cm_get_post', { p_post: card.id });
  if (!full) return { post: null, stories: [] };
  return {
    post: { id: full.id, slug: full.slug, space_slug: space.slug, title: full.title, created_at: full.created_at, heart_count: full.heart_count, comment_count: full.comment_count, locked: full.locked, hearted: full.hearted },
    stories: parseNewsDoc(full.body),
  };
}
