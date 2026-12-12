// SEO-2 G4, S3, S6, S7, S8, S9, S11, S12 (A5 sections 2 and 6): the entity graph and the structured data that are not tied to one page file test. Values that must equal visible text are tested where the
// text is built (hub-jsonld.test.ts for the hubs, hub-seo.test.ts for the games, quiz-jsonld.test.ts for the quiz `about`); this file holds the graph links, the dropped markup and the robots groups.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { afterEach, describe, expect, it, vi } from 'vitest';

const read = (rel: string): string => readFileSync(fileURLToPath(new URL(`../../${rel}`, import.meta.url)), 'utf8');

afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

describe('G4: robots.txt names the newer assistant user agents with the rules of *', () => {
  it('Claude-SearchBot, Claude-User and Perplexity-User have their own group, the same allow and disallow as *, and none blocks a page', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_ID', 'kpop');
    const robots = (await import('@/app/robots')).default();
    const rules = Array.isArray(robots.rules) ? robots.rules : [robots.rules];
    const star = rules.find((r) => r.userAgent === '*')!;
    for (const ua of ['Claude-SearchBot', 'Claude-User', 'Perplexity-User']) {
      const r = rules.find((x) => x.userAgent === ua);
      expect(r, ua).toBeDefined();
      expect(r!.allow, ua).toEqual(star.allow);
      expect(r!.disallow, ua).toEqual(star.disallow);
      expect(r!.allow, ua).toContain('/');
      expect(r!.disallow, ua).not.toContain('/');
    }
    // anthropic-ai and the earlier groups stay.
    for (const ua of ['anthropic-ai', 'ClaudeBot', 'PerplexityBot', 'GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'Googlebot']) expect(rules.some((x) => x.userAgent === ua), ua).toBe(true);
  });
});

describe('S6: one Person node joins the two organizations', () => {
  it('founder.ts spells the same origin as org.ts SITE_URL', async () => {
    const { KPOPQUIZ_ORIGIN } = await import('@/lib/seo/founder');
    const { SITE_URL } = await import('@/lib/seo/org');
    expect(KPOPQUIZ_ORIGIN).toBe(SITE_URL);
  });

  it('the founder has the stable @id of kpopquiz.org/about, and the Organization of kpopquiz.org and the one of Bunnyverse print the same Person', async () => {
    const { FOUNDER, founderPerson, organizationJsonLd } = await import('@/lib/seo/org');
    expect(founderPerson()).toEqual({ '@type': 'Person', '@id': 'https://kpopquiz.org/about#founder', name: FOUNDER.name, jobTitle: FOUNDER.role, url: 'https://kpopquiz.org/about' });
    expect(organizationJsonLd().founder).toEqual(founderPerson());
    vi.resetModules();
    vi.stubEnv('NEXT_PUBLIC_SITE_ID', 'hub');
    const { organizationJsonLdFor } = await import('@/lib/site/jsonld');
    const { founderPerson: again } = await import('@/lib/seo/org');
    const hub = organizationJsonLdFor();
    expect(hub.founder).toEqual(again());
    expect(hub).not.toHaveProperty('sameAs');
    expect(hub).not.toHaveProperty('parentOrganization');
  });

  it('OtakuQuiz names no founder (its own About says who runs it, but the Person is the one of the hub and kpopquiz.org)', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_ID', 'anime');
    const { organizationJsonLdFor } = await import('@/lib/site/jsonld');
    expect(organizationJsonLdFor()).not.toHaveProperty('founder');
  });

  it('the visible About page of the hub names the same founder (the markup is not ahead of the page)', async () => {
    const { FOUNDER } = await import('@/lib/seo/org');
    expect(read('components/hub/about/hub-about.tsx')).toContain('FOUNDER.name');
    expect(FOUNDER.name.length).toBeGreaterThan(0);
  });
});

