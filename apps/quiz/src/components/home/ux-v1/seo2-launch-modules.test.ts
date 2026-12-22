// SEO-2 (T-01, T-02, T-03, A4-01, T-04): the launch modules of kpopquiz.org stay, but they never feed a snippet, and on a phone they come after the quiz lists.
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

const src = (f: string): string => readFileSync(new URL(f, import.meta.url), 'utf8');

describe('T-03: data-nosnippet on the promos of the home', () => {
  it('the Kpopdle card carries it', async () => {
    vi.doMock('@/components/photos/game-mark', () => ({ GameMark: () => null, firstSavedIcon: () => null }));
    const { KpopdleHomeCard } = await import('./kpopdle-home');
    const html = renderToStaticMarkup(h(KpopdleHomeCard, { view: { gameNo: 3, fansFound: null } }));
    expect(html).toMatch(/<section class="p1-kd"[^>]* data-nosnippet/);
    vi.doUnmock('@/components/photos/game-mark');
  });
  it('the KpopCards banner carries it on kpopquiz.org (nosnippet) and not on bunnyverse.org, where it is the home content', async () => {
    vi.doMock('next/image', () => ({ default: (p: Record<string, unknown>) => h('img', { src: p.src as string, alt: p.alt as string }) }));
    const { CardsBanner } = await import('@/components/cards-bridge/cards-banner');
    expect(renderToStaticMarkup(h(CardsBanner, { href: '/x', nosnippet: true }))).toMatch(/<section id="kpopcards"[^>]* data-nosnippet/);
    expect(renderToStaticMarkup(h(CardsBanner, { href: '/x' }))).not.toContain('data-nosnippet');
    expect(src('../../cards-bridge/packs-home.tsx')).toContain('nosnippet />');
    expect(src('../../hub/home/home-cards.tsx')).not.toContain('nosnippet');
    vi.doUnmock('next/image');
  });
});

describe('T-03 and A4-01: on a phone the promos come after "Trending this week", from the same single copy in the HTML', () => {
  const css = src('../../../styles/ux-v1/p1.css');
  const block = css.slice(css.indexOf('SEO-2 T-03 and A4-01'));
  it('the DOM order of the home is unchanged (one copy, owner side by side row from 761px): only CSS moves it', () => {
    expect(src('./ux-home.tsx')).toContain('{afterHeader ? <>{afterHeader}{qotdRow}</> : qotdRow}');
  });
  it('under 761px the page is a column, the promos have order 1, what follows the trending section order 2', () => {
    expect(block).toContain('@media (max-width: 760px)');
    expect(block).toMatch(/\.p1-home\.ux-pg:has\(> :is\(\.p1-today, \.p1-kd, \.p1-cards\)\) \{ display: flex; flex-direction: column; \}/);
    expect(block).toMatch(/> \.p1-today, \.p1-home\.ux-pg > \.p1-kd, \.p1-home\.ux-pg > \.p1-cards \{ order: 1; \}/);
    expect(block).toContain('.p1-home.ux-pg > .p1-trend-sec ~ * { order: 2; }');
    expect(block).not.toContain('min-width: 761px');
  });
  it('the trending section carries the marker the CSS reads', () => {
    expect(src('./ux-home.tsx')).toContain('ux-sec ux-sec-lg p1-trend-sec');
  });
});

describe('T-01: on a hub the two promos come after the About and the FAQ', () => {
  it('both branches of the hub put the card and the Cards block after faqSection', () => {
    const hub = src('../../group/ux-v1/hub.tsx');
    expect(hub).toMatch(/\{aboutSection\}\s*\{faqSection\}\s*\{kpopdleCard\}\s*\{cardsCard\}/);
    expect(hub).toMatch(/\{aboutSection\}\s*\{faqSection\}\s*\{kpopdleCard\}\s*<\/div>/);
    expect(hub).not.toMatch(/\{aboutSection\}\s*\{kpopdleCard\}/);
  });
  it('the Kpopdle card of a hub carries data-nosnippet', async () => {
    const { KpopdleGroupCard } = await import('../../group/ux-v1/kpopdle-group');
    expect(renderToStaticMarkup(h(KpopdleGroupCard, { name: 'ILLIT', line: 'The 5 members of ILLIT are in the Kpopdle' }))).toMatch(/<section class="p5-kg"[^>]* data-nosnippet/);
  });
});

describe('T-02: the launch loaders start with the hub reads', () => {
  it('the hub starts both loaders before it awaits its reads, and a failed read still settles the roster', () => {
    const hub = src('../../group/ux-v1/hub.tsx');
    expect(hub.indexOf('kpopdle: loadKpopdleGroup(g, roster)')).toBeGreaterThan(-1);
    expect(hub.indexOf('kpopdle: loadKpopdleGroup(g, roster)')).toBeLessThan(hub.indexOf('const got = await readAll(r)'));
    expect(hub).toContain('cards: loadCardsGroup(g)');
    expect(hub).toContain('promos?.settle(null)');
    expect(hub).toContain('promos?.settle(memberCount)');
  });
});

