/**
 * W1 CTR SPRINT - the DUPLICATE-METADATA gate.
 *
 * The rule the SEO academy states most bluntly and the one rule we had no gate
 * for: two indexable URLs must never render the same <title> or the same
 * <meta name="description">. Duplicates make Google pick one and drop the other
 * from the snippet lottery, so the impressions we already earned never convert.
 *
 * Sibling to check-indexability.mts (same shape, same env knob):
 *
 *   METADUPE_BASE_URL=http://localhost:3021 pnpm --filter quiz check:metadata-dupes
 *
 * It resolves the REAL rendered output (dynamic metadata cannot be resolved
 * statically), so it needs a running server. Exit 1 on any duplicate, naming
 * both URLs and the colliding string.
 *
 * Scope honesty: it checks EVERY url in the sitemap (the indexable set we
 * advertise). Pages that do not return 200 are reported as skipped with their
 * status, never silently dropped - a shrinking checked-set must be visible.
 *
 * A sitemap index is read as an index (METADUPES-HUB-1, owner 2026-12-09): the
 * hub's /sitemap.xml lists /sitemap-hub.xml and /anime/sitemap.xml, which are
 * sitemaps, so their pages are checked, never the child files themselves. A
 * child that does not answer 200 is listed as skipped, like a page. A urlset
 * (kpopquiz.org) is read exactly as before.
 *
 * One host per site (SEO-3 2.4, owner, RELEASE-1): METADUPE_SITE (else
 * NEXT_PUBLIC_SITE_ID, else kpop) names the site, its URL origin and the path
 * of its sitemap on the server read (src/lib/seo/sitemap-paths.ts CHECK_SITES):
 *   METADUPE_SITE=hub   METADUPE_BASE_URL=http://localhost:3023 ...
 *   METADUPE_SITE=anime METADUPE_BASE_URL=http://localhost:3022 ...  (reads /anime/sitemap.xml)
 * A loc on another host is listed as skipped (NOT checked), never fetched from
 * this server under the wrong host. kpopquiz.org reads the same paths as before.
 */

import { CHECK_SITES, checkSiteOf, onOrigin, sitemapLocs } from '../src/lib/seo/sitemap-paths.ts';

const BASE = (process.env.METADUPE_BASE_URL ?? 'http://localhost:3021').replace(/\/$/, '');
const SITE = checkSiteOf(process.env);
if (SITE === null) {
  console.error('\nDuplicate-metadata gate FAILED: METADUPE_SITE (or NEXT_PUBLIC_SITE_ID) must be kpop, anime or hub.\n');
  process.exit(1);
}
const SITE_URL = CHECK_SITES[SITE].origin;
const SITEMAP_PATH = CHECK_SITES[SITE].sitemap;
const FETCH_TIMEOUT_MS = 45000;
const CONCURRENCY = Number(process.env.METADUPE_CONCURRENCY ?? 8);

type Page = { path: string; status: number; title: string; description: string };

const pathOf = (loc: string): string => {
  try { return new URL(loc).pathname.replace(/\/$/, '') || '/'; } catch { return loc; }
};

/** Decode the handful of entities Next emits in title/meta so we compare real text. */
function decode(s: string): string {
  return s
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#x27;/g, "'")
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchPage(path: string): Promise<Page> {
  const url = `${BASE}${path}`;
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
    const res = await fetch(url, { signal: ctrl.signal, redirect: 'manual' });
    clearTimeout(t);
    const html = await res.text();
    const title = decode(html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1] ?? '');
    const descTag = html.match(/<meta[^>]+name=["']description["'][^>]*>/i)?.[0] ?? '';
    const description = decode(descTag.match(/content=["']([^"']*)["']/i)?.[1] ?? '');
    return { path, status: res.status, title, description };
  } catch {
    return { path, status: 0, title: '', description: '' };
  }
}

/** Bounded-concurrency map, so a 700-URL sitemap does not open 700 sockets. */
async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      for (;;) {
        const i = next++;
        if (i >= items.length) return;
        out[i] = await fn(items[i]!);
      }
    }),
  );
  return out;
}

