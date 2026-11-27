// SEO-2 T-04 part 2 and A3-03: unit tests of the post-deploy probes (node --test scripts/o1/site-probe.test.mjs). Fixtures only, no request.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { extractLinks, isBroken, sitemapLocs, throttled, warmPlan } from './site-probe.mjs';

const SITEMAP = `<urlset><url><loc>https://kpopquiz.org/</loc></url><url><loc>https://kpopquiz.org/bts-quiz</loc></url><url><loc>https://kpopquiz.org/about</loc></url>
<url><loc>https://kpopquiz.org/q/a-quiz</loc></url><url><loc>https://kpopquiz.org/q/b-quiz</loc></url><url><loc>https://kpopquiz.org/q/c-quiz</loc></url><url><loc>https://kpopquiz.org/illit-quiz</loc></url><url><loc>https://other.example/q/x</loc></url></urlset>`;
const HTML = `<a href="/daily">d</a> <a class="x" href='/kpopdle?x=1&amp;y=2#top'>k</a> <a href="https://example.com/out">o</a> <a href="#skip">s</a> <a href="mailto:a@b.c">m</a>
<a href="javascript:void(0)">j</a> <a href="/daily">dup</a> <link href="/not-an-anchor.css"/>`;

test('sitemapLocs reads every loc in order', () => {
  assert.equal(sitemapLocs(SITEMAP).length, 8);
  assert.equal(sitemapLocs(SITEMAP)[1], 'https://kpopquiz.org/bts-quiz');
});

test('warmPlan: home, then hubs, then the first /q/ pages, capped, same origin only, no duplicates', () => {
  assert.deepEqual(warmPlan(SITEMAP, 'https://kpopquiz.org', { maxHubs: 1, maxQ: 2 }), ['https://kpopquiz.org/', 'https://kpopquiz.org/bts-quiz', 'https://kpopquiz.org/q/a-quiz', 'https://kpopquiz.org/q/b-quiz']);
  const all = warmPlan(SITEMAP, 'https://kpopquiz.org');
  assert.equal(all.length, new Set(all).size);
  assert.ok(!all.some((u) => u.includes('other.example') || u.endsWith('/about')));
});

test('extractLinks: absolute, same site and outbound, no fragment, no mailto, javascript or anchors-only, no duplicate, anchors only', () => {
  assert.deepEqual(extractLinks(HTML, 'https://bunnyverse.org/'), ['https://bunnyverse.org/daily', 'https://bunnyverse.org/kpopdle?x=1&y=2', 'https://example.com/out']);
});

test('isBroken: only 404 and 410 fail the check', () => {
  assert.equal(isBroken(404), true); assert.equal(isBroken(410), true);
  for (const s of [0, 200, 301, 403, 429, 500, 503]) assert.equal(isBroken(s), false, String(s));
});

test('throttled never goes faster than the rate', async () => {
  const t0 = Date.now();
  await throttled([1, 2, 3], async (x) => x, 10);
  assert.ok(Date.now() - t0 >= 180, 'three items at 10 a second take at least 2 gaps of 100 ms');
});

test('dry-run modes read a local file and request nothing', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'probe-'));
  const sm = path.join(dir, 's.xml'); const pg = path.join(dir, 'p.html');
  fs.writeFileSync(sm, SITEMAP); fs.writeFileSync(pg, HTML);
  const script = new URL('./site-probe.mjs', import.meta.url).pathname;
  const w = spawnSync(process.execPath, [script, 'warm', '--dry-run', sm], { encoding: 'utf8' });
  assert.equal(w.status, 0); assert.match(w.stdout, /would request https:\/\/kpopquiz\.org\/bts-quiz/);
  const l = spawnSync(process.execPath, [script, 'links', '--dry-run', pg], { encoding: 'utf8' });
  assert.equal(l.status, 0); assert.match(l.stdout, /3 addresses/);
  fs.rmSync(dir, { recursive: true });
});
