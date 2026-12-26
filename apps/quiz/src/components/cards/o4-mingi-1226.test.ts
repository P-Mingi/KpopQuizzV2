// CARDS-V4, Mingi 2026-12-26: the Share button back in the v4 summary (today's rule, words and behaviour, placed like the prototype's buttons); the pack
// of the v4 opening in the site's pack colours (the source Pack3D reads), the golden pack gold, the kit's shape and motion kept; Open 5 in the cream room
// before the tear and the dark room from the tear to the summary, as the single pack.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { THEMES, packLook } from '@/lib/cards/kc-themes';
import { shareOf } from '@/lib/cards/opening4-plan';

import { packColors4, packInks4 } from './o4-opening';
import { colorwayOf, groupInks, themeInks } from './pack-inks';

import type { Rarity } from '@/lib/cards/types';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const APP = path.resolve(HERE, '../../..');
const read = (p: string): string => fs.readFileSync(path.join(APP, p), 'utf8');
const pack = (rs: Rarity[]): { r: Rarity; n: number }[] => rs.map((r, i) => ({ r, n: 100 + i }));

describe('the Share button of the v4 summary', () => {
  it('follows today\'s rule: the best card from Gold up, the invites on, never in a demo', () => {
    expect(shareOf(pack(['C', 'U', 'R', 'SR', 'UR']), { invites: true })).toEqual({ path: '/api/cards/share/104?f=story', label: 'Share Gold' });
    expect(shareOf(pack(['C', 'L', 'R', 'SR', 'UR']), { invites: true })).toEqual({ path: '/api/cards/share/101?f=story', label: 'Share Full Art' });
    expect(shareOf(pack(['C', 'U', 'R', 'SR', 'SR']), { invites: true })).toBeNull();
    expect(shareOf(pack(['C', 'U', 'R', 'SR', 'UR']), { invites: false })).toBeNull();
    expect(shareOf(pack(['C', 'U', 'R', 'SR', 'UR']), { invites: true, demo: true })).toBeNull();
    expect(shareOf([], { invites: true })).toBeNull();
    // every card of one edition: today's best is the first card (bestIndex -1), and Gold or Full Art still shares
    expect(shareOf(pack(['UR', 'UR', 'UR', 'UR', 'UR']), { invites: true })).toEqual({ path: '/api/cards/share/100?f=story', label: 'Share Gold' });
    // a tie: the first of them
    expect(shareOf(pack(['C', 'UR', 'R', 'UR', 'U']), { invites: true })?.path).toBe('/api/cards/share/101?f=story');
  });
  it('is today\'s rule, words and behaviour: the same test, the same label, the same share sheet with the link as the fallback', () => {
    const v7 = read('src/components/cards/v7-opening.tsx');
    const o4 = read('src/components/cards/o4-opening.tsx');
    expect(v7).toContain("const share = flags.invites && !demo && best && ri(best.r) >= 4 ? withBasePath(shareImagePath(best.card.n, 'story')) : null;");
    expect(v7).toContain('Share {LABEL[best!.r]}</a>');
    expect(read('src/components/cards/v7-engine.tsx')).toContain('best: this.rows[bestIndex(rars) >= 0 ? bestIndex(rars) : 0]!');
    const body = (src: string): string => {
      const at = src.indexOf('const onShare = (e: React.MouseEvent<HTMLAnchorElement>): void => {');
      expect(at).toBeGreaterThan(0);
      return src.slice(at, src.indexOf('\n  };', at));
    };
    expect(body(o4)).toBe(body(v7));
    expect(o4).toContain("const shared = useMemo(() => shareOf(rows.map((x) => ({ r: x.r, n: x.card.n })), { invites: flags.invites, demo: !!demo }), [rows, flags.invites, demo]);");
    expect(o4).toContain('const share = shared ? withBasePath(shared.path) : null;');
  });
  it('is placed like the prototype\'s buttons: an outline pill in a row of its own above the actions, after them in the reading order, the totals lifted', () => {
    const o4 = read('src/components/cards/o4-opening.tsx');
    const share = o4.indexOf('<div className="ov-share"><a className="btn-outline" href={share} onClick={onShare}>{shared!.label}</a></div>');
    expect(share).toBeGreaterThan(o4.indexOf('<div className="ov-actions">'));
    expect(o4).toContain("<div className={share ? 'totals lift' : 'totals'}>");
    const css = read('public/cards-opening4/opening4.css');
    // the actions sit 26 px up, 54 px tall, 10 px of gap: the share row starts 90 px up, the totals 64 px higher than without it
    expect(css).toContain('.kco4 .ov-share{position:absolute;left:12px;right:12px;bottom:calc(90px + env(safe-area-inset-bottom,0px));display:flex;justify-content:center}');
    expect(css).toContain('.kco4 .totals.lift{bottom:176px}');
    expect(css).toContain('.kco4 .sum.on .ov-actions,.kco4 .sum.on .ov-share,.kco4 .sum.on .totals a{pointer-events:auto}');
  });
});

