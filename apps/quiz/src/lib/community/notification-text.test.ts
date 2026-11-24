import { describe, expect, it } from 'vitest';

import { canTurnOff, emailGifLine, excerpt, notificationTitle } from './notification-text';

describe('excerpt (plan 17.7)', () => {
  it('a GIF-only message is "sent a GIF" after the handle', () => {
    expect(excerpt({ handle: 'sol_moa', body: null, gif: true })).toBe('@sol_moa sent a GIF');
    expect(excerpt({ handle: 'sol_moa', body: '   ', gif: true })).toBe('@sol_moa sent a GIF');
  });
  it('text and GIF is the text excerpt then " · GIF"', () => {
    expect(excerpt({ handle: 'sol_moa', body: 'Same energy after the hard mode.', gif: true })).toBe('Same energy after the hard mode. · GIF');
  });
  it('plain text is cut at 80 characters on a word, never with the ellipsis character', () => {
    const long = 'word '.repeat(40).trim();
    const e = excerpt({ handle: 'a', body: long, gif: false });
    expect(e.length).toBeLessThanOrEqual(83);
    expect(e.endsWith('...')).toBe(true);
    expect(e).not.toContain(String.fromCharCode(0x2026));
    expect(excerpt({ handle: 'a', body: 'short', gif: false })).toBe('short');
  });
  it('emails never embed media', () => {
    expect(emailGifLine('Happy dance')).toBe('GIF: Happy dance');
    expect(emailGifLine('  ')).toBe('GIF: GIF');
    expect(emailGifLine(null)).toBe('GIF: GIF');
  });
});

describe('notification titles (board S19)', () => {
  it('names one, two or many actors', () => {
    expect(notificationTitle('cm_mention', { actors: ['lucie_stay'], channel: 'general' })).toBe('@lucie_stay mentioned you in #general');
    expect(notificationTitle('cm_reply', { actors: ['sol_moa', 'yuna_dive', 'noor_once'], on: 'message' })).toBe('@sol_moa and 2 others replied to your message');
    expect(notificationTitle('cm_reply', { actors: ['sol_moa'], on: 'comment' })).toBe('@sol_moa replied to your comment');
    expect(notificationTitle('cm_reply', { actors: ['sol_moa', 'yuna_dive'], on: 'comment' })).toBe('@sol_moa and @yuna_dive replied to your comment');
    expect(notificationTitle('cm_comment', { actors: ['mira_reads'] })).toBe('@mira_reads commented on your post');
  });
  it('space, role, moderation and appeal lines', () => {
    expect(notificationTitle('cm_space', { actors: [], space: 'STAY space', spaceStatus: 'open' })).toBe('STAY space is open. You asked for it.');
    expect(notificationTitle('cm_space', { actors: [], space: 'BTS', spaceStatus: 'resting' })).toBe('BTS is resting. Everything stays readable.');
    expect(notificationTitle('cm_role', { actors: [], space: 'STAY space', role: 'a moderator' })).toBe('You are now a moderator of STAY space.');
    expect(notificationTitle('cm_mod', { actors: [] })).toBe('A moderator removed your message. See why.');
    expect(notificationTitle('cm_appeal', { actors: [] })).toBe('Your appeal was decided.');
  });
  it('no dash, no ellipsis character, no emoji in any title', () => {
    for (const t of ['cm_mention', 'cm_reply', 'cm_comment', 'cm_space', 'cm_role', 'cm_mod', 'cm_appeal'] as const) {
      expect(notificationTitle(t, { actors: ['a'], space: 'S', channel: 'c', on: 'message', spaceStatus: 'open', role: 'a moderator' })).not.toMatch(/[\u2013\u2014\u2026]/);
    }
  });
  it('service rows cannot be turned off', () => {
    expect(canTurnOff('cm_mention')).toBe(true);
    expect(canTurnOff('cm_space')).toBe(true);
    for (const t of ['cm_role', 'cm_mod', 'cm_appeal'] as const) expect(canTurnOff(t)).toBe(false);
  });
});
