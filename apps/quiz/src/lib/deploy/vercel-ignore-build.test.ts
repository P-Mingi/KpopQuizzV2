// The Ignored Build Step of apps/quiz/vercel.json (scripts/vercel-ignore-build.sh), run on a throwaway git repository
// the way Vercel runs it: in apps/quiz, with the VERCEL_* variables of the deployment. Exit 0 skips, exit 1 builds.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterAll, describe, expect, it } from 'vitest';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const SCRIPT = path.join(APP, 'scripts/vercel-ignore-build.sh');
const config = JSON.parse(readFileSync(path.join(APP, 'vercel.json'), 'utf8')) as { ignoreCommand: string };

const repo = mkdtempSync(path.join(tmpdir(), 'ignore-build-'));
afterAll(() => rmSync(repo, { recursive: true, force: true }));
const git = (...args: string[]): string =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd: repo, encoding: 'utf8' }).trim();
const put = (file: string, text: string): void => {
  mkdirSync(path.dirname(path.join(repo, file)), { recursive: true });
  writeFileSync(path.join(repo, file), text);
};
/** Commits the files and returns the new SHA. */
const commit = (files: Record<string, string>, remove: string[] = []): string => {
  for (const [f, t] of Object.entries(files)) put(f, t);
  for (const f of remove) git('rm', '-q', f);
  git('add', '-A');
  git('commit', '-q', '--allow-empty', '-m', 'c');
  return git('rev-parse', 'HEAD');
};
/** Runs the script from apps/quiz of the repository and returns its exit code. */
const run = (env: Record<string, string>): number =>
  spawnSync('bash', [SCRIPT], { cwd: path.join(repo, 'apps/quiz'), env: { NODE_ENV: 'test', PATH: process.env.PATH ?? '', ...env } }).status ?? -1;

git('init', '-q');
const base = commit({ 'apps/quiz/package.json': '{}', 'docs/a.md': 'a', 'docs/data/w5-dataset.md': 'd', 'apps/quiz/src/x.ts': 'x' });
const deploy = (prev: string, head: string, extra: Record<string, string> = {}): number =>
  run({ VERCEL_ENV: 'preview', VERCEL_PROJECT_NAME: 'kpopquiz', VERCEL_GIT_PREVIOUS_SHA: prev, VERCEL_GIT_COMMIT_SHA: head, ...extra });

describe('vercel.json', () => {
  it('runs the script from apps/quiz', () => {
    expect(config.ignoreCommand).toBe('bash scripts/vercel-ignore-build.sh');
  });
});

describe('the Ignored Build Step', () => {
  it('skips a push of docs/, .md and .sql files only', () => {
    const head = commit({ 'docs/a.md': 'b', 'docs/o1/x.json': '{}', 'README.md': 'r', 'supabase/migrations/1.sql': 's' });
    expect(deploy(base, head)).toBe(0);
  });
  it('builds as soon as one other file changed', () => {
    const prev = git('rev-parse', 'HEAD');
    expect(deploy(prev, commit({ 'docs/b.md': 'b', 'apps/quiz/src/x.ts': 'y' }))).toBe(1);
  });
  it('builds a change of docs/data/, served at runtime', () => {
    const prev = git('rev-parse', 'HEAD');
    expect(deploy(prev, commit({ 'docs/data/w5-dataset.md': 'e' }))).toBe(1);
  });
  it('builds a file moved from the code into docs/', () => {
    const prev = git('rev-parse', 'HEAD');
    git('mv', 'apps/quiz/src/x.ts', 'docs/x.ts');
    expect(deploy(prev, commit({}))).toBe(1);
  });
  it('builds a deletion of code', () => {
    const prev = commit({ 'apps/quiz/src/z.ts': 'z' });
    expect(deploy(prev, commit({}, ['apps/quiz/src/z.ts']))).toBe(1);
  });
  it('builds the first deployment of a branch, a redeploy, an empty diff and an unknown previous commit', () => {
    const head = git('rev-parse', 'HEAD');
    expect(deploy('', head)).toBe(1);
    expect(deploy(head, head)).toBe(1);
    const prev = head;
    expect(deploy(prev, commit({}))).toBe(1);
    expect(deploy('0123456789abcdef0123456789abcdef01234567', head)).toBe(1);
  });
  it('since launch day (K5b) builds the production of all three projects, and their previews', () => {
    const prev = git('rev-parse', 'HEAD');
    const head = commit({ 'apps/quiz/src/w.ts': 'w' });
    expect(readFileSync(SCRIPT, 'utf8')).toMatch(/^NET_PRODUCTION_HOLD=0$/m);
    expect(deploy(prev, head, { VERCEL_ENV: 'production', VERCEL_PROJECT_NAME: 'otakuquiz' })).toBe(1);
    expect(deploy(prev, head, { VERCEL_ENV: 'production', VERCEL_PROJECT_NAME: 'fandomverse' })).toBe(1);
    expect(deploy(prev, head, { VERCEL_ENV: 'preview', VERCEL_PROJECT_NAME: 'otakuquiz' })).toBe(1);
    expect(deploy(prev, head, { VERCEL_ENV: 'production', VERCEL_PROJECT_NAME: 'kpopquiz' })).toBe(1);
  });
});

