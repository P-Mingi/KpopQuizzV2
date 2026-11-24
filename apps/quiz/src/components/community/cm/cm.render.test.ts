// COMMUNITY-1, lane C (CMC): the server HTML of the shared pieces (floors, GIF figure, post body, board states). No network, no browser.
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { Board, parseBoardQuery } from './board/board';
import { PostCardView } from './board/post-card';
import { GifFigure } from './post/gif-figure';
import { PostBody } from './post/post-body';
import { initialsOf } from './ui';

import type { ReactElement } from 'react';
import type { CmBoardPage, CmDoc, CmPostCard } from '@/lib/community/contract.types';

const html = (el: ReactElement): string => renderToStaticMarkup(el);
const NOW = Date.parse('2026-11-24T12:00:00Z');
const card = (o: Partial<CmPostCard> = {}): CmPostCard => ({
  id: 7, space_id: 1, slug: 'is-there-a-good-order', title: 'Is there a good order to watch the old variety shows?', flair: 'Question', author: { id: 'u', handle: 'noor_once', name: 'Noor', avatar: null, flair: null }, author_kind: 'fan',
  excerpt: 'A short question.', cover: null, status: 'visible', held_for_viewer: false, locked: false, pinned: false, featured: false, heart_count: 0, comment_count: 0, spoiler_arc_ord: null,
  created_at: new Date(NOW - 4 * 60_000).toISOString(), last_activity_at: new Date(NOW).toISOString(), hearted: false, ...o,
});
const q = parseBoardQuery({});
const doc = (content: unknown[]): CmDoc => ({ type: 'doc', content } as CmDoc);
const body = (d: CmDoc): string => html(h(PostBody, { doc: d }));
const empty: CmBoardPage = { posts: [], next_cursor: null };
const base = { base: '/community/stray-kids/posts', query: q, flairs: ['Discussion', 'Blog'], spaceSlug: 'stray-kids', nowMs: NOW, series: null, readOnly: false };
const cardHtml = (o: Partial<CmPostCard>): string => html(h('ul', null, h(PostCardView, { post: card(o), spaceSlug: 'stray-kids', nowMs: NOW, series: null })));

