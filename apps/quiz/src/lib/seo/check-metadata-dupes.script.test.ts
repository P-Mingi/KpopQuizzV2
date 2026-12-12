// SEO-3 2.4 (owner, RELEASE-1): the duplicate-metadata gate (scripts/check-metadata-dupes.mts) is run here as it is, against a small local
// server that plays the hub (a sitemap index and its two child sitemaps), OtakuQuiz (its sitemap under /anime) or kpopquiz.org (a urlset).
// It proves the fix does not weaken the gate: a real title or description duplicate still fails it, on the hub as on kpopquiz.org, and
// the child sitemaps of the hub index are read as sitemaps, never as pages.
import { execFile, type ExecFileException } from 'node:child_process';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';

import { afterEach, describe, expect, it } from 'vitest';

const SCRIPT = fileURLToPath(new URL('../../../scripts/check-metadata-dupes.mts', import.meta.url));

const urlset = (locs: string[]): string =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${locs.map((l) => `<url><loc>${l}</loc></url>`).join('\n')}\n</urlset>`;
const index = (locs: string[]): string =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${locs.map((l) => `<sitemap><loc>${l}</loc></sitemap>`).join('\n')}\n</sitemapindex>`;
const page = (title: string, description: string): string =>
  `<!doctype html><html><head><title>${title}</title><meta name="description" content="${description}"></head><body><h1>${title}</h1></body></html>`;

let server: Server | null = null;
afterEach(async () => {
  if (server) await new Promise<void>((done) => server!.close(() => done()));
  server = null;
});

/** Serves the routes (path to body; a body starting with "<?xml" is XML) and records every request path. */
async function serve(routes: Record<string, string>): Promise<{ base: string; asked: string[] }> {
  const asked: string[] = [];
  server = createServer((req, res) => {
    const path = (req.url ?? '/').split('?')[0]!;
    asked.push(path);
    const body = routes[path];
    if (body === undefined) { res.writeHead(404, { 'content-type': 'text/plain' }); res.end('Not found'); return; }
    res.writeHead(200, { 'content-type': body.startsWith('<?xml') ? 'application/xml' : 'text/html' });
    res.end(body);
  });
  await new Promise<void>((done) => server!.listen(0, '127.0.0.1', () => done()));
  return { base: `http://127.0.0.1:${(server!.address() as AddressInfo).port}`, asked };
}

/** Runs the gate script as it is (no copy, no change), and gives its exit code and its whole output. */
function gate(base: string, site: string): Promise<{ code: number; out: string }> {
  // A clean environment: only what the script reads (NODE_ENV is a required key of Next's ProcessEnv type; the script ignores it).
  const env: NodeJS.ProcessEnv = { NODE_ENV: 'test', PATH: process.env.PATH ?? '', METADUPE_BASE_URL: base, METADUPE_SITE: site, METADUPE_CONCURRENCY: '2' };
  return new Promise((done) => {
    execFile(process.execPath, ['--experimental-strip-types', '--no-warnings', SCRIPT], { env, timeout: 60_000, encoding: 'utf8' }, (err: ExecFileException | null, stdout: string, stderr: string) => {
      const code = err ? (typeof (err as { code?: unknown }).code === 'number' ? (err as { code: number }).code : 1) : 0;
      done({ code, out: `${stdout}\n${stderr}` });
    });
  });
}

const HUB = 'https://bunnyverse.org';
function hubRoutes(aboutTitle: string, aboutDescription: string): Record<string, string> {
  return {
    '/sitemap.xml': index([`${HUB}/sitemap-hub.xml`, `${HUB}/anime/sitemap.xml`]),
    '/sitemap-hub.xml': urlset([HUB, `${HUB}/about`, `${HUB}/kpopcards`]),
    '/anime/sitemap.xml': urlset([`${HUB}/anime`, `${HUB}/anime/q/naruto-quiz`]),
    '/': page('Bunnyverse: fan quizzes and games', 'Bunnyverse is the home of fan quiz sites: K-pop on kpopquiz.org, anime on OtakuQuiz, cards on KpopCards.'),
    '/about': page(aboutTitle, aboutDescription),
    '/kpopcards': page('KpopCards: collect K-pop idol cards | Bunnyverse', 'Open free packs of K-pop idol cards, complete your groups and compare your collection with friends on KpopCards.'),
    '/anime': page('OtakuQuiz: anime quizzes', 'Anime quizzes on OtakuQuiz: test what you know about your favourite series, characters and openings.'),
    '/anime/q/naruto-quiz': page('Naruto quiz | OtakuQuiz', 'A 10-question Naruto quiz on OtakuQuiz: the ninja, the villages and the battles of the series.'),
  };
}

