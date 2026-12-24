import { afterEach, describe, expect, it, vi } from 'vitest';

import { docLoadOn, goDocAware, isCommunityHref, linkPlan } from './doc-load';

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe('isCommunityHref', () => {
  it.each(['/community', '/community/', '/community/lounge', '/community/some-space/posts/12-title', '/community?compose=thread', '/community#top', '/community/notices/9'])('%s is a community path', (h) => {
    expect(isCommunityHref(h)).toBe(true);
  });
  it.each(['/', '/communityx', '/community-rules', '/verse/community', '/verse/abc/community/t', '/q/community', '/#community', 'https://kpopquiz.org/community', '//community', '/anime/community', ''])('%s is not', (h) => {
    expect(isCommunityHref(h)).toBe(false);
  });
});

describe('linkPlan', () => {
  it('a community href is a plain anchor only with the flag on', () => {
    expect(linkPlan('/community', true)).toEqual({ kind: 'anchor', href: '/community' });
    expect(linkPlan('/community/lounge?x=1', true)).toEqual({ kind: 'anchor', href: '/community/lounge?x=1' });
    expect(linkPlan('/community', false)).toEqual({ kind: 'link' });
  });
  it('every other href keeps next/link, flag on or off', () => {
    for (const h of ['/', '/q/x', '/quizzes', '/verse/community', 'https://example.com/community']) {
      expect(linkPlan(h, true)).toEqual({ kind: 'link' });
      expect(linkPlan(h, false)).toEqual({ kind: 'link' });
    }
  });
  it('a url object href stays a next/link', () => {
    expect(linkPlan({ pathname: '/community' }, true)).toEqual({ kind: 'link' });
  });
});

describe('docLoadOn follows the public flag only', () => {
  it('reads NEXT_PUBLIC_NET_COMMUNITY', () => {
    vi.stubEnv('NEXT_PUBLIC_NET_COMMUNITY', '');
    vi.stubEnv('NET_COMMUNITY', '1');
    expect(docLoadOn()).toBe(false);
    vi.stubEnv('NEXT_PUBLIC_NET_COMMUNITY', '1');
    expect(docLoadOn()).toBe(true);
    vi.stubEnv('NEXT_PUBLIC_NET_COMMUNITY', 'true');
    expect(docLoadOn()).toBe(true);
    vi.stubEnv('NEXT_PUBLIC_NET_COMMUNITY', '0');
    expect(docLoadOn()).toBe(false);
  });
});

describe('goDocAware', () => {
  it('a community href does a document load and never calls the router', () => {
    const assign = vi.fn();
    vi.stubGlobal('window', { location: { assign } });
    const push = vi.fn();
    expect(goDocAware('/community/lounge', push, true)).toBe(true);
    expect(assign).toHaveBeenCalledWith('/community/lounge');
    expect(push).not.toHaveBeenCalled();
  });
  it('another href goes through the router', () => {
    const assign = vi.fn();
    vi.stubGlobal('window', { location: { assign } });
    const push = vi.fn();
    expect(goDocAware('/quizzes', push, true)).toBe(false);
    expect(push).toHaveBeenCalledWith('/quizzes');
    expect(assign).not.toHaveBeenCalled();
  });
  it('flag off: even a community href goes through the router, as today', () => {
    const assign = vi.fn();
    vi.stubGlobal('window', { location: { assign } });
    const push = vi.fn();
    expect(goDocAware('/community', push, false)).toBe(false);
    expect(push).toHaveBeenCalledWith('/community');
    expect(assign).not.toHaveBeenCalled();
  });
});
