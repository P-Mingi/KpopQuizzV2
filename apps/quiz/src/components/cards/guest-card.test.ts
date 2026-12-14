// KpopCards UX-1 Q4 (prototype B, "Q4. Lobby invité, un seul bouton"): the guest card in each of its states, the demo pack this device still holds, the bar
// that takes up "Open a pack" for a signed-in player, and the CSS of the prototype's values.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { buildFixtureCatalog } from '@/lib/cards/ui-fixture';
import { buildSlim } from '@/lib/cards/ui-model';

import { pendingDemoCards } from './demo-store';
import { GuestCardView } from './guest-card';
import { themeInks } from './pack-inks';
import { StickyOpen } from './sticky-open';

import type { GuestDemo } from './guest-card';

const slim = buildSlim(buildFixtureCatalog());
const byN = new Map(slim.cards.map((c) => [c.n, c]));
const five = slim.cards.slice(0, 5).map((c) => c.n);
const view = (demo: boolean, state: GuestDemo): string => renderToStaticMarkup(createElement(GuestCardView, { demo, state, inks: themeInks('all'), byN, onOpen: vi.fn(), onSignIn: vi.fn() }));
const text = (html: string): string => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const css = readFileSync(join(__dirname, '../../styles/cards/kpopcards.css'), 'utf8');

describe('the guest card', () => {
  it('a new visitor: the pack and one button "Open my free pack", the pack named as the button', () => {
    const html = view(true, { used: false });
    expect(html).toContain('<h3 id="guest-t">Try KpopCards</h3>');
    expect(html).toContain('<p>Open 1 free pack now. No account needed.</p>');
    expect(html).toMatch(/<button type="button" class="btn-primary xl" id="guest-demo">Open my free pack<\/button>/);
    expect(html).toMatch(/<div class="g-pack" id="pack" role="button" tabindex="0" aria-label="Open my free pack">/);
    expect(html).toContain('<span class="kph-tag">Next</span>');
    expect(html.match(/class="btn-primary xl"/g)).toHaveLength(1);
  });
  it('UX-1 item 3: the sign-in is a text link under the button, "I have an account. Sign in", not a second button', () => {
    const html = view(true, { used: false });
    expect(html).toContain('<p class="g-link">I have an account. <button type="button" class="lnk" id="guest-in">Sign in</button></p>');
    expect(html).not.toContain('btn-quiet');
    expect(html.indexOf('id="guest-demo"')).toBeLessThan(html.indexOf('id="guest-in"'));
    expect(css).toContain('.bvc .gcard .g-body > .g-link{display:flex;align-items:center;justify-content:center;gap:5px;min-height:44px;margin:0;font-size:15px;line-height:1.5;color:var(--txt2)}');
    expect(css).toContain('.bvc .g-link .lnk{padding:0;border:0;background:none;font:inherit;font-weight:700;color:var(--brand-ink);text-decoration:underline;text-underline-offset:3px;cursor:pointer}');
  });
  it('the demo pack still waits on this device: its five cards in small, "Sign in to keep my cards"', () => {
    const html = view(true, { used: true, cards: five });
    expect(html).toContain('class="gcard used"');
    expect(html.match(/<i class="mini">/g)).toHaveLength(5);
    expect(text(html)).toContain('Your demo pack is waiting. Sign in to keep its 5 cards. Sign in to keep my cards');
    expect(html).not.toContain('id="guest-demo"');
    expect(html).not.toContain('id="pack"');
  });
  it('a card number the catalogue does not know: five card backs instead', () => {
    const html = view(true, { used: true, cards: [...five.slice(0, 4), 999999] });
    expect(html).not.toContain('class="mini"');
    expect(html.match(/<i><\/i>/g)).toHaveLength(5);
  });
  it('the demo pack was opened and its token is gone: it says so and sends to the sign-in', () => {
    const html = view(true, { used: true, cards: null });
    expect(html.match(/<i><\/i>/g)).toHaveLength(5);
    expect(text(html)).toContain('You opened your demo pack on this device. Sign in to open real packs. Sign in');
    expect(html).not.toContain('Your demo pack is waiting');
  });
  it('no demo on the server: the card is the sign-in, never a free pack', () => {
    const html = view(false, { used: false });
    expect(text(html)).toContain('Sign in to open packs Your collection lives with your account. Sign in');
    expect(html).not.toContain('Open my free pack');
    expect(html).toContain('aria-label="Sign in to open packs"');
  });
});