// ---- 1. the indexable set = the sitemap -------------------------------------
const smRes = await fetch(`${BASE}${SITEMAP_PATH}`).catch(() => null);
if (!smRes || smRes.status !== 200) {
  console.error(`\nDuplicate-metadata gate FAILED: could not fetch ${BASE}${SITEMAP_PATH} (status ${smRes?.status ?? 'no response'}).`);
  console.error(`Is the server running? Set METADUPE_BASE_URL or start the dev server on :3021.\n`);
  process.exit(1);
}
const xml = await smRes.text();
// A loc on the site's origin keeps the path the gate always read; any other host is null (listed below, never fetched here).
const toPath = (loc: string): string | null => (onOrigin(loc, SITE_URL) ? pathOf(loc.replace(SITE_URL, '')) : null);
const read = await sitemapLocs(xml, async (p) => {
  const r = await fetch(`${BASE}${p}`).catch(() => null);
  return { status: r?.status ?? 0, body: r && r.status === 200 ? await r.text() : '' };
}, toPath);
if (read.children.length > 0) {
  console.log(`Sitemap index: ${read.children.length} child sitemap(s), read as sitemaps, not pages:`);
  for (const c of read.children) {
    if (c.skipped) console.warn(`  ! ${c.path} - ${c.skipped} (its pages are NOT checked)`);
    else console.log(`  ${c.path}: ${c.locs} URLs`);
  }
}
const foreign = read.locs.filter((l) => toPath(l) === null);
if (foreign.length > 0) {
  console.warn(`\nSkipped ${foreign.length} sitemap URL(s) on another host than ${SITE_URL} (NOT checked for duplicates):`);
  for (const l of foreign) console.warn(`  ! ${l}`);
}
const paths = [...new Set(read.locs.map(toPath).filter((p): p is string => p !== null))];
if (paths.length === 0) {
  console.error('\nDuplicate-metadata gate FAILED: the sitemap has zero <loc> entries.\n');
  process.exit(1);
}

console.log(`Duplicate-metadata gate (${SITE}): fetching ${paths.length} sitemap URLs from ${BASE} (concurrency ${CONCURRENCY})...`);
const pages = await mapLimit(paths, CONCURRENCY, fetchPage);

// ---- 2. split checked vs skipped, loudly ------------------------------------
const ok = pages.filter((p) => p.status === 200);
const skipped = pages.filter((p) => p.status !== 200);
if (skipped.length > 0) {
  console.warn(`\nSkipped ${skipped.length} URL(s) that did not return 200 (NOT checked for duplicates):`);
  for (const s of skipped) console.warn(`  ! ${s.path} - HTTP ${s.status === 0 ? 'no response/timeout' : s.status}`);
}

// ---- 3. the duplicate checks -------------------------------------------------
const failures: string[] = [];

function collide(field: 'title' | 'description'): void {
  const byValue = new Map<string, string[]>();
  for (const p of ok) {
    const v = p[field];
    if (!v) continue; // emptiness is check-indexability's job, not ours
    const arr = byValue.get(v) ?? [];
    arr.push(p.path);
    byValue.set(v, arr);
  }
  for (const [value, urls] of byValue) {
    if (urls.length < 2) continue;
    failures.push(
      `${urls.length} indexable URLs render an IDENTICAL ${field}:\n` +
      `      "${value}"\n` +
      urls.map((u) => `      - ${u}`).join('\n'),
    );
  }
}

collide('title');
collide('description');

// A missing description on an indexable URL is its own CTR loss: Google invents
// one from the page body, and it is usually the worst sentence available.
const noDesc = ok.filter((p) => !p.description).map((p) => p.path);
if (noDesc.length > 0) {
  failures.push(`${noDesc.length} indexable URL(s) render NO meta description:\n` + noDesc.map((u) => `      - ${u}`).join('\n'));
}

// ---- report ------------------------------------------------------------------
if (failures.length > 0) {
  console.error(`\nDuplicate-metadata gate FAILED (${failures.length} collision group(s)) across ${ok.length} checked URLs:\n`);
  for (const f of failures) console.error(`  x ${f}\n`);
  console.error(`Every indexable URL needs a unique title and a unique description.\n` +
    `Fix the template so it varies by construction, or stop advertising the duplicate URL in the sitemap.\n`);
  process.exit(1);
}
console.log(`Duplicate-metadata gate passed: ${ok.length} checked URLs all have a unique title, a unique description, and no blank description.`);
