// KpopCards CARDS-UPGRADE-1 lane B: the v7 opening with the flag on. The shell (SSR markup), the engine's clock (a tap is never lost, a jump ends every step),
// the one canvas (at most 260 particles), the class prefix, and the mount's switch. The stage itself is proven by the Playwright scripts of lane B.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

import { buildFixtureCatalog } from '@/lib/cards/ui-fixture';
import { buildSlim } from '@/lib/cards/ui-model';
import { UPGRADE_FLAGS_OFF } from '@/lib/kpopcards/upgrade-contract';

const slim = buildSlim(buildFixtureCatalog());
const flagsOn = { ...UPGRADE_FLAGS_OFF, v7Opening: true, autoShards: true, invites: true, rhythm: true };
const ctx: Record<string, unknown> = {
  status: 'ready', now: null, catalog: slim, owned: new Map(), lastPack: null, byN: new Map(slim.cards.map((c) => [c.n, c])), panoByP: new Map(), toast: vi.fn(), kc: null, lobby: null,
  state: { stock: 3 }, fixture: true, demo: false, protoExample: false, refresh: vi.fn(), applyResult: vi.fn(), clearNew: vi.fn(), toggleFav: vi.fn(), recycle: vi.fn(), api: null, newSet: new Set(), socialHidden: false, upgrade: flagsOn,
};
vi.mock('./cards-provider', () => ({ useCards: () => ctx }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), usePathname: () => '/kpopcards' }));

import { meetIdol } from '@/lib/cards/kc-idol';
import { PackOpeningV7, v4Quiet } from './v7-opening';
import { Core, cx, pfx, spring } from './v7-core';
import { Fx, MAX_P } from './v7-fx';

const shown = (html: string): string => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const first = slim.cards.slice(0, 5);
const html = (extra: Record<string, unknown> = {}): string => renderToStaticMarkup(createElement(PackOpeningV7, { cards: first.map((c) => ({ n: c.n, isNew: true })) as never, source: 'stock', onClose: vi.fn(), ...extra } as never));

describe('the shell with the flag on', () => {
  it('has the bar, the speed and the reveal controls with the words of the spec, and no URL path on screen', () => {
    const h = html();
    expect(shown(h)).toContain('Hold to speed up');
    expect(shown(h)).toContain('Reveal all');
    expect(h).not.toMatch(/kpopcards\/open/);
    expect(h).not.toMatch(/Something shines/);
    expect(h).toContain('class="kcu-v7"');
  });
  it('names the pack by where it comes from: a visitor reads that it is a demo', () => {
    expect(html({ demo: { onSignIn: vi.fn() } })).toContain('<span class="v7-path">DEMO PACK</span>');
    expect(html({ source: 'daily' })).toContain('<span class="v7-path">PACK OF THE DAY</span>');
    expect(html({ source: 'bonus' })).toContain('<span class="v7-path">BONUS PACK</span>');
  });
  it('the demo hides the shard counter', () => { expect(html({ demo: { onSignIn: vi.fn() } })).toMatch(/class="v7-pill" hidden/); });
  it('shows no sound chip on the server render (it reads the device after mount)', () => { expect(html()).not.toContain('Sound on</span>'); });
});

describe('the class prefix', () => {
  it('prefixes its own classes and keeps the card art classes', () => {
    expect(cx('pk-strip torn')).toBe('v7-pk-strip v7-torn');
    expect(cx('card ed-gold c-art')).toBe('card ed-gold c-art');
    expect(pfx('.pk-front .card .c-in')).toBe('.v7-pk-front .card .c-in');
  });
});

describe('the clock: a tap is never lost', () => {
  it('finish() runs every pending step, in time order, once', () => {
    const c = new Core(() => false);
    const log: number[] = [];
    c.at(300, () => log.push(3)); c.at(100, () => log.push(1)); c.at(200, () => log.push(2));
    expect(c.busy).toBe(true);
    expect(c.finish()).toBe(true);
    expect(log).toEqual([1, 2, 3]);
    expect(c.busy).toBe(false);
    c.frame(1000);
    expect(log).toEqual([1, 2, 3]);
  });
  it('a step that adds a step is run by jump(), up to ten passes', () => {
    const c = new Core(() => false);
    const log: string[] = [];
    c.at(50, () => { log.push('a'); c.at(50, () => { log.push('b'); c.at(50, () => log.push('c')); }); });
    c.jump();
    expect(log).toEqual(['a', 'b', 'c']);
  });
  it('timers follow the speed: x3 reaches a 300 ms step in 100 ms of frames, x0.25 needs four times longer', () => {
    const fast = new Core(() => false); fast.ff = true;
    let hit = 0; fast.later(() => { hit++; }, 300); fast.frame(99); expect(hit).toBe(0); fast.frame(2); expect(hit).toBe(1);
    const slow = new Core(() => false); slow.slow = true;
    let h2 = 0; slow.later(() => { h2++; }, 100); slow.frame(399); expect(h2).toBe(0); slow.frame(2); expect(h2).toBe(1);
  });
  it('a spring ends at 1', () => { expect(spring(0.5)).toMatch(/1\)$|cubic-bezier/); });
});

