// SEO-2 T-04 part 2 and A3-03: unit tests of the post-deploy probes (node --test scripts/o1/site-probe.test.mjs). Fixtures only, no request.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { checkAll, deployState, extractLinks, frozenPaths, isBroken, probeLink, quizPlan, sitemapLocs, throttled, waitForDeploy, warmPlan } from './site-probe.mjs';

const SITEMAP = `<urlset><url><loc>https://kpopquiz.org/</loc></url><url><loc>https://kpopquiz.org/bts-quiz</loc></url><url><loc>https://kpopquiz.org/about</loc></url>
<url><loc>https://kpopquiz.org/q/a-quiz</loc></url><url><loc>https://kpopquiz.org/q/b-quiz</loc></url><url><loc>https://kpopquiz.org/q/c-quiz</loc></url><url><loc>https://kpopquiz.org/illit-quiz</loc></url><url><loc>https://other.example/q/x</loc></url></urlset>`;
const HTML = `<a href="/daily">d</a> <a class="x" href='/kpopdle?x=1&amp;y=2#top'>k</a> <a href="https://example.com/out">o</a> <a href="#skip">s</a> <a href="mailto:a@b.c">m</a>
<a href="javascript:void(0)">j</a> <a href="/daily">dup</a> <link href="/not-an-anchor.css"/>`;

test('sitemapLocs reads every loc in order', () => {
  assert.equal(sitemapLocs(SITEMAP).length, 8);
  assert.equal(sitemapLocs(SITEMAP)[1], 'https://kpopquiz.org/bts-quiz');
});

const FROZEN_TS = `export const TOP_CLICKS_FROZEN: readonly string[] = [
  '/', // 1
  '/illit-quiz', // 2
  '/q/babymonster-quiz', // 9
  '/articles/guess-the-kpop-idol-guide', // 7
];
// '/not-in-the-list'`;

test('frozenPaths: the quoted paths of the list, in file order', () => {
  assert.deepEqual(frozenPaths(FROZEN_TS), ['/', '/illit-quiz', '/q/babymonster-quiz', '/articles/guess-the-kpop-idol-guide']);
});

test('warmPlan: home and the frozen top pages first, then every hub (no cap by default), same origin only, no duplicates', () => {
  const plan = warmPlan(SITEMAP, 'https://kpopquiz.org', { frozen: frozenPaths(FROZEN_TS) });
  assert.deepEqual(plan, ['https://kpopquiz.org/', 'https://kpopquiz.org/illit-quiz', 'https://kpopquiz.org/q/babymonster-quiz', 'https://kpopquiz.org/articles/guess-the-kpop-idol-guide', 'https://kpopquiz.org/bts-quiz']);
  assert.equal(plan.length, new Set(plan).size);
  assert.ok(!plan.some((u) => u.includes('other.example') || u.endsWith('/about') || u.includes('/q/a-quiz')), 'quizzes come from the pages, not the sitemap order');
  assert.deepEqual(warmPlan(SITEMAP, 'https://kpopquiz.org', { maxHubs: 1 }), ['https://kpopquiz.org/', 'https://kpopquiz.org/bts-quiz']);
});

test('quizPlan: /q/ links in page order, the popular page first, not already asked, capped', () => {
  const pages = [
    ['https://kpopquiz.org/quizzes/popular-this-month', '<a href="/q/old-hit">x</a><a href="/q/b-quiz">y</a><a href="/about">z</a>'],
    ['https://kpopquiz.org/bts-quiz', '<a href="/q/bts-one">a</a><a href="/q/old-hit">dup</a><a href="/q/a-quiz">asked</a><a href="https://other.example/q/x">out</a>'],
  ];
  assert.deepEqual(quizPlan(pages, 'https://kpopquiz.org', { asked: ['https://kpopquiz.org/q/a-quiz'] }), ['https://kpopquiz.org/q/old-hit', 'https://kpopquiz.org/q/b-quiz', 'https://kpopquiz.org/q/bts-one']);
  assert.deepEqual(quizPlan(pages, 'https://kpopquiz.org', { maxQ: 1 }), ['https://kpopquiz.org/q/old-hit']);
});

test('deployState: success is live, failure and error are failed, the rest pending', () => {
  assert.equal(deployState([{ state: 'success' }]), 'live');
  assert.equal(deployState([{ state: 'failure' }]), 'failed');
  assert.equal(deployState([{ state: 'error' }, { state: 'success' }]), 'failed');
  assert.equal(deployState([{ state: 'in_progress' }]), 'pending');
  assert.equal(deployState([]), 'pending');
});

function fakeClock() { let t = 0; return { now: () => t, sleepFn: async (ms) => { t += ms; } }; }

