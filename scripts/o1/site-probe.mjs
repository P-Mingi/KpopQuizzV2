#!/usr/bin/env node
// SEO-2 T-04 part 2 and A3-03 (CI part): two small production probes run by .github/workflows/indexnow.yml after a deploy. Node built-ins only.
//
//   node scripts/o1/site-probe.mjs warm  [--base https://kpopquiz.org] [--max-hubs 40] [--max-q 30] [--dry-run <sitemap.xml>]
//   node scripts/o1/site-probe.mjs links [--base https://bunnyverse.org] [--start /,/kpopdle,/daily,/otakudle,/kpopcards] [--dry-run <page.html>]
//
// warm   requests the home, the group hubs, then the first /q/ pages of the sitemap, so the first real visitor after a deploy hits a warm cache
//        (the cold reads after a deploy are what time out, A2 T-04). Never fails the job: a slow or failed answer is only printed. Exit 0.
// links  starts from the pages above, collects every a[href] (same site and outbound), asks each address once and exits 1 only when one answers 404 or 410.
//        Another status (403 and 429 from a site that blocks bots, 5xx, a timeout) is printed, never a failure.
// Both go at most RATE_PER_SECOND requests a second, send a plain User-Agent, and print no header and no secret. --dry-run reads a local file and requests nothing.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

export const RATE_PER_SECOND = 2;
export const TIMEOUT_MS = 15000;
const UA = 'bunnyverse-site-probe/1.0 (post-deploy check)';

/** The <loc> addresses of a sitemap, in order. */
export function sitemapLocs(xml) {
  return [...String(xml).matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, '&'));
}

/** The warm-up list: the home, then the group hubs (/<group>-quiz), then the first /q/ pages, each once, in sitemap order. */
export function warmPlan(xml, base, { maxHubs = 40, maxQ = 30 } = {}) {
  const origin = new URL(base).origin;
  const paths = sitemapLocs(xml).map((l) => { try { const u = new URL(l); return u.origin === origin ? u.pathname : null; } catch { return null; } }).filter(Boolean);
  const hubs = [...new Set(paths.filter((p) => /^\/[a-z0-9-]+-quiz$/.test(p)))].slice(0, maxHubs);
  const qs = [...new Set(paths.filter((p) => /^\/q\/[^/]+$/.test(p)))].slice(0, maxQ);
  return [...new Set(['/', ...hubs, ...qs])].map((p) => origin + p);
}

/** Every a[href] of an HTML page as an absolute http(s) address without its fragment. mailto, tel, javascript and bare fragments are left out. */
export function extractLinks(html, pageUrl) {
  const out = new Set();
  for (const m of String(html).matchAll(/<a\b[^>]*?\shref\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) {
    const raw = (m[1] ?? m[2] ?? '').replace(/&amp;/g, '&').trim();
    if (!raw || raw.startsWith('#') || /^(mailto|tel|javascript|data):/i.test(raw)) continue;
    let u;
    try { u = new URL(raw, pageUrl); } catch { continue; }
    if (u.protocol !== 'http:' && u.protocol !== 'https:') continue;
    u.hash = '';
    out.add(u.href);
  }
  return [...out];
}

/** 404 and 410 are broken links; every other answer is not a failure of this check. */
export function isBroken(status) {
  return status === 404 || status === 410;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Runs fn over the items, never faster than `rate` a second. */
export async function throttled(items, fn, rate = RATE_PER_SECOND) {
  const out = [];
  const gap = Math.ceil(1000 / rate);
  for (let i = 0; i < items.length; i++) {
    const t0 = Date.now();
    out.push(await fn(items[i]));
    const wait = gap - (Date.now() - t0);
    if (i < items.length - 1 && wait > 0) await sleep(wait);
  }
  return out;
}

async function get(url, method = 'GET') {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { method, redirect: 'follow', signal: ctl.signal, headers: { 'user-agent': UA, accept: 'text/html,*/*;q=0.5' } });
    const text = method === 'GET' && /text\/html|xml/.test(res.headers.get('content-type') ?? '') ? await res.text() : (await res.arrayBuffer(), '');
    return { status: res.status, text };
  } catch (err) {
    return { status: 0, text: '', error: err instanceof Error ? err.name : 'error' };
  } finally {
    clearTimeout(timer);
  }
}

async function warm(args) {
  const base = args.base ?? 'https://kpopquiz.org';
  const opts = { maxHubs: Number(args['max-hubs'] ?? 40), maxQ: Number(args['max-q'] ?? 30) };
  let xml;
  if (args['dry-run']) xml = fs.readFileSync(args['dry-run'], 'utf8');
  else xml = (await get(`${new URL(base).origin}/sitemap.xml`)).text;
  const urls = warmPlan(xml, base, opts);
  if (urls.length <= 1 && !xml) urls.splice(0, urls.length, new URL(base).origin + '/');
  console.log(`warm: ${urls.length} addresses`);
  if (args['dry-run']) { for (const u of urls) console.log(`  would request ${u}`); return 0; }
  let slow = 0;
  await throttled(urls, async (u) => {
    const t0 = Date.now();
    const r = await get(u);
    const ms = Date.now() - t0;
    if (r.status !== 200 || ms > 5000) { slow++; console.log(`  ${r.status || r.error} ${ms}ms ${u}`); }
  });
  console.log(`warm: done, ${slow} slow or not 200 (never a failure)`);
  return 0;
}

async function links(args) {
  const base = args.base ?? 'https://bunnyverse.org';
  const origin = new URL(base).origin;
  const starts = String(args.start ?? '/,/kpopdle,/daily,/otakudle,/kpopcards').split(',').map((p) => origin + p.trim());
  if (args['dry-run']) {
    const found = extractLinks(fs.readFileSync(args['dry-run'], 'utf8'), starts[0]);
    console.log(`links: ${found.length} addresses in the fixture`);
    for (const u of found) console.log(`  ${u}`);
    return 0;
  }
  const seen = new Map();
  const pages = [];
  await throttled(starts, async (u) => {
    const r = await get(u);
    pages.push([u, r.status]);
    if (r.status === 200) for (const l of extractLinks(r.text, u)) if (!seen.has(l)) seen.set(l, u);
  });
  const broken = [];
  const pageBroken = pages.filter(([, s]) => isBroken(s));
  for (const [u, s] of pageBroken) broken.push(`${s} ${u} (start page)`);
  const todo = [...seen.keys()].filter((l) => !starts.includes(l));
  console.log(`links: ${starts.length} start pages, ${todo.length} addresses to ask`);
  await throttled(todo, async (l) => {
    let r = await get(l, 'HEAD');
    if (r.status === 405 || r.status === 501 || r.status === 0) r = await get(l, 'GET');
    if (isBroken(r.status)) broken.push(`${r.status} ${l} (linked from ${seen.get(l)})`);
    else if (r.status === 0 || r.status >= 400) console.log(`  not a failure: ${r.status || r.error} ${l}`);
  });
  if (broken.length) { console.log(`links: ${broken.length} broken`); for (const b of broken) console.log(`  ${b}`); return 1; }
  console.log('links: none broken');
  return 0;
}

function parse(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) { out[argv[i].slice(2)] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true; } else out._.push(argv[i]);
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = parse(process.argv.slice(2));
  const cmd = args._[0];
  const run = cmd === 'warm' ? warm : cmd === 'links' ? links : null;
  if (!run) { console.error('usage: site-probe.mjs warm|links [options]'); process.exit(2); }
  run(args).then((code) => process.exit(code), (err) => { console.error(err instanceof Error ? err.message : 'failed'); process.exit(cmd === 'warm' ? 0 : 1); });
}
