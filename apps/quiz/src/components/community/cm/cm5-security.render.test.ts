// CM-5 security round: the reply draft, the sign-in return path of a card of the other world, the shared address, the comment count read aloud.
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { cardReturnTo } from './board/post-card';
import { withMention } from './post/comment-tree';
import { shareUrl } from './post/post-menu';

describe('Reply keeps a typed draft', () => {
  it('puts the @name in front of what is typed', () => {
    expect(withMention('I think so too', null, 'noor_once')).toBe('@noor_once I think so too');
    expect(withMention('', null, 'noor_once')).toBe('@noor_once ');
  });
  it('swaps the @name of a previous choice and keeps the rest', () => {
    expect(withMention('@noor_once I think so too', 'noor_once', 'sol_moa')).toBe('@sol_moa I think so too');
  });
  it('cancelling takes only the @name off', () => {
    expect(withMention('@noor_once I think so too', 'noor_once', null)).toBe('I think so too');
    expect(withMention('@noor_once ', 'noor_once', null)).toBe('');
  });
  it('a draft the fan wrote is never wiped, a mention already there is not doubled', () => {
    expect(withMention('hello', null, null)).toBe('hello');
    expect(withMention('@sol_moa hi', null, 'sol_moa')).toBe('@sol_moa hi');
  });
});

describe('a card of the other world returns to this site', () => {
  it('same site: the post page; other site: the community home of the current site, never the other site path', () => {
    expect(cardReturnTo('/community/stray-kids/7-a-post')).toBe('/community/stray-kids/7-a-post');
    expect(cardReturnTo('/community/stray-kids/7-a-post', { from: 'kpop', to: 'kpop' })).toBe('/community/stray-kids/7-a-post');
    const other = cardReturnTo('/community/anime-lounge/9-x', { from: 'kpop', to: 'anime' });
    expect(other).toBe('/community');
    expect(other).not.toContain('anime-lounge');
  });
});

describe('Share', () => {
  it('always gives an absolute address', () => {
    expect(shareUrl('/community/stray-kids/7-a-post', 'https://kpopquiz.org/community/stray-kids')).toBe('https://kpopquiz.org/community/stray-kids/7-a-post');
    expect(shareUrl('https://kpopquiz.org/x', 'https://other.example/y')).toBe('https://kpopquiz.org/x');
  });
});

describe('the comment count on the post page is read aloud', () => {
  it('the pill carries text, not only an aria-label on a plain span', async () => {
    const { CommentCountPill } = await import('./post/post-view');
    const out = renderToStaticMarkup(h(CommentCountPill, { count: 14 }));
    expect(out).toContain('14 comments');
    expect(out).not.toMatch(/<span class="cm-pc-pill"[^>]*aria-label/);
  });
});
