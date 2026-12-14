// UX-1 T5 (prototype C, "/groups"): the served HTML of kpopquiz.org's /groups body. The field and the chips are client state; the
// full A to Z, Most played and every hub link are in the server HTML (rulebook 3.4), and the chips carry the directory's counters.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { GroupsFinder } from './groups-finder';
import { finderGroups } from './groups-index';

import type { FinderGroup } from '@/lib/search/groups-finder';

vi.mock('next/image', () => ({ default: (p: Record<string, unknown>) => h('img', { src: p.src as string, alt: p.alt as string, width: p.width as number, height: p.height as number }) }));
vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => h('a', { href, ...rest }, children) }));
// groups-index.tsx is a server module: its reads are not called here, only the pure finderGroups.
vi.mock('@/lib/ux-v1/p3/data', () => ({ getGroupsDirectoryIndex: vi.fn(), getHubQuizzes: vi.fn() }));
vi.mock('@/lib/db/queries/groups', () => ({ getGroupBySlug: vi.fn() }));
vi.mock('@/lib/search/group-search', () => ({ getSearchGroups: vi.fn() }));

const g = (slug: string, name: string, quizzes: number, generation: string | null, photo: string | null = null): FinderGroup => ({ slug, name, quizzes, plays: quizzes * 10, photo, generation });
const GROUPS = [g('stray-kids', 'Stray Kids', 49, '4th Gen', '/idols/skz.jpg'), g('bts', 'BTS', 33, '3rd Gen'), g('2ne1', '2NE1', 2, '2nd Gen'), g('kara', 'KARA', 0, '2nd Gen')];
const CHIPS = [{ gen: '2nd Gen', label: '2nd gen', n: 1 }, { gen: '3rd Gen', label: '3rd gen', n: 1 }, { gen: '4th Gen', label: '4th gen', n: 1 }];
const html = renderToStaticMarkup(h(GroupsFinder, { groups: GROUPS, top: [GROUPS[0]!, GROUPS[1]!], chips: CHIPS }));

describe('GroupsFinder, served HTML', () => {
  it('"Find a group": a 16 px search field that keeps the A6 focus outline (.p3-filter), no counter in it', () => {
    expect(html).toMatch(/<div class="p3-filter kqc-field"><svg[^>]*class="kq-ic kqc-field-ico"[^>]*>.*?<\/svg><input type="search" class="p3-filter-in" aria-label="Find a group" aria-controls="[^"]+" placeholder="Find a group" autoComplete="off" spellCheck="false" value=""\/><\/div>/);
    expect(html).not.toMatch(/Filter \d+ groups/);
  });

  it('the chips All (on), then 2nd gen to 4th gen with their counters, as toggle buttons', () => {
    const row = html.slice(html.indexOf('kqc-genchips'), html.indexOf('</div>', html.indexOf('kqc-genchips')));
    expect(row).toContain('role="group" aria-label="Filter by generation"');
    expect([...row.matchAll(/<button type="button" class="([^"]+)" aria-pressed="(true|false)">(.*?)<\/button>/g)].map((m) => [m[1], m[2], m[3]])).toEqual([
      ['kqc-chip on', 'true', 'All'],
      ['kqc-chip', 'false', '2nd gen <small class="ux-num">1</small>'],
      ['kqc-chip', 'false', '3rd gen <small class="ux-num">1</small>'],
      ['kqc-chip', 'false', '4th gen <small class="ux-num">1</small>'],
    ]);
  });

  it('Most played: an h2 with the bolt, 84 px photos, the name and the number of quizzes', () => {
    expect(html).toMatch(/<section class="kqc-top" aria-labelledby="[^"]+"><div class="kqc-sech"><h2 id="[^"]+"><svg[^>]*>.*?<\/svg>Most played<\/h2><\/div>/);
    expect(html).toMatch(/<a href="\/stray-kids-quiz" class="kqc-circ"><span class="p3-gav" style="width:84px;height:84px" aria-hidden="true"><img src="\/idols\/skz.jpg" alt="" width="84" height="84"\/><\/span><span class="kqc-circ-n">Stray Kids<\/span><small class="ux-num">49 quizzes<\/small><\/a>/);
  });

  it('the full A to Z is in the served HTML, every hub a real link, with no counter of its own', () => {
    const az = html.slice(html.indexOf('p3-az kpop-az'));
    const hubs = [...az.matchAll(/<a [^>]*href="(\/[^"#]+-quiz)"/g)].map((m) => m[1]).sort();
    expect(hubs).toEqual(['/2ne1-quiz', '/bts-quiz', '/kara-quiz', '/stray-kids-quiz']);
    expect(az).toMatch(/class="p3-azr is-zero"[^>]*>[\s\S]*?KARA<\/span><small class="ux-num">No quiz yet<\/small>/);
    expect(html).not.toContain('p3-azcount');
    expect(html).not.toMatch(/\d+ groups/);
  });

  it('nothing narrowed on the server: no result list, Most played and the A to Z not hidden; no h1', () => {
    expect(html).not.toContain('kqc-found');
    expect(html).not.toMatch(/<section[^>]*hidden/);
    expect(html).not.toContain('<h1');
  });
});

describe('finderGroups', () => {
  it('adds the aliases of a group only when it has some', () => {
    const out = finderGroups(GROUPS, new Map([['bts', [{ alias: 'Bangtan', kind: 'romanization' as const }]]]));
    expect(out.find((x) => x.slug === 'bts')!.aliases).toEqual([{ alias: 'Bangtan', kind: 'romanization' }]);
    expect(out.find((x) => x.slug === 'kara')).not.toHaveProperty('aliases');
  });
});

describe('the page', () => {
  const index = readFileSync(fileURLToPath(new URL('./groups-index.tsx', import.meta.url)), 'utf8');
  const page = readFileSync(fileURLToPath(new URL('../../../app/(site)/groups/page.tsx', import.meta.url)), 'utf8');

  it('kpop renders the finder in place of the generation line; the other sites keep the browser and the line', () => {
    expect(index).toContain(`kpop && ok
          ? <GroupsFinderLoader groups={finderGroups(groups, aliases)} top={mostPlayed(groups)} chips={genChips(index.directory)} />
          : <GroupsBrowserLoader groups={groups} top={mostPlayed(groups)} />`);
    expect(index).toContain(`{genLine && !kpop ? <p className="p3-genline">{genLine}</p> : null}`);
    expect(index).toContain('<Link href={GENERATIONS_HUB_PATH}>K-pop generations</Link>: which era each group belongs to, with sources.');
  });

  it('one counter: with UX v11 the title reads the intro number (groups with a quiz, General K-pop excluded)', () => {
    expect(page).toContain('getGroupsDirectoryIndex().then((i) => i.directory.withQuizzes)');
    expect(page).toContain("import '@/styles/kpop/proto-c.css';");
  });
});
