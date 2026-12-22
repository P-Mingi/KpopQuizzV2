// UX-1 T4 (prototype B, T4): the lobby and the KpopCards bar while /api/cards/state has not answered. Every block has its final size from the server HTML,
// with grey bars (.sk) where a number will be and never a "-". Signed in or not is not known yet, so both cases are in the page and the CSS keeps the one
// the head hint points to (html[data-kc-in], set by KcStateHint in the layout before the bar is painted). Synthetic data only.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { buildFixtureCatalog } from '@/lib/cards/ui-fixture';
import { buildSlim } from '@/lib/cards/ui-model';

import type { AdsContext } from '@/lib/cards/ads';

const slim = buildSlim(buildFixtureCatalog());
const ctx = {
  status: 'loading', now: null, catalog: slim, owned: new Map(), lastPack: null, byN: new Map(slim.cards.map((c) => [c.n, c])), toast: vi.fn(), kc: null, lobby: null,
  state: null, fixture: false, demo: true, protoExample: false, refresh: vi.fn(), applyResult: vi.fn(), clearNew: vi.fn(), toggleFav: vi.fn(), recycle: vi.fn(), api: null, newSet: new Set(), upgrade: null,
};
vi.mock('./cards-provider', () => ({ useCards: () => ctx }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), useSearchParams: () => new URLSearchParams(), usePathname: () => '/kpopcards' }));
vi.mock('@/components/ux-v1/sign-in-sheet', () => ({ useSignIn: () => vi.fn() }));

import { KcShell } from './kc-shell';
import { LobbyView } from './lobby-view';

const ADS_OFF: AdsContext = { enabled: false, client: null, bannerSlot: null, country: null, knownMinor: false, consentRequired: true, test: false };
const lobby = renderToStaticMarkup(createElement(LobbyView, { odds: null, ads: ADS_OFF, dailyGuest: { slug: 'twice', name: 'TWICE' } }));
const shell = renderToStaticMarkup(createElement(KcShell, { switcher: null, children: null }));
const bar = shell.slice(shell.indexOf('<header class="top"'), shell.indexOf('</header>'));
const stage = lobby.slice(lobby.indexOf('<div class="stage'), lobby.indexOf('<section class="shelf"'));
const css = readFileSync(join(__dirname, '../../styles/cards/kpopcards.css'), 'utf8');

describe('the lobby before the wallet answers', () => {
  it('holds the guest card and the stage, each marked for the case the CSS keeps (visitor: kc-ld-out, signed in: kc-ld-in)', () => {
    expect(lobby).toContain('<section class="gcard kc-ld-out" id="guest"');
    expect(lobby).toContain('<p class="after-line kc-ld-out" id="guest-after">');
    expect(lobby).toContain('<div class="stage kc-ld kc-ld-in" id="stage" aria-busy="true">');
    // the guest card, its line, then the stage, then the shelf: the order of both answered cases
    expect(lobby.indexOf('id="guest"')).toBeLessThan(lobby.indexOf('id="guest-after"'));
    expect(lobby.indexOf('id="guest-after"')).toBeLessThan(lobby.indexOf('id="stage"'));
    expect(lobby.indexOf('id="stage"')).toBeLessThan(lobby.indexOf('<section class="shelf"'));
  });
  it('draws the stage with its final boxes and grey bars: the Golden chip, the box of the hand, the stack row, the button, the three chips', () => {
    expect(stage).toContain('<span class="golden-chip sk-chip" aria-hidden="true"><i class="sk"></i></span>');
    expect(stage).toContain('<div class="kph kph-sk" aria-hidden="true"><i class="pack-sk"></i></div>');
    expect(stage).toContain('<div class="stackrow" aria-hidden="true"><div class="stack"><i></i><i></i><i></i><i></i><i></i></div><p class="stack-label"><b class="num"><i class="sk"></i></b> of 5 packs ready</p></div>');
    expect(stage).toMatch(/<button type="button" class="btn-primary xl" id="open-btn" disabled="">.*Open a pack/);
    expect(stage).toContain('<p class="hint" id="cta-sub"></p>');
    expect(stage.match(/<span class="ichip( gold)?">/g)).toHaveLength(3);
    expect(stage).toContain('<small>next pack</small>');
    expect(stage).toContain('<small>to the midnight refill</small>');
    expect(stage).toContain('<small>to a sure Gold</small>');
    expect(stage.match(/<b class="num"><i class="sk"><\/i><\/b>/g)).toHaveLength(4);
  });
  it('never shows a "-" for a number, and keeps the ids the answered stage owns (#pack, #stack, #golden-chip) out of the placeholder', () => {
    expect(stage).not.toMatch(/>-</);
    expect(stage).not.toContain('id="pack"');
    expect(stage).not.toContain('id="stack"');
    expect(stage).not.toContain('id="golden-chip"');
    // the guest card owns #pack while it loads (the visitor case)
    expect(lobby.match(/id="pack"/g)).toHaveLength(1);
  });
  it('gives the pack of the day the label of each case', () => {
    expect(lobby).toContain('<span class="kc-ld-out">Sign in to open</span><span class="kc-ld-in">Open free</span></button>');
  });
});