describe('check:metadata-dupes on the hub: a sitemap index is followed, and a real duplicate still fails', () => {
  it('passes a hub whose pages are all distinct, reading both child sitemaps as sitemaps, never as pages', async () => {
    const { base, asked } = await serve(hubRoutes('About Bunnyverse | Bunnyverse', 'Who makes Bunnyverse, how the quizzes are written and checked, and how to reach the team behind it.'));
    const r = await gate(base, 'hub');
    expect(r.out).toContain('Sitemap index: 2 child sitemap(s)');
    expect(r.out).toContain('passed: 5 checked URLs');
    expect(r.code).toBe(0);
    // Each child sitemap is fetched once, by the index walk; neither is checked as a page.
    expect(asked.filter((p) => p === '/sitemap-hub.xml')).toHaveLength(1);
    expect(asked.filter((p) => p === '/anime/sitemap.xml')).toHaveLength(1);
    expect(r.out).not.toContain('NO meta description');
  }, 90_000);

  it('fails when two hub pages render the same title, naming both', async () => {
    const { base } = await serve(hubRoutes('KpopCards: collect K-pop idol cards | Bunnyverse', 'Who makes Bunnyverse, how the quizzes are written and checked, and how to reach the team behind it.'));
    const r = await gate(base, 'hub');
    expect(r.code).toBe(1);
    expect(r.out).toContain('render an IDENTICAL title');
    expect(r.out).toContain('- /about');
    expect(r.out).toContain('- /kpopcards');
  }, 90_000);

  it('fails when a hub page and an anime page of the index render the same description', async () => {
    const { base } = await serve(hubRoutes('About Bunnyverse | Bunnyverse', 'A 10-question Naruto quiz on OtakuQuiz: the ninja, the villages and the battles of the series.'));
    const r = await gate(base, 'hub');
    expect(r.code).toBe(1);
    expect(r.out).toContain('render an IDENTICAL description');
    expect(r.out).toContain('- /anime/q/naruto-quiz');
  }, 90_000);

  it('lists a child sitemap that does not answer as skipped, and still checks the other', async () => {
    const routes = hubRoutes('About Bunnyverse | Bunnyverse', 'Who makes Bunnyverse, how the quizzes are written and checked, and how to reach the team behind it.');
    delete routes['/anime/sitemap.xml'];
    const { base } = await serve(routes);
    const r = await gate(base, 'hub');
    expect(r.out).toContain('/anime/sitemap.xml - HTTP 404 (its pages are NOT checked)');
    expect(r.out).toContain('passed: 3 checked URLs');
  }, 90_000);
});

describe('check:metadata-dupes on OtakuQuiz and on kpopquiz.org', () => {
  it('OtakuQuiz: reads /anime/sitemap.xml (its basePath) and fails a duplicate title', async () => {
    const { base, asked } = await serve({
      '/anime/sitemap.xml': urlset([`${HUB}/anime`, `${HUB}/anime/q/naruto-quiz`, `${HUB}/anime/q/bleach-quiz`]),
      '/anime': page('OtakuQuiz: anime quizzes', 'Anime quizzes on OtakuQuiz: test what you know about your favourite series, characters and openings.'),
      '/anime/q/naruto-quiz': page('Naruto quiz | OtakuQuiz', 'A 10-question Naruto quiz on OtakuQuiz: the ninja, the villages and the battles of the series.'),
      '/anime/q/bleach-quiz': page('Naruto quiz | OtakuQuiz', 'A 12-question Bleach quiz on OtakuQuiz: the Soul Reapers, the Hollows and the arcs of the series.'),
    });
    const r = await gate(base, 'anime');
    expect(asked[0]).toBe('/anime/sitemap.xml');
    expect(r.code).toBe(1);
    expect(r.out).toContain('render an IDENTICAL title');
    expect(r.out).toContain('- /anime/q/bleach-quiz');
  }, 90_000);

  it('kpopquiz.org: a urlset is read as before, a loc on another host is listed and never fetched, a duplicate still fails', async () => {
    const K = 'https://kpopquiz.org';
    const { base, asked } = await serve({
      '/sitemap.xml': urlset([K, `${K}/bts-quiz`, `${K}/twice-quiz`, 'https://bunnyverse.org/kpopcards']),
      '/': page('K-pop quiz: the fan-made K-pop quiz site', 'Play K-pop quizzes made by fans: groups, members, songs and eras, with a daily game and a blind test.'),
      '/bts-quiz': page('BTS Quiz: how well do you know BTS?', 'BTS quizzes made by ARMY: members, albums, eras and songs, from easy to hard, with your score at the end.'),
      '/twice-quiz': page('TWICE Quiz: how well do you know TWICE?', 'BTS quizzes made by ARMY: members, albums, eras and songs, from easy to hard, with your score at the end.'),
    });
    const r = await gate(base, 'kpop');
    expect(r.out).toContain('Skipped 1 sitemap URL(s) on another host than https://kpopquiz.org');
    expect(asked).not.toContain('/kpopcards');
    expect(r.code).toBe(1);
    expect(r.out).toContain('render an IDENTICAL description');
    expect(r.out).toContain('- /twice-quiz');
  }, 90_000);

  it('refuses a site it does not know', async () => {
    const { base } = await serve({});
    const r = await gate(base, 'games');
    expect(r.code).toBe(1);
    expect(r.out).toContain('must be kpop, anime or hub');
  }, 90_000);
});