describe('the Preview of main that the Microfrontends group creates', () => {
  const on = (project: string, env: string, ref: string, prev: string, head: string): Record<string, string> => ({
    VERCEL_ENV: env, VERCEL_PROJECT_NAME: project, VERCEL_GIT_COMMIT_REF: ref, VERCEL_GIT_PREVIOUS_SHA: prev, VERCEL_GIT_COMMIT_SHA: head,
  });
  /** The script with the hold set back on (before launch day, or to hold the two projects again). */
  const held = (env: Record<string, string>): number => {
    const copy = path.join(repo, 'held.sh');
    const text = readFileSync(SCRIPT, 'utf8');
    expect(text).toMatch(/^NET_PRODUCTION_HOLD=0$/m);
    writeFileSync(copy, text.replace(/^NET_PRODUCTION_HOLD=0$/m, 'NET_PRODUCTION_HOLD=1'));
    return spawnSync('bash', [copy], { cwd: path.join(repo, 'apps/quiz'), env: { NODE_ENV: 'test', PATH: process.env.PATH ?? '', ...env } }).status ?? -1;
  };
  it('is skipped on otakuquiz and fandomverse, code change or not, first deployment or not', () => {
    const prev = git('rev-parse', 'HEAD');
    const head = commit({ 'apps/quiz/src/v.ts': 'v' });
    for (const project of ['otakuquiz', 'fandomverse']) {
      expect(run(on(project, 'preview', 'main', prev, head))).toBe(0);
      expect(run(on(project, 'preview', 'main', '', head))).toBe(0);
    }
  });
  it('leaves the test environment and the other preview branches building', () => {
    const prev = git('rev-parse', 'HEAD');
    const head = commit({ 'apps/quiz/src/u.ts': 'u' });
    for (const project of ['otakuquiz', 'fandomverse']) {
      expect(run(on(project, 'preview', 'o1/integration', prev, head))).toBe(1);
      expect(run(on(project, 'preview', 'preview/x', prev, head))).toBe(1);
    }
  });
  it('builds in doubt: another project, or no project name', () => {
    const prev = git('rev-parse', 'HEAD');
    const head = commit({ 'apps/quiz/src/s.ts': 's' });
    expect(run(on('kpopquiz', 'preview', 'main', prev, head))).toBe(1);
    expect(run({ VERCEL_ENV: 'preview', VERCEL_GIT_COMMIT_REF: 'main', VERCEL_GIT_PREVIOUS_SHA: prev, VERCEL_GIT_COMMIT_SHA: head })).toBe(1);
  });
  it('changes no production build: all three build with the hold off, and only kpopquiz with it back on', () => {
    const prev = git('rev-parse', 'HEAD');
    const head = commit({ 'apps/quiz/src/r.ts': 'r' });
    for (const project of ['kpopquiz', 'otakuquiz', 'fandomverse']) {
      expect(run(on(project, 'production', 'main', prev, head))).toBe(1);
    }
    expect(held(on('kpopquiz', 'production', 'main', prev, head))).toBe(1);
    for (const project of ['otakuquiz', 'fandomverse']) {
      expect(held(on(project, 'production', 'main', prev, head))).toBe(0);
    }
  });
});

// Owner, 2026-12-07 (VERCEL-BUDGET, the deployment credit): tests, tooling and notes never build, and a tag in the PR title,
// carried by the commit of main in VERCEL_GIT_COMMIT_MESSAGE, names the projects that build.
describe('VERCEL-BUDGET: the files that never build', () => {
  it('skips a push of tests, e2e specs, baselines, .github/, .claude/ and "Claude outputs/" only', () => {
    // The held() copy of the script the block above writes at the repository root is committed first, so it is not part of the push.
    const prev = commit({});
    const head = commit({
      'apps/quiz/src/lib/a.test.ts': 't', 'apps/quiz/src/c/b.test.tsx': 't', 'apps/quiz/scripts/o1/c.test.mjs': 't',
      'apps/quiz/src/lib/__tests__/d.ts': 't', 'apps/quiz/src/app/__snapshots__/e.snap': 's', 'apps/quiz/src/components/__o1_kpop_tree__/f.json': '{}',
      'apps/quiz/e2e/o1/g.o1.ts': 'e', 'apps/quiz/e2e/h.spec.ts': 'e', '.github/workflows/i.yml': 'w', '.claude/skills/j/SKILL.md': 'k',
      'Claude outputs/k.txt': 'o',
    });
    expect(deploy(prev, head)).toBe(0);
  });
  it('still builds when a test changes with app code, or when the build scripts change', () => {
    let prev = git('rev-parse', 'HEAD');
    expect(deploy(prev, commit({ 'apps/quiz/src/lib/a.test.ts': 'u', 'apps/quiz/src/lib/a.ts': 'a' }))).toBe(1);
    prev = git('rev-parse', 'HEAD');
    expect(deploy(prev, commit({ 'apps/quiz/scripts/check-routes.mts': 'c' }))).toBe(1);
  });
});

