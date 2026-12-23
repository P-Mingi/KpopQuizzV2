// CM-4: the Spaces screen as the page draws it. Static markup of the island with a fixed viewer; the rules of the lot are checked in the source.
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push() {}, refresh() {} }), usePathname: () => '/community' }));
vi.mock('@/components/ux-v1/sign-in-sheet', () => ({ useSignIn: () => () => {} }));
vi.mock('@/components/ux-v1/toast', () => ({ useUxToast: () => () => {} }));
let VIEWER: unknown = { status: 'loading' };
vi.mock('../viewer', () => ({
  useCmViewer: () => VIEWER, useCmRefresh: () => () => {},
  useMembership: (id: number) => ((VIEWER as { me?: { spaces: Array<{ space_id: number }> } }).me?.spaces.some((s) => s.space_id === id) ? { member: true, role: 'member', tier: 'member', notif: 'mentions' } : { member: false, role: null, tier: null, notif: null }),
}));

import { HubIsland } from './hub-island';

import type { HubProps, HubSpace } from './hub-island';

const NOW = Date.parse('2026-12-23T12:00:00Z');
const ago = (m: number): string => new Date(NOW - m * 60_000).toISOString();
const sp = (id: number, slug: string, name: string, over: Partial<HubSpace> = {}): HubSpace => ({ id, slug, name, label: name, kind: slug === 'lounge' ? 'lounge' : 'fandom', access: 'open', tagline: null, chat_channel_id: 100 + id, last_message_at: null, talking: 0, board: { line: null, at: null, failed: false }, ...over });
const SPACES = [sp(1, 'lounge', 'K-pop Lounge', { last_message_at: ago(2), talking: 3 }), sp(2, 'news', 'News', { chat_channel_id: null, board: { line: { who: null, text: 'Today in K-pop', mode: 'team' }, at: ago(300), failed: false } }), sp(3, 'bts', 'BTS')];
const base: HubProps = { spaces: SPACES, hot: [], hotFailed: false, nowMs: NOW, dateLabel: 'Wed 23 Dec', dayOne: { on: false, openedLabel: null } };
const member = (dots: number[]): unknown => ({ status: 'in', gifsOn: false, chatOn: true, me: { onboarded: true, age_lock: 'none', unread_notifications: 0, spaces: SPACES.map((s) => ({ space_id: s.id, slug: s.slug, name: s.name, site_id: 'kpop', role: 'member', probation: false, tier: 'member', unread_dot: dots.includes(s.id), notif: 'mentions', gif_can: false, chat_channel_id: s.chat_channel_id })) } });
const html = (p: Partial<HubProps>, v: unknown): string => { VIEWER = v; return renderToStaticMarkup(h(HubIsland, { ...base, ...p })); };
const seed = { 1: { line: { who: 'mint_stay', text: 'hello', mode: 'said' as const }, failed: false }, 3: { line: null, failed: false } };

