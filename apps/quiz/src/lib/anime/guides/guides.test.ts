// ADSENSE-2 lot C: the written guides of the series hubs. The files, the render-time rule for a quiz that is not live, what the
// hub page prints, and the sitemap date.

import { createElement } from 'react';
import { readdirSync, readFileSync } from 'node:fs';
import { PassThrough } from 'node:stream';
import { renderToPipeableStream } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { GUIDE_SERIES, KEPT_SERIES } from '@/lib/anime/release/pages';
import { hubFromFixture } from '@/lib/anime/test-support';
import { recordingDb } from '@/lib/site/test-recorder';

import { GUIDES, guideFor } from './index';
import { GUIDES_PUBLISHED_DATE } from './published';
import { guideView, keptText, quizSlugOf, sourceLink } from './view';

import type { SeriesHub } from '@/lib/anime/series';
import type { RecordedQuery } from '@/lib/site/test-recorder';

const state = vi.hoisted(() => ({ db: null as unknown, quizzes: [] as unknown[] }));
vi.mock('next/cache', () => ({ unstable_cache: <T extends (...a: never[]) => unknown>(fn: T) => fn }));
vi.mock('@/lib/supabase/server', () => ({ createPublicReadClient: () => state.db, createServiceRoleClient: () => state.db }));
vi.mock('next/image', () => ({ default: (p: Record<string, unknown>) => createElement('img', { src: p.src as string, alt: p.alt as string }) }));
vi.mock('@/lib/db/queries/quizzes', () => ({ getQuizzesByGroup: async () => state.quizzes }));
vi.mock('@/lib/db/queries/related-quizzes', () => ({ getRelatedQuizzes: async () => [] }));
vi.mock('@/lib/db/queries/group-hub', () => ({ getGroupFanKnowledge: async () => ({ masteredCount: 0, avgAccuracy: null, trackedPlays: 0, topFans: [] }) }));
vi.mock('@/lib/db/queries/group-freshness', async (orig) => ({ ...(await orig<object>()), getGroupContentDate: async () => '2026-10-01T00:00:00Z' }));
vi.mock('@/lib/ux-v1/p3/data', () => ({ getHubQuizzes: async () => state.quizzes, getGroupsIndex: async () => [], getPlayableSongs: async () => ({}), getGroupCommentsWithTeam: async () => [] }));
vi.mock('@/lib/ux-v1/p3/growth-data', () => ({ getHubGrowth: async () => ({ ways: { slug: 's', name: 'S', quizzes: 5, songs: 0, nameAll: null, whichMember: null, thisOrThat: null, live: false }, recentPlays: 3, btPlays: 0, firstCreator: null, fansPicked: null }) }));
vi.mock('@/components/group/ux-v1/loader', async () => {
  const q = await import('@/components/group/ux-v1/hub-quizzes');
  const n = await import('@/components/group/ux-v1/hub-notify');
  return { HubQuizzesLoader: q.HubQuizzes, HubNotifyLoader: n.HubNotify, HubFansPickedLoader: () => null };
});

afterEach(() => { vi.unstubAllEnvs(); });

const words = (text: string): number => text.split(/\s+/).filter(Boolean).length;
const paragraphsOf = (v: ReturnType<typeof guideView>): string[] => [v.answer.text, ...v.sections.flatMap((s) => s.paragraphs.map((p) => p.text))];
const allSlugs = (g: (typeof GUIDES)[number]): string[] => g.quizzes.map(quizSlugOf);

