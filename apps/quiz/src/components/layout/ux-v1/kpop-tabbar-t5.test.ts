// UX-1 T5 (prototype C, "Groups dans la barre"): the kpopquiz.org phone bar is Home, Quizzes, Groups, Blind test, You; Groups is a
// top-level item of the computer bar again; Community and Leaderboard light You on a phone (their rows open the You page). The
// other sites keep their bars and their answers.
import { readFileSync } from 'node:fs';

import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { REGISTRY } from '@/lib/site/registry';
import { activeNav, activeTab, navTreeFor, tabItemsFor } from '@/lib/ux-v1/a0/nav';

let path = '/groups';
vi.mock('next/navigation', () => ({ usePathname: () => path }));
vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => h('a', { href, ...rest }, children) }));
vi.mock('@/components/ux-v1/use-ux-me', () => ({ useUxMe: () => null }));

const read = (rel: string): string => readFileSync(new URL(rel, import.meta.url), 'utf8');

afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

describe('the kpop bars', () => {
  it('phone: Home, Quizzes, Groups, Blind test, You, every one a real path', () => {
    expect(tabItemsFor(REGISTRY.kpop).map((t) => [t.key, t.label, t.href, t.icon])).toEqual([
      ['home', 'Home', '/', 'home'],
      ['quizzes', 'Quizzes', '/quizzes', 'layers'],
      ['groups', 'Groups', '/groups', 'users'],
      ['blindtest', 'Blind test', '/blindtest', 'music'],
      ['you', 'You', '/profile', 'user'],
    ]);
  });

  it('computer: Home, Quizzes, Groups, Blind test, Community (Leaderboard in its menu)', () => {
    expect(navTreeFor(REGISTRY.kpop).map((n) => [n.label, n.children.map((c) => c.label)])).toEqual([
      ['Home', []], ['Quizzes', []], ['Groups', []], ['Blind test', []], ['Community', ['Leaderboard']],
    ]);
  });

  it('Groups lights on the directory, a hub and a group game; Community and Leaderboard light You', () => {
    const kpop = REGISTRY.kpop;
    for (const p of ['/groups', '/bts-quiz', '/stray-kids-name-all-members', '/which-bts-member-are-you']) {
      expect(activeTab(p, true, kpop.vocabulary.member, kpop), p).toBe('groups');
      expect(activeNav(p, true, kpop.vocabulary.member, kpop), p).toBe('groups');
    }
    for (const p of ['/community', '/community/new', '/leaderboard', '/leaderboard/players']) {
      expect(activeTab(p, true, kpop.vocabulary.member, kpop), p).toBe('you');
    }
    expect(activeTab('/quizzes', true, kpop.vocabulary.member, kpop)).toBe('quizzes');
  });
});

describe('the other sites keep their bars', () => {
  it('anime: no Groups tab, Community stays, and its pages answer as before', () => {
    const anime = REGISTRY.anime;
    const tabs = tabItemsFor(anime).map((t) => t.key);
    expect(tabs).not.toContain('groups');
    expect(tabs).toContain('community');
    expect(activeTab('/one-piece-quiz', true, anime.vocabulary.member, anime)).toBe('quizzes');
    expect(activeTab('/community', true, anime.vocabulary.member, anime)).toBe('community');
    expect(activeTab('/leaderboard', true, anime.vocabulary.member, anime)).toBe('community');
  });

  it('hub: its own tabs, no Groups tab', () => {
    expect(tabItemsFor(REGISTRY.hub).map((t) => t.key)).not.toContain('groups');
  });
});

describe('the kpop tab bar, served HTML', () => {
  it('five links with the prototype look (.kq-tabbar-c), the prototype icons at 21 px, Groups lit on /groups', async () => {
    path = '/groups';
    const { UxTabBar } = await import('./ux-tab-bar');
    const html = renderToStaticMarkup(h(UxTabBar));
    expect(html).toMatch(/^<nav class="ux-tabbar ux-chrome kq-tabbar-c" aria-label="Main mobile">/);
    const tabs = [...html.matchAll(/<a href="([^"]+)" class="ux-tab"( aria-current="page")?><span class="ux-tpill"><svg class="kq-ic ux-ico" width="21" height="21"[^>]*>.*?<\/svg><\/span>([^<]+)<\/a>/g)]
      .map((m) => [m[1], m[3], Boolean(m[2])]);
    expect(tabs).toEqual([
      ['/', 'Home', false], ['/quizzes', 'Quizzes', false], ['/groups', 'Groups', true], ['/blindtest', 'Blind test', false], ['/profile', 'You', false],
    ]);
  });

  it('its sheet: five equal columns, 11.5 px labels in #3A342E, a 50 x 28 pill, the kit\'s colours in dark', () => {
    const a0 = read('../../../styles/ux-v1/a0.css');
    expect(a0).toContain('.ux-tabbar.kq-tabbar-c .ux-tabbar-in { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); height: auto; padding: 6px 2px 12px; }');
    expect(a0).toContain('.ux-tabbar.kq-tabbar-c .ux-tab { gap: 3px; font-size: 11.5px; line-height: normal; color: #3A342E; white-space: nowrap; }');
    expect(a0).toContain('.ux-tabbar.kq-tabbar-c .ux-tpill { width: 50px; height: 28px; }');
    expect(a0).toMatch(/html\.ux-v1\.dark \.ux-tabbar\.kq-tabbar-c \.ux-tab:not\(\[aria-current="page"\]\)[^{]*\{ color: var\(--ux-muted\); \}/);
  });
});