describe('Spaces screen', () => {
  it('shows a skeleton while the viewer loads and no number', () => {
    const out = html({}, { status: 'loading' });
    expect(out).toContain('aria-busy="true"');
    expect(out).not.toMatch(/talking|online|unread/);
  });

  it('shows an honest empty state when no space is open', () => {
    const out = html({ spaces: [] }, { status: 'guest', gifsOn: false, chatOn: false });
    expect(out).toContain('No space is open yet.');
    expect(out).toContain('href="/community/requests"');
    expect(out).not.toContain('data-testid="space-row"');
  });

  it('shows the joined rows with the last line, the time and the unread dot, and nothing invented', () => {
    const out = html({ seed }, member([1]));
    expect(out).toContain('mint_stay:</b> hello');
    expect(out).toContain('<b>Team:</b> Today in K-pop');
    expect(out).toContain('No messages yet. Say hi first');
    expect(out).toContain('aria-label="New messages"');
    expect(out).toContain('>2m<');
    expect(out).not.toMatch(/\b0 (online|talking)|online now|fans online/);
    expect(out).not.toContain('is typing');
  });

  it('draws unread counts, mentions and online counts only when they are given, and never a zero', () => {
    const given = html({ seed, activity: { 1: { unreadCount: 12, mention: true, online: 14 }, 3: { unreadCount: 0, online: 0 } } }, member([1, 3]));
    expect(given).toContain('aria-label="12 unread"');
    expect(given).toContain('aria-label="You were mentioned"');
    expect(given).toContain('14 online');
    expect(given).not.toContain('0 online');
    expect(given).not.toContain('>0<');
  });

  it('says Live now only with 2 writers in 10 minutes, from the database', () => {
    expect(html({ seed }, member([]))).toContain('3 talking');
    expect(html({ seed, spaces: SPACES.map((s) => ({ ...s, talking: 1 })) }, member([]))).not.toContain('Live now');
  });

  it('says so when the last message could not be read', () => {
    const out = html({ seed: { 1: { line: null, failed: true } } }, member([]));
    expect(out).toContain('We could not load the last message.');
  });

  it('says so when the board of a chat-less space could not be read', () => {
    const out = html({ spaces: [sp(2, 'news', 'News', { chat_channel_id: null, board: { line: null, at: null, failed: true } })] }, member([]));
    expect(out).toContain('We could not load the last message.');
  });

  it('does not show a guest a last message or an unread dot', () => {
    const out = html({ seed }, { status: 'guest', gifsOn: false, chatOn: false });
    expect(out).toContain('Sign in to join a space');
    expect(out).not.toContain('mint_stay');
    expect(out).not.toContain('New messages');
    expect(out).not.toContain('Notifications');
  });

  it('gives the bell its label and a dot only for unread notifications', () => {
    const quiet = html({}, member([]));
    expect(quiet).toContain('aria-label="Notifications"');
    const loud = html({}, { ...(member([]) as object), me: { ...(member([]) as { me: Record<string, unknown> }).me, unread_notifications: 3 } });
    expect(loud).toContain('aria-label="Notifications, 3 new"');
  });

  it('shows the day one card, the first posts empty state and no hot list', () => {
    const out = html({ seed, dayOne: { on: true, openedLabel: 'Opened today' } }, member([1]));
    expect(out).toContain('Welcome to day one');
    expect(out).toContain('Opened today');
    expect(out).toContain('No stories yet.');
    expect(out).not.toContain('Hot right now');
    expect(out).not.toContain('The team is online');
  });

  it('shows a failed hot read as an error, not as an empty list', () => {
    const out = html({ hotFailed: true }, member([]));
    expect(out).toContain('We could not load the posts.');
    expect(out).not.toContain('No hot posts yet.');
  });

  it('has one h1 and the tabs are a real tablist', () => {
    const out = html({ seed }, member([]));
    expect(out.match(/<h1/g)).toHaveLength(1);
    expect(out).toContain('role="tablist"');
    expect(out).toContain('aria-selected="true"');
  });
});

describe('CM-4 sources', () => {
  const root = join(__dirname, '../../../..');
  const files = [
    ...readdirSync(__dirname).filter((f) => /\.tsx?$/.test(f) && !/\.test\.ts$/.test(f) && !f.startsWith('zz-')).map((f) => join(__dirname, f)),
    join(root, 'styles/community/spaces.css'), join(root, 'lib/community/spaces-hub.ts'), join(root, 'components/community/cm/pages/spaces-hub-page.tsx'),
  ];
  it('uses no em dash, en dash, ellipsis character or emoji', () => {
    for (const f of files) {
      const t = readFileSync(f, 'utf8');
      expect(t, f).not.toMatch(/[\u2014\u2013\u2026]/);
      expect(t, f).not.toMatch(/\p{Extended_Pictographic}/u);
    }
  });
  it('keeps a visible focus ring and respects reduced motion', () => {
    const css = readFileSync(join(root, 'styles/community/spaces.css'), 'utf8');
    expect(css).toContain(':focus-visible');
    expect(css).toContain('prefers-reduced-motion: reduce');
  });
  it('has no placeholder copy of the prototype', () => {
    for (const f of files) expect(readFileSync(f, 'utf8'), f).not.toMatch(/mint_stay|nova_army|pixel_moa|rose_hour|sky_dancer|streak still alive/);
  });
});