describe('VERCEL-BUDGET: the [deploy: ...] tag of the PR title', () => {
  const at = (project: string, message: string, prev: string, head: string, env = 'production'): number =>
    run({ VERCEL_ENV: env, VERCEL_PROJECT_NAME: project, VERCEL_GIT_COMMIT_REF: 'main', VERCEL_GIT_PREVIOUS_SHA: prev, VERCEL_GIT_COMMIT_SHA: head, VERCEL_GIT_COMMIT_MESSAGE: message });
  it('[deploy: kpop] builds kpopquiz only, code change or not', () => {
    const prev = git('rev-parse', 'HEAD');
    const head = commit({ 'apps/quiz/src/t1.ts': 't' });
    const msg = 'SEO-2A: one URL per cluster [deploy: kpop] (#300)';
    expect(at('kpopquiz', msg, prev, head)).toBe(1);
    expect(at('otakuquiz', msg, prev, head)).toBe(0);
    expect(at('fandomverse', msg, prev, head)).toBe(0);
    const docs = commit({ 'docs/t1.md': 'd' });
    expect(at('kpopquiz', msg, head, docs)).toBe(1);
  });
  it('several projects separated by commas, in any case and spacing, inside a merge commit message too', () => {
    const prev = git('rev-parse', 'HEAD');
    const head = commit({ 'apps/quiz/src/t2.ts': 't' });
    const msg = 'Merge pull request #301 from P-Mingi/o1/x\n\nBrand share images [Deploy: Anime ,HUB]';
    expect(at('kpopquiz', msg, prev, head)).toBe(0);
    expect(at('otakuquiz', msg, prev, head)).toBe(1);
    expect(at('fandomverse', msg, prev, head)).toBe(1);
    expect(at('gamersquiz', '[deploy: games]', prev, head)).toBe(1);
    expect(at('kpopquiz', '[deploy: games]', prev, head)).toBe(0);
  });
  it('a tag that names no known project counts as no tag: the file rules decide', () => {
    const prev = git('rev-parse', 'HEAD');
    const code = commit({ 'apps/quiz/src/t3.ts': 't' });
    expect(at('kpopquiz', 'x [deploy: nope]', prev, code)).toBe(1);
    const docs = commit({ 'docs/t3.md': 'd' });
    expect(at('otakuquiz', 'x [deploy: nope]', code, docs)).toBe(0);
  });
  it('with no tag the file rules decide, and a tag with no project name builds in doubt', () => {
    const prev = git('rev-parse', 'HEAD');
    const head = commit({ 'apps/quiz/src/t4.ts': 't' });
    for (const project of ['kpopquiz', 'otakuquiz', 'fandomverse']) expect(at(project, 'no tag here', prev, head)).toBe(1);
    expect(run({ VERCEL_ENV: 'production', VERCEL_GIT_PREVIOUS_SHA: prev, VERCEL_GIT_COMMIT_SHA: head, VERCEL_GIT_COMMIT_MESSAGE: '[deploy: kpop]' })).toBe(1);
  });
  // Owner, 2026-12-08 (ADS-READY-1 decision 6): [deploy: none] for a change with no effect on the sites.
  it('[deploy: none] builds no project, code change or not, production or preview', () => {
    const prev = git('rev-parse', 'HEAD');
    const head = commit({ 'apps/quiz/src/t6.ts': 't', 'apps/quiz/vercel.json': '{}' });
    const msg = 'Merge pull request #302 from P-Mingi/o1/vbudget\n\nVERCEL-BUDGET [deploy: none]';
    for (const project of ['kpopquiz', 'otakuquiz', 'fandomverse', 'gamersquiz']) {
      expect(at(project, msg, prev, head)).toBe(0);
      expect(at(project, 'x [Deploy: NONE]', prev, head, 'preview')).toBe(0);
    }
    expect(run({ VERCEL_ENV: 'production', VERCEL_GIT_PREVIOUS_SHA: prev, VERCEL_GIT_COMMIT_SHA: head, VERCEL_GIT_COMMIT_MESSAGE: '[deploy: none]' })).toBe(0);
  });
  it('next to a project name, none is ignored: the named projects build, the others skip', () => {
    const prev = git('rev-parse', 'HEAD');
    const head = commit({ 'apps/quiz/src/t7.ts': 't' });
    expect(at('kpopquiz', '[deploy: none, kpop]', prev, head)).toBe(1);
    expect(at('otakuquiz', '[deploy: none, kpop]', prev, head)).toBe(0);
    expect(at('fandomverse', '[deploy: kpop, none]', prev, head)).toBe(0);
  });
  it('the Preview of main on otakuquiz and fandomverse stays skipped whatever the tag', () => {
    const prev = git('rev-parse', 'HEAD');
    const head = commit({ 'apps/quiz/src/t5.ts': 't' });
    expect(at('otakuquiz', '[deploy: anime]', prev, head, 'preview')).toBe(0);
    expect(at('fandomverse', '[deploy: hub]', prev, head, 'preview')).toBe(0);
  });
});
