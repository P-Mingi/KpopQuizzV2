// CHANTIER-1 lot T4, reserve R1 of the kq-guardian: the nightly gate (scripts/net-seo-gates.mts) and its workflow, run as they are.
// net-gates.test.ts proves the rules; this file proves the script applies them. The script is launched, unchanged, against a small
// local server that plays bunnyverse.org and bunnyverse.org/anime: robots.txt, the sitemap index, its two child sitemaps and 227
// pages. No request leaves this machine. What it pins: exit 1 on a new finding and on an early stop, a finding of every kind printed,
// one second try and no more, plain GET requests two at a time with the pause between them, and a workflow that cannot go green
// by sampling, by ignoring the exit code, or by running with more rights.
import { execFile, type ExecFileException } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { createRequire } from 'node:module';
import type { AddressInfo } from 'node:net';
import path from 'node:path';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { SITEMAP_FLOORS } from './net-gates';

// Eight tests start the script once each (tsx, then a few hundred local requests). Measured alone at load 3: file 10.7 s, slowest
// test 4.0 s (it waits for three second tries of one second and for one page of 1.5 s). The script gets 90 s before it is killed.
vi.setConfig({ testTimeout: 120_000 });

const APP = path.resolve(__dirname, '../../..');
const SCRIPT = path.join(APP, 'scripts/net-seo-gates.mts');
const TSX_CLI = path.join(path.dirname(createRequire(import.meta.url).resolve('tsx/package.json')), 'dist/cli.mjs');
const O = 'https://bunnyverse.org';

interface Answer { status?: number; type?: string; body?: string; headers?: Record<string, string>; delayMs?: number }
/** What a path answers: a body (200), an answer, or a function of how many times the path has been asked (1 for the first). */
type Route = string | Answer | ((hit: number) => string | Answer);

const loc = (p: string): string => `${O}${p === '/' ? '' : p}`;
const urlset = (locs: string[]): string => `<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${locs.map((l) => `<url><loc>${l}</loc></url>`).join('')}</urlset>`;
const sitemapIndex = (locs: string[]): string => `<?xml version="1.0"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${locs.map((l) => `<sitemap><loc>${l}</loc></sitemap>`).join('')}</sitemapindex>`;
const page = (p: string, links: string[], o: { title?: string; description?: string; canonical?: string; head?: string } = {}): string =>
  `<!DOCTYPE html><html><head><title>${o.title ?? `Title of ${p}`}</title><meta name="description" content="${o.description ?? `Description of ${p}, long enough to be a real one.`}"/>${o.head ?? ''}<link rel="canonical" href="${o.canonical ?? loc(p)}"/></head><body><h1>${p}</h1>${links.map((l) => `<a href="${l}">${l}</a>`).join('')}</body></html>`;

// The fixture is sized from the floors of the gate, two pages above each: a floor that moves does not break these tests.
const HUB_FLOOR = SITEMAP_FLOORS['/sitemap-hub.xml']!;
const ANIME_FLOOR = SITEMAP_FLOORS['/anime/sitemap.xml']!;
/** The pages of the sound anime sitemap: two above its floor, and never fewer than the 101 the defects below name (quiz-0 to quiz-99). */
const ANIME = Math.max(ANIME_FLOOR + 2, 101);
const HUB = ['/', ...Array.from({ length: HUB_FLOOR + 1 }, (_, i) => `/hub-page-${i}`)];
/** Every page of the sound network, and every address the script asks for on it (robots.txt, the index and its two children more). */
const PAGES = HUB.length + ANIME;
const ASKED = PAGES + 4;
const animePages = (n: number): string[] => ['/anime', ...Array.from({ length: n - 1 }, (_, i) => `/anime/q/quiz-${i}`)];
const quiz = (n: number): string => `/anime/q/quiz-${n}`;