describe('the KpopCards bar before the wallet answers', () => {
  it('holds the visitor pill and the grey pills of a player, each for its case, then the bell and the avatar', () => {
    expect(bar).toContain('<a class="pill pill-free kc-ld-out" id="pill-free" href="/kpopcards#guest">');
    expect(bar).toContain('<span class="pill sk-packs kc-ld-in" aria-hidden="true">');
    expect(bar).toContain('<span class="walletwrap kc-ld-in" aria-hidden="true"><span class="pill pill-merged">');
    expect(bar.match(/<span class="slot"><i class="sk"><\/i><\/span>/g)).toHaveLength(4);
    expect(bar).toContain('id="bell-btn"');
    expect(bar).toContain('<button class="avatar kc-ld-av" id="set-btn"');
    expect(bar).toContain('<span class="lv kc-ld-in" aria-hidden="true"><i class="sk"></i></span>');
    expect(bar).not.toMatch(/>-</);
    // no id of the answered pills (tests and the reward flight look for them once the wallet is read)
    expect(bar).not.toContain('id="pill-merged"');
    expect(bar).not.toContain('id="pill-packs"');
    expect(bar).not.toContain('id="pill-shards"');
  });
});

describe('the CSS of the loading state', () => {
  it('keeps one case from the head hint, with the grey of the prototype', () => {
    expect(css).toContain('html[data-kc-in] .bvc .kc-ld-out{display:none!important}');
    expect(css).toContain('html:not([data-kc-in]) .bvc .kc-ld-in{display:none!important}');
    expect(css).toContain('html:not([data-kc-in]) .bvc .stage.kc-ld-in + .shelf{margin-top:22px}');
    expect(css).toContain('.bvc .sk{display:inline-block;width:100%;height:12px;border-radius:999px;background:#EFEAE3;vertical-align:middle}');
    expect(css).toContain('.bvc .golden-chip.sk-chip{width:128px;background:#EFEAE3;box-shadow:none;animation:none}');
    expect(css).toContain('.bvc .golden-chip.sk-chip .sk{width:92px;background:#E4DED6}');
    expect(css).toContain('html[data-kc-in] .bvc .avatar.kc-ld-av .av{background:#EFEAE3;color:transparent}');
  });
  it('reserves the hand box planHand draws (36 % of the stage, 140 px at most, 0.6 wide, 34 px above and 18 below), the 46 px stack row and the 48 px number', () => {
    expect(css).toContain('.bvc .stage.kc-ld{container-type:inline-size}');
    expect(css).toContain('height:calc(round(round(min(36cqw, 140px), 1px) / .6, 1px) + 52px)');
    expect(css).toContain('.bvc .stage .stackrow{min-height:46px}');
    expect(css).toContain('.bvc .stackrow .stack-label .num{display:inline-block;min-width:48px;text-align:center;font-variant-numeric:tabular-nums}');
    expect(css).toContain('.bvc .stage .hint{min-height:1lh}');
  });
  it('gives the skip link the system face on KpopCards pages, so Inter is not downloaded there', () => {
    expect(css).toContain('.ux-app:has(.bvc) > .ux-skip{font-family:-apple-system,system-ui,"Segoe UI",sans-serif}');
  });
});