describe('the demo pack of this device (pendingDemoCards)', () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  const store = (token: string | null): void => {
    const m = new Map<string, string>([['bvc-demo-used-v1', '1']]);
    if (token !== null) m.set('bvc-demo-token-v1', token);
    vi.stubGlobal('localStorage', { getItem: (k: string) => m.get(k) ?? null, setItem: vi.fn(), removeItem: vi.fn() });
  };
  const token = (p: object): string => `${Buffer.from(JSON.stringify(p), 'utf8').toString('base64url')}.sig`;
  const NOW = 1_800_000_000_000;
  it('reads the five card numbers of a token that has not expired', () => {
    store(token({ v: 1, jti: 'a'.repeat(32), cards: [4, 8, 15, 16, 23], iat: NOW - 1000, exp: NOW + 1000 }));
    expect(pendingDemoCards(NOW)).toEqual([4, 8, 15, 16, 23]);
  });
  it('null for an expired token, a pack that is not five cards, junk, or no token', () => {
    store(token({ v: 1, cards: [4, 8, 15, 16, 23], exp: NOW - 1 }));
    expect(pendingDemoCards(NOW)).toBeNull();
    store(token({ v: 1, cards: [4, 8], exp: NOW + 1000 }));
    expect(pendingDemoCards(NOW)).toBeNull();
    store('not a token');
    expect(pendingDemoCards(NOW)).toBeNull();
    store(null);
    expect(pendingDemoCards(NOW)).toBeNull();
  });
});

describe('the bar that takes up "Open a pack" (signed in)', () => {
  it('is hidden until the stage button leaves the screen, with "Open all (N)" when the stack allows it', () => {
    const html = renderToStaticMarkup(createElement(StickyOpen, { label: 'Open a pack', disabled: false, onOpen: vi.fn(), all: { label: 'Open all (5)', onOpen: vi.fn() } }));
    expect(html).toBe('<div class="kc-sticky" id="open-sticky" hidden=""><button type="button" class="btn-primary">Open a pack</button><button type="button" class="btn-x5">Open all (5)</button></div>');
    const one = renderToStaticMarkup(createElement(StickyOpen, { label: 'Open a pack', disabled: false, onOpen: vi.fn(), all: null }));
    expect(one).not.toContain('btn-x5');
  });
  it('sits above the bottom tabs, only where they are (up to 1000 px)', () => {
    expect(css).toContain('.bvc .kc-sticky{display:none}');
    expect(css).toMatch(/@media \(max-width:1000px\)\{\n {2}\.bvc \.kc-sticky\{position:fixed;left:0;right:0;bottom:calc\(61px \+ env\(safe-area-inset-bottom,0px\)\)/);
  });
});

describe('the prototype values (kpopcards.css)', () => {
  it('the card, its button and the line under it', () => {
    expect(css).toContain('.bvc .gcard{position:relative;isolation:isolate;overflow:hidden;max-width:760px;margin:0 auto;padding:14px 16px 4px;border-radius:24px;');
    expect(css).toContain('.bvc .gcard .btn-primary.xl{width:100%;min-height:52px;margin-top:12px;padding:0 24px;font-size:17px;font-weight:700;box-shadow:none}');
    expect(css).toContain('.bvc .gcard .backs i{position:relative;width:48px;height:64px;border-radius:6px;background:linear-gradient(168deg,#FF3E86 0%,#C55BFF 46%,#4CC9FF 100%)');
    expect(css).toContain('.bvc .after-line{max-width:760px;margin:10px auto 0;font-size:14px;line-height:1.5;color:var(--txt2);text-align:center}');
  });
  it('the top: the wordmark at 30 px, the line at 15 px, "Your packs" at 22 px on the left', () => {
    expect(css).toContain('.bvc .kc-wm{display:block;margin-bottom:4px;font-size:30px;font-weight:800;line-height:33px;letter-spacing:-.6px;color:var(--txt1)}');
    expect(css).toContain('.bvc .kc-tl{font-size:15px;font-weight:600;line-height:22.5px;letter-spacing:-.15px;color:var(--txt2)}');
    expect(css).toContain('.bvc .p-head2 .h1{margin:10px 0;font-size:22px;font-weight:800;line-height:1.2;letter-spacing:-.01em}');
  });
});