/** A sound network: the hub pages and `anime` OtakuQuiz pages, each linked from its home, each home linked from every page. */
function network(o: { anime?: number; unlinked?: string[] } = {}): Record<string, Route> {
  const anime = animePages(o.anime ?? ANIME);
  const linkedFrom = (home: string, pages: string[], other: string): string[] => [...pages.filter((p) => p !== home && !(o.unlinked ?? []).includes(p)), other];
  const routes: Record<string, Route> = {
    '/robots.txt': { type: 'text/plain', body: 'User-agent: *\nAllow: /\nDisallow: /api/\n', headers: { 'set-cookie': 'session=fixture; Path=/' } },
    '/sitemap.xml': sitemapIndex([`${O}/sitemap-hub.xml`, `${O}/anime/sitemap.xml`]),
    '/sitemap-hub.xml': urlset(HUB.map(loc)),
    '/anime/sitemap.xml': urlset(anime.map(loc)),
  };
  for (const p of HUB) routes[p] = page(p, p === '/' ? linkedFrom('/', HUB, '/anime') : ['/', '/anime']);
  for (const p of anime) routes[p] = page(p, p === '/anime' ? linkedFrom('/anime', anime, '/') : ['/', '/anime']);
  return routes;
}

interface Seen { base: string; asked: string[]; methods: Set<string>; credentials: string[]; at: number[]; peak: () => number }
let server: Server | null = null;
afterEach(async () => {
  if (server) await new Promise<void>((done) => server!.close(() => done()));
  server = null;
});

/** Serves the routes and records every request: its path, its method, any cookie or authorization header, and how many were in flight. */
async function serve(routes: Record<string, Route>): Promise<Seen> {
  const asked: string[] = [];
  const methods = new Set<string>();
  const credentials: string[] = [];
  const at: number[] = [];
  const hits = new Map<string, number>();
  let inFlight = 0;
  let peak = 0;
  server = createServer((req, res) => {
    const p = (req.url ?? '/').split('?')[0]!;
    asked.push(p);
    at.push(Date.now());
    methods.add(req.method ?? '');
    for (const h of ['cookie', 'authorization']) if (req.headers[h] !== undefined) credentials.push(h);
    const hit = (hits.get(p) ?? 0) + 1;
    hits.set(p, hit);
    inFlight++;
    peak = Math.max(peak, inFlight);
    res.on('close', () => { inFlight--; });
    const route = routes[p];
    const given = typeof route === 'function' ? route(hit) : route;
    const a: Answer = given === undefined ? { status: 404, type: 'text/plain', body: 'Not found' } : typeof given === 'string' ? { body: given } : given;
    const body = a.body ?? '';
    // A few milliseconds before each answer, so that requests sent together are seen in flight together.
    setTimeout(() => {
      res.writeHead(a.status ?? 200, { 'content-type': a.type ?? (body.startsWith('<?xml') ? 'application/xml' : 'text/html'), ...(a.headers ?? {}) });
      res.end(body);
    }, a.delayMs ?? 4);
  });
  await new Promise<void>((done) => server!.listen(0, '127.0.0.1', () => done()));
  return { base: `http://127.0.0.1:${(server!.address() as AddressInfo).port}`, asked, methods, credentials, at, peak: () => peak };
}

/** Runs the gate script as it is, in an environment that holds no variable of the project, and gives its exit code and its output. */
function gate(base: string, args: string[] = ['--pause', '0']): Promise<{ code: number; out: string }> {
  const env: NodeJS.ProcessEnv = { NODE_ENV: 'test', PATH: process.env.PATH ?? '', HOME: process.env.HOME ?? '' };
  return new Promise((done) => {
    execFile(process.execPath, [TSX_CLI, SCRIPT, '--base', base, ...args], { cwd: APP, env, timeout: 90_000, encoding: 'utf8' }, (err: ExecFileException | null, stdout: string, stderr: string) => {
      const code = err ? (typeof (err as { code?: unknown }).code === 'number' ? (err as { code: number }).code : 1) : 0;
      done({ code, out: `${stdout}\n${stderr}` });
    });
  });
}

const times = (asked: string[], p: string): number => asked.filter((a) => a === p).length;
const fresh = (out: string): string[] => out.split('\n').filter((l) => l.trimStart().startsWith('NEW ')).map((l) => l.trim());
const unavailable = (retryAfter: string): Answer => ({ status: 503, type: 'text/plain', body: 'busy', headers: { 'retry-after': retryAfter } });

