/**
 * CHANTIER-1 lot T4: the nightly gate of bunnyverse.org and of OtakuQuiz (bunnyverse.org/anime), read as a crawler reads
 * them. The rules and what each one means: src/lib/seo/net-gates.ts. This file only fetches and prints.
 *
 *   pnpm --filter quiz gate:net-seo                       the whole network, production
 *   pnpm --filter quiz gate:net-seo -- --sample 30        30 pages (no duplicate and no orphan verdict: a sample cannot tell)
 *   pnpm --filter quiz gate:net-seo -- --base http://localhost:3023 --out /tmp/net-seo.json
 *
 * It builds nothing and writes nothing on the site: plain GET requests only, of robots.txt, of the sitemap index of the
 * hub, of its child sitemaps and of every page they list, 2 at a time, a pause of 750 ms after each (the pace of the
 * kpopquiz.org crawl), a generic user agent, no cookie, no key. A request with no answer, a 429 or a 5xx is asked once
 * more after a wait: one slow page must not turn a night red. Exit 1 on a finding that
 * scripts/net-seo-gates-baseline.json does not list. --pause N (ms) is for a local server only.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { baselineErrors, duplicateFindings, FINDING_KINDS, floorFindings, gradePage, orphansOf, retryWaitMs, shouldRetry, verdictOf, WHOLE_SET_KINDS, type Baseline, type FetchedPage, type Finding } from '../src/lib/seo/net-gates.ts';
import { extractMetaDescription, extractTitle, robotsDisallows, sitemapLocs } from '../src/lib/seo/prod-crawl.ts';
import { CHECK_SITES, isSitemapIndex, onOrigin } from '../src/lib/seo/sitemap-paths.ts';

const arg = (name: string): string | undefined => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : undefined; };
const ORIGIN = CHECK_SITES.hub.origin;
const BASE = (arg('base') ?? ORIGIN).replace(/\/$/, '');
const SAMPLE = arg('sample') ? Number(arg('sample')) : null;
const OUT = arg('out');
const WORKERS = 2;
const PAUSE_MS = arg('pause') ? Number(arg('pause')) : 750;
const TIMEOUT_MS = 30000;
const UA = 'Mozilla/5.0';

function fail(message: string): never {
  console.error(`\nnet-seo gate FAILED: ${message}\n`);
  process.exit(1);
}
if (SAMPLE !== null && !(Number.isInteger(SAMPLE) && SAMPLE > 0)) fail('--sample takes a whole number above 0');
if (!(Number.isInteger(PAUSE_MS) && PAUSE_MS >= 0)) fail('--pause takes a whole number of milliseconds');
const rawBaseline: unknown = JSON.parse(readFileSync(fileURLToPath(new URL('./net-seo-gates-baseline.json', import.meta.url)), 'utf8'));
const wrong = baselineErrors(rawBaseline);
if (wrong.length > 0) fail(`scripts/net-seo-gates-baseline.json: ${wrong.join('; ')}`);
const BASELINE = rawBaseline as Baseline;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** The address to request for an address of the network: the same path on the server under test. */
const onBase = (url: string): string => `${BASE}${url.slice(ORIGIN.length)}`;

