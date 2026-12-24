import { afterEach, describe, expect, it } from 'vitest';

import { descriptionFrom, isPostIndexable, pageMetadata, postJsonLd, postMetadata, robotsFor } from './meta';

import type { CmPostFull } from '../contract.types';

const words = (n: number): string => Array.from({ length: n }, (_, i) => `word${i}`).join(' ');
const POST = {
  id: 1842, space_id: 1, slug: 'why-oddinary', title: 'Why ODDINARY is the turning point', flair: 'Blog', author: { id: 'u1', handle: 'mira_reads', name: 'Mira', avatar: null, flair: null }, author_kind: 'fan',
  excerpt: '', cover: null, status: 'visible', held_for_viewer: false, locked: false, pinned: false, featured: true, heart_count: 48, comment_count: 23, spoiler_arc_ord: null,
  created_at: '2026-11-14T10:00:00Z', last_activity_at: '2026-11-20T10:00:00Z', hearted: false, body: null, summary: words(30), word_count: 320, edited_at: '2026-11-21T10:00:00Z', indexable: true, search_opt_in: true, poll: null, notice_id: null,
} as unknown as CmPostFull;
const SPACE = { slug: 'stray-kids', name: 'STAY space' };

afterEach(() => { delete process.env.NET_COMMUNITY; delete process.env.NET_COMMUNITY_INDEXING; });

describe('robots per page type (plan 10)', () => {
  it('lists, overview, board and about are noindex, follow; rooms, onboarding and the editor are noindex, nofollow', () => {
    for (const t of ['home', 'space', 'board', 'about', 'requests'] as const) expect(robotsFor(t)).toEqual({ index: false, follow: true });
    for (const t of ['welcome', 'write', 'chat', 'notice', 'mine'] as const) expect(robotsFor(t)).toEqual({ index: false, follow: false });
  });
  it('a post is indexable only when asked to be', () => {
    expect(robotsFor('post', false)).toEqual({ index: false, follow: true });
    expect(robotsFor('post', true)).toEqual({ index: true, follow: true });
  });
  it('page metadata is self canonical and carries the robots', () => {
    const m = pageMetadata({ title: 'Community', path: '/community', type: 'home' });
    expect(m.alternates?.canonical).toBe('/community');
    expect(m.robots).toEqual({ index: false, follow: true });
  });
});

describe('a post is indexable only with NET_COMMUNITY_INDEXING (and NET_COMMUNITY)', () => {
  it('flags off: noindex, no JSON-LD', () => {
    expect(isPostIndexable(POST)).toBe(false);
    expect(postMetadata(POST, SPACE).robots).toEqual({ index: false, follow: true });
    expect(postJsonLd(POST, SPACE, 'https://kpopquiz.org')).toBeNull();
  });
  it('flags on and an eligible featured post: index, follow, canonical self, JSON-LD with the real counts and no image', () => {
    process.env.NET_COMMUNITY = '1';
    process.env.NET_COMMUNITY_INDEXING = '1';
    expect(isPostIndexable(POST)).toBe(true);
    const m = postMetadata({ ...POST, summary: words(30) }, SPACE);
    expect(m.robots).toEqual({ index: true, follow: true });
    expect(m.alternates?.canonical).toBe('/community/stray-kids/p/1842-why-oddinary');
    const ld = postJsonLd(POST, SPACE, 'https://kpopquiz.org')!;
    expect(ld['@type']).toBe('BlogPosting');
    expect(ld.headline).toBe(POST.title);
    expect(ld.dateModified).toBe('2026-11-21T10:00:00Z');
    expect((ld.author as { url: string }).url).toBe('https://kpopquiz.org/u/mira_reads');
    expect(JSON.stringify(ld)).not.toMatch(/image|associatedMedia/);
    expect((ld.interactionStatistic as Array<{ userInteractionCount: number }>).map((x) => x.userInteractionCount)).toEqual([23, 48]);
  });
  it('each of the stored facts alone makes the post noindex again', () => {
    process.env.NET_COMMUNITY = '1';
    process.env.NET_COMMUNITY_INDEXING = '1';
    for (const over of [{ indexable: false }, { featured: false }, { locked: true }, { search_opt_in: false }, { status: 'hidden' as const }, { author_kind: 'system' as const }]) {
      expect(isPostIndexable({ ...POST, ...over }), JSON.stringify(over)).toBe(false);
    }
  });
  it('a discussion flair is a DiscussionForumPosting, Meta has no JSON-LD', () => {
    process.env.NET_COMMUNITY = '1';
    process.env.NET_COMMUNITY_INDEXING = '1';
    expect(postJsonLd({ ...POST, flair: 'Analysis' }, SPACE, 'https://kpopquiz.org')!['@type']).toBe('DiscussionForumPosting');
    expect(postJsonLd({ ...POST, flair: 'Meta' }, SPACE, 'https://kpopquiz.org')).toBeNull();
  });
  it('NET_COMMUNITY_INDEXING alone (no NET_COMMUNITY) is off', () => {
    process.env.NET_COMMUNITY_INDEXING = '1';
    expect(isPostIndexable(POST)).toBe(false);
  });
});

describe('description', () => {
  it('120 to 160 characters from the summary, cut at a word; null when too short', () => {
    expect(descriptionFrom('too short')).toBeNull();
    expect(descriptionFrom(null)).toBeNull();
    const d = descriptionFrom(words(60))!;
    expect(d.length).toBeGreaterThanOrEqual(120);
    expect(d.length).toBeLessThanOrEqual(160);
    const exact = 'a'.repeat(140);
    expect(descriptionFrom(exact)).toBe(exact);
  });
});