describe('the gate script on a sound network', () => {
  it('passes, reading every listed page once with a plain GET, two at a time at most, and sending no cookie back', async () => {
    const seen = await serve(network());
    const r = await gate(seen.base);
    expect(r.out).toContain(`/sitemap-hub.xml: ${HUB.length} pages`);
    expect(r.out).toContain(`/anime/sitemap.xml: ${ANIME} pages`);
    expect(r.out).toContain(`pages read: ${PAGES} of ${PAGES}; answered 200: ${PAGES}`);
    expect(fresh(r.out)).toEqual([]);
    expect(r.out).toContain('net-seo gate passed: 0 new finding');
    expect(r.code).toBe(0);
    // robots.txt, the index, its two children and every page: each asked once, nothing else asked.
    expect(seen.asked).toHaveLength(ASKED);
    expect(new Set(seen.asked).size).toBe(ASKED);
    expect([...seen.methods]).toEqual(['GET']);
    // robots.txt sets a cookie: no later request carries it, and none carries an authorization header.
    expect(seen.credentials).toEqual([]);
    expect(seen.peak()).toBeLessThanOrEqual(2);
    expect(seen.peak()).toBe(2);
  });

  it('a sampled run reads that many pages, says it gives no duplicate and no orphan verdict, and waits the pause after each request', async () => {
    const seen = await serve(network());
    const r = await gate(seen.base, ['--sample', '10', '--pause', '120']);
    expect(r.out).toContain(`pages read: 10 of ${PAGES} (a sample: no duplicate and no orphan verdict); answered 200: 10`);
    expect(r.code).toBe(0);
    expect(seen.asked).toHaveLength(14);
    // Four requests one after the other, then two workers of five pages each: the last request leaves at least 8 pauses after the
    // first (960 ms). 900 leaves room for the rounding of the timers.
    expect(seen.at[seen.at.length - 1]! - seen.at[0]!).toBeGreaterThanOrEqual(900);
  });
});

describe('the gate script and a request that fails', () => {
  it('asks it once more and only once: a page back on the second try passes, a page still down is a finding, a slow page is waited for', async () => {
    const routes = network();
    const robots = routes['/robots.txt'] as Answer;
    routes['/robots.txt'] = (hit) => (hit === 1 ? unavailable('1') : robots);
    const back = routes[quiz(11)] as string;
    routes[quiz(11)] = (hit) => (hit === 1 ? unavailable('1') : back);
    routes[quiz(12)] = unavailable('1');
    routes[quiz(13)] = { body: routes[quiz(13)] as string, delayMs: 1500 };
    const seen = await serve(routes);
    const r = await gate(seen.base);
    expect(fresh(r.out)).toEqual([`NEW status: ${loc(quiz(12))} (HTTP 503)`]);
    expect(r.out).toContain('asked a second time: 3 request(s)');
    expect(r.out).toContain(`pages read: ${PAGES} of ${PAGES}; answered 200: ${PAGES - 1}`);
    expect(r.code).toBe(1);
    expect(times(seen.asked, '/robots.txt')).toBe(2);
    expect(times(seen.asked, quiz(11))).toBe(2);
    expect(times(seen.asked, quiz(12))).toBe(2);
    expect(times(seen.asked, quiz(13))).toBe(1);
  });
});