let retried = 0;
async function get(url: string, attempt = 0): Promise<{ status: number; body: string; xRobots: string | null }> {
  let out: { status: number; body: string; xRobots: string | null };
  let retryAfter: string | null = null;
  try {
    const res = await fetch(onBase(url), { redirect: 'manual', headers: { 'user-agent': UA, accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8' }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    retryAfter = res.headers.get('retry-after');
    out = { status: res.status, body: await res.text(), xRobots: res.headers.get('x-robots-tag') };
  } catch {
    out = { status: 0, body: '', xRobots: null };
  }
  if (attempt === 0 && shouldRetry(out.status)) {
    retried++;
    await sleep(retryWaitMs(retryAfter));
    return get(url, 1);
  }
  await sleep(PAUSE_MS);
  return out;
}

// 1. robots.txt, the sitemap index of the hub and its children.
const robots = await get(`${ORIGIN}/robots.txt`);
if (robots.status !== 200) fail(`${onBase(`${ORIGIN}/robots.txt`)} answered ${robots.status || 'nothing'}`);
const disallows = robotsDisallows(robots.body);
const indexUrl = `${ORIGIN}${CHECK_SITES.hub.sitemap}`;
const index = await get(indexUrl);
if (index.status !== 200) fail(`${onBase(indexUrl)} answered ${index.status || 'nothing'}`);
if (!isSitemapIndex(index.body)) fail(`${onBase(indexUrl)} is not a sitemap index`);
const children: { path: string; locs: number }[] = [];
const urls: string[] = [];
const structural: Finding[] = [];
for (const loc of sitemapLocs(index.body)) {
  if (!onOrigin(loc, ORIGIN)) { structural.push({ kind: 'status', url: loc, detail: 'a child sitemap on another host' }); continue; }
  const child = await get(loc);
  const path = loc.slice(ORIGIN.length);
  if (child.status !== 200 || isSitemapIndex(child.body)) {
    structural.push({ kind: 'status', url: loc, detail: child.status === 200 ? 'a sitemap index inside the index' : `child sitemap: ${child.status === 0 ? 'no answer' : `HTTP ${child.status}`}` });
    children.push({ path, locs: 0 });
    continue;
  }
  const locs = sitemapLocs(child.body);
  children.push({ path, locs: locs.length });
  for (const u of locs) {
    if (onOrigin(u, ORIGIN)) urls.push(u);
    else structural.push({ kind: 'status', url: u, detail: `listed by ${path} but on another host` });
  }
}
const unique = [...new Set(urls)];
const stride = SAMPLE === null ? 1 : Math.max(1, Math.floor(unique.length / SAMPLE));
const todo = SAMPLE === null ? unique : unique.filter((_, i) => i % stride === 0).slice(0, SAMPLE);

// 2. The pages, 2 at a time.
const pages: FetchedPage[] = new Array(todo.length);
let next = 0;
await Promise.all(Array.from({ length: WORKERS }, async () => {
  for (;;) {
    const i = next++;
    if (i >= todo.length) return;
    const r = await get(todo[i]!);
    pages[i] = { url: todo[i]!, status: r.status, html: r.body, xRobots: r.xRobots };
  }
}));

// 3. The verdict.
const whole = SAMPLE === null;
const judged = whole ? FINDING_KINDS : FINDING_KINDS.filter((k) => !WHOLE_SET_KINDS.includes(k));
const findings: Finding[] = [...structural, ...floorFindings(children), ...pages.flatMap((p) => gradePage(p, disallows)), ...(whole ? [...duplicateFindings(pages), ...orphansOf(pages)] : [])];
const verdict = verdictOf(findings, BASELINE, judged, whole ? undefined : new Set(todo));

console.log(`net-seo gate: ${onBase(indexUrl)} (${UA}, ${WORKERS} workers, ${PAUSE_MS} ms pause)`);
for (const c of children) console.log(`  ${c.path}: ${c.locs} pages`);
console.log(`  pages read: ${pages.length} of ${unique.length}${whole ? '' : ' (a sample: no duplicate and no orphan verdict)'}; answered 200: ${pages.filter((p) => p.status === 200).length}`);
for (const f of verdict.known) console.log(`  known ${f.kind}: ${f.url} (${f.detail}). Baseline: ${f.reason}`);
if (retried > 0) console.log(`  asked a second time: ${retried} request(s)`);
for (const f of verdict.fixed) console.log(`  FIXED, remove from the baseline: ${f.kind} ${f.url}`);
if (verdict.unchecked.length > 0) console.log(`  not judged by this run: ${verdict.unchecked.length} baseline entr${verdict.unchecked.length === 1 ? 'y' : 'ies'}`);
for (const f of verdict.fresh) console.error(`  NEW ${f.kind}: ${f.url} (${f.detail})`);
if (OUT) {
  const report = { base: BASE, children, read: pages.length, listed: unique.length, sampled: !whole, findings, verdict, pages: pages.map((p) => ({ url: p.url, status: p.status, title: extractTitle(p.html), description: extractMetaDescription(p.html) })) };
  writeFileSync(OUT, JSON.stringify(report, null, 1));
}
if (verdict.fresh.length > 0) fail(`${verdict.fresh.length} finding(s) the baseline does not list (${[...new Set(verdict.fresh.map((f) => f.kind))].join(', ')}).`);
console.log(`net-seo gate passed: 0 new finding, ${verdict.known.length} known, ${verdict.fixed.length} fixed.`);
