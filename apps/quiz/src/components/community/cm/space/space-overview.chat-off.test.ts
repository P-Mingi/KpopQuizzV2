// CM-1b UX2: with the chat off the overview shows no chat link anywhere (the "Open chat" card and the "Read the room" link of an ended event).
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { SpaceOverview } from './space-overview';

import type { CmEventOut, CmSpaceView } from '@/lib/community/contract.types';

const NOW = Date.parse('2026-12-01T12:00:00Z');
const space = { id: 1, slug: 'stray-kids', name: 'Stray Kids', kind: 'fandom', status: 'open', access: 'open', member_count: 40, posted_today: 4, last_message_at: null, chat_channel_id: 9, board_channel_id: 8, staff: [], welcome: null, fandom_name: 'STAY', recent_writers_10m: 0 } as unknown as CmSpaceView;
const ended = { id: 1, space_id: 1, channel_id: null, kind: 'quiz_night', title: 'Quiz night', body: null, starts_at: new Date(NOW - 3 * 3600_000).toISOString(), ends_at: new Date(NOW - 3600_000).toISOString(), live_room_code: null, status: 'scheduled', created_by: 'u1', created_at: new Date(NOW).toISOString(), reminder_count: 0, reminded: false, live: false } as unknown as CmEventOut;

const render = (chatOn: boolean): string => renderToStaticMarkup(h(SpaceOverview, { space, board: { posts: [], next_cursor: null }, events: [ended], chatOn, chatPath: '/community/stray-kids/chat/general', nowMs: NOW, series: null }));

describe('SpaceOverview with the chat off (UX2)', () => {
  it('shows no chat link', () => {
    const out = render(false);
    expect(out).not.toContain('/chat/');
    expect(out).not.toContain('Open chat');
    expect(out).not.toContain('Read the room');
  });
  it('shows them with the chat on', () => {
    const out = render(true);
    expect(out).toContain('Open chat');
    expect(out).toContain('/community/stray-kids/chat/general');
  });
});
