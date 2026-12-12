// HOTFIX-1: the guard against a function that ships the project's package.json ("type": "module"), on small copies of the output of next build.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { traceProblems } from './trace-guard';

let root = '';
const put = (rel: string, body: unknown): void => { const f = path.join(root, rel); mkdirSync(path.dirname(f), { recursive: true }); writeFileSync(f, JSON.stringify(body)); };
const APP = 'apps/quiz';
const DIST = (): string => path.join(root, APP, '.next');

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), 'trace-guard-'));
  put(`${APP}/package.json`, { name: 'quiz', type: 'module' });
  put(`${APP}/.next/package.json`, { type: 'commonjs' });
  put(`${APP}/.next/server/app/page.js.nft.json`, { version: 1, files: ['../chunks/a.js', '../../../public/fonts/a.woff', '../../../../../node_modules/x/package.json'] });
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('traceProblems', () => {
  it('passes when no entry traces the project itself (the package.json of a library is fine)', () => {
    put('node_modules/x/package.json', { type: 'module' });
    expect(traceProblems(DIST())).toEqual({ entries: 1, problems: [] });
  });
  it('names the entry that traces the app package.json and its next.config (the outage of 2026-12-11)', () => {
    put(`${APP}/.next/server/app/api/admin/insta/zip/route.js.nft.json`, { version: 1, files: ['../../../../../../../package.json', '../../../../../../../next.config.ts', '../../../../../chunks/a.js'] });
    expect(traceProblems(DIST())).toEqual({ entries: 2, problems: [{ entry: 'server/app/api/admin/insta/zip/route.js', files: ['next.config.ts', 'package.json'], total: 3 }] });
  });
  it('lets a package.json without type module through, and .next/package.json', () => {
    put(`${APP}/package.json`, { name: 'quiz' });
    put(`${APP}/.next/server/app/b/page.js.nft.json`, { version: 1, files: ['../../../../package.json', '../../../package.json'] });
    expect(traceProblems(DIST()).problems).toEqual([]);
  });
  it('counts no entry when nothing was built, so the script fails closed', () => {
    expect(traceProblems(path.join(root, 'nowhere/.next')).entries).toBe(0);
  });
});
