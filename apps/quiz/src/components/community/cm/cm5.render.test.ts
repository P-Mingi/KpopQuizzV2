// CM-5: the server HTML of the V2 post card, the cover step and the staff photos panel. No network, no browser.
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { PostCardView } from './board/post-card';
import { COVER_CALLOUT, CoverStep } from './editor/cover-step';
import { CoversPanelView } from './mod/covers-panel';

import type { Retracted } from '@/lib/community/cover-client';
import type { ReactElement } from 'react';
import type { CmPostCard } from '@/lib/community/contract.types';

const html = (el: ReactElement): string => renderToStaticMarkup(el);
/** The words a reader sees: tags and their attributes (svg paths hold digits) are dropped. */
const words = (s: string): string => s.replace(/<[^>]*>/g, ' ');
const NOW = Date.parse('2026-12-24T12:00:00Z');
const card = (o: Partial<CmPostCard> = {}): CmPostCard => ({
  id: 7, space_id: 1, slug: 'a-post', title: 'A post', flair: 'Question', author: { id: 'u', handle: 'noor_once', name: 'Noor', avatar: null, flair: null }, author_kind: 'fan',
  excerpt: 'A short question.', cover: null, status: 'visible', held_for_viewer: false, locked: false, pinned: false, featured: false, heart_count: 0, comment_count: 0, spoiler_arc_ord: null,
  created_at: new Date(NOW - 4 * 60_000).toISOString(), last_activity_at: new Date(NOW).toISOString(), hearted: false, ...o,
});
const cardHtml = (o: Partial<CmPostCard>): string => html(h('ul', null, h(PostCardView, { post: card(o), spaceSlug: 'stray-kids', nowMs: NOW, series: null, spaceName: 'STAY space' })));

describe('the V2 post card', () => {
  it('shows the author line with the space, the flair and the title', () => {
    const out = cardHtml({});
    expect(out).toContain('@noor_once');
    expect(out).toContain('in STAY space');
    expect(out).toContain('Question');
    expect(out).toContain('A post');
  });
  it('a post without a cover draws no cover frame', () => {
    expect(cardHtml({ cover: null })).not.toContain('post-cover');
  });
  it('a generated cover is drawn, with no review line', () => {
    const out = cardHtml({ cover: { kind: 'generated' } });
    expect(out).toContain('data-testid="post-cover"');
    expect(out).not.toContain('is being reviewed');
  });
  it('a photo waiting for review shows the generated cover and the honest line', () => {
    const out = cardHtml({ cover: { kind: 'generated', review: 'pending' } });
    expect(out).toContain('data-testid="post-cover"');
    expect(out).toContain('Your photo is being reviewed');
    expect(out).not.toContain('post-cover-photo');
  });
  it('a refused photo never says why', () => {
    const out = cardHtml({ cover: { kind: 'generated', review: 'refused' } });
    expect(out).toContain('Your photo was not accepted');
    expect(out).not.toMatch(/person|selfie|explicit|rights|adult|minor|age/i);
  });
  it('an approved photo is drawn from its public address', () => {
    const out = cardHtml({ cover: { kind: 'upload', upload_id: 3, path: 'community/covers/0b1f2c3d-aaaa-bbbb-cccc-0123456789ab.jpg' } });
    expect(out).toContain('data-testid="post-cover-photo"');
    expect(out).toContain('community/covers/0b1f2c3d-aaaa-bbbb-cccc-0123456789ab.jpg');
  });
  it('no number is invented: no heart and no comment yet, no zero', () => {
    const out = cardHtml({});
    expect(words(out)).not.toMatch(/\b0\b/);
  });
});

