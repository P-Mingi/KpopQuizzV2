import { describe, expect, it } from 'vitest';

import { talkPath } from './entry-links';

describe('talkPath (CM-1b UX2)', () => {
  it('sends a guest to the forum, never the chat', () => {
    expect(talkPath('stray-kids', true, false)).toBe('/community/stray-kids/posts');
  });
  it('sends a signed-in fan to the chat when it is on', () => {
    expect(talkPath('stray-kids', true, true)).toBe('/community/stray-kids/chat/general');
  });
  it('never links the chat when it is off, signed in or not', () => {
    expect(talkPath('stray-kids', false, true)).toBe('/community/stray-kids/posts');
    expect(talkPath('lounge', false, false)).toBe('/community/lounge/posts');
  });
});
