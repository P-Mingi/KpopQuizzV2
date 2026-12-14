// CM-1b REG3: a community run fails on a missing precondition, any other run skips; no spec of e2e/community/ decides on its own.
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { isCommunityRun, preconditionOutcome } from './run-mode';

describe('the skip or fail rule', () => {
  it('a met precondition changes nothing, in every kind of run', () => {
    for (const env of [{}, { COMMUNITY_E2E: '1' }, { COMMUNITY_E2E: '1', COMMUNITY_E2E_FLAGS: 'off' }]) expect(preconditionOutcome(env, false)).toBe('ok');
  });
  it('a run that is not a community run skips', () => {
    expect(preconditionOutcome({}, true)).toBe('skip');
    expect(preconditionOutcome({ COMMUNITY_E2E: '0' }, true)).toBe('skip');
    expect(preconditionOutcome({ COMMUNITY_E2E: 'true' }, true)).toBe('skip');
  });
  it('a community run (COMMUNITY_E2E=1) fails', () => {
    expect(isCommunityRun({ COMMUNITY_E2E: '1' })).toBe(true);
    expect(preconditionOutcome({ COMMUNITY_E2E: '1' }, true)).toBe('fail');
  });
  it('the flag-off run is never a community run', () => {
    expect(isCommunityRun({ COMMUNITY_E2E: '1', COMMUNITY_E2E_FLAGS: 'off' })).toBe(false);
    expect(preconditionOutcome({ COMMUNITY_E2E: '1', COMMUNITY_E2E_FLAGS: 'off' }, true)).toBe('skip');
  });
});

describe('the specs of e2e/community use the helper', () => {
  const dir = fileURLToPath(new URL('../../../../e2e/community/', import.meta.url));
  // The only skips left decide the KIND of run (writes off, flag-off mode, the site a spec is for) or a project a spec does not fit (a phone, the anime site): never a precondition.
  const KIND = [/!WRITES\b/, /COMMUNITY_E2E_WRITES !== '1'/, /\bFLAGS_OFF\b/, /\bisMobile\b/, /startsWith\('\/anime'\)/, /SITE !== 'anime' && SITE !== 'hub'/];
  const files = readdirSync(dir).filter((f) => f.endsWith('.ts') && f !== 'run-mode.ts');

  it('every remaining test.skip with a condition is a kind-of-run switch', () => {
    expect(files.length).toBeGreaterThan(15);
    const offenders: string[] = [];
    for (const f of files) {
      readFileSync(dir + f, 'utf8').split('\n').forEach((line, i) => {
        if (/^\s*(\/\/|\*)/.test(line)) return;
        const m = /\b(?:test|t)\.skip\((.+), ['`]/.exec(line);
        if (m && !KIND.some((r) => r.test(m[1]!))) offenders.push(`${f}:${i + 1} ${line.trim()}`);
      });
    }
    expect(offenders, 'a missing precondition goes through precondition() or requireEach() of e2e/community/run-mode.ts').toEqual([]);
  });
  it('the specs that depend on a precondition import the helper, and the helper keeps the rule in one place', () => {
    const users = files.filter((f) => /\b(?:precondition|requireEach)\(/.test(readFileSync(dir + f, 'utf8')));
    expect(users.length).toBeGreaterThanOrEqual(15);
    for (const f of users) expect(readFileSync(dir + f, 'utf8'), f).toMatch(/from '\.\/run-mode'/);
    const helper = readFileSync(dir + 'run-mode.ts', 'utf8');
    expect(helper).toContain('preconditionOutcome(process.env');
  });
  it('no skip and no early return keeps a precondition quiet in a community run', () => {
    // A bare `test.skip()` with no condition, or a `.fixme(`, would hide a missing precondition the same way.
    for (const f of files) expect(readFileSync(dir + f, 'utf8'), f).not.toMatch(/\btest\.(?:fixme|skip)\(\s*\)/);
  });
});