test('waitForDeploy: waits until the Production status of the sha is success (a Preview one does not count)', async () => {
  const clock = fakeClock();
  let polls = 0;
  const getJson = async (p) => {
    if (p.startsWith('/repos/o/r/deployments?sha=abc')) { polls++; return [{ id: 1, environment: 'Preview' }, { id: 2, environment: 'Production' }]; }
    if (p.includes('/deployments/1/')) return [{ state: 'success' }];
    if (p.includes('/deployments/2/')) return [{ state: polls < 3 ? 'in_progress' : 'success' }];
    throw new Error('unexpected ' + p);
  };
  assert.equal(await waitForDeploy({ repo: 'o/r', sha: 'abc', getJson, ...clock }), 'live');
  assert.equal(polls, 3);
});

test('waitForDeploy --env: waits for the named Vercel project only, not the first project of the commit to go live (SEO-2 R2-07)', async () => {
  const clock = fakeClock();
  let polls = 0;
  const getJson = async (p) => {
    if (p.startsWith('/repos/o/r/deployments?sha=abc')) { polls++; return [{ id: 1, environment: 'Production \u2013 kpopquiz' }, { id: 2, environment: 'Production \u2013 fandomverse' }]; }
    if (p.includes('/deployments/1/')) return [{ state: 'success' }];
    if (p.includes('/deployments/2/')) return [{ state: polls < 4 ? 'in_progress' : 'success' }];
    throw new Error('unexpected ' + p);
  };
  assert.equal(await waitForDeploy({ repo: 'o/r', sha: 'abc', getJson, env: 'fandomverse', ...clock }), 'live');
  assert.equal(polls, 4, 'the kpopquiz.org deployment being live does not end the wait of the bunnyverse.org job');
  const c2 = fakeClock();
  assert.equal(await waitForDeploy({ repo: 'o/r', sha: 'abc', getJson: async (p) => (p.includes('statuses') ? [{ state: 'success' }] : [{ id: 1, environment: 'Production \u2013 kpopquiz' }]), env: 'gamersquiz', ...c2 }), 'no-record');
  assert.ok(c2.now() >= 8 * 60e3, 'no deployment of the named project falls back to the fixed wait');
});

test('waitForDeploy: a failed deployment ends the wait, no record falls back to the fixed wait, a stuck one times out', async () => {
  let c = fakeClock();
  assert.equal(await waitForDeploy({ repo: 'o/r', sha: 'abc', ...c, getJson: async (p) => (p.includes('statuses') ? [{ state: 'failure' }] : [{ id: 2, environment: 'Production' }]) }), 'failed');
  c = fakeClock();
  assert.equal(await waitForDeploy({ repo: 'o/r', sha: 'abc', ...c, getJson: async () => { throw new Error('status 401'); } }), 'no-record');
  assert.ok(c.now() >= 8 * 60e3, 'the fallback waits at least the measured deploy time');
  c = fakeClock();
  assert.equal(await waitForDeploy({ repo: 'o/r', sha: 'abc', ...c, getJson: async (p) => (p.includes('statuses') ? [{ state: 'in_progress' }] : [{ id: 2, environment: 'Production' }]) }), 'timeout');
  assert.ok(c.now() >= 15 * 60e3);
});

test('probeLink: a HEAD 404 is confirmed with a GET before it counts', async () => {
  const calls = [];
  const get = (answers) => async (u, m) => { calls.push(m); return { status: answers[m] }; };
  assert.equal((await probeLink('https://x/y', get({ HEAD: 404, GET: 200 }))).status, 200);
  assert.deepEqual(calls, ['HEAD', 'GET']);
  assert.equal((await probeLink('https://x/y', get({ HEAD: 404, GET: 404 }))).status, 404);
  calls.length = 0;
  assert.equal((await probeLink('https://x/y', get({ HEAD: 200 }))).status, 200);
  assert.deepEqual(calls, ['HEAD']);
});

test('checkAll: broken (confirmed 404 and 410), soft statuses and the time budget (the rest is listed as skipped)', async () => {
  const get = async (u, m) => ({ status: u.endsWith('/gone') ? 404 : u.endsWith('/blocked') ? 403 : u.endsWith('/moved') ? (m === 'HEAD' ? 404 : 200) : 200 });
  const todo = ['https://x/ok', 'https://x/gone', 'https://x/blocked', 'https://x/moved'];
  const r = await checkAll(todo, get, { rate: 1000 });
  assert.deepEqual(r.broken, [{ url: 'https://x/gone', status: 404 }]);
  assert.deepEqual(r.soft, [{ url: 'https://x/blocked', status: 403 }]);
  assert.deepEqual(r.skipped, []);
  const late = await checkAll(todo, get, { rate: 1000, deadline: Date.now() - 1 });
  assert.deepEqual(late.skipped, todo);
  assert.deepEqual(late.broken, []);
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
