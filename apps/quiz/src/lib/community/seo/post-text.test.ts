// CM-1b REG4: the JSON-LD of an indexable post carries `text`, the text the page renders, and nothing where the post is not indexable.
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';

import { PostBody } from '@/components/community/cm/post/post-body';
import { jsonLdString } from '@/lib/seo/json-ld';

import { postJsonLd } from './meta';
import { postPlainText } from './post-text';

import type { CmDoc, CmPostFull } from '../contract.types';

const doc = (content: unknown[]): CmDoc => ({ type: 'doc', content } as CmDoc);
const t = (text: string, marks?: unknown[]): unknown => ({ type: 'text', text, ...(marks ? { marks } : {}) });
const BODY = doc([
  { type: 'heading', attrs: { level: 2 }, content: [t('The sound')] },
  { type: 'paragraph', content: [t('Read '), t('this', [{ type: 'bold' }, { type: 'link', attrs: { href: 'https://kpopquiz.org/q/x' } }]), t(' & that <b>'), { type: 'hardBreak' }, t('second line')] },
  { type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [t('one')] }] }, { type: 'listItem', content: [{ type: 'paragraph', content: [t('two')] }] }] },
  { type: 'orderedList', content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [t('first')] }] }] },
  { type: 'blockquote', content: [{ type: 'paragraph', content: [t('a quote')] }] },
  { type: 'horizontalRule' },
  { type: 'paragraph', content: [t('last')] },
]);
const POST = {
  id: 1842, space_id: 1, slug: 'why-oddinary', title: 'Why ODDINARY is the turning point', flair: 'Blog', author: { id: 'u1', handle: 'mira_reads', name: 'Mira', avatar: null, flair: null }, author_kind: 'fan',
  excerpt: '', cover: null, status: 'visible', held_for_viewer: false, locked: false, pinned: false, featured: true, heart_count: 48, comment_count: 23, spoiler_arc_ord: null,
  created_at: '2026-11-14T10:00:00Z', last_activity_at: '2026-11-20T10:00:00Z', hearted: false, body: BODY, summary: 'A short summary of the post.', word_count: 320, edited_at: null, indexable: true, search_opt_in: true, poll: null, notice_id: null,
} as unknown as CmPostFull;
const SPACE = { slug: 'stray-kids', name: 'STAY space' };

afterEach(() => { delete process.env.NET_COMMUNITY; delete process.env.NET_COMMUNITY_INDEXING; });

/** What a visitor reads in the rendered body: tags out, block ends and breaks as line breaks, entities decoded, blank lines dropped. */
function visibleText(d: CmDoc): string {
  const html = renderToStaticMarkup(h(PostBody, { doc: d }));
  return html.replace(/<br\s*\/?>/g, '\n').replace(/<\/(p|h2|h3|li|blockquote)>/g, '\n').replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&amp;/g, '&')
    .split('\n').map((s) => s.trim()).filter((s) => s !== '').join('\n');
}

describe('the JSON-LD text of a post (CM-1b REG4)', () => {
  it('flags off: no JSON-LD at all, so no text', () => {
    expect(postJsonLd(POST, SPACE, 'https://kpopquiz.org')).toBeNull();
  });
  it('indexable: the JSON-LD parses and its text is the visible text of the page body', () => {
    process.env.NET_COMMUNITY = '1';
    process.env.NET_COMMUNITY_INDEXING = '1';
    const ld = postJsonLd(POST, SPACE, 'https://kpopquiz.org')!;
    const parsed = JSON.parse(jsonLdString(ld)) as Record<string, unknown>;
    expect(typeof parsed.text).toBe('string');
    expect(parsed.text).toBe(visibleText(BODY));
    expect(parsed.text).toContain('Read this & that <b>\nsecond line');
    expect(parsed.text).not.toMatch(/<\/?(p|strong|a)\b/);
  });
  it('a post that is not indexable has no JSON-LD, so no text, and a post with no body has no text key', () => {
    process.env.NET_COMMUNITY = '1';
    process.env.NET_COMMUNITY_INDEXING = '1';
    expect(postJsonLd({ ...POST, featured: false, indexable: false }, SPACE, 'https://kpopquiz.org')).toBeNull();
    expect(postJsonLd({ ...POST, body: null }, SPACE, 'https://kpopquiz.org')).not.toHaveProperty('text');
  });
  it('a spoiler block, a quiz and a GIF are not part of the text', () => {
    const d = doc([
      { type: 'paragraph', content: [t('open text')] },
      { type: 'spoiler', content: [{ type: 'paragraph', content: [t('hidden ending')] }] },
      { type: 'quiz', attrs: { quiz_id: 'q1' } },
      { type: 'gif', attrs: { p: 'klipy', id: 'abc' } },
    ]);
    expect(postPlainText(d)).toBe('open text');
  });
  it('an empty document has no text', () => {
    expect(postPlainText(null)).toBeNull();
    expect(postPlainText(doc([{ type: 'paragraph' }]))).toBeNull();
  });
});
