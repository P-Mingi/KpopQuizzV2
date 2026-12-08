#!/usr/bin/env node
// SEO-2 T-04 part 2 and A3-03 (CI part): two small production probes run by .github/workflows/indexnow.yml after a deploy. Node built-ins only.
//
//   node scripts/o1/site-probe.mjs wait  [--repo owner/name] [--sha <sha>] [--env <project>]  (env GH_TOKEN; defaults GH_REPO and GITHUB_SHA)
//   node scripts/o1/site-probe.mjs warm  [--base https://kpopquiz.org] [--frozen <top-clicks-freeze.ts>] [--max-hubs 0] [--max-q 60] [--dry-run <sitemap.xml>]
//   node scripts/o1/site-probe.mjs links [--base https://bunnyverse.org] [--start /,/kpopdle,/daily,/otakudle,/kpopcards] [--budget-ms 720000] [--dry-run <page.html>]
//
// wait   waits until the production deployment of the pushed commit is live (GitHub deployments of the sha, the Production status success), up to 15 minutes.
//        Vercel keeps one ISR cache per deployment, so warming before the new deployment serves warms the one about to be replaced. With no deployment record
//        after 2 minutes it falls back to a fixed 8 minute wait from the start. Never fails: exit 0 whatever happens. --env keeps only the
//        Production deployments whose environment names that Vercel project (SEO-2 R2-07: the repo deploys several projects per commit, so
//        each job waits for the site it probes, not for whichever project goes live first).
// warm   requests, in this order: the home and the pages of TOP_CLICKS_FROZEN, every group hub of the sitemap (no cap), then the /q/ pages linked from
//        /quizzes/popular-this-month and from the hubs just warmed, in page order. A slow or failed answer is only printed. Exit 0.
// links  starts from the pages above, collects every a[href] (same site and outbound), asks each address once and exits 1 only when one answers 404 or 410
//        (a HEAD that says 404 or 410 is confirmed with a GET first). Another status (403 and 429 from a site that blocks bots, 5xx, a timeout) is printed,
//        never a failure. It stops at --budget-ms and prints what it left unchecked. Broken links are also written as ::error:: annotations and to
//        $GITHUB_STEP_SUMMARY.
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

/** The quoted site paths of TOP_CLICKS_FROZEN (top-clicks-freeze.ts), in file order. */
export function frozenPaths(ts) {
  const body = String(ts).split('TOP_CLICKS_FROZEN')[1] ?? '';
  return [...body.matchAll(/^\s*'(\/[^']*)'/gm)].map((m) => m[1]);
}

/** The first two stages of the warm-up list, each once: the home and the frozen top pages (file order), then every group hub (/<group>-quiz) of the sitemap in sitemap order. maxHubs 0 means no cap. */
export function warmPlan(xml, base, { frozen = [], maxHubs = 0 } = {}) {
  const origin = new URL(base).origin;
  const paths = sitemapLocs(xml).map((l) => { try { const u = new URL(l); return u.origin === origin ? u.pathname : null; } catch { return null; } }).filter(Boolean);
  const hubs = [...new Set(paths.filter((p) => /^\/[a-z0-9-]+-quiz$/.test(p)))];
  return [...new Set(['/', ...frozen, ...(maxHubs > 0 ? hubs.slice(0, maxHubs) : hubs)])].map((p) => origin + p);
}

