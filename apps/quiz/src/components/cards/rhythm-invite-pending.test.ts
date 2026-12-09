// CARDS-UPGRADE-1 (ORCH, review R3-3): the invite a visitor leaves waiting in the browser. It holds the code and the nickname of the link (both public on the
// page), when, and whether to ask; it is dropped after a day, and an invite of the free pack waits for a tap ("Add" or "Not now") instead of being made alone.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { RhythmInviteAsk } from './rhythm-invite-ask';
import { PENDING_INVITE_MS, readPendingInvite } from './rhythm-zone';

const NOW = Date.parse('2026-12-09T12:00:00Z');
const raw = (o: Record<string, unknown>): string => JSON.stringify({ code: 'ABCD2345', nick: 'mingi', at: NOW - 1000, ask: true, ...o });

describe('the waiting invite', () => {
  it('reads a fresh one, with its nickname and whether to ask', () => {
    expect(readPendingInvite(raw({}), NOW)).toEqual({ code: 'ABCD2345', nick: 'mingi', at: NOW - 1000, ask: true });
    expect(readPendingInvite(raw({ ask: false }), NOW)?.ask).toBe(false);
  });

  it('drops one older than a day, one from the future, a broken one and the bare code of the first version', () => {
    expect(readPendingInvite(raw({ at: NOW - PENDING_INVITE_MS - 1 }), NOW)).toBeNull();
    expect(readPendingInvite(raw({ at: NOW - PENDING_INVITE_MS }), NOW)).not.toBeNull();
    expect(readPendingInvite(raw({ at: NOW + 60_000 }), NOW)).toBeNull();
    expect(readPendingInvite(raw({ code: 'abc' }), NOW)).toBeNull();
    expect(readPendingInvite(raw({ ask: 'yes' }), NOW)).toBeNull();
    expect(readPendingInvite('ABCD2345', NOW)).toBeNull();
    expect(readPendingInvite(null, NOW)).toBeNull();
    expect(PENDING_INVITE_MS).toBe(24 * 60 * 60 * 1000);
  });

  it('the free pack asks, the sign-in button does not', () => {
    const src = readFileSync(join(__dirname, 'rhythm-invite-landing.tsx'), 'utf8');
    expect(src).toContain('setPendingInvite(peek.code, nick, false);');
    expect(src).toContain('setPendingInvite(peek.code, nick, true);');
    expect(src).toContain('Sign in after to keep your cards, then add ${nick} as a friend.');
    const zone = readFileSync(join(__dirname, 'rhythm-zone.ts'), 'utf8');
    expect(zone).toContain('if (p.ask) setAsk(p);');
  });

  it('the question names the player and offers Add and Not now', () => {
    const html = renderToStaticMarkup(createElement(RhythmInviteAsk, { invite: { code: 'ABCD2345', nick: 'mingi', at: NOW, ask: true }, onAdd: () => {}, onDismiss: () => {} }));
    expect(html).toContain('<b>mingi</b> invited you. Add mingi as a friend?');
    expect(html).toContain('>Add mingi</button>');
    expect(html).toContain('>Not now</button>');
    expect(html).not.toMatch(/[\u2014\u2013\u2026]/);
  });
});
