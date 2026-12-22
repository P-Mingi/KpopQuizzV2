// UX-1 Q3 (prototype B, Q3): the KpopCards bar up to 480 px. One pill "3/5 · 120" opens the wallet in place of the packs and shards pills (the CSS shows it
// up to 480 px), the bell and the avatar are 40 px, the wordmark leaves and the switcher button keeps a name ("KpopCards, switch site"). A visitor sees one
// "1 free pack" pill that leads to the guest card, never a pill with a dash, and no "Lv -" chip. Synthetic player only.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { buildFixtureCatalog } from '@/lib/cards/ui-fixture';
import { buildSlim } from '@/lib/cards/ui-model';

import type { SiteSwitchModel } from '@/lib/site-switch/model';

const slim = buildSlim(buildFixtureCatalog());
const ctx: Record<string, unknown> = {};
vi.mock('./cards-provider', () => ({ useCards: () => ctx }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), useSearchParams: () => new URLSearchParams(), usePathname: () => '/kpopcards' }));

import { KcShell } from './kc-shell';

const base = { now: null, catalog: slim, owned: new Map(), lastPack: null, byN: new Map(), toast: vi.fn(), kc: null, state: null, fixture: false, refresh: vi.fn(), newSet: new Set(), upgrade: null };
const wallet = { stock: 3, cap: 5, shards: 12480, shardsKept: 0, adsEnabled: false, adReward: 'shards', adsCap: 3, bell: [], newCards: 0, claimable: 0, nickname: 'fan_mina', level: { level: 2, title: 'Rookie', progress: 4, toNext: 6, nextLevel: 3 } };
// The model of the hub build (lib/site-switch/model.ts siteSwitchCards, pinned by kc-site-switch.test.ts).
const SWITCHER: SiteSwitchModel = { current: 'cards', items: [{ id: 'kpop', label: 'KpopQuiz', href: '/auth/passport/out?to=kpop&next=%2F&via=f.pp' }, { id: 'anime', label: 'OtakuQuiz', href: 'https://bunnyverse.org/anime' }, { id: 'hub', label: 'Bunnyverse', href: '/' }, { id: 'cards', label: 'KpopCards', href: null }] };
const bar = (c: Record<string, unknown>, switcher: SiteSwitchModel | null = SWITCHER): string => {
  for (const k of Object.keys(ctx)) delete ctx[k];
  Object.assign(ctx, base, c);
  const html = renderToStaticMarkup(createElement(KcShell, { switcher, children: null }));
  return html.slice(html.indexOf('<header class="top"'), html.indexOf('</header>'));
};
const css = readFileSync(join(__dirname, '../../styles/cards/kpopcards.css'), 'utf8');

describe('the compact bar of a signed-in player', () => {
  const html = bar({ status: 'ready', lobby: wallet, demo: false });
  it('has one merged pill with the packs and the shards, named for a screen reader, that opens the wallet', () => {
    expect(html).toMatch(/<button type="button" class="pill pillbtn pill-merged" id="pill-merged" aria-label="3 of 5 packs ready, 12,480 shards\. Open the wallet\." aria-expanded="false" aria-controls="wallet-pop" aria-haspopup="dialog">/);
    expect(html).toContain('<span class="slot"><b class="num">3/5</b></span><span class="sep" aria-hidden="true">·</span>');
    expect(html).toContain('<span class="slot"><b class="num">12,480</b></span></button>');
  });
  it('keeps the two wide pills for the wider bar, with their ids', () => {
    expect(html).toContain('id="pill-packs"');
    expect(html).toContain('id="pill-shards"');
    expect(html).toContain('id="lv-chip"');
  });
  it('names the switcher button, whose wordmark a phone hides', () => {
    expect(html).toMatch(/<button type="button" class="ux-sw-btn" aria-label="KpopCards, switch site"/);
  });
});

describe('the bar of a visitor', () => {
  it('says "1 free pack" and leads to the guest card when the free pack is on', () => {
    const html = bar({ status: 'guest', lobby: null, demo: true });
    expect(html).toContain('<a class="pill pill-free" id="pill-free" href="/kpopcards#guest">');
    expect(html).toContain('<b>1 free pack</b></a>');
    expect(html).not.toContain('class="dash"');
    expect(html).not.toContain('id="pill-packs"');
    expect(html).not.toContain('id="lv-chip"');
    expect(html).toContain('class="avatar solo"');
  });
  it('shows no pill at all when there is no free pack to open', () => {
    const html = bar({ status: 'guest', lobby: null, demo: false });
    expect(html).not.toContain('pill-free');
    expect(html).not.toContain('id="pill-packs"');
  });
});

describe('the compact rules', () => {
  const block = css.slice(css.indexOf('/* UX-1 Q3'));
  const phone = block.slice(block.indexOf('@media (max-width:480px){'));
  it('show the merged pill and hide the two others up to 480 px only', () => {
    expect(block).toContain('.bvc .pill-merged{display:none}');
    expect(phone).toContain('.bvc .wallet #pill-packs,.bvc .wallet #pill-shards{display:none}');
    expect(phone).toContain('.bvc .pill.pill-merged{display:inline-flex}');
  });
  it('use the prototype sizes: 36 px pill, 40 px bell and avatar, 30 px rabbit, no wordmark', () => {
    expect(phone).toContain('.bvc .pill{height:36px;padding:0 11px;gap:5px;font-size:13px}');
    expect(phone).toContain('.bvc .iconbtn{width:40px;height:40px}');
    expect(phone).toContain('.bvc .avatar{width:40px;height:40px}');
    expect(phone).toContain('.bvc .kc-ico{width:30px;height:30px}');
    expect(phone).toContain('.bvc .kc-word{display:none}');
  });
});