describe('PostBody renders the restricted document, escaped, allowlisted', () => {
  it('headings, lists, quote, divider, links with rel ugc nofollow', () => {
    const out = body(doc([
      { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'The sound' }] },
      { type: 'paragraph', content: [{ type: 'text', text: 'read ' }, { type: 'text', text: 'this', marks: [{ type: 'link', attrs: { href: 'https://kpopquiz.org/q/x' } }] }] },
      { type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'one' }] }] }] },
      { type: 'blockquote', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'quote' }] }] },
      { type: 'horizontalRule' },
    ]));
    expect(out).toContain('<h2>The sound</h2>');
    expect(out).toContain('rel="ugc nofollow noopener"');
    expect(out).toContain('<ul>');
    expect(out).toContain('<blockquote>');
    expect(out).toContain('<hr/>');
  });
  it('text is escaped, an unsafe link and an unknown node are dropped', () => {
    const out = body(doc([
      { type: 'paragraph', content: [{ type: 'text', text: '<script>alert(1)</script>', marks: [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }] }] },
      { type: 'image', attrs: { src: 'https://x/y.png' } },
    ]));
    expect(out).not.toContain('<script>');
    expect(out).toContain('&lt;script&gt;');
    expect(out).not.toContain('javascript:');
    expect(out).not.toContain('<img');
  });
  it('the spoiler block keeps its text in the HTML (a CSS cover only)', () => {
    const out = body(doc([{ type: 'spoiler', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Question 7 is about the MIROH era.' }] }] }]));
    expect(out).toContain('Question 7 is about the MIROH era.');
    expect(out).toContain('data-covered="true"');
  });
  it('a GIF block is a figure with a still, alt and a fixed box, no video, and never a provider host', () => {
    const out = body(doc([{ type: 'gif', attrs: { p: 'klipy', id: 'abc_123', w: 480, h: 270, alt: 'Jumping crowd', spoiler: false } }]));
    expect(out).toContain('<figure');
    expect(out).toContain('alt="Jumping crowd"');
    expect(out).toContain('width="480"');
    expect(out).toContain('/api/community/gifs/m/klipy/abc_123/still');
    expect(out).toContain('loading="lazy"');
    expect(out).not.toContain('<video');
    expect(out).not.toMatch(/klipy\.com|giphy|tenor/i);
  });
  it('a null document renders nothing', () => { expect(html(h('div', null, PostBody({ doc: null })))).toBe('<div></div>'); });
});

describe('GifFigure', () => {
  it('caps the width at 560 and the height at 480 and keeps the ratio', () => {
    const wide = html(h(GifFigure, { gif: { p: 'fixture', id: 'a', w: 2000, h: 1500 } }));
    expect(wide).toContain('max-width:560px');
    expect(wide).toContain('height="420"');
    expect(html(h(GifFigure, { gif: { p: 'fixture', id: 'a', w: 300, h: 3000 } }))).toContain('height="480"');
    expect(html(h(GifFigure, { gif: { p: 'fixture', id: 'a', w: 400, h: 300 } }))).toContain('max-width:400px');
  });
  it('an empty alt reads "GIF"; a tombstone is a line "GIF removed" with no image', () => {
    expect(html(h(GifFigure, { gif: { p: 'fixture', id: 'a', w: 320, h: 240 } }))).toContain('alt="GIF"');
    const t = html(h(GifFigure, { gif: { removed: true, p: 'fixture', id: 'a' } }));
    expect(t).toContain('GIF removed');
    expect(t).not.toContain('<img');
  });
});

describe('Board states (S05, S34)', () => {
  it('a failed read says so and never "No posts"', () => {
    const out = html(h(Board, { ...base, page: null }));
    expect(out).toContain('We could not load this. Try again.');
    expect(out).not.toContain('No posts');
  });
  it('an empty board offers prompts that only fill a placeholder', () => {
    const out = html(h(Board, { ...base, page: empty }));
    expect(out).toContain('No posts yet. Ask the first question.');
    expect(out).toContain('write?prompt=');
  });
  it('an empty search is its own screen with Clear search', () => {
    const out = html(h(Board, { ...base, query: { ...q, q: 'hellevator' }, page: empty }));
    expect(out).toContain('No posts match this search.');
    expect(out).toContain('Clear search');
  });
  it('a resting space has no Write a post', () => {
    expect(html(h(Board, { ...base, readOnly: true, page: empty }))).not.toContain('Write a post');
  });
  it('Top shows its periods, New does not', () => {
    expect(html(h(Board, { ...base, query: { ...q, sort: 'top' }, page: empty }))).toContain('This month');
    expect(html(h(Board, { ...base, page: empty }))).not.toContain('This month');
  });
  it('the query parser keeps only known values', () => {
    expect(parseBoardQuery({ sort: 'best', window: 'year', q: 'x'.repeat(101), flair: 'y'.repeat(40) })).toEqual({ sort: 'new', window: 'week', q: null, flair: null, cursor: null });
    expect(parseBoardQuery({ sort: 'top', window: 'month', q: ' hello ', flair: 'Blog' })).toMatchObject({ sort: 'top', window: 'month', q: 'hello', flair: 'Blog' });
  });
});

describe('PostCard floors and badges', () => {
  it('no heart or comment yet: no count, never a zero', () => {
    const out = cardHtml({});
    expect(out).not.toMatch(/\b0 (hearts|comments|heart|comment)\b/);
    expect(out).not.toContain('hearts');
    expect(out).toContain('4 min ago');
  });
  it('exact counts from 1', () => {
    const out = cardHtml({ heart_count: 1, comment_count: 14 });
    expect(out).toContain('1 heart');
    expect(out).toContain('14 comments');
  });
  it('pinned, featured, locked and held show their marks; a held post is the author-only dashed card', () => {
    const out = cardHtml({ pinned: true, featured: true, locked: true, held_for_viewer: true });
    for (const t of ['Pinned', 'Featured', 'Locked', 'Waiting for a moderator. Only you can see it.', 'cm-card-held']) expect(out).toContain(t);
  });
});

describe('initials, never a logo', () => {
  it('derives 1 to 3 characters', () => {
    expect(initialsOf('Stray Kids')).toBe('SK');
    expect(initialsOf('BTS')).toBe('BTS');
    expect(initialsOf('Frieren')).toBe('Fr');
    expect(initialsOf('One Piece')).toBe('OP');
    expect(initialsOf('')).toBe('?');
  });
});

describe('the board chips are links with aria-current, never aria-pressed (axe: a link cannot be pressed)', () => {
  it('sort, period and flair chips', () => {
    const out = html(h(Board, { ...base, query: { ...q, sort: 'top', window: 'month', flair: 'Blog' }, page: empty }));
    const chips = [...out.matchAll(/<a [^>]*class="ux-chip"[^>]*>/g)].map((m) => m[0]);
    expect(chips.length).toBeGreaterThan(5);
    expect(chips.some((c) => c.includes('aria-current="true"'))).toBe(true);
    expect(chips.every((c) => !c.includes('aria-pressed'))).toBe(true);
    const current = [...out.matchAll(/<a [^>]*aria-current="true"[^>]*>([^<]*)</g)].map((m) => m[1]);
    expect(current).toEqual(expect.arrayContaining(['Top', 'This month', 'Blog']));
  });
});