describe('the cover step', () => {
  const step = (value: Parameters<typeof CoverStep>[0]['value'], reviewing: 'pending' | null = null): string => html(h(CoverStep, { value, onChange: () => undefined, photos: [], groupName: 'Stray Kids', reviewing }));
  it('offers the upload and states the rule, with no age words and no dash', () => {
    const out = step({ kind: 'generated' });
    expect(out).toContain('Add a cover photo');
    expect(out).toContain('Photos are checked before they show.');
    expect(out).toContain("No photos of people you don&#x27;t have the rights to.");
    expect(words(out)).not.toMatch(/adult|minor|years|age band|18/i);
    expect(`${COVER_CALLOUT.strong}${COVER_CALLOUT.rest}`).not.toMatch(/[\u2013\u2014]/);
  });
  it('the old "no upload" hint is gone', () => {
    expect(step({ kind: 'generated' })).not.toContain('No upload');
  });
  it('an existing photo in review says so', () => {
    expect(step({ kind: 'generated' }, 'pending')).toContain('Your photo is being reviewed');
  });
  it('a chosen photo changes the button and says it is checked first', () => {
    const out = step({ kind: 'upload', upload_id: 5 });
    expect(out).toContain('Change the cover photo');
    expect(out).toContain('It is checked before it shows');
  });
});

describe('the staff photos panel', () => {
  const panel = (p: Partial<Parameters<typeof CoversPanelView>[0]> = {}): string => html(h(CoversPanelView, { status: 'ready', rows: [], busy: null, error: null, onApprove: () => undefined, onRefuse: () => undefined, onRetry: () => undefined, ...p }));
  it('an empty queue says so', () => { expect(panel()).toContain('No photos waiting.'); });
  it('a failed read offers Try again and never says empty', () => {
    const out = panel({ status: 'error' });
    expect(out).toContain('Try again');
    expect(out).not.toContain('No photos waiting');
  });
  it('a row has Approve, a reason list without age and the illegal-image rule', () => {
    const out = panel({ rows: [{ id: 4, at: '2026-12-24T10:00:00Z', url: 'https://x.test/a.jpg', author: { handle: 'noor_once', name: 'Noor' }, post: { id: 7, title: 'A post', space_id: 1, slug: 'stray-kids' } }] });
    expect(out).toContain('Approve');
    expect(out).toContain('Refuse');
    expect(out).toContain('do not copy or send it anywhere');
    expect(out).not.toMatch(/adult|minor|years old|age band/i);
  });
});

describe('the V2 card actions and the board sort row', () => {
  it('the card has a heart pill, a comment pill, Share and Report, counts only from 1', () => {
    const out = cardHtml({ heart_count: 88, comment_count: 24 });
    expect(out).toContain('aria-label="88 hearts"');
    expect(out).toContain('aria-label="24 comments"');
    expect(out).toContain('Share');
    expect(out).toContain('Report');
  });
  it('the board puts Write a post first, then Hot, New, Top', async () => {
    const { Board, parseBoardQuery } = await import('./board/board');
    const out = html(h(Board, { base: '/community/stray-kids/posts', query: parseBoardQuery({}), page: { posts: [], next_cursor: null }, flairs: ['Blog'], spaceSlug: 'stray-kids', spaceName: 'STAY space', nowMs: NOW, series: null, readOnly: false }));
    const row = out.slice(out.indexOf('cm-sorts'));
    expect(row.indexOf('Write a post')).toBeGreaterThan(-1);
    expect(row.indexOf('Write a post')).toBeLessThan(row.indexOf('>Hot<'));
    expect(row.indexOf('>Hot<')).toBeLessThan(row.indexOf('>New<'));
    expect(row.indexOf('>New<')).toBeLessThan(row.indexOf('>Top<'));
  });
});

describe('a photo waiting for a review can be taken back', () => {
  const step = (reviewing: 'pending' | 'refused' | null, onRetract?: () => Promise<Retracted>): string =>
    html(h(CoverStep, { value: { kind: 'generated' }, onChange: () => undefined, photos: [], groupName: 'Stray Kids', reviewing, ...(onRetract ? { onRetract } : {}) }));
  it('shows "Take my photo back" only while a review waits and the editor can retract', () => {
    expect(step('pending', async () => ({ state: 'withdrawn' as const }))).toContain('Take my photo back');
    expect(step('refused', async () => ({ state: 'withdrawn' as const }))).not.toContain('Take my photo back');
    expect(step('pending')).not.toContain('Take my photo back');
    expect(step(null, async () => ({ state: 'withdrawn' as const }))).not.toContain('Take my photo back');
  });
});