describe('the guide files', () => {
  const files = readdirSync(new URL('../../../content/anime-guides/', import.meta.url)).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).sort();

  it('are exactly the 20 slugs of GUIDE_SERIES, all kept series, all bundled', () => {
    expect(files).toHaveLength(20);
    expect([...GUIDE_SERIES].sort()).toEqual(files);
    expect(GUIDES.map((g) => g.slug).sort()).toEqual(files);
    expect([...KEPT_SERIES].sort()).toEqual(files);
  });

  it.each(files)('%s: its own slug, no date of its own, a 40 to 60 word opening, Wikipedia sources, two quizzes, no banned sign', (slug) => {
    const raw = readFileSync(new URL(`../../../content/anime-guides/${slug}.json`, import.meta.url), 'utf8');
    const guide = guideFor(slug)!;
    expect(guide.slug).toBe(slug);
    expect(raw).not.toMatch(/"published"/);
    expect(words(guide.sections[0]!.paragraphs[0]!.text)).toBeGreaterThanOrEqual(40);
    expect(words(guide.sections[0]!.paragraphs[0]!.text)).toBeLessThanOrEqual(60);
    for (const p of guide.sections.flatMap((s) => s.paragraphs)) {
      for (const url of p.sources) expect(url).toMatch(/^https:\/\/en\.wikipedia\.org\/wiki\/[^?#]+$/);
    }
    expect(guide.quizzes).toHaveLength(2);
    for (const q of guide.quizzes) expect(q.url).toBe(`/anime/q/${quizSlugOf(q)}`);
    expect(raw).not.toMatch(/[\u2013\u2014\u2026]/);
  });

  it('have one publication day, a real date that is not in the future', () => {
    expect(GUIDES_PUBLISHED_DATE).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(new Date(`${GUIDES_PUBLISHED_DATE}T00:00:00Z`).toISOString().slice(0, 10)).toBe(GUIDES_PUBLISHED_DATE);
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
    expect(GUIDES_PUBLISHED_DATE <= today).toBe(true);
  });

  it('names a source "Wikipedia, <article>"', () => {
    expect(sourceLink('https://en.wikipedia.org/wiki/Spy_%C3%97_Family_(TV_series)').label).toBe('Wikipedia, Spy \u00d7 Family (TV series)');
  });
});

describe('the rule for a quiz that is not live', () => {
  it.each(GUIDES.map((g) => [g.slug, g] as const))('%s, both quizzes live: every paragraph, two buttons', (_slug, guide) => {
    const view = guideView(guide, new Set(allSlugs(guide)));
    expect(view.actions.map((a) => a.title)).toEqual(guide.quizzes.map((q) => q.title));
    expect(paragraphsOf(view)).toEqual(guide.sections.flatMap((s) => s.paragraphs.map((p) => p.text)));
    expect(view.sections.map((s) => s.heading)).toEqual(guide.sections.map((s) => s.heading));
  });

  describe.each(GUIDES.map((g) => [g.slug, g] as const))('%s', (_slug, guide) => {
    it.each([0, 1])('quiz %i pending: no button, no text that names it or counts both, whole paragraphs left', (i) => {
      const gone = guide.quizzes[i]!;
      const stays = guide.quizzes[1 - i]!;
      const view = guideView(guide, new Set([quizSlugOf(stays)]));
      expect(view.actions.map((a) => a.title)).toEqual([stays.title]);
      const out = paragraphsOf(view);
      const originals = guide.sections.flatMap((s) => s.paragraphs.map((p) => p.text));
      for (const text of out) {
        expect(text.toLowerCase()).not.toContain(gone.title.toLowerCase());
        expect(text).not.toMatch(/\b(both|two) quizzes\b/i);
        expect(text).not.toBe('');
        expect(text).toMatch(/^["'A-Z0-9]/);
        // A trimmed paragraph does not open on a word that leans on what was dropped.
        if (!originals.includes(text)) expect(text).not.toMatch(/^(Then|Also|And|But|So|It|Both)\b/);
        expect(text).toMatch(/[.?!]["']?$/);
        // A paragraph is the original one, or the original less whole sentences.
        expect(originals.some((o) => text.split(/(?<=[.?!])\s+/).every((s) => o.includes(s)))).toBe(true);
      }
      // The paragraph about the quiz that stays is still there; the one about the hidden quiz is gone whole.
      expect(out.some((t) => t.startsWith(stays.title))).toBe(true);
      expect(out.some((t) => t.startsWith(gone.title))).toBe(false);
      expect(out.length).toBe(originals.length - 1);
    });

    it('both quizzes pending: no button, and no empty section', () => {
      const view = guideView(guide, new Set());
      expect(view.actions).toEqual([]);
      expect(view.sections.every((s) => s.paragraphs.length > 0)).toBe(true);
      for (const text of paragraphsOf(view)) for (const q of guide.quizzes) expect(text).not.toContain(q.title);
    });
  });

  it('drops a sentence that counts both quizzes and keeps the rest of its paragraph', () => {
    expect(keptText('A year matters. Both quizzes are safe to play.', ['X'])).toBe('A year matters.');
    expect(keptText('Both quizzes are safe to play.', ['X'])).toBeNull();
    expect(keptText('Both quizzes are safe to play.', [])).toBe('Both quizzes are safe to play.');
  });
});

// ---- the page -----------------------------------------------------------------------------------

function render(el: React.ReactElement): Promise<string> {
  return new Promise((resolve, reject) => {
    const out = new PassThrough();
    let text = '';
    out.on('data', (c: Buffer) => { text += c.toString('utf8'); });
    out.on('end', () => resolve(text));
    const stream = renderToPipeableStream(el, { onAllReady: () => stream.pipe(out), onError: reject });
  });
}

const plain = (html: string): string => html.replace(/<!-- -->/g, '').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&');

async function hubOf(slug: string, live: 0 | 1 | 2): Promise<{ html: string; hub: SeriesHub }> {
  vi.stubEnv('NEXT_PUBLIC_SITE_ID', 'anime');
  const guide = guideFor(slug)!;
  const base = hubFromFixture('death-note', { trivia: 10 });
  const quizzes = guide.quizzes.slice(0, live).map((q, i) => ({ ...base.quizzes[0]!, id: `g${i}`, slug: quizSlugOf(q), title: q.title }));
  const hub: SeriesHub = { ...base, group: { ...base.group, slug, seo_intro: null }, quizzes };
  state.quizzes = quizzes;
  const { buildSeriesSlots } = await import('@/components/anime/series-hub-slots');
  const { GroupHubV11 } = await import('@/components/group/ux-v1/hub');
  const slots = buildSeriesSlots(hub, [], { origin: 'https://bunnyverse.org/anime', brand: 'OtakuQuiz' });
  return { html: await render(await GroupHubV11({ group: hub.group, slots })), hub };
}

describe('the series hub with its guide', () => {
  it('prints one H1, then the opening with its source, the two buttons, then the guide as H2 and H3, all in the server HTML', async () => {
    const { html } = await hubOf('frieren', 2);
    const out = plain(html);
    const guide = guideFor('frieren')!;
    const view = guideView(guide, new Set(allSlugs(guide)));
    expect(out.match(/<h1[ >]/g)).toHaveLength(1);
    const at = [
      out.indexOf('<h1'),
      out.indexOf(view.answer.text, out.indexOf('p3-lead')),
      out.indexOf(`href="/q/${view.actions[0]!.slug}"`),
      out.indexOf(`href="/q/${view.actions[1]!.slug}"`),
      out.indexOf(`>${view.title}</h2>`),
    ];
    expect(at.every((n) => n >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    for (const s of view.sections) expect(out).toContain(`<h3 class="p3-acc-q">${s.heading}</h3>`);
    for (const text of paragraphsOf(view)) expect(out).toContain(text);
    expect(out).toContain('>Wikipedia, Frieren</a>');
    expect(out).toContain('>Wikipedia, Frieren (TV series)</a>');
    expect(out).not.toContain('<details class="guide');
    expect(out).not.toMatch(/"@type":"Article"/);
    // Signed and dated: the visible day is the one of the JSON-LD, published and modified, and the only date of the page.
    expect(out).toContain(`By the OtakuQuiz Team. Published <time dateTime="${GUIDES_PUBLISHED_DATE}">`);
    expect(out).toContain(`"datePublished":"${GUIDES_PUBLISHED_DATE}"`);
    expect(out.match(/"dateModified":"[^"]*"/g)).toEqual([`"dateModified":"${GUIDES_PUBLISHED_DATE}"`]);
    expect(out).not.toContain('class="p3-updated">Updated');
  });

  it('hides the button of a pending quiz and everything that names it', async () => {
    const { html } = await hubOf('frieren', 1);
    const out = plain(html);
    const [live, gone] = guideFor('frieren')!.quizzes;
    expect(out).toContain(`href="/q/${quizSlugOf(live!)}"`);
    expect(out).not.toContain(quizSlugOf(gone!));
    expect(out).not.toContain(gone!.title);
  });

  it('a series with no guide keeps the hub as it was', async () => {
    const { html } = await hubOf('frieren', 2);
    expect(html).toContain('guide-h');
    const { buildSeriesSlots } = await import('@/components/anime/series-hub-slots');
    const base = hubFromFixture('death-note', { trivia: 10 });
    const other = buildSeriesSlots({ ...base, group: { ...base.group, slug: 'black-clover' } }, [], { origin: 'https://bunnyverse.org/anime', brand: 'OtakuQuiz' });
    expect('actions' in other || 'introSources' in other || 'published' in other).toBe(false);
  });
});

describe('a series hub with no guide', () => {
  it('keeps the sources of its facts, and puts no heading over links alone', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_ID', 'anime');
    const base = hubFromFixture('death-note', { trivia: 10 });
    const sources = [{ field: 'studios', source: 'wikidata' as const, source_ref: 'Q1', source_url: 'https://www.wikidata.org/wiki/Q1', fetched_at: '2026-10-01T00:00:00Z' }];
    const hub: SeriesHub = { ...base, group: { ...base.group, slug: 'black-clover' }, sources };
    state.quizzes = [...hub.quizzes];
    const { buildSeriesSlots } = await import('@/components/anime/series-hub-slots');
    const { GroupHubV11 } = await import('@/components/group/ux-v1/hub');
    const slots = buildSeriesSlots(hub, [], { origin: 'https://bunnyverse.org/anime', brand: 'OtakuQuiz' });
    const out = plain(await render(await GroupHubV11({ group: hub.group, slots })));
    // The sources of an anime hub are the header facts' list and the source of each fact: the intro never had one (a hub with slots builds none).
    expect(out).toContain('anime-o2-sources');
    expect(out).toContain('href="https://www.wikidata.org/wiki/Q1"');
    expect(out).toContain('href="https://en.wikipedia.org/wiki/Special:Search"');
    expect(out).not.toContain('guide-h');
    expect(out).not.toContain('p3-about-h');
    expect(out).toContain(`Make your own ${hub.group.name} quiz`);
    expect(out).not.toMatch(/fan-made/i);
  });
});

describe('the footer', () => {
  it.each([['anime', false], ['kpop', true]])('on %s says made by fans: %s', async (site, byFans) => {
    vi.resetModules();
    vi.stubEnv('NEXT_PUBLIC_SITE_ID', site);
    const { UxFooter } = await import('@/components/layout/ux-v1/ux-footer');
    const out = plain(await render(createElement(UxFooter, { showFandoms: false, year: 2026 })));
    expect(/made by fans/i.test(out)).toBe(byFans);
    expect(out.includes('Each quiz shows who wrote it.')).toBe(!byFans);
  });
});

describe('the sitemap date of a hub with a guide', () => {
  it.each([['2026-10-04T00:00:00Z', `${GUIDES_PUBLISHED_DATE}T00:00:00.000Z`], ['2099-02-01T10:00:00Z', '2099-02-01T10:00:00.000Z']])('newest quiz %s: the later of the two days', async (created, lastmod) => {
    state.db = recordingDb({
      series: [{ group_id: 1 }], groups: [{ id: 1, slug: 'death-note', name: 'Death Note' }],
      quizzes: (_: RecordedQuery) => [1, 2, 3].map((n) => ({ slug: `dn-${n}`, created_at: created, group_id: 1 })),
    });
    const { REGISTRY } = await import('@/lib/site/registry');
    const { sitemapEntriesFor } = await import('@/lib/site/root-files');
    const out = await sitemapEntriesFor(REGISTRY.anime, state.db as never);
    expect(out.find((e) => e.path === '/death-note-quiz')?.lastModified?.toISOString()).toBe(lastmod);
  });
});