describe('S3, S9: the Verse builders no longer say that a page of ours is the address of a group, and no longer declare a second WebSite', () => {
  it('the group, the member, the album and the wiki article refer to the group by name; the group page is its mainEntityOfPage', async () => {
    const { musicAlbumLd, musicGroupLd, personLd, wikiArticleLd } = await import('@/lib/verse/jsonld');
    const group = musicGroupLd({ name: 'ILLIT', slug: 'illit', fandom_name: 'GLLIT', inception_date: null, official_website: null, record_label: null, memberNames: [] });
    expect(group).not.toHaveProperty('url');
    expect(group.mainEntityOfPage).toBe('https://kpopquiz.org/verse/illit');
    expect(personLd({ name: 'Yunah', groupSlug: 'illit', idolSlug: 'yunah', groupName: 'ILLIT', birth_date: null, nationality: null }).memberOf).toEqual({ '@type': 'MusicGroup', name: 'ILLIT' });
    expect(musicAlbumLd({ title: 'X', groupSlug: 'illit', albumSlug: 'x', groupName: 'ILLIT', release_date: null, type: 'ep', numTracks: 0 }).byArtist).toEqual({ '@type': 'MusicGroup', name: 'ILLIT' });
    const wiki = wikiArticleLd({ title: 'T', groupSlug: 'illit', pageSlug: 't', groupName: 'ILLIT', publishedAt: null, updatedAt: '2026-11-01', maintainers: 1, fanWritten: true });
    expect(wiki.about).toEqual({ '@type': 'MusicGroup', name: 'ILLIT' });
    expect(wiki.isPartOf).toEqual({ '@id': 'https://kpopquiz.org/#website' });
  });

  it('the isPartOf of the Verse home is the one WebSite by @id, with no SearchAction (S8)', () => {
    const page = read('app/(site)/verse/page.tsx');
    expect(page).toContain("isPartOf: { '@id': WEBSITE_ID }");
    expect(page).not.toMatch(/'@type': 'SearchAction'/);
  });
});

describe('S8, S12: the home of kpopquiz.org', () => {
  const home = read('app/(site)/page.tsx');
  it('the WebSite no longer carries a SearchAction and says its language; the ItemList is not presented as a rich result', () => {
    expect(home).not.toMatch(/'@type': 'SearchAction'/);
    expect(home).not.toContain('potentialAction');
    expect(home).toContain("inLanguage: 'en'");
    expect(home).not.toContain('eligible for a carousel');
  });
});

describe('S7, S11: the graph links', () => {
  it('the OtakuQuiz WebSite is part of the Bunnyverse WebSite (the hub one, by @id)', async () => {
    const { websiteId } = await import('@/lib/site/jsonld');
    const { REGISTRY } = await import('@/lib/site/registry');
    expect(websiteId(REGISTRY.hub)).toBe('https://bunnyverse.org/#website');
    expect(read('app/sites/[site]/home-anime.tsx')).toContain("isPartOf: { '@id': websiteId(REGISTRY.hub) }");
  });

  it('a Team quiz keeps the visible Team byline as its author and names the site Organization as its parent; a fan quiz keeps a Person', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_ID', 'kpop');
    const { quizAuthorJsonLd, TEAM_AUTHOR_NAME } = await import('@/lib/seo/quiz-meta');
    expect(quizAuthorJsonLd('kpopquiz-team', true)).toEqual({
      '@type': 'Organization', name: TEAM_AUTHOR_NAME, url: 'https://kpopquiz.org/about', parentOrganization: { '@id': 'https://kpopquiz.org/#organization' },
    });
    expect(quizAuthorJsonLd('mingi', false)).toEqual({ '@type': 'Person', name: 'mingi', url: 'https://kpopquiz.org/u/mingi' });
  });

  it('the Quiz node of /q/{slug} is part of the site and published by its Organization, by @id', async () => {
    const { ORGANIZATION_ID, WEBSITE_ID } = await import('@/lib/seo/org');
    expect(WEBSITE_ID).toBe('https://kpopquiz.org/#website');
    expect(ORGANIZATION_ID).toBe('https://kpopquiz.org/#organization');
    const page = read('app/(site)/q/[slug]/page.tsx');
    expect(page).toContain("isPartOf: { '@id': WEBSITE_ID }");
    expect(page).toContain("publisher: { '@id': ORGANIZATION_ID }");
    expect(page).not.toContain('Flashcard');
  });

  it('S3 on OtakuQuiz: the series is named, not addressed with a page of ours', () => {
    const q = read('app/sites/[site]/(anime)/q/[slug]/page.tsx');
    expect(q).toContain("about: { '@type': 'TVSeries', name: quiz.group_name }");
    expect(q).not.toMatch(/'@type': 'TVSeries',\s*\n\s*name: quiz\.group_name,\s*\n\s*url:/);
  });
});

describe('S1: KpopCards has the same stable node as the daily games', () => {
  it('@id "https://bunnyverse.org/kpopcards#game", part of the hub WebSite, description still the visible answer', async () => {
    const { cardsGameJsonLd, landingAnswer } = await import('@/lib/kpopcards/seo');
    const g = cardsGameJsonLd(null);
    expect(g['@id']).toBe('https://bunnyverse.org/kpopcards#game');
    expect(g.isPartOf).toEqual({ '@id': 'https://bunnyverse.org/#website' });
    expect(g.description).toBe(landingAnswer(null));
    expect(JSON.stringify(g)).not.toMatch(/aggregateRating|review|offers/);
  });
});
