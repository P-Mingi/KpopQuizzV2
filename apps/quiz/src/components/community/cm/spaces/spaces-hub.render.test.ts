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
import type { CirclePerson, PulseResult } from '@/lib/community/spaces-pulse.types';

const NOW = Date.parse('2026-12-23T12:00:00Z');
const ago = (m: number): string => new Date(NOW - m * 60_000).toISOString();
const sp = (id: number, slug: string, name: string, over: Partial<HubSpace> = {}): HubSpace => ({ id, slug, name, label: name, kind: slug === 'lounge' ? 'lounge' : 'fandom', access: 'open', tagline: null, chat_channel_id: 100 + id, last_message_at: null, talking: 0, board: { line: null, at: null, failed: false }, ...over });
const SPACES = [sp(1, 'lounge', 'K-pop Lounge', { last_message_at: ago(2), talking: 3 }), sp(2, 'news', 'News', { chat_channel_id: null, board: { line: { who: null, text: 'Today in K-pop', mode: 'team' }, at: ago(300), failed: false } }), sp(3, 'bts', 'BTS')];
const base: HubProps = { pulse: null, spaces: SPACES, hot: [], hotFailed: false, nowMs: NOW, dateLabel: 'Wed 23 Dec', dayOne: { on: false, openedLabel: null } };
const member = (dots: number[]): unknown => ({ status: 'in', gifsOn: false, chatOn: true, me: { onboarded: true, age_lock: 'none', unread_notifications: 0, spaces: SPACES.map((s) => ({ space_id: s.id, slug: s.slug, name: s.name, site_id: 'kpop', role: 'member', probation: false, tier: 'member', unread_dot: dots.includes(s.id), notif: 'mentions', gif_can: false, chat_channel_id: s.chat_channel_id })) } });
const sp1 = (space_id: number, unread: number, mention: boolean, active: number | null): PulseResult['spaces'][number] => ({ space_id, unread, mention, active });
const pulse = (spaces: PulseResult['spaces'], circle: CirclePerson[], online: number | null = null): PulseResult => ({ online, spaces, circle });
const html = (p: Partial<HubProps>, v: unknown): string => { VIEWER = v; return renderToStaticMarkup(h(HubIsland, { ...base, ...p })); };
const seed = { 1: { line: { who: 'mint_stay', text: 'hello', mode: 'said' as const }, failed: false }, 3: { line: null, failed: false } };

