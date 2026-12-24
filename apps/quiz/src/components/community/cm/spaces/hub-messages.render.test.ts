// CM-6: the Messages tab of the hub. With the chat on (the server's chat_on) the bar is Spaces | Messages; with it off it is today's single
// "Spaces", byte for byte (flags off = site identical).
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push() {}, refresh() {} }), usePathname: () => '/community' }));
vi.mock('@/components/ux-v1/sign-in-sheet', () => ({ useSignIn: () => () => {} }));
vi.mock('@/components/ux-v1/toast', () => ({ useUxToast: () => () => {} }));
vi.mock('@/lib/community/realtime-client', () => ({ openUserSocket: () => ({ close() {} }) }));
let VIEWER: unknown = { status: 'loading' };
vi.mock('../viewer', () => ({ useCmViewer: () => VIEWER, useCmRefresh: () => () => {}, useMembership: () => ({ member: false, role: null, tier: null, notif: null }) }));

import { HubIsland } from './hub-island';

import type { HubProps } from './hub-island';

const base: HubProps = { pulse: null, spaces: [], hot: [], hotFailed: false, nowMs: Date.parse('2026-12-23T12:00:00Z'), dateLabel: 'Wed 23 Dec', dayOne: { on: false, openedLabel: null } };
const me = (chatOn: boolean): unknown => ({ status: 'in', gifsOn: false, chatOn, me: { onboarded: true, age_lock: 'none', unread_notifications: 0, spaces: [], is_staff: false } });
const html = (v: unknown): string => { VIEWER = v; return renderToStaticMarkup(h(HubIsland, base)); };

describe('the Messages tab', () => {
  it('sits beside Spaces when the chat is on, as a tab', () => {
    const out = html(me(true));
    expect(out).toContain('<div class="cms-seg" role="tablist" aria-label="Community">');
    expect(out).toMatch(/role="tab" aria-selected="true"[^>]*class="on">Spaces<\/button>/);
    expect(out).toMatch(/role="tab" aria-selected="false"[^>]*>Messages<\/button>/);
  });
  it('is not there when the chat is off, nor for a guest', () => {
    for (const v of [me(false), { status: 'guest', gifsOn: false, chatOn: false }, { status: 'loading' }]) {
      const out = html(v);
      expect(out).toContain('<div class="cms-seg"><span class="on" aria-current="page">Spaces</span></div>');
      expect(out).not.toContain('Messages');
    }
  });
});
