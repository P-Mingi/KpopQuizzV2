import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { AlsoFor } from '@/components/quiz/ux-v1/also-for';
import { playFormats } from '@/lib/groups/play-formats';

import { PlayRow } from './play-row';

// UX-1 Q9 (prototype C, #q9): the hub's "Play BTS" row and the quiz page's "Also for ENHYPEN:" line, as served HTML, and their wiring.
const BTS = playFormats({
  slug: 'bts', name: 'BTS', quizzes: 33, blindtest: true, songs: 20,
  nameAll: { href: '/bts-name-all-members', members: 7 }, whichMember: { href: '/which-bts-member-are-you' },
  cards: { href: '/auth/passport/out?to=hub&next=%2Fkpopcards%2Fcollection%2Fbts&via=k.pp', nofollow: true },
});

describe('UX-1 Q9: the play row (server HTML)', () => {
  const html = renderToStaticMarkup(h(PlayRow, { name: 'BTS', formats: BTS }));

  it('a labelled section under .kq-c: "Play BTS", then one 88 px tile per format, each a real link named with the group', () => {
    expect(html.startsWith('<section class="kq-c kqc-play" aria-labelledby="kqc-play-h"><p id="kqc-play-h" class="kqc-playlab">Play BTS</p><div class="kqc-tiles">')).toBe(true);
    const tiles = [...html.matchAll(/<a class="kqc-tile"([^>]*)>/g)].map((m) => [
      /href="([^"]+)"/.exec(m[1]!)?.[1], /aria-label="([^"]+)"/.exec(m[1]!)?.[1], m[1]!.includes('rel="nofollow"'),
    ]);
    expect(tiles).toEqual([
      ['#hub-quizzes', 'BTS quizzes, 33', false],
      ['/blindtest/group-bts', 'BTS blind test, 20 songs', false],
      ['/bts-name-all-members', 'Name all BTS members', false],
      ['/which-bts-member-are-you', 'Which BTS member are you?', false],
      ['/auth/passport/out?to=hub&amp;next=%2Fkpopcards%2Fcollection%2Fbts&amp;via=k.pp', 'BTS cards on Bunnyverse', true],
    ]);
  });

  it("each tile: the prototype's 28 px line icon, then its label and its count", () => {
    expect(html).toContain('<svg class="kq-ic" width="28" height="28" viewBox="0 0 24 24"');
    for (const [b, small] of [['Quizzes', '33'], ['Blind test', '20 songs'], ['Name them all', '7 members'], ['Which member?', '8 questions'], ['Cards', 'Bunnyverse']]) {
      expect(html).toContain(`<span><b>${b}</b><small>${small}</small></span>`);
    }
  });
});

describe('UX-1 Q9: "Also for" (server HTML)', () => {
  it('the bold lead, then the links with a middot between them, the Cards door nofollow as on the hub', () => {
    const html = renderToStaticMarkup(h(AlsoFor, {
      groupName: 'ENHYPEN',
      links: [
        { href: '/blindtest/group-enhypen', text: 'ENHYPEN blind test' },
        { href: '/enhypen-name-all-members', text: 'Name them all' },
        { href: '/x', text: 'Cards', external: true, nofollow: true },
      ],
    }));
    expect(html).toBe('<p class="kq-c kqc-also"><b>Also for ENHYPEN:</b> <a href="/blindtest/group-enhypen">ENHYPEN blind test</a><span class="kqc-dot" aria-hidden="true">·</span><a href="/enhypen-name-all-members">Name them all</a><span class="kqc-dot" aria-hidden="true">·</span><a href="/x" rel="nofollow">Cards</a></p>');
  });
});

describe('UX-1 Q9: the wiring (source)', () => {
  const read = (p: string): string => readFileSync(new URL(p, import.meta.url), 'utf8');
  const hub = read('./hub.tsx');
  const quizPage = read('../../quiz/ux-v1/quiz-page.tsx');
  const route = read('../../../app/(site)/q/[slug]/page.tsx');
  const hubRoute = read('../../../app/(site)/[slug]/page.tsx');
  const css = read('../../../styles/kpop/proto-c.css');

  it('the hub: the row right after the answer block, from the Ways to play reads (read once, handed to HubGrowth), and no ghost Blindtest beside it', () => {
    expect(hub).toContain('const growth = isUxV12() && !slots && !category && hasQuizzes ? await getHubGrowth(g, published, songs) : null;');
    expect(hub).toContain('{playRow ? <>{lead}{playRow}</> : lead}');
    expect(hub).toContain('{showBlindtest && !playRow ? <UxButton');
    expect(hub).toContain('{...(growth ? { data: growth } : {})}');
    expect(hub).toContain('cards: cardsCard ? await groupCardsDoor(g.slug, true) : null,');
    expect(read('./hub-growth.tsx')).toContain('const d = data ?? await getHubGrowth(g, published, songs);');
  });

  it('the quiz page: the line ends the "More" section, or stands alone; kpopquiz.org group quizzes only', () => {
    expect(quizPage).toContain('{readsNav ? (alsoFor ? <>{readsNav}{alsoFor}</> : readsNav) : alsoFor}');
    expect(quizPage).toContain(') : alsoFor ? <div className="ux-sec">{alsoFor}</div> : null}');
    expect(route).toContain("const alsoFor = SITE_ID === 'kpop' && quiz.group_slug && quiz.group_slug !== CATCH_ALL_SLUG");
    expect(route).toContain("import '@/styles/kpop/proto-c.css';");
    expect(hubRoute).toContain("import '@/styles/kpop/proto-c.css';");
  });

  it("the prototype's values in proto-c.css", () => {
    for (const rule of [
      '.kqc-playlab { font-size: 12px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: var(--c-muted); margin: 18px 0 8px;',
      '.kqc-tiles { display: flex; gap: 8px; overflow-x: auto; padding: 2px 0 6px;',
      '.kqc-tile { flex: none; width: 88px; height: 88px; border-radius: 18px; background: var(--c-card); border: 1px solid var(--c-line); display: flex; flex-direction: column; justify-content: space-between; padding: 8px 9px;',
      '.kqc-tile .kq-ic { width: 28px; height: 28px; color: var(--c-pink); stroke-width: 1.8; }',
      '.kqc-tile b { font-size: 13px; line-height: 1.1; font-weight: 700; display: block; }',
      '.kqc-tile small { font-size: 12px; color: var(--c-muted); line-height: 1.2; display: block; white-space: nowrap; }',
      'html.ux-v1 .kqc-play + .p3-actions { margin-top: 14px; }',
      '.kq-c.kqc-also { font-size: 15px; line-height: 1.7; margin: 16px 0 0; padding: 12px 14px; background: var(--c-card); border: 1px solid var(--c-line); border-radius: 14px; }',
      '.kq-c.kqc-also a { color: var(--c-pink); font-weight: 600; }',
    ]) expect(css).toContain(rule);
  });
});
