// CARDS-V4, Mingi 2026-12-26: the Share button back in the v4 summary (today's rule, words and behaviour, placed like the prototype's buttons); the pack
// of the v4 opening in the site's pack colours (the source Pack3D reads), the golden pack gold, the kit's shape and motion kept; and, Mingi's
// correction of the same day, the dark room from the first frame to the summary: the single pack has no cream page any more, Open 5 keeps today's room.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { THEMES, packLook } from '@/lib/cards/kc-themes';
import { announce } from '@/lib/cards/opening-plan-d2';
import { summaryText } from '@/lib/cards/opening-plan-v7';
import { cardTags4, copyCounts, shareOf, worthLine4 } from '@/lib/cards/opening4-plan';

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

describe('the dark room from the first frame to the summary (Mingi 2026-12-26, his correction)', () => {
  it('the v4 single pack: no cream page, the room lit and the dark ink from the first frame, through the leave', () => {
    const css = read('public/cards-opening4/opening4.css');
    expect(css).not.toMatch(/#ECE8E2|var\(--bg\)/i);
    expect(css).toMatch(/\.kco4-page\{--stagebg:#0D0717;[^}]*background:var\(--stagebg\);color:#fff;/);
    expect(css).toMatch(/\.kco4\{[^}]*background:var\(--stagebg\);/);
    expect(css).toContain('.kco4 .room{background:radial-gradient(120% 70% at 50% 42%,#2A1650 0%,#170C2C 48%,var(--stagebg) 100%);opacity:1}');
    // the light surfaces left are the kit's labels and land tag on the dark room, and the controls the dark class overrides
    expect(css).toContain('.kco4.dark .skip{');
    expect(css).toContain('.kco4.dark .tot{');
    expect(read('src/components/cards/o4-opening.tsx')).toContain('<section ref={root} className="kco4 dark" role="dialog"');
    const st = read('src/components/cards/o4-stage.ts');
    expect(st).not.toContain('room(false)');
    expect(st).toContain('a.room.s.o = 1;');
    expect(st).toContain('function lights(): void { N.room.s.o = 1; room(true); }');
    // the leave no longer fades the room back to the page
    expect(st).not.toMatch(/N\.room\.s\.o = Math\.min/);
  });
  it('Open 5 keeps today\'s room, dark from its first frame: no cream phase, no tear hook, no stylesheet of its own', () => {
    const v7 = read('src/components/cards/v7-opening.tsx');
    expect(v7).toContain('<div ref={root} className="kcu-v7" data-testid="cards-opening-v7">');
    expect(v7).not.toMatch(/v7-day|cards-open5|onTear/);
    expect(read('src/components/cards/v7-engine.tsx')).not.toContain('onTear');
    expect(fs.existsSync(path.join(APP, 'public/cards-open5'))).toBe(false);
    const css = read('src/styles/cards/cards-opening-v7.css');
    expect(css).toContain('--room-0:#05020B;');
    expect(css).toMatch(/background:var\(--room-0\)/);
  });
});

describe('the reveal with both flags on: under each card, the prototype\'s words and no idol ladder (Mingi 2026-12-26)', () => {
  // The kit's label (page/open/opening.js, the validated prototype): the edition with its gem and name, then "New", or "+1 copy" and the count of
  // copies (x1, then x2 once merged); plus Mingi's shards line of the same day ("Duplicate kept · worth N shards", today's dupKept).
  const label = (x: Parameters<typeof cardTags4>[0] & { copy?: number }, count: Parameters<typeof cardTags4>[1]): string[] => {
    const w = worthLine4(x);
    return [...cardTags4(x, count).map((t) => t.text), ...(w ? [w] : [])];
  };
  it('where the cards are revealed: one pack goes to the v4 opening, Open 5 to today\'s deal of the grid, which writes no line under a card', () => {
    expect(read('src/components/cards/opening-mount.tsx')).toContain('const Shown = opening4 && extra.packs === 1 ? PackOpeningV4 : Opening;');
    const e = read('src/components/cards/v7-engine.tsx');
    const multi = e.slice(e.indexOf('  private setupMulti('), e.indexOf('  private multiSummary('));
    expect(multi.length).toBeGreaterThan(1000);
    expect(multi).not.toMatch(/startCard\(|showLine\(|ladderHTML|v7-el-lad/);
    // the line with the ladder is drawn by showLine only, and showLine only from startCard, the reveal of one pack
    expect(e.split('this.showLine(').length - 1).toBe(2);
    expect(e.slice(e.indexOf('  private startCard('), e.indexOf('  private showLine(')).split('this.showLine(').length - 1).toBe(2);
  });
  it('the v4 opening draws no idol ladder anywhere', () => {
    for (const f of ['src/components/cards/o4-opening.tsx', 'src/components/cards/o4-stage.ts', 'src/lib/cards/opening4-plan.ts', 'public/cards-opening4/opening4.css']) {
      expect(read(f), f).not.toMatch(/EditionLadder|ladderHTML|ladderLine|v7-el-lad|of 6 editions/);
    }
    // its label: the tags in order, then the shards line
    expect(read('src/components/cards/o4-stage.ts')).toContain("r.tags.map((t) => tagHTML(r.r, t)).join('') + (r.worth ? `<span class=\"rtag dup worth\">${esc(r.worth)}</span>` : '')");
    expect(read('src/components/cards/o4-opening.tsx')).toContain('tags: cardTags4(x, count, o), worth: worthLine4(x, o),');
  });
  it('the words, in the prototype\'s order: the edition, New; or the edition, +1 copy, the count, the shards line', () => {
    expect(label({ r: 'R', isNew: true }, null)).toEqual(['Holo', 'New']);
    const counts = copyCounts([{ n: 7, isNew: false, copy: 0, converted: false }], () => 2);
    expect(counts[0]).toEqual({ before: 1, after: 2 });
    expect(label({ r: 'U', isNew: false, copy: 0 }, counts[0]!)).toEqual(['Stage', '+1 copy', 'x1', 'Duplicate kept · worth 2 shards']);
    // a number is never guessed: no count, the line stays
    expect(label({ r: 'C', isNew: false, copy: 0 }, null)).toEqual(['Standard', '+1 copy', 'Duplicate kept · worth 1 shard']);
  });
  it('flags off, or one flag only: today\'s v7 reveal, its idol ladder included, untouched', () => {
    const e = read('src/components/cards/v7-engine.tsx');
    expect(e).toContain('      if (!this.o.demo && info.exists.length) {');
    expect(e).toContain('const lad = this.o.ladderHTML?.(info.owned, info.exists, c.r) ?? \'\';');
    expect(e).not.toMatch(/under4|opening4/);
    expect(read('src/components/cards/v7-opening.tsx')).toContain('ladderHTML: (owned, exists, fresh) => renderToStaticMarkup(createElement(EditionLadder,');
  });
});

describe('a duplicate with both flags on: the chip says the count, the line does not, a screen reader hears it once (Mingi 2026-12-26)', () => {
  const words = (x: Parameters<typeof cardTags4>[0] & { copy?: number }, count: Parameters<typeof cardTags4>[1]): string[] => {
    const w = worthLine4(x);
    return [...cardTags4(x, count).map((t) => t.text), ...(w ? [w] : [])];
  };
  it('a known count: the chip x1 turns to the real count x2 at the merge, the line has no count', () => {
    expect(words({ r: 'C', isNew: false, copy: 2 }, { before: 1, after: 2 })).toEqual(['Standard', '+1 copy', 'x1', 'Duplicate kept · worth 1 shard']);
    expect(words({ r: 'U', isNew: false, copy: 2 }, { before: 1, after: 2 })).toEqual(['Stage', '+1 copy', 'x1', 'Duplicate kept · worth 2 shards']);
    const st = read('src/components/cards/o4-stage.ts');
    expect(st).toContain('if (l.cnt && r.count) l.cnt.textContent = `x${r.count.after}`;');
  });
  it('an unknown count: +1 copy with no figure, the line still without a count, no number invented', () => {
    expect(copyCounts([{ n: 7, isNew: false, converted: false }], () => undefined)).toEqual([null]);
    expect(words({ r: 'C', isNew: false }, null)).toEqual(['Standard', '+1 copy', 'Duplicate kept · worth 1 shard']);
    expect(words({ r: 'SR', isNew: false, copy: 0 }, null)).toEqual(['Era', '+1 copy', 'Duplicate kept · worth 12 shards']);
    expect(words({ r: 'SR', isNew: false, copy: 0 }, null).join(' ')).not.toMatch(/\bx\d/);
  });
  it('a screen reader hears the count exactly once: in the announcement of the card, never from the chip or the line (aria-hidden)', () => {
    // the chip and the line live in the labels, hidden from assistive tech; the card is said once, by the live region
    expect(read('src/components/cards/o4-opening.tsx')).toContain('<div className="labels" aria-hidden="true" />');
    expect(read('src/components/cards/o4-opening.tsx')).toContain('say: announce(x.r, x.card.name, x.card.group ?? null, { isNew: x.isNew, ...(count ? { copy: count.after } : {}),');
    expect(read('src/components/cards/o4-stage.ts')).toContain('say(`${r.say}. Card ${i + 1} of ${n}.`);');
    const known = announce('C', 'Jin', 'BTS', { isNew: false, copy: 2 });
    expect(known).toBe('Standard, 1 of 6, Jin, BTS, duplicate, you have 2');
    expect(known.split('you have').length - 1).toBe(1);
    const unknown = announce('C', 'Jin', 'BTS', { isNew: false });
    expect(unknown).toBe('Standard, 1 of 6, Jin, BTS, duplicate');
    expect(unknown).not.toMatch(/you have|x\d/);
    // the line the eye reads carries no count either way
    expect(worthLine4({ r: 'C', isNew: false, copy: 2 })).toBe('Duplicate kept · worth 1 shard');
  });
});

describe('the kit on the both-flags path (ORCH 2026-12-26, gaps 1 and 7)', () => {
  const row = (r: Rarity, isNew: boolean) => ({ r, isNew, copy: isNew ? 1 : 2, converted: false, shards: 0, kept: false, wished: false, fullArtGuarantee: false, pity: false, pair: false, name: 'A' });
  it('gap 1: the single-pack summary says "Best: <edition>" from the real best card, beside "N new" and the duplicates\' worth', () => {
    const t = summaryText([row('C', false), row('C', true), row('U', false), row('R', true), row('SR', true)], { multi: false, demo: false });
    expect(t.totals.map((x) => x.parts.map((q) => q.t).join(''))).toEqual(['3new', '2duplicates, worth 3 shards', 'Best: Era']);
    // the v4 summary shows every total (today's v7 summary leaves "best" to its headline)
    expect(read('src/components/cards/o4-opening.tsx')).toContain('{sumText.totals.map((t) => <span key={t.kind} className="tot">');
    expect(read('src/components/cards/o4-opening.tsx')).not.toMatch(/sumText\.totals\.filter/);
  });
  it('gap 7: the pills under a card take the kit\'s light tokens, on the labels only (white on the dark room)', () => {
    const css = read('public/cards-opening4/opening4.css');
    expect(css).toContain('.kco4 .labels{--surface:#fff;--surface-alt:#F3F1ED;--txt1:#1A1714;--txt2:#6B6560;--border:rgba(26,23,20,.10);--brand-btn:#D13A6E}');
    expect(css.match(/--surface:#fff/g)).toHaveLength(1);
    // WCAG AA (4.5:1) for every pill's text on its own background, the kit's colours
    const lum = (h: string): number => { const c = [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!; };
    const ratio = (a: string, b: string): number => { const [h, l] = [lum(a), lum(b)].sort((x, y) => y - x); return (h! + 0.05) / (l! + 0.05); };
    expect(ratio('#1A1714', '#FFFFFF')).toBeGreaterThanOrEqual(4.5); // the edition
    expect(ratio('#6B6560', '#F3F1ED')).toBeGreaterThanOrEqual(4.5); // +1 copy, the shards line
    expect(ratio('#FFFFFF', '#D13A6E')).toBeGreaterThanOrEqual(4.5); // New
    expect(ratio('#FFFFFF', '#1A1714')).toBeGreaterThanOrEqual(4.5); // the count
  });
});
