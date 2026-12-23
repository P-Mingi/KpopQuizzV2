// Merge commits of main carry no PR title, so no [deploy: kpop|anime|hub|none] tag (#280 and #281, 2026-12-22: three simultaneous builds).
// The script keeps the file rules for them and says so in the log. Same throwaway repository setup as vercel-ignore-build.test.ts.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterAll, describe, expect, it } from 'vitest';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const SCRIPT = path.join(APP, 'scripts/vercel-ignore-build.sh');
const repo = mkdtempSync(path.join(tmpdir(), 'ignore-build-merge-'));
afterAll(() => rmSync(repo, { recursive: true, force: true }));
const git = (...args: string[]): string =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd: repo, encoding: 'utf8' }).trim();
const commit = (files: Record<string, string>): string => {
  for (const [f, t] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(repo, f)), { recursive: true });
    writeFileSync(path.join(repo, f), t);
  }
  git('add', '-A');
  git('commit', '-q', '--allow-empty', '-m', 'c');
  return git('rev-parse', 'HEAD');
};
git('init', '-q');
commit({ 'apps/quiz/package.json': '{}' });
const at = (project: string, message: string, prev: string, head: string): { code: number; out: string } => {
  const r = spawnSync('bash', [SCRIPT], {
    cwd: path.join(repo, 'apps/quiz'), encoding: 'utf8',
    env: { NODE_ENV: 'test', PATH: process.env.PATH ?? '', VERCEL_ENV: 'production', VERCEL_PROJECT_NAME: project, VERCEL_GIT_COMMIT_REF: 'main', VERCEL_GIT_PREVIOUS_SHA: prev, VERCEL_GIT_COMMIT_SHA: head, VERCEL_GIT_COMMIT_MESSAGE: message },
  });
  return { code: r.status ?? -1, out: r.stdout };
};
const PROJECTS = ['kpopquiz', 'otakuquiz', 'fandomverse'];
const NOTE = /merge commit without a usable \[deploy: kpop\|anime\|hub\|none\] tag/;

describe('merge commit of main without a tag', () => {
  it('keeps the file rules (code changed: all three build) and says why in the log', () => {
    const prev = git('rev-parse', 'HEAD');
    const head = commit({ 'apps/quiz/src/m1.ts': 'x' });
    for (const p of PROJECTS) {
      const r = at(p, 'Merge pull request #280 from P-Mingi/social-1', prev, head);
      expect(r.code).toBe(1);
      expect(r.out).toMatch(NOTE);
    }
  });
  it('still skips when only docs changed, and the log says why', () => {
    const prev = git('rev-parse', 'HEAD');
    const head = commit({ 'docs/m2.md': 'x' });
    const r = at('kpopquiz', 'Merge pull request #281 from P-Mingi/ads-hub', prev, head);
    expect(r.code).toBe(0);
    expect(r.out).toMatch(NOTE);
  });
  it('a merge commit with an unknown tag counts as no tag and gets the same note', () => {
    const prev = git('rev-parse', 'HEAD');
    const head = commit({ 'apps/quiz/src/m3.ts': 'x' });
    const r = at('kpopquiz', 'Merge pull request #282 from P-Mingi/x\n\nT [deploy: nope]', prev, head);
    expect(r.code).toBe(1);
    expect(r.out).toMatch(NOTE);
  });
});

describe('commits that carry a tag', () => {
  it('squash commit with the tag in its title: no merge note, only the named project builds', () => {
    const prev = git('rev-parse', 'HEAD');
    const head = commit({ 'apps/quiz/src/s1.ts': 'x' });
    const msg = 'Social cards [deploy: kpop] (#283)';
    const k = at('kpopquiz', msg, prev, head);
    expect(k.code).toBe(1);
    expect(k.out).not.toMatch(NOTE);
    expect(at('otakuquiz', msg, prev, head).code).toBe(0);
    expect(at('fandomverse', msg, prev, head).code).toBe(0);
  });
  it('multiline message with the tag in the body: the tag counts, no merge note', () => {
    const prev = git('rev-parse', 'HEAD');
    const head = commit({ 'apps/quiz/src/s2.ts': 'x' });
    const msg = 'Ads hub (#284)\n\n* change one\n* change two\n\nVERCEL-BUDGET [deploy: hub]';
    expect(at('fandomverse', msg, prev, head).code).toBe(1);
    const o = at('kpopquiz', msg, prev, head);
    expect(o.code).toBe(0);
    expect(o.out).not.toMatch(NOTE);
  });
  it('a merge commit whose body carries the tag follows the tag and prints no merge note', () => {
    const prev = git('rev-parse', 'HEAD');
    const head = commit({ 'apps/quiz/src/s3.ts': 'x' });
    const msg = 'Merge pull request #285 from P-Mingi/y\n\nTitle [deploy: anime]';
    expect(at('otakuquiz', msg, prev, head).code).toBe(1);
    const k = at('kpopquiz', msg, prev, head);
    expect(k.code).toBe(0);
    expect(k.out).not.toMatch(NOTE);
  });
  it('[deploy: none] builds no project', () => {
    const prev = git('rev-parse', 'HEAD');
    const head = commit({ 'apps/quiz/src/s4.ts': 'x' });
    for (const p of PROJECTS) expect(at(p, 'Refactor [deploy: none] (#286)', prev, head).code).toBe(0);
  });
  it('an unknown tag on a squash commit counts as no tag: the file rules decide', () => {
    const prev = git('rev-parse', 'HEAD');
    const head = commit({ 'apps/quiz/src/s5.ts': 'x' });
    for (const p of PROJECTS) expect(at(p, 'Thing [deploy: nope] (#287)', prev, head).code).toBe(1);
  });
});