describe('the gate script on a network with defects', () => {
  it('prints each one as a new finding of its kind and exits 1', async () => {
    const routes = network({ unlinked: [quiz(5)] });
    const links = ['/', '/anime'];
    // A Disallow line closes every path that starts with it: quiz-99 is the start of no other page of the fixture.
    routes['/robots.txt'] = { type: 'text/plain', body: `User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: ${quiz(99)}\n` };
    routes[quiz(2)] = { status: 404, type: 'text/plain', body: 'Not found' };
    routes[quiz(3)] = page(quiz(3), links, { canonical: `${O}/anime` });
    routes[quiz(4)] = page(quiz(4), links, { head: '<meta name="robots" content="noindex, follow"/>' });
    routes[quiz(6)] = { body: routes[quiz(6)] as string, headers: { 'x-robots-tag': 'noindex' } };
    routes[quiz(7)] = page(quiz(7), links, { title: 'One title for two pages' });
    routes[quiz(8)] = page(quiz(8), links, { title: 'One title for two pages' });
    routes[quiz(10)] = page(quiz(10), links, { title: '' });
    routes[quiz(14)] = { status: 308, type: 'text/plain', body: '', headers: { location: quiz(15) } };
    routes[quiz(16)] = page(quiz(16), links, { canonical: `${loc(quiz(16))}?ref=home` });
    routes[quiz(17)] = page(quiz(17), links, { description: '' });
    const seen = await serve(routes);
    const r = await gate(seen.base);
    const found = fresh(r.out);
    for (const line of [
      `NEW status: ${loc(quiz(2))} (HTTP 404)`,
      `NEW canonical: ${loc(quiz(3))} (the canonical is another address: ${O}/anime)`,
      `NEW noindex: ${loc(quiz(4))} (noindex on a page the sitemap lists)`,
      `NEW orphan: ${loc(quiz(5))} (no other page of the sitemaps links to it)`,
      `NEW noindex: ${loc(quiz(6))} (noindex on a page the sitemap lists)`,
      `NEW title: ${loc(quiz(7))} (same title as 1 other page(s), first: ${loc(quiz(8))})`,
      `NEW title: ${loc(quiz(8))} (same title as 1 other page(s), first: ${loc(quiz(7))})`,
      `NEW robots: ${loc(quiz(99))} (robots.txt closes a page the sitemap lists)`,
      `NEW title: ${loc(quiz(10))} (no title)`,
      // A redirect is not followed: the listed address itself must answer 200.
      `NEW status: ${loc(quiz(14))} (HTTP 308)`,
      `NEW canonical: ${loc(quiz(16))} (the canonical is another address: ${loc(quiz(16))}?ref=home)`,
      `NEW description: ${loc(quiz(17))} (no meta description)`,
    ]) expect(found).toContain(line);
    expect(found).toHaveLength(12);
    expect(times(seen.asked, quiz(15))).toBe(1);
    expect(r.out).toContain('net-seo gate FAILED: 12 finding(s) the baseline does not list');
    expect(r.out).not.toContain('net-seo gate passed');
    expect(r.code).toBe(1);
  });

  it('the floors only go up: the fixture follows them, so their values are held here', () => {
    // A floor lowered is how a site closed to indexing would pass unseen. Raising one needs no change in this file.
    expect(HUB_FLOOR).toBeGreaterThanOrEqual(10);
    expect(ANIME_FLOOR).toBeGreaterThanOrEqual(213);
  });

  it('a sitemap one page under its floor fails the run', async () => {
    const seen = await serve(network({ anime: ANIME_FLOOR - 1 }));
    const r = await gate(seen.base);
    expect(fresh(r.out)).toEqual([`NEW floor: /anime/sitemap.xml (${ANIME_FLOOR - 1} pages, floor ${ANIME_FLOOR})`]);
    expect(r.code).toBe(1);
  });

  it('a child sitemap or a page on another host, and an index inside the index, are findings', async () => {
    const routes = network();
    routes['/sitemap.xml'] = sitemapIndex([`${O}/sitemap-hub.xml`, `${O}/anime/sitemap.xml`, 'https://example.org/sitemap.xml']);
    routes['/sitemap-hub.xml'] = urlset([...HUB.map(loc), 'https://example.org/elsewhere']);
    routes['/anime/sitemap.xml'] = sitemapIndex([`${O}/anime/sitemap-1.xml`]);
    const seen = await serve(routes);
    const r = await gate(seen.base);
    const found = fresh(r.out);
    expect(found).toContain('NEW status: https://example.org/sitemap.xml (a child sitemap on another host)');
    expect(found).toContain('NEW status: https://example.org/elsewhere (listed by /sitemap-hub.xml but on another host)');
    expect(found).toContain(`NEW status: ${O}/anime/sitemap.xml (a sitemap index inside the index)`);
    expect(found).toContain(`NEW floor: /anime/sitemap.xml (0 pages, floor ${ANIME_FLOOR})`);
    expect(r.code).toBe(1);
    // The inner index is not walked, and nothing of the other host is asked for on this one.
    expect(seen.asked).not.toContain('/anime/sitemap-1.xml');
    expect(seen.asked).not.toContain('/elsewhere');
  });
});

describe('the gate script stops early, with exit 1, when it cannot read the network', () => {
  it('robots.txt down: asked twice, then no sitemap and no page is read', async () => {
    const routes = network();
    routes['/robots.txt'] = unavailable('1');
    const seen = await serve(routes);
    const r = await gate(seen.base);
    expect(r.out).toContain(`net-seo gate FAILED: ${seen.base}/robots.txt answered 503`);
    expect(r.out).not.toContain('net-seo gate passed');
    expect(r.code).toBe(1);
    expect(seen.asked).toEqual(['/robots.txt', '/robots.txt']);
  });

  it('the address of the index answers something that is not a sitemap index: no page is read', async () => {
    const routes = network();
    routes['/sitemap.xml'] = urlset(HUB.map(loc));
    const seen = await serve(routes);
    const r = await gate(seen.base);
    expect(r.out).toContain(`net-seo gate FAILED: ${seen.base}/sitemap.xml is not a sitemap index`);
    expect(r.code).toBe(1);
    expect(seen.asked).toEqual(['/robots.txt', '/sitemap.xml']);
  });
});