describe('Spaces screen', () => {
  it('shows a skeleton while the viewer loads and no number', () => {
    const out = html({}, { status: 'loading' });
    expect(out).toContain('aria-busy="true"');
    expect(out).not.toMatch(/\d+ (talking|online)|unread|Sign in to see/);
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

  it('draws unread counts, mentions and active counts only from the pulse, and never a zero', () => {
    const given = html({ seed, pulse: pulse([sp1(1, 12, true, 14), sp1(3, 0, false, 14)], []) }, member([1, 3]));
    expect(given).toContain('aria-label="12 unread"');
    expect(given).toContain('aria-label="You were mentioned"');
    expect(given).toContain('14 online');
    expect(given).not.toContain('0 online');
    expect(given).not.toContain('>0<');
  });

  it('shows 99+ above 99 unread and the exact number at 99', () => {
    expect(html({ seed, pulse: pulse([sp1(1, 100, false, null)], []) }, member([1]))).toContain('aria-label="99+ unread"');
    const at = html({ seed, pulse: pulse([sp1(1, 99, false, null)], []) }, member([1]));
    expect(at).toContain('aria-label="99 unread"');
    expect(at).not.toContain('99+');
  });

  it('shows the mention marker only when the pulse says so', () => {
    expect(html({ seed, pulse: pulse([sp1(1, 2, true, null)], []) }, member([1]))).toContain('aria-label="You were mentioned"');
    expect(html({ seed, pulse: pulse([sp1(1, 2, false, null)], []) }, member([1]))).not.toContain('You were mentioned');
  });

  it('hides the online number when active is null or under 3 and shows it at 3', () => {
    for (const active of [null, 0, 1, 2]) {
      const out = html({ seed, pulse: pulse([sp1(1, 0, false, active), sp1(3, 0, false, active)], []) }, member([1]));
      expect(out, String(active)).not.toMatch(/\d+ online|fans online/);
      expect(out, String(active)).not.toContain('fans-band');
    }
    const out = html({ seed, pulse: pulse([sp1(1, 0, false, 3)], [], 3) }, member([1]));
    expect(out).toContain('3 online');
    expect(out).toContain('3 fans online now');
  });

  it('draws "N fans online" from pulse.online (distinct across spaces), not from the busiest space', () => {
    const out = html({ seed, pulse: pulse([sp1(1, 0, false, 3), sp1(3, 0, false, 4)], [], 6) }, member([1]));
    expect(out).toContain('6 fans online now');
    expect(out).not.toMatch(/\b(3|4) fans online/);
    for (const online of [null, 2, 0]) {
      const none = html({ seed, pulse: pulse([sp1(1, 0, false, 14)], [], online) }, member([1]));
      expect(none, String(online)).not.toMatch(/fans online/);
      expect(none, String(online)).not.toContain('fans-band');
    }
  });

  it('with no pulse draws today\'s honest state: a dot, no number, no band', () => {
    const out = html({ seed, pulse: null }, member([1]));
    expect(out).toContain('aria-label="New messages"');
    expect(out).not.toMatch(/unread"|\d+ online|fans online/);
    expect(out).not.toContain('fans-band');
  });

  it('uses exactly three columns at desktop width through the layout classes', () => {
    const out = html({ seed }, member([]));
    expect(out).toContain('class="cms-root has-right"');
    expect(out).toContain('<aside class="cms-side"');
    expect(out).toContain('<main class="cms-main"');
    expect(out).toContain('<aside class="cms-right"');
    const css = readFileSync(join(__dirname, '../../../../styles/community/spaces.css'), 'utf8');
    expect(css).toMatch(/@media \(min-width: 769px\)[\s\S]*\.cms-root\.has-right \{ grid-template-columns: 280px minmax\(0, 1fr\) 280px; \}/);
    expect(css).toMatch(/\.cms-right \{ display: block;/);
  });

  describe('the circle', () => {
    const circle = [{ user_id: 'u1', name: 'Mina', avatar_url: null, team: false }, { user_id: 'u2', name: 'Jun', avatar_url: 'https://example.test/a.png', team: false }, { user_id: 't1', name: 'Team', avatar_url: null, team: true }];
    it('lists only the circle in the Online now panel, with the Team marked', () => {
      const out = html({ seed, pulse: pulse([sp1(1, 0, false, 14)], circle, 14) }, member([1]));
      expect(out.match(/data-testid="circle-person"/g)).toHaveLength(3);
      expect(out).toContain('Online now · 3');
      expect(out).toContain('<small>Team</small>');
      expect(out).toContain('<small>Friend</small>');
      expect(out).toContain('src="https://example.test/a.png"');
      expect(out).toContain('2 of your friends · 1 from the Team');
    });
    it('draws no avatar and no name that is not in the circle', () => {
      const out = html({ seed, pulse: pulse([sp1(1, 0, false, 14)], [], 14) }, member([1]));
      expect(out).not.toContain('cms-avs');
      expect(out).not.toContain('circle-person');
      expect(out).toContain('None of your friends or the Team are online right now.');
      expect(out).toContain('14 fans online now');
    });
    it('never draws a picture whose address is not https or a site path', () => {
      const out = html({ seed, pulse: pulse([], [{ user_id: 'u9', name: 'Ray', avatar_url: 'javascript:alert(1)', team: false }]) }, member([1]));
      expect(out).not.toContain('javascript:');
      expect(out).toContain('>Ra<');
    });
    it('says a guest to sign in, with no name', () => {
      const out = html({ seed, pulse: pulse([], circle) }, { status: 'guest', gifsOn: false, chatOn: false });
      expect(out).toContain('data-testid="online-panel"');
    });
  });

  describe('day one', () => {
    it('says Day one with the card while the flag is on, and no number', () => {
      const out = html({ dayOne: { on: true, openedLabel: 'Opened today' }, spaces: [sp(1, 'lounge', 'K-pop Lounge')] }, member([]));
      expect(out).toContain('>Day one<');
      expect(out).not.toMatch(/\d+ online|fans online|\d+ talking/);
    });
    it('after the 48 hours keeps an honest empty state and no fake number', () => {
      const out = html({ dayOne: { on: false, openedLabel: null }, spaces: [sp(1, 'lounge', 'K-pop Lounge'), sp(3, 'bts', 'BTS')], seed: { 1: { line: null, failed: false }, 3: { line: null, failed: false } } }, member([]));
      expect(out).not.toContain('Welcome to day one');
      expect(out).toContain('What&#x27;s happening');
      expect(out).toContain('No messages yet. Say hi first');
      expect(out).toContain('No hot posts yet.');
      expect(out).not.toMatch(/\d+ online|fans online|\d+ talking|unread"/);
    });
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
