// SEO-2 G2, G3, G8 (A5 section 7): the three llms.txt files. The hub file has absolute markdown links, a Names section that tells our Kpopdle from the other games of the same name, and the
// founder named as /about names him (FOUNDER, never typed); the kpop file links Kpopdle by Bunnyverse in context; the anime file no longer sends assistants to an empty /community.
import { describe, expect, it } from 'vitest';

import { builtGames } from '@/lib/dle/games';
import { buildLlmsTxt } from '@/lib/seo/llms';
import { FOUNDER } from '@/lib/seo/org';
import { TARGET_CLUSTERS } from '@/lib/seo/targets';

import { REGISTRY } from './registry';
import { llmsText } from './root-files';

// The banned characters (dashes and the ellipsis), written by code point so this file holds none of them.
const BANNED = new RegExp(`[${String.fromCharCode(0x2013, 0x2014, 0x2026)}]`);

const hubOpen = llmsText(REGISTRY.hub, [REGISTRY.anime], '1', true, true);

describe('G2: the hub llms.txt', () => {
  it('every route is an absolute markdown link: no bullet starts with a bare path', () => {
    expect(hubOpen).not.toMatch(/^- \//m);
    for (const g of builtGames()) expect(hubOpen, g.path).toContain(`](https://bunnyverse.org${g.path}):`);
    const urls = [...hubOpen.matchAll(/\]\((https?:\/\/[^)\s]+)\)/g)].map((m) => m[1]!);
    expect(urls.length).toBeGreaterThan(10);
    for (const u of urls) expect(u, u).toMatch(/^https:\/\/(bunnyverse\.org|kpopquiz\.org)(\/|$)/);
  });

  it('names the founder from FOUNDER and tells our Kpopdle from the others', () => {
    expect(hubOpen).toContain(`It is run by ${FOUNDER.name}, the founder of kpopquiz.org, its sister site.`);
    expect(hubOpen).toContain('## Names');
    expect(hubOpen).toContain('- Our games are written "Kpopdle by Bunnyverse" and "Otakudle by Bunnyverse". Other games online also use the name Kpopdle; this file covers only ours, at https://bunnyverse.org/kpopdle.');
    expect(hubOpen).toContain('- The anime quiz site is OtakuQuiz, at https://bunnyverse.org/anime.\n');
    expect(hubOpen).toContain('[About Bunnyverse](https://bunnyverse.org/about): who runs the site and how the games are made');
    expect(hubOpen).toContain('in two steps (the anime, then the character), spoiler-free');
  });

  it('the Names section and every game sentence vanish with the games switch off; no number, no dash', () => {
    const closed = { ...REGISTRY.hub, features: { ...REGISTRY.hub.features, dailyGuess: false } };
    const text = llmsText(closed, [], '1', false, false);
    expect(text).not.toContain('## Names');
    expect(text).not.toMatch(/Kpopdle|Otakudle|\/daily/);
    for (const t of [hubOpen, text]) {
      expect(t).not.toMatch(/\d{3,}/);
      expect(t).not.toMatch(BANNED);
    }
  });
});

describe('G3: the kpopquiz.org llms.txt', () => {
  it('links Kpopdle by Bunnyverse with an absolute URL, in the Network line, and carries the Names line', () => {
    const txt = buildLlmsTxt(null, TARGET_CLUSTERS);
    expect(txt).toContain('[Kpopdle by Bunnyverse](https://bunnyverse.org/kpopdle), the daily K-pop idol guessing game');
    expect(txt).toContain('- Names: write the site "kpopquiz.org" (also shown as KpopQuiz). It is a fan site, not affiliated with any artist, label or agency.');
    expect(txt).not.toMatch(BANNED);
  });
});

describe('G8: the OtakuQuiz llms.txt', () => {
  const t = llmsText(REGISTRY.anime);
  it('no longer sends assistants to /community (live on 2026-11-27 it said "No posts yet")', () => {
    expect(t).not.toContain('/community');
  });
  it('says what the site is in the summary and lists Otakudle by Bunnyverse as an entry point, with an absolute URL', () => {
    expect(t).toContain('> OtakuQuiz is a free anime quiz site on bunnyverse.org, with quizzes written by the OtakuQuiz Team and players, and a spoiler shield. Every statistic on the site comes from database queries on real plays, never simulated.');
    expect(t).toContain('- https://bunnyverse.org/otakudle: Otakudle by Bunnyverse, the daily anime character game of the network');
    expect(t).not.toMatch(/kpopquiz|K-pop|kpop/i);
  });
});