describe('T-04: the links of the long lists of quiz cards do not prefetch', () => {
  it.each(['../../ux-v1/quiz-card.tsx', '../../ux-v1/text-card.tsx', './quiz-rows.tsx', '../../group/ux-v1/hub-plus.tsx'])('%s', (f) => {
    expect(src(f)).toContain('prefetch={false}');
  });
  it('the quiz card link renders without a prefetch of its own (next/link prefetch=false)', async () => {
    const linkProps: Array<Record<string, unknown>> = [];
    vi.doMock('next/link', () => ({ default: (p: Record<string, unknown>) => { linkProps.push(p); return h('a', { href: p.href as string }); } }));
    vi.doMock('@/lib/ux-v1/a0/group-photos', () => ({ SERIES_ART: {}, groupPhotoUrl: () => null }));
    const { TextCard } = await import('../../ux-v1/text-card');
    renderToStaticMarkup(h(TextCard, { href: '/q/x', title: 'T', quizType: 'multiple_choice', difficulty: 'easy', plays: 3, averagePct: null }));
    expect(linkProps.every((p) => p.prefetch === false)).toBe(true);
    expect(linkProps.length).toBeGreaterThan(0);
    vi.doUnmock('next/link');
    vi.doUnmock('@/lib/ux-v1/a0/group-photos');
  });
});

describe('T-04: every /q/ link of the BTS hub lists and the fan rows is without prefetch', () => {
  it.each(['../../group/ux-v1/hub-plus.tsx', '../../group/ux-v1/hub.tsx'])('%s: no /q/ Link without prefetch={false}', (f) => {
    const links = src(f).match(/<Link href=\{`\/q\/[^>]*>/g) ?? [];
    expect(links.length).toBeGreaterThan(0);
    for (const l of links) expect(l).toContain('prefetch={false}');
  });
});

describe('T-02: the home starts the Kpopdle module with the health reads', () => {
  it('loadKpopdleHome is started before the Promise.all of the health reads and awaited after settleRender', () => {
    const home = src('./ux-home.tsx');
    const start = home.indexOf('const kpopdlePromise = IS_KPOP ? Promise.resolve(null) : loadKpopdleHome()');
    const idolStart = home.indexOf('const idolPromise = IS_KPOP ? loadKpopdleToday()');
    expect(start).toBeGreaterThan(-1);
    expect(idolStart).toBeGreaterThan(-1);
    expect(start).toBeLessThan(home.indexOf("health.read('qotd'"));
    expect(idolStart).toBeLessThan(home.indexOf("health.read('qotd'"));
    expect(home.indexOf('await idolPromise')).toBeGreaterThan(home.indexOf('await settleRender(health)'));
    expect(home.indexOf('await kpopdlePromise')).toBeGreaterThan(home.indexOf('await settleRender(health)'));
    expect(home).not.toContain('await loadKpopdleHome()');
  });
});

describe('T-01: the card codes are not in the server output of a group page, Flight payload included', () => {
  it('the section passes the island its slug only, never the card list', () => {
    const section = src('../../cards-bridge/cards-group.tsx');
    expect(section).toContain('<CardsGroupLoader slug={slug} />');
    expect(section).not.toMatch(/<CardsGroupGrid/);
    expect(section).not.toMatch(/cards=\{/);
  });
  it('the loader island renders nothing for a guest and no card code is in its props', async () => {
    vi.doMock('@/components/cards-bridge/use-cards-me', () => ({ useCardsMe: () => null }));
    const { CardsGroupLoader } = await import('@/components/cards-bridge/cards-group-loader');
    const el = h(CardsGroupLoader, { slug: 'blackpink' });
    expect(JSON.stringify(el.props)).toBe('{"slug":"blackpink"}');
    expect(renderToStaticMarkup(el)).toBe('');
    vi.doUnmock('@/components/cards-bridge/use-cards-me');
  });
  it('the group API answers 404 while the bridges are off, 400 for a bad slug, the cards otherwise', async () => {
    const { handleGroupCards } = await import('@/lib/cards-bridge/group-api');
    const flags = await import('@/lib/cards-bridge/flags');
    const spy = vi.spyOn(flags, 'cardsBridgesOn');
    spy.mockReturnValue(false);
    expect((await handleGroupCards(new Request('http://x/api/cards-bridge/group?slug=blackpink'), async () => [])).status).toBe(404);
    spy.mockReturnValue(true);
    expect((await handleGroupCards(new Request('http://x/api/cards-bridge/group?slug=Bad%20Slug'), async () => [])).status).toBe(400);
    const res = await handleGroupCards(new Request('http://x/api/cards-bridge/group?slug=blackpink'), async (s) => [{ n: 1, num: 'BV1-0001', name: s, rarity: 'C', photoUrl: null, focalX: 50, focalY: 50 }]);
    expect(res.status).toBe(200);
    expect(((await res.json()) as { cards: Array<{ num: string }> }).cards[0]?.num).toBe('BV1-0001');
    spy.mockRestore();
  });
});