describe('the text of the script and of the workflow', () => {
  const script = readFileSync(SCRIPT, 'utf8');
  const wf = readFileSync(path.resolve(APP, '../../.github/workflows/net-seo-gates.yml'), 'utf8');
  /** The lines of a top-level block of the workflow (`on:`, `permissions:`, `concurrency:`), comments and blank lines left out. */
  const block = (key: string): string[] => {
    const lines = wf.split('\n');
    const start = lines.indexOf(`${key}:`);
    expect(start).toBeGreaterThanOrEqual(0);
    const out: string[] = [];
    for (const line of lines.slice(start + 1)) {
      if (/^\S/.test(line)) break;
      if (line.trim() !== '' && !line.trim().startsWith('#')) out.push(line.replace(/\s+#.*$/, ''));
    }
    return out;
  };

  it('the script reads no environment variable: no process.env, no bracket form, no destructuring, no import.meta.env', () => {
    const code = script.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    expect(code).not.toMatch(/\bprocess\s*(?:\?\.|\.|\[)\s*['"`]?env\b/);
    expect(code).not.toMatch(/\benv\b[^;\n]*=\s*process\b/);
    expect(code).not.toMatch(/import\.meta\.env/);
    // process is used for its arguments and its exit only.
    expect([...new Set(code.match(/\bprocess\b\s*\S{0,6}/g) ?? [])].sort()).toEqual(['process.argv.', 'process.argv[', 'process.exit(']);
  });

  it('the script stops on a baseline file the rules refuse, before any request', () => {
    // The baseline is read from a fixed path next to the script, so this one is read in the text: the check and its stop, in order,
    // above the first request.
    const check = script.indexOf("const wrong = baselineErrors(rawBaseline);\nif (wrong.length > 0) fail(`scripts/net-seo-gates-baseline.json: ");
    expect(check).toBeGreaterThan(0);
    expect(check).toBeLessThan(script.indexOf('await get('));
  });

  it('the workflow runs on a schedule and by hand only, reads the repository only, and never two runs at once', () => {
    expect(block('on').filter((l) => /^ {2}\S/.test(l)).map((l) => l.trim().split(':')[0])).toEqual(['schedule', 'workflow_dispatch']);
    expect(block('permissions').map((l) => l.trim())).toEqual(['contents: read']);
    expect(block('concurrency').map((l) => l.trim())).toEqual(['group: net-seo-gates', 'cancel-in-progress: false']);
    // One permissions block for the whole file: no job widens it.
    expect(wf.match(/^\s*permissions:/gm)).toHaveLength(1);
  });

  it('the workflow reads the whole network and its job fails when the gate fails', () => {
    const run = wf.split('\n').filter((l) => l.includes('gate:net-seo') && !l.trim().startsWith('#') && !l.trim().startsWith('- name:'));
    expect(run.map((l) => l.trim())).toEqual(['pnpm run gate:net-seo --out /tmp/net-seo-report.json 2>&1 | tee /tmp/net-seo.txt']);
    // tee would hide the exit code of the gate: the step gives it back, on the next line, and no other line of the file exits.
    expect(wf).toMatch(/tee \/tmp\/net-seo\.txt\n\s+exit "\$\{PIPESTATUS\[0\]\}"\n/);
    expect((wf.match(/^\s*exit\b.*$/gm) ?? []).map((l) => l.trim())).toEqual(['exit "${PIPESTATUS[0]}"']);
    // The job and the step that runs the gate have no condition: the only two are the steps that report, after it, whatever it gave.
    expect((wf.match(/^\s*if:.*$/gm) ?? []).map((l) => l.trim())).toEqual(['if: always()', 'if: always()']);
    expect(wf).not.toContain('continue-on-error');
    expect(wf).not.toMatch(/\|\|\s*true/);
    // No expression at all: no secret, no variable and no input can reach the run.
    expect(wf).not.toContain('${{');
    expect(wf).not.toMatch(/\bsecrets\b/);
  });
});
