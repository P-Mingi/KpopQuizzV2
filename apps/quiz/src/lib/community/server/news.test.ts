// CM-7: the News read. Only the handler is asked (nothing at page load), the newest visible post of the News space is read into stories, a site with no News space or no post answers
// with nothing (never an invented story), the counts are the post's own.
import { describe, expect, it, vi } from 'vitest';

import { newsHandler } from './news';

import type { RouteCtx } from './route';

const t = (text: string, href?: string) => ({ type: 'text', text, ...(href ? { marks: [{ type: 'link', attrs: { href } }] } : {}) });
const BODY = { type: 'doc', content: [{ type: 'heading', attrs: { level: 3 }, content: [t('Story one')] }, { type: 'paragraph', content: [t('Text one.')] }, { type: 'paragraph', content: [t('Source: '), t('Agency', 'https://agency.example/n')] }] };
const card = (id: number, o: Record<string, unknown> = {}) => ({ id, slug: `p${id}`, title: `Post ${id}`, status: 'visible', author_kind: 'system', heart_count: 3, comment_count: 2, locked: false, hearted: false, created_at: '2026-12-23T08:30:00Z', ...o });

function ctx(calls: Record<string, unknown>) {
  const fn = vi.fn(async (name: string, _args?: unknown) => { if (!(name in calls)) throw new Error(`unexpected ${name}`); return calls[name]; });
  return { c: { site: 'kpop', read: { call: fn } } as unknown as RouteCtx<undefined>, fn };
}

describe('newsHandler', () => {
  it('reads the newest visible system post of the News space into stories with its own counts', async () => {
    const { c, fn } = ctx({
      cm_list_spaces: { spaces: [{ id: 1, slug: 'lounge', status: 'open' }, { id: 7, slug: 'news', status: 'open' }] },
      cm_board: { posts: [card(11, { status: 'hidden' }), card(10)], next_cursor: null },
      cm_get_post: { ...card(10), body: BODY },
    });
    const out = await newsHandler(c);
    expect(out.post).toMatchObject({ id: 10, space_slug: 'news', heart_count: 3, comment_count: 2, locked: false });
    expect(out.stories).toEqual([{ title: 'Story one', text: 'Text one.', source: { href: 'https://agency.example/n', label: 'Agency' } }]);
    expect(fn.mock.calls.find((x) => x[0] === 'cm_board')![1]).toMatchObject({ p_space: 7 });
  });
  it('no News space, a resting one, no post or an unreadable post is "nothing", not a made-up day', async () => {
    for (const calls of [
      { cm_list_spaces: { spaces: [{ id: 1, slug: 'lounge', status: 'open' }] } },
      { cm_list_spaces: { spaces: [{ id: 7, slug: 'news', status: 'resting' }] } },
      { cm_list_spaces: { spaces: [{ id: 7, slug: 'news', status: 'open' }] }, cm_board: { posts: [], next_cursor: null } },
      { cm_list_spaces: { spaces: [{ id: 7, slug: 'news', status: 'open' }] }, cm_board: { posts: [card(10)], next_cursor: null }, cm_get_post: null },
    ]) expect(await newsHandler(ctx(calls).c)).toEqual({ post: null, stories: [] });
  });
  it('a failing database is an error for the caller, not an empty day', async () => {
    const c = { site: 'kpop', read: { call: async () => { throw new Error('down'); } } } as unknown as RouteCtx<undefined>;
    await expect(newsHandler(c)).rejects.toThrow('down');
  });
});