/** The third stage: the /q/ pages linked from the pages given (the popular page first, then the hubs, each in page order), same origin, once, not already asked, at most maxQ. */
export function quizPlan(pages, base, { asked = [], maxQ = 60 } = {}) {
  const origin = new URL(base).origin;
  const skip = new Set(asked);
  const out = [];
  for (const [pageUrl, html] of pages) {
    for (const l of extractLinks(html, pageUrl)) {
      let u; try { u = new URL(l); } catch { continue; }
      const full = u.origin + u.pathname;
      if (u.origin === origin && /^\/q\/[^/]+$/.test(u.pathname) && !skip.has(full)) { skip.add(full); out.push(full); }
      if (out.length >= maxQ) return out;
    }
  }
  return out;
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

/** Newest-first statuses of one GitHub deployment: 'live' (success), 'failed' (failure or error), else 'pending'. */
export function deployState(statuses) {
  const s = statuses?.[0]?.state;
  return s === 'success' ? 'live' : s === 'failure' || s === 'error' ? 'failed' : 'pending';
}

/** Waits for the Production deployment of `sha`. Returns 'live', 'failed', 'timeout' or 'no-record' (after the fixed fallback wait). Injectable for tests; never throws. */
export async function waitForDeploy({ repo, sha, getJson, env = '', sleepFn = sleep, now = Date.now, maxMs = 15 * 60e3, noRecordMs = 2 * 60e3, fallbackMs = 8 * 60e3, pollMs = 20e3 }) {
  const want = String(env).toLowerCase();
  const t0 = now();
  for (;;) {
    let prod = [];
    try {
      const list = await getJson(`/repos/${repo}/deployments?sha=${sha}&per_page=20`);
      prod = Array.isArray(list) ? list.filter((d) => { const e = String(d?.environment ?? ''); return /production/i.test(e) && (!want || e.toLowerCase().includes(want)); }) : [];
    } catch { prod = []; }
    const states = [];
    for (const d of prod) {
      let st = [];
      try { st = await getJson(`/repos/${repo}/deployments/${d.id}/statuses?per_page=5`); } catch { st = []; }
      states.push(deployState(st));
    }
    if (states.includes('live')) return 'live';
    if (states.length && states.every((x) => x === 'failed')) return 'failed';
    const elapsed = now() - t0;
    if (!prod.length && elapsed >= noRecordMs) {
      if (elapsed < fallbackMs) await sleepFn(fallbackMs - elapsed);
      return 'no-record';
    }
    if (elapsed >= maxMs) return 'timeout';
    await sleepFn(pollMs);
  }
}

/** A link: HEAD first; a 404, a 410, or a HEAD the server does not do (405, 501, error) is confirmed with a GET before it counts. */
export async function probeLink(url, getFn) {
  let r = await getFn(url, 'HEAD');
  if (isBroken(r.status) || r.status === 405 || r.status === 501 || r.status === 0) r = await getFn(url, 'GET');
  return r;
}

/** Asks each address once, at most `rate` a second, and stops at `deadline` (ms since epoch): the rest is returned as skipped. */
export async function checkAll(todo, getFn, { rate = RATE_PER_SECOND, deadline = Infinity, now = Date.now } = {}) {
  const broken = []; const soft = []; const skipped = [];
  await throttled(todo, async (l) => {
    if (now() > deadline) { skipped.push(l); return; }
    const r = await probeLink(l, getFn);
    if (isBroken(r.status)) broken.push({ url: l, status: r.status });
    else if (r.status === 0 || r.status >= 400) soft.push({ url: l, status: r.status || r.error });
  }, rate);
  return { broken, soft, skipped };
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

async function waitCmd(args) {
  const repo = args.repo ?? process.env.GH_REPO;
  const sha = args.sha ?? process.env.GITHUB_SHA;
  const token = process.env.GH_TOKEN ?? '';
  if (!repo || !sha) { console.log('wait: no repo or sha, nothing to wait for'); return 0; }
  const getJson = async (p) => {
    const res = await fetch(`https://api.github.com${p}`, { headers: { accept: 'application/vnd.github+json', 'user-agent': UA, ...(token ? { authorization: `Bearer ${token}` } : {}) } });
    if (!res.ok) throw new Error(`status ${res.status}`);
    return res.json();
  };
  const state = await waitForDeploy({ repo, sha, getJson, env: typeof args.env === 'string' ? args.env : '' });
  console.log(`wait: ${state}`);
  return 0;
}

async function warm(args) {
  const base = args.base ?? 'https://kpopquiz.org';
  const origin = new URL(base).origin;
  const maxHubs = Number(args['max-hubs'] ?? 0);
  const maxQ = Number(args['max-q'] ?? 60);
  let frozen = [];
  if (typeof args.frozen === 'string') { try { frozen = frozenPaths(fs.readFileSync(args.frozen, 'utf8')); } catch { console.log('warm: top-clicks-freeze.ts not readable, the frozen pages are skipped'); } }
  let xml;
  if (args['dry-run']) xml = fs.readFileSync(args['dry-run'], 'utf8');
  else xml = (await get(`${origin}/sitemap.xml`)).text;
  const urls = warmPlan(xml, base, { frozen, maxHubs });
  console.log(`warm: ${urls.length} addresses (home, frozen pages, hubs), then up to ${maxQ} quiz pages`);
  if (args['dry-run']) { for (const u of urls) console.log(`  would request ${u}`); return 0; }
  let slow = 0;
  const pages = new Map();
  const ask = async (u) => {
    const t0 = Date.now();
    const r = await get(u);
    const ms = Date.now() - t0;
    if (r.status === 200) pages.set(u, r.text);
    if (r.status !== 200 || ms > 5000) { slow++; console.log(`  ${r.status || r.error} ${ms}ms ${u}`); }
  };
  await throttled(urls, ask);
  const popular = `${origin}/quizzes/popular-this-month`;
  if (!pages.has(popular)) await ask(popular);
  const hubPages = urls.filter((u) => /-quiz$/.test(new URL(u).pathname)).map((u) => [u, pages.get(u) ?? '']);
  const qs = quizPlan([[popular, pages.get(popular) ?? ''], ...hubPages], base, { asked: urls, maxQ });
  console.log(`warm: ${qs.length} quiz pages`);
  await throttled(qs, ask);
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
  const budgetMs = Number(args['budget-ms'] ?? 12 * 60e3);
  const deadline = Date.now() + budgetMs;
  const seen = new Map();
  const pages = [];
  await throttled(starts, async (u) => {
    const r = await get(u);
    pages.push([u, r.status]);
    if (r.status === 200) for (const l of extractLinks(r.text, u)) if (!seen.has(l)) seen.set(l, u);
  });
  const broken = pages.filter(([, s]) => isBroken(s)).map(([u, s]) => `${s} ${u} (start page)`);
  const todo = [...seen.keys()].filter((l) => !starts.includes(l));
  console.log(`links: ${starts.length} start pages, ${todo.length} addresses to ask`);
  const res = await checkAll(todo, get, { deadline });
  for (const b of res.broken) broken.push(`${b.status} ${b.url} (linked from ${seen.get(b.url)})`);
  for (const x of res.soft) console.log(`  not a failure: ${x.status} ${x.url}`);
  if (res.skipped.length) { console.log(`links: time budget reached, ${res.skipped.length} addresses left unchecked`); for (const u of res.skipped) console.log(`  unchecked ${u}`); }
  const summary = process.env.GITHUB_STEP_SUMMARY;
  if (broken.length) {
    console.log(`links: ${broken.length} broken`);
    for (const b of broken) { console.log(`  ${b}`); console.log(`::error title=Broken link::${b}`); }
  } else console.log('links: none broken');
  if (summary) {
    try {
      fs.appendFileSync(summary, `### Link check of ${origin}\n\n${broken.length ? broken.map((b) => `- ${b}`).join('\n') : 'No broken link.'}\n${res.skipped.length ? `\n${res.skipped.length} addresses left unchecked (time budget).\n` : ''}`);
    } catch { /* the summary is a convenience */ }
  }
  return broken.length ? 1 : 0;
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
  const run = cmd === 'warm' ? warm : cmd === 'links' ? links : cmd === 'wait' ? waitCmd : null;
  if (!run) { console.error('usage: site-probe.mjs wait|warm|links [options]'); process.exit(2); }
  run(args).then((code) => process.exit(code), (err) => { console.error(err instanceof Error ? err.message : 'failed'); process.exit(cmd === 'links' ? 1 : 0); });
}