describe('the one canvas', () => {
  it('holds at most 260 particles, motes included', () => {
    const cv = { width: 0, height: 0, getContext: () => null } as unknown as HTMLCanvasElement;
    vi.stubGlobal('innerWidth', 390); vi.stubGlobal('innerHeight', 844);
    const f = new Fx(cv, () => false);
    f.motes(30);
    for (let i = 0; i < 20; i++) f.burst(10, 10, { n: 60 });
    expect(f.count).toBe(MAX_P);
    expect(MAX_P).toBe(260);
    vi.unstubAllGlobals();
  });
  it('reduced motion draws nothing', () => {
    const cv = { width: 0, height: 0, getContext: () => null } as unknown as HTMLCanvasElement;
    vi.stubGlobal('innerWidth', 390); vi.stubGlobal('innerHeight', 844);
    const f = new Fx(cv, () => true);
    f.burst(1, 1, { n: 50 }); f.motes(10);
    expect(f.count).toBe(0);
    vi.unstubAllGlobals();
  });
});

describe('the mount and the sources', () => {
  const read = (p: string): string => readFileSync(join(__dirname, p), 'utf8');
  it('the mount always runs the new opening, whatever NET_CARDS_V7_OPENING says', () => {
    const m = read('opening-mount.tsx');
    expect(m).not.toMatch(/v7Opening/);
    expect(m).toMatch(/const Opening = PackOpeningV7;/);
    expect(m).not.toMatch(/from '\.\/pack-opening'/);
  });
  it('only transform and opacity animate: no layout property in a keyframe of the engine', () => {
    const e = read('v7-engine.tsx');
    expect(e).not.toMatch(/\b(?:left|top|width|height|margin|filter|boxShadow):\s*['`"]?[\d-][^,}]*\}\s*(?:,|\])\s*,?\s*\{\s*duration/);
    expect(e).not.toMatch(/mix-blend-mode/);
  });
  it('the old opening component is gone; the panorama reveal keeps the old stage files it still uses', () => {
    expect(() => read('pack-opening.tsx')).toThrow();
    expect(read('pano-reveal.tsx')).toMatch(/cards-opening\.css/);
  });
});

describe('CARDS-V4, Mingi 2026-12-26: the Open 5 summary with both flags on has no meet link and no edition ladder', () => {
  const rows = slim.cards.filter((c) => c.kind === 'idol').slice(0, 5).map((card) => ({ isNew: true, card }));
  const meet = meetIdol(rows, slim.cards, new Map(), false);
  const ladder = { owned: ['C'], exists: ['C', 'U', 'R', 'SR', 'UR', 'L'], first: null };
  it('both flags on (ctx.opening4): the two are gone', () => {
    expect(meet).not.toBeNull();
    expect(v4Quiet(true, meet)).toBeNull();
    expect(v4Quiet(true, ladder)).toBeNull();
  });
  it('one flag or none (ctx.opening4 is only true with both): the two stay as today', () => {
    expect(v4Quiet(false, meet)).toBe(meet);
    expect(v4Quiet(false, ladder)).toBe(ladder);
    expect(v4Quiet(false, null)).toBeNull();
  });
  it('the summary reads both through the gate, and its markup of the two is unchanged', () => {
    const src = readFileSync(join(__dirname, 'v7-opening.tsx'), 'utf8');
    expect(src).toContain('const meet = useMemo(() => v4Quiet(opening4, meetIdol(');
    expect(src).toContain('return v4Quiet(opening4, !demo && top && ri(top.r) >= 2 && l.exists.length ? l : null); }, [opening4,');
    expect(src).toContain('opening4 = ctx.opening4 === true');
    expect(src).toContain('{meet ? <p className="v7-meet"><Link href={meet.href}>New to you: meet {meet.name}</Link></p> : null}');
    expect(src).toContain('{topLadder && top && sum.vars.ladder ? <span className="v7-sum-lad"><EditionLadder');
    // the layout makes room for them only when they show (the reserve counts meet, the grid reads more.ladder)
    expect(src).toContain('24 * ((meet ? 1 : 0)');
    expect(src).toContain('const more = { ladder: !!topLadder,');
  });
});