describe('the colours of the v4 pack', () => {
  it('are Pack3D\'s colourway of the pack today\'s opening would print: each theme, the pack of the day, the default pack', () => {
    for (const t of THEMES) {
      const look = packLook({ theme: t.id });
      const cw = colorwayOf(themeInks(t.id));
      expect(packInks4(look)).toEqual(themeInks(look.path));
      expect(packColors4(look)).toEqual({ a: cw.body, b: cw.mid, c: cw.edge, ink: cw.type });
    }
    const daily = packLook({ daily: { name: 'Stray Kids', a: '#D0021B', c: '#1A1A1A' } });
    expect(packInks4(daily)).toEqual(groupInks(daily.title, daily.c[0], daily.c[2]));
    const cw = colorwayOf(groupInks(daily.title, daily.c[0], daily.c[2]));
    expect(packColors4(daily)).toEqual({ a: cw.body, b: cw.mid, c: cw.edge, ink: cw.type });
    expect(packColors4(undefined)).toEqual((({ body, mid, edge, type }) => ({ a: body, b: mid, c: edge, ink: type }))(colorwayOf(null)));
    // the themes really differ (the kit's one gradient is gone)
    expect(new Set(THEMES.map((t) => packColors4(packLook({ theme: t.id })).a)).size).toBe(THEMES.length);
  });
  it('choose the inks as today\'s opening does for Pack3D', () => {
    expect(read('src/components/cards/v7-opening.tsx')).toContain("inks: look ? (look.path === 'daily' ? groupInks(look.title, look.c[0], look.c[2]) : themeInks(look.path)) : null");
    expect(read('src/components/cards/o4-opening.tsx')).toContain("return look ? (look.path === 'daily' ? groupInks(look.title, look.c[0], look.c[2]) : themeInks(look.path)) : null;");
  });
  it('change only the colours: the kit\'s gradient and sheen take the variables, the golden pack keeps the kit\'s gold, the shape and the motion are untouched', () => {
    const css = read('public/cards-opening4/opening4.css');
    expect(css).toContain('linear-gradient(168deg,var(--pk-a,#FF3E86) 0%,var(--pk-b,#C55BFF) 46%,var(--pk-c,#4CC9FF) 100%)}');
    expect(css).toContain('.kco4 .pk-face.gold{background:radial-gradient(120% 70% at 50% 0%,rgba(255,255,255,.42),transparent 55%),radial-gradient(90% 50% at 50% 110%,rgba(90,50,0,.35),transparent 70%),linear-gradient(168deg,#FFF1B8 0%,#F2B53A 52%,#B77A0E 100%)}');
    expect(css).toMatch(/\.kco4 \.pack\{[^}]*color:var\(--pk-ink,#fff\)\}/);
    const o4 = read('src/components/cards/o4-opening.tsx');
    expect(o4).toContain('golden, colors: golden ? null : packColors4(look),');
    const st = read('src/components/cards/o4-stage.ts');
    expect(st).toContain("if (o.colors) for (const el of [main, top]) { el.style.setProperty('--pk-a', o.colors.a); el.style.setProperty('--pk-b', o.colors.b); el.style.setProperty('--pk-c', o.colors.c); el.style.setProperty('--pk-ink', o.colors.ink); }");
    expect((st.match(/--pk-/g) ?? []).length).toBe(4);
  });
});

describe('Open 5 in the room of the single pack', () => {
  it('cream before the tear, dark from the tear to the summary, only while both v4 flags are on and several packs open', () => {
    const v7 = read('src/components/cards/v7-opening.tsx');
    expect(v7).toContain('const day = opening4 && packs > 1;');
    expect(v7).toContain("<div ref={root} className={day ? 'kcu-v7 v7-day' : 'kcu-v7'} data-testid=\"cards-opening-v7\">");
    expect(v7).toContain("{day ? <link rel=\"stylesheet\" href={withBasePath('/cards-open5/room.css')} precedence=\"kpopcards-open5\" /> : null}");
    expect(v7).toContain('{day ? <div className="v7-day-veil" aria-hidden="true" /> : null}');
    expect(v7).toContain("...(day ? { onTear: () => { const h = root.current; if (!h?.classList.contains('v7-day')) return; h.classList.remove('v7-day'); h.querySelector('.v7-day-veil')?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: 'ease-out' }); } } : {}),");
  });
  it('the engine says when Open 5 is torn: at its first pack, and when a tap tears every pack at once', () => {
    const e = read('src/components/cards/v7-engine.tsx');
    expect(e).toContain('    R.torn[k] = 1;\n    this.o.onTear?.();');
    expect(e).toContain("    G.phase = 'mdeal';\n    this.o.onTear?.();\n    this.setHint('');");
  });
  it('its stylesheet animates nothing and only the opening of several packs asks for it', () => {
    const css = read('public/cards-open5/room.css');
    expect(css).not.toMatch(/@keyframes|transition|animation/);
    expect(css).toContain('.kcu-v7.v7-day .v7-day-veil{opacity:1}');
    const users: string[] = [];
    const walk = (d: string): void => {
      for (const x of fs.readdirSync(d, { withFileTypes: true })) {
        const p = path.join(d, x.name);
        if (x.isDirectory()) walk(p);
        else if (/\.(tsx?|css)$/.test(x.name) && !/\.test\./.test(x.name) && fs.readFileSync(p, 'utf8').includes('cards-open5/room.css')) users.push(path.relative(APP, p));
      }
    };
    walk(path.join(APP, 'src'));
    expect(users).toEqual(['src/components/cards/v7-opening.tsx']);
  });
});
